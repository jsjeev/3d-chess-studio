import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';
import { loadEnvFile } from './env.js';
import { db } from './db.js';
import { registerAiReviewRoutes } from './aiReview.js';
import { calculateEloUpdate } from './elo.js';
import {
  getAuthenticatedUser,
  registerAuthRoutes,
  resolveUserFromPayload,
  verifySessionToken,
} from './auth.js';
import {
  createSafeChess,
} from '../shared/fairyPieces.js';
import {
  canModerateTarget,
  getRolePermissions,
  isStaffRole,
} from '../shared/roles.js';
import {
  applyExtremeBoardPower,
  applySingleBoardPieceEdit,
} from '../shared/extremePowers.js';
import { applyVariantMove, getVariantConfig } from '../shared/variants.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const PORT = Number(process.env.PORT || 3000);
const DISCONNECT_FORFEIT_MS = 45_000;
const OPENING_ABORT_MS = 45_000;

const app = express();
app.set('trust proxy', 1);
app.use(express.json());
let wssRef = null;

function broadcastPowerSealState() {
  if (!wssRef) return;
  for (const client of wssRef.clients) {
    if (!client || client.readyState !== 1) continue;
    const idn = resolveSocketIdentity(client, null);
    const suppressed = db.isRolePowerDisabled(idn.role);
    sendJson(client, {
      type: 'power_seal_sync',
      powersSuppressed: suppressed,
      ...(idn.role === 'god' ? { godPowerLock: db.getPowerLockSettings() } : {}),
    });
  }
}

registerAuthRoutes(app, {
  onPowerLockChange: () => {
    broadcastPowerSealState();
  },
});
registerAiReviewRoutes(app);

const rooms = new Map();
const quickMatchQueue = [];
const activeUserSockets = new Map();

const BLOCKED_CHAT_PATTERNS = [/\bfuck\b/i, /\bshit\b/i, /\bbitch\b/i, /\bslut\b/i];

function sanitizeChatText(text) {
  let out = String(text || '').trim().slice(0, 240);
  for (const pat of BLOCKED_CHAT_PATTERNS) {
    out = out.replace(pat, '***');
  }
  return out;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (rooms.has(code));
  return code;
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function resolveSocketIdentity(ws, msg) {
  const token = msg?.token || ws.authToken || null;
  if (token) {
    const payload = verifySessionToken(token);
    if (payload) {
      const user = resolveUserFromPayload(payload);
      if (user) {
        return {
          userId: user.id,
          name: user.username,
          elo: user.elo,
          role: user.role,
          title: user.title,
          activeEarnedTitle: user.activeEarnedTitle || null,
          fairPlayAccepted: isStaffRole(user.role) ? true : Boolean(user.fairPlayAccepted),
          banned: Boolean(user.banned),
          muted: Boolean(user.muted),
          isGuest: false,
        };
      }
    }
  }

  return {
    userId: null,
    name: String(msg?.playerName || 'Guest').trim().slice(0, 20) || 'Guest',
    elo: null,
    role: 'player',
    title: null,
    fairPlayAccepted: Boolean(msg?.fairPlayAccepted),
    isGuest: true,
  };
}

function getGameOverReason(chess) {
  if (chess.isCheckmate()) {
    return {
      result: chess.turn() === 'w' ? '0-1' : '1-0',
      reason: 'Checkmate',
    };
  }
  if (chess.isStalemate()) {
    return { result: '1/2-1/2', reason: 'Stalemate' };
  }
  if (chess.isThreefoldRepetition()) {
    return { result: '1/2-1/2', reason: 'Threefold repetition' };
  }
  if (chess.isInsufficientMaterial()) {
    return { result: '1/2-1/2', reason: 'Insufficient material' };
  }
  if (chess.isDraw()) {
    return { result: '1/2-1/2', reason: '50-move rule / Draw' };
  }
  return null;
}

function formatPlayerSummary(player) {
  if (!player) return null;
  return {
    id: player.userId,
    name: player.name,
    elo: player.elo,
    role: player.role,
    title: player.title,
    activeEarnedTitle: player.activeEarnedTitle || null,
    isGuest: player.isGuest,
    connected: Boolean(player.ws && player.ws.readyState === 1),
  };
}

function broadcastRoomState(room, eventType, extra = {}) {
  const payloadBase = {
    type: eventType,
    roomCode: room.code,
    rated: room.rated,
    variant: room.variant || 'standard',
    fen: room.chess.fen(),
    exoticPieces: room.exoticPieces || {},
    pgn: room.chess.pgn(),
    turn: room.chess.turn(),
    clocks: { ...room.clocks },
    checkCounts: room.checkCounts || { w: 0, b: 0 },
    spectatorCount: room.spectators ? room.spectators.size : 0,
    timeControl: room.timeControl,
    players: {
      w: formatPlayerSummary(room.players.w),
      b: formatPlayerSummary(room.players.b),
    },
    status: room.status,
    result: room.result,
    reason: room.reason,
    drawOfferedBy: room.drawOfferedBy,
    eloUpdates: room.eloUpdates || null,
    ...extra,
  };

  if (room.players.w?.ws) {
    sendJson(room.players.w.ws, { ...payloadBase, yourColor: 'w', isSpectator: false });
  }
  if (room.players.b?.ws) {
    sendJson(room.players.b.ws, { ...payloadBase, yourColor: 'b', isSpectator: false });
  }
  if (room.spectators) {
    for (const specWs of room.spectators) {
      if (specWs && specWs.readyState === 1) {
        sendJson(specWs, { ...payloadBase, yourColor: null, isSpectator: true });
      }
    }
  }
}

function clearRoomTimers(room) {
  if (room.emptyCleanupTimer) {
    clearTimeout(room.emptyCleanupTimer);
    room.emptyCleanupTimer = null;
  }
  if (room.disconnectTimers) {
    for (const color of ['w', 'b']) {
      if (room.disconnectTimers[color]) {
        clearTimeout(room.disconnectTimers[color]);
        room.disconnectTimers[color] = null;
      }
    }
  }
}

function finalizeGame(room, result, reason, isAbort = false) {
  if (room.status === 'ended') return;
  clearRoomTimers(room);
  room.status = 'ended';
  room.result = result;
  room.reason = reason;
  room.eloUpdates = null;

  const plies = room.totalPlies ?? room.chess.history().length;
  if (
    room.rated &&
    !isAbort &&
    (plies >= 2 || room.forceRatedOnEnd) &&
    room.players.w?.userId &&
    room.players.b?.userId &&
    (result === '1-0' || result === '0-1' || result === '1/2-1/2')
  ) {
    const wUser = db.findUserById(room.players.w.userId);
    const bUser = db.findUserById(room.players.b.userId);
    if (wUser && bUser) {
      const update = calculateEloUpdate(wUser, bUser, result);
      const wBefore = wUser.elo;
      const bBefore = bUser.elo;
      db.recordRatedResult(
        wUser.id,
        bUser.id,
        result,
        reason,
        room.chess.pgn(),
        update
      );
      room.players.w.elo = update.whiteNew;
      room.players.b.elo = update.blackNew;
      room.eloUpdates = {
        w: { before: wBefore, after: update.whiteNew, delta: update.whiteDelta },
        b: { before: bBefore, after: update.blackNew, delta: update.blackDelta },
      };
    }
  }

  if (room.rated && !isAbort && (plies >= 2 || room.forceRatedOnEnd)) {
    if (room.players.w?.userId) db.awardCoins(room.players.w.userId, result === '1-0' ? 50 : 25);
    if (room.players.b?.userId) db.awardCoins(room.players.b.userId, result === '0-1' ? 50 : 25);
  } else if (!isAbort && plies >= 2) {
    if (room.players.w?.userId) db.awardCoins(room.players.w.userId, 20);
    if (room.players.b?.userId) db.awardCoins(room.players.b.userId, 20);
  }

  let earnedSlayerTitle = null;
  if (!isAbort && (plies >= 2 || room.forceRatedOnEnd) && (result === '1-0' || result === '0-1')) {
    const winColor = result === '1-0' ? 'w' : 'b';
    const loseColor = winColor === 'w' ? 'b' : 'w';
    const winSeat = room.players[winColor];
    const loseSeat = room.players[loseColor];
    if (winSeat?.userId && loseSeat) {
      const loseUser = loseSeat.userId ? db.findUserById(loseSeat.userId) : null;
      const defeatedRole = loseUser?.role || loseSeat.role;
      const slayerRes = db.awardSlayerTitleForWin(winSeat.userId, defeatedRole);
      if (slayerRes?.unlocked) {
        if (slayerRes.user?.activeEarnedTitle) {
          winSeat.activeEarnedTitle = slayerRes.user.activeEarnedTitle;
        }
        earnedSlayerTitle = {
          winnerColor: winColor,
          title: slayerRes.title,
          icon: slayerRes.icon,
          newlyEarned: Boolean(slayerRes.newlyEarned),
        };
      }
    }
  }

  broadcastRoomState(room, 'game_over', earnedSlayerTitle ? { earnedSlayerTitle } : {});
}

function startRoomGame(room) {
  clearRoomTimers(room);
  const v = getVariantConfig(room.variant);
  room.chess = createSafeChess(v.fen);
  room.exoticPieces = { ...(v.exoticPieces || {}) };
  room.checkCounts = { w: 0, b: 0 };
  room.totalPlies = 0;
  room.forceRatedOnEnd = false;
  room.status = 'playing';
  room.result = null;
  room.reason = null;
  room.drawOfferedBy = null;
  room.eloUpdates = null;
  room.rematchVotes = new Set();
  const initial = room.timeControl?.initialSeconds ?? 0;
  room.clocks = { w: initial, b: initial };
  room.lastTickAt = Date.now();
  room.startedAt = Date.now();
  broadcastRoomState(room, 'game_start');
}

function updateActiveClock(room) {
  if (room.status !== 'playing') return false;

  const hasStaff =
    isStaffRole(room.players.w?.role) || isStaffRole(room.players.b?.role);

  // Fair play opening abort check if < 2 plies after OPENING_ABORT_MS (staff exempt)
  const plies = room.totalPlies ?? room.chess.history().length;
  if (!hasStaff && plies < 2 && Date.now() - room.lastTickAt > OPENING_ABORT_MS) {
    finalizeGame(room, '*', 'Game aborted (no opening move)', true);
    return true;
  }

  if (!room.timeControl || room.timeControl.initialSeconds <= 0) return false;
  if (plies === 0) {
    room.lastTickAt = Date.now();
    return false;
  }

  const now = Date.now();
  const elapsedSec = (now - room.lastTickAt) / 1000;
  room.lastTickAt = now;
  const turn = room.chess.turn();
  room.clocks[turn] = Math.max(0, room.clocks[turn] - elapsedSec);
  if (room.clocks[turn] <= 0) {
    finalizeGame(room, turn === 'w' ? '0-1' : '1-0', 'Time expired');
    return true;
  }
  return false;
}

function removeFromQueue(ws) {
  for (let i = quickMatchQueue.length - 1; i >= 0; i--) {
    if (quickMatchQueue[i].ws === ws) {
      quickMatchQueue.splice(i, 1);
    }
  }
}

function cleanupClientRooms(ws) {
  removeFromQueue(ws);
  for (const [code, room] of rooms.entries()) {
    let changed = false;
    let specRemoved = false;
    if (room.spectators?.delete(ws)) {
      specRemoved = true;
    }
    for (const color of ['w', 'b']) {
      if (room.players[color]?.ws === ws) {
        room.players[color].ws = null;
        changed = true;

        if (room.status === 'playing') {
          if (room.disconnectTimers[color]) clearTimeout(room.disconnectTimers[color]);
          room.disconnectTimers[color] = setTimeout(() => {
            if (room.status === 'playing' && !room.players[color]?.ws) {
              const winnerResult = color === 'w' ? '0-1' : '1-0';
              finalizeGame(
                room,
                winnerResult,
                `${color === 'w' ? 'White' : 'Black'} abandoned the game`
              );
            }
          }, DISCONNECT_FORFEIT_MS);
        }
      }
    }
    if (changed) {
      const anyConnected =
        (room.players.w?.ws && room.players.w.ws.readyState === 1) ||
        (room.players.b?.ws && room.players.b.ws.readyState === 1);
      if (!anyConnected) {
        if (!room.emptyCleanupTimer) {
          room.emptyCleanupTimer = setTimeout(() => {
            const cur = rooms.get(code);
            if (!cur) return;
            const alive =
              (cur.players.w?.ws && cur.players.w.ws.readyState === 1) ||
              (cur.players.b?.ws && cur.players.b.ws.readyState === 1);
            if (!alive) {
              clearRoomTimers(cur);
              rooms.delete(code);
            }
          }, 60_000);
        }
      } else {
        if (room.emptyCleanupTimer) {
          clearTimeout(room.emptyCleanupTimer);
          room.emptyCleanupTimer = null;
        }
        broadcastRoomState(room, 'opponent_status');
      }
    } else if (specRemoved) {
      broadcastRoomState(room, 'opponent_status');
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    activeRooms: rooms.size,
    queueLength: quickMatchQueue.length,
  });
});

function kickSeatFromRoom(room, seat, actor) {
  const target = room.players[seat];
  if (!target) return { error: 'Seat is empty.' };
  const isSelf = Boolean(target.userId && actor.id && target.userId === actor.id);
  if (!isSelf && !canModerateTarget(actor.role, target.role, false)) {
    return { error: `Insufficient rank to kick ${target.title || target.name}.` };
  }

  const kickedWs = target.ws;
  if (room.disconnectTimers?.[seat]) {
    clearTimeout(room.disconnectTimers[seat]);
    room.disconnectTimers[seat] = null;
  }

  if (kickedWs) {
    sendJson(kickedWs, {
      type: 'kicked',
      roomCode: room.code,
      reason: `Removed from room by ${actor.title || 'Staff'} (${actor.username})`,
    });
  }

  room.players[seat] = null;
  if (room.status === 'playing') {
    room.status = 'waiting';
    room.chess = new Chess();
    room.totalPlies = 0;
    room.drawOfferedBy = null;
  }
  broadcastRoomState(room, 'opponent_status');
  return { ok: true };
}

function addPlayerToRoom(room, identifier, preferredSeat) {
  const clean = String(identifier || '').trim();
  if (!clean) return { error: 'Enter a username or email.' };

  const user = clean.includes('@') ? db.findUserByEmail(clean) : db.findUserByUsername(clean);
  if (!user) return { error: `Player "${clean}" not found.` };
  if (user.banned) return { error: `Player "${user.username}" is banned.` };

  let seat = preferredSeat === 'w' || preferredSeat === 'b' ? preferredSeat : null;
  if (!seat) {
    if (!room.players.w) seat = 'w';
    else if (!room.players.b) seat = 'b';
  }
  if (!seat) return { error: 'Room already has two players.' };
  if (room.players[seat]) return { error: `Seat ${seat.toUpperCase()} is already occupied.` };

  const userWs = activeUserSockets.get(user.id) || null;
  room.players[seat] = {
    userId: user.id,
    name: user.username,
    elo: user.elo,
    role: user.role,
    title: user.title,
    fairPlayAccepted: true,
    banned: false,
    muted: Boolean(user.muted),
    isGuest: false,
    ws: userWs && userWs.readyState === 1 ? userWs : null,
  };

  if (room.status === 'waiting' && room.players.w && room.players.b) {
    startRoomGame(room);
  } else {
    broadcastRoomState(room, 'room_rejoined');
  }
  return { ok: true, seat, username: user.username };
}

const POWER_MIN_RANK_CHECK = {
  add_time: (p) => p.canAddTime,
  claim_turn: (p) => p.canFlipTurn,
  flip_turn: (p) => p.canFlipTurn,
  promote_pawns: (p) => p.canPromotePawns,
  royal_escort: (p) => p.canSpawnRoyalEscort,
  drain_clock: (p) => p.canUseExtremePowers,
  amazon_swarm: (p) => p.canUseExtremePowers,
  nightrider_cavalry: (p) => p.canUseExtremePowers,
  dragon_squadron: (p) => p.canUseExtremePowers,
  steal_piece: (p) => p.canUseExtremePowers,
  meteor_strike: (p) => p.canUseExtremePowers,
  clear_enemy: (p) => p.canUseExtremePowers,
  resurrect_army: (p) => p.canUseExtremePowers,
  smite_clock: (p) => p.canUseGodPowers,
  god_ascension: (p) => p.canUseGodPowers,
  god_snap: (p) => p.canUseGodPowers,
  god_fortress: (p) => p.canUseGodPowers,
  god_swap_armies: (p) => p.canUseGodPowers,
  god_judgment: (p) => p.canUseGodPowers,
};

function executeRoomBoardEdit(room, actor, { action, square, pieceType, color }) {
  if (db.isRolePowerDisabled(actor.role)) {
    return { status: 403, error: 'All powers for your rank are currently disabled by God.' };
  }
  const perms = getRolePermissions(actor.role);
  if (!perms.canSpawnStandardPieces) {
    return { status: 403, error: 'Super Admin Tier 1+ or Owner privileges required to edit pieces.' };
  }
  if (room.status !== 'playing') {
    return { status: 400, error: 'Board edits are only allowed during a live match.' };
  }
  const actorLabel = actor.title || 'Staff';
  const result = applySingleBoardPieceEdit(room.chess.fen(), room.exoticPieces, {
    action,
    square: String(square || '').toLowerCase(),
    pieceType,
    color,
    actorLabel,
    allowExotic: perms.canSpawnExoticPieces,
  });
  if (result.error) {
    const status = result.error.includes('Tier 2+') ? 403 : 400;
    return { status, error: result.error };
  }
  room.chess = createSafeChess(result.fen);
  room.exoticPieces = result.exoticPieces;
  broadcastRoomState(room, 'board_edited', {
    editNotice: result.notice,
    actorName: actor.username || actor.name || actorLabel,
    actorTitle: actor.title || actorLabel,
    actorRole: actor.role || 'owner',
  });
  return { ok: true, fen: room.chess.fen(), exoticPieces: room.exoticPieces, notice: result.notice };
}

function executeRoomExtremePower(room, actor, { power, targetColor, seconds }) {
  if (db.isRolePowerDisabled(actor.role)) {
    return { status: 403, error: 'All powers for your rank are currently disabled by God.' };
  }
  const perms = getRolePermissions(actor.role);
  const check = POWER_MIN_RANK_CHECK[power];
  if (!check) {
    return { status: 400, error: `Unknown power "${power}".` };
  }
  if (!check(perms)) {
    return { status: 403, error: 'Your staff tier does not unlock this power.' };
  }
  if (room.status !== 'playing') {
    return { status: 400, error: 'Match powers can only be triggered during a live match.' };
  }
  const actorLabel = actor.title || 'Staff';
  const actorMeta = {
    actorName: actor.username || actor.name || actorLabel,
    actorTitle: actor.title || actorLabel,
    actorRole: actor.role || 'owner',
  };
  const side = targetColor === 'b' ? 'b' : 'w';

  if (power === 'add_time') {
    const rawSec = Number(seconds || 60);
    const addSec = (perms.isGod || perms.isOwner) ? Math.max(15, Math.min(600, rawSec)) : Math.max(15, Math.min(180, rawSec));
    if (!room.timeControl || room.timeControl.initialSeconds <= 0) {
      room.timeControl = { id: 'custom-power', label: 'Staff Timed', initialSeconds: 300, incrementSeconds: 0 };
      room.clocks = { w: 300, b: 300 };
    }
    room.clocks[side] = Math.min(3600, (room.clocks[side] || 0) + addSec);
    room.lastTickAt = Date.now();
    const editNotice = `${actorLabel} added +${addSec}s to ${side === 'w' ? 'White' : 'Black'}'s clock!`;
    broadcastRoomState(room, 'board_edited', { editNotice, ...actorMeta });
    return { ok: true, notice: editNotice };
  }

  if (power === 'drain_clock' || power === 'smite_clock') {
    const victim = targetColor === 'w' || targetColor === 'b' ? (targetColor === 'w' ? 'b' : 'w') : (room.chess.turn() === 'w' ? 'b' : 'w');
    if (!room.timeControl || room.timeControl.initialSeconds <= 0) {
      room.timeControl = { id: 'owner-blitz', label: 'God Blitz', initialSeconds: 300, incrementSeconds: 0 };
      room.clocks = { w: 300, b: 300 };
    }
    const targetSec = power === 'smite_clock' ? 1 : 3;
    room.clocks[victim] = targetSec;
    if (power === 'smite_clock') {
      const parts = room.chess.fen().split(' ');
      parts[1] = side;
      parts[3] = '-';
      room.chess = createSafeChess(parts.join(' '));
    }
    room.lastTickAt = Date.now();
    const editNotice =
      power === 'smite_clock'
        ? `${actorLabel} struck ${victim === 'w' ? 'White' : 'Black'} down to 0:01 & claimed the move!`
        : `${actorLabel} drained ${victim === 'w' ? 'White' : 'Black'}'s clock to 0:03!`;
    broadcastRoomState(room, 'board_edited', { editNotice, ...actorMeta });
    return { ok: true, notice: editNotice };
  }

  const boardRes = applyExtremeBoardPower(room.chess.fen(), room.exoticPieces, {
    power,
    targetColor: side,
    actorLabel,
  });
  if (boardRes.error) {
    return { status: 400, error: boardRes.error };
  }
  room.chess = createSafeChess(boardRes.fen);
  room.exoticPieces = boardRes.exoticPieces;
  broadcastRoomState(room, 'board_edited', { editNotice: boardRes.notice, ...actorMeta });
  return { ok: true, fen: room.chess.fen(), exoticPieces: room.exoticPieces, notice: boardRes.notice };
}

app.get('/api/rooms/public', (_req, res) => {
  const list = Array.from(rooms.values())
    .filter((r) => r.status === 'waiting' || r.status === 'playing')
    .slice(0, 25)
    .map((r) => ({
      code: r.code,
      status: r.status,
      rated: Boolean(r.rated),
      variant: r.variant || 'standard',
      variantName: getVariantConfig(r.variant).name,
      timeLabel: r.timeControl?.label || '10 + 0 Rapid',
      spectatorCount: r.spectators ? r.spectators.size : 0,
      players: {
        w: formatPlayerSummary(r.players.w),
        b: formatPlayerSummary(r.players.b),
      },
    }));
  return res.json({ rooms: list });
});

app.get('/api/staff/rooms', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !isStaffRole(actor.role)) {
    return res.status(403).json({ error: 'Staff privileges required.' });
  }
  const list = Array.from(rooms.values()).map((r) => ({
    code: r.code,
    status: r.status,
    rated: r.rated,
    plies: r.totalPlies ?? r.chess.history().length,
    players: {
      w: formatPlayerSummary(r.players.w),
      b: formatPlayerSummary(r.players.b),
    },
  }));
  return res.json({ rooms: list });
});

app.post('/api/staff/rooms/:code/kick', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !isStaffRole(actor.role)) {
    return res.status(403).json({ error: 'Staff privileges required.' });
  }
  if (db.isRolePowerDisabled(actor.role)) {
    return res.status(403).json({ error: 'All powers for your rank are currently disabled by God.' });
  }
  const room = rooms.get(String(req.params.code || '').toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const seat = req.body?.seat === 'b' ? 'b' : 'w';
  const result = kickSeatFromRoom(room, seat, actor);
  if (result.error) return res.status(400).json({ error: result.error });
  return res.json({ ok: true });
});

app.post('/api/staff/rooms/:code/add-player', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !isStaffRole(actor.role)) {
    return res.status(403).json({ error: 'Staff privileges required.' });
  }
  if (db.isRolePowerDisabled(actor.role)) {
    return res.status(403).json({ error: 'All powers for your rank are currently disabled by God.' });
  }
  const room = rooms.get(String(req.params.code || '').toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const result = addPlayerToRoom(room, req.body?.identifier, req.body?.seat);
  if (result.error) return res.status(400).json({ error: result.error });
  return res.json(result);
});

app.post('/api/staff/rooms/:code/end', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !getRolePermissions(actor.role).canEndMatch) {
    return res.status(403).json({ error: 'Super Admin Tier 3 or Owner privileges required.' });
  }
  if (db.isRolePowerDisabled(actor.role)) {
    return res.status(403).json({ error: 'All powers for your rank are currently disabled by God.' });
  }
  const room = rooms.get(String(req.params.code || '').toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const resCode = ['1-0', '0-1', '1/2-1/2'].includes(req.body?.result)
    ? req.body.result
    : '1/2-1/2';
  room.forceRatedOnEnd = false;
  finalizeGame(room, resCode, `Match ended instantly by ${actor.title || 'Staff'}`);
  return res.json({ ok: true });
});

app.post('/api/staff/rooms/:code/edit-board', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !isStaffRole(actor.role)) {
    return res.status(403).json({ error: 'Staff privileges required.' });
  }
  const room = rooms.get(String(req.params.code || '').toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const result = executeRoomBoardEdit(room, actor, req.body || {});
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  return res.json(result);
});

app.post('/api/staff/rooms/:code/power', (req, res) => {
  const actor = getAuthenticatedUser(req);
  if (!actor || !isStaffRole(actor.role)) {
    return res.status(403).json({ error: 'Staff privileges required.' });
  }
  const room = rooms.get(String(req.params.code || '').toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found.' });
  const result = executeRoomExtremePower(room, actor, req.body || {});
  if (result.error) return res.status(result.status || 400).json({ error: result.error });
  return res.json(result);
});

if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      return next();
    }
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
wssRef = wss;
wss.on('error', () => {});

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  try {
    const reqUrl = new URL(req.url || '/ws', 'http://localhost');
    ws.authToken = reqUrl.searchParams.get('token');
  } catch {
    ws.authToken = null;
  }
  ws.lastChatAt = 0;

  const trackSocketIdentity = () => {
    const idn = resolveSocketIdentity(ws, null);
    if (idn.userId) {
      ws.trackedUserId = idn.userId;
      activeUserSockets.set(idn.userId, ws);
    }
  };
  trackSocketIdentity();

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      sendJson(ws, { type: 'error', message: 'Invalid JSON payload' });
      return;
    }
    try {

    const type = msg.type;

    if (type === 'ping') {
      ws.isAlive = true;
      sendJson(ws, { type: 'pong' });
      return;
    }

    if (type === 'auth_identify') {
      if (ws.trackedUserId && activeUserSockets.get(ws.trackedUserId) === ws) {
        activeUserSockets.delete(ws.trackedUserId);
      }
      ws.authToken = msg.token || null;
      trackSocketIdentity();
      return;
    }

    if (type === 'create_room') {
      cleanupClientRooms(ws);
      const identity = resolveSocketIdentity(ws, msg);
      if (identity.banned) {
        sendJson(ws, { type: 'error', message: 'Your account has been banned from online play.' });
        return;
      }
      const wantRated = Boolean(msg.rated);

      if (wantRated && (identity.isGuest || !identity.fairPlayAccepted)) {
        sendJson(ws, {
          type: 'error',
          message: 'Sign in and accept the Fair Play rules to host a Rated Elo game.',
        });
        return;
      }

      const code = generateRoomCode();
      const pref =
        msg.colorPref === 'w' || msg.colorPref === 'b'
          ? msg.colorPref
          : Math.random() < 0.5
          ? 'w'
          : 'b';
      const timeControl = {
        id: msg.timeControl?.id || 'rapid-10',
        label: msg.timeControl?.label || '10 + 0 Rapid',
        initialSeconds: Number(msg.timeControl?.initialSeconds ?? 600),
        incrementSeconds: Number(msg.timeControl?.incrementSeconds ?? 0),
      };

      const variantCfg = getVariantConfig(msg.variant);
      const playerObj = { ...identity, ws };
      const room = {
        code,
        rated: wantRated,
        variant: variantCfg.id,
        chess: createSafeChess(variantCfg.fen),
        exoticPieces: { ...(variantCfg.exoticPieces || {}) },
        checkCounts: { w: 0, b: 0 },
        spectators: new Set(),
        status: 'waiting',
        timeControl,
        clocks: { w: timeControl.initialSeconds, b: timeControl.initialSeconds },
        lastTickAt: Date.now(),
        startedAt: Date.now(),
        result: null,
        reason: null,
        drawOfferedBy: null,
        eloUpdates: null,
        rematchVotes: new Set(),
        disconnectTimers: { w: null, b: null },
        players: {
          w: pref === 'w' ? playerObj : null,
          b: pref === 'b' ? playerObj : null,
        },
      };
      rooms.set(code, room);
      broadcastRoomState(room, 'room_created');
      return;
    }

    if (type === 'watch_room') {
      cleanupClientRooms(ws);
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
        return;
      }
      if (!room.spectators) room.spectators = new Set();
      room.spectators.add(ws);
      broadcastRoomState(room, 'room_rejoined');
      return;
    }

    if (type === 'join_room') {
      cleanupClientRooms(ws);
      const code = String(msg.roomCode || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
        return;
      }

      const identity = resolveSocketIdentity(ws, msg);
      if (identity.banned) {
        sendJson(ws, { type: 'error', message: 'Your account has been banned from online play.' });
        return;
      }
      if (room.rated && (identity.isGuest || !identity.fairPlayAccepted)) {
        sendJson(ws, {
          type: 'error',
          message: 'This is a Rated Elo room. Sign in and accept Fair Play rules to join.',
        });
        return;
      }

      // Allow reconnecting to own seat if disconnected
      let assignedColor = null;
      if (identity.userId && room.players.w?.userId === identity.userId && !room.players.w.ws) {
        assignedColor = 'w';
      } else if (
        identity.userId &&
        room.players.b?.userId === identity.userId &&
        !room.players.b.ws
      ) {
        assignedColor = 'b';
      } else if (!room.players.w) assignedColor = 'w';
      else if (!room.players.b) assignedColor = 'b';
      else if (!room.players.w.ws) assignedColor = 'w';
      else if (!room.players.b.ws) assignedColor = 'b';

      if (!assignedColor) {
        sendJson(ws, { type: 'error', message: `Room "${code}" is already full.` });
        return;
      }

      if (room.emptyCleanupTimer) {
        clearTimeout(room.emptyCleanupTimer);
        room.emptyCleanupTimer = null;
      }
      if (room.disconnectTimers[assignedColor]) {
        clearTimeout(room.disconnectTimers[assignedColor]);
        room.disconnectTimers[assignedColor] = null;
      }

      room.players[assignedColor] = { ...identity, ws };
      if (room.status === 'waiting' && room.players.w && room.players.b) {
        startRoomGame(room);
      } else {
        broadcastRoomState(room, 'room_rejoined');
      }
      return;
    }

    if (type === 'quick_match') {
      cleanupClientRooms(ws);
      const identity = resolveSocketIdentity(ws, msg);
      if (identity.banned) {
        sendJson(ws, { type: 'error', message: 'Your account has been banned from online play.' });
        return;
      }
      const wantRated = Boolean(msg.rated);

      if (wantRated && (identity.isGuest || !identity.fairPlayAccepted)) {
        sendJson(ws, {
          type: 'error',
          message: 'Sign in and accept the Fair Play rules to play Rated Quick Match.',
        });
        return;
      }

      const timeControl = {
        id: msg.timeControl?.id || 'blitz-5',
        label: msg.timeControl?.label || '5 + 0 Blitz',
        initialSeconds: Number(msg.timeControl?.initialSeconds ?? 300),
        incrementSeconds: Number(msg.timeControl?.incrementSeconds ?? 0),
      };

      const variantCfg = getVariantConfig(msg.variant);
      const opponentIdx = quickMatchQueue.findIndex(
        (entry) =>
          entry.ws.readyState === 1 &&
          entry.ws !== ws &&
          entry.rated === wantRated &&
          (entry.variant || 'standard') === variantCfg.id &&
          (!wantRated || !identity.userId || entry.identity.userId !== identity.userId)
      );

      if (opponentIdx !== -1) {
        const opponent = quickMatchQueue.splice(opponentIdx, 1)[0];
        const code = generateRoomCode();
        const hostWhite = Math.random() < 0.5;
        const room = {
          code,
          rated: wantRated,
          variant: variantCfg.id,
          chess: createSafeChess(variantCfg.fen),
          exoticPieces: { ...(variantCfg.exoticPieces || {}) },
          checkCounts: { w: 0, b: 0 },
          spectators: new Set(),
          status: 'playing',
          timeControl: opponent.timeControl,
          clocks: {
            w: opponent.timeControl.initialSeconds,
            b: opponent.timeControl.initialSeconds,
          },
          lastTickAt: Date.now(),
          startedAt: Date.now(),
          result: null,
          reason: null,
          drawOfferedBy: null,
          eloUpdates: null,
          rematchVotes: new Set(),
          disconnectTimers: { w: null, b: null },
          players: {
            w: hostWhite ? { ...opponent.identity, ws: opponent.ws } : { ...identity, ws },
            b: hostWhite ? { ...identity, ws } : { ...opponent.identity, ws: opponent.ws },
          },
        };
        rooms.set(code, room);
        startRoomGame(room);
      } else {
        quickMatchQueue.push({ ws, identity, rated: wantRated, variant: variantCfg.id, timeControl });
        sendJson(ws, { type: 'searching' });
      }
      return;
    }

    if (type === 'cancel_quick_match') {
      removeFromQueue(ws);
      sendJson(ws, { type: 'search_cancelled' });
      return;
    }

    if (type === 'leave_room') {
      cleanupClientRooms(ws);
      return;
    }

    const code = String(msg.roomCode || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendJson(ws, {
        type: 'room_missing',
        roomCode: code,
        message: 'Room expired or server restarted. Returned cleanly to lobby.',
      });
      return;
    }

    const senderColor =
      room.players.w?.ws === ws ? 'w' : room.players.b?.ws === ws ? 'b' : null;
    const callerIdentity = resolveSocketIdentity(ws, msg);

    if (type === 'owner_edit_board') {
      const res = executeRoomBoardEdit(
        room,
        {
          id: callerIdentity.userId,
          name: callerIdentity.name,
          role: callerIdentity.role,
          title: callerIdentity.title,
        },
        msg
      );
      if (res.error) sendJson(ws, { type: 'error', message: res.error });
      return;
    }

    if (type === 'staff_extreme_power') {
      const targetColor =
        msg.targetColor === 'w' || msg.targetColor === 'b'
          ? msg.targetColor
          : senderColor || room.chess.turn();
      const res = executeRoomExtremePower(
        room,
        {
          id: callerIdentity.userId,
          name: callerIdentity.name,
          role: callerIdentity.role,
          title: callerIdentity.title,
        },
        { power: msg.power, targetColor, seconds: msg.seconds }
      );
      if (res.error) sendJson(ws, { type: 'error', message: res.error });
      return;
    }

    if (type === 'owner_end_match') {
      if (db.isRolePowerDisabled(callerIdentity.role)) {
        sendJson(ws, { type: 'error', message: 'All powers for your rank are currently disabled by God.' });
        return;
      }
      if (!getRolePermissions(callerIdentity.role).canEndMatch) {
        sendJson(ws, { type: 'error', message: 'Super Admin Tier 3 or Owner privileges required.' });
        return;
      }
      if (room.status !== 'playing') return;
      let resCode = msg.result;
      if (!['1-0', '0-1', '1/2-1/2'].includes(resCode)) {
        resCode = senderColor === 'w' ? '1-0' : senderColor === 'b' ? '0-1' : '1/2-1/2';
      }
      room.forceRatedOnEnd = Boolean(msg.applyElo);
      finalizeGame(room, resCode, `Match ended instantly by ${callerIdentity.title || 'Staff'}`);
      return;
    }

    if (type === 'staff_kick_player') {
      if (db.isRolePowerDisabled(callerIdentity.role)) {
        sendJson(ws, { type: 'error', message: 'All powers for your rank are currently disabled by God.' });
        return;
      }
      if (!isStaffRole(callerIdentity.role)) {
        sendJson(ws, { type: 'error', message: 'Staff privileges required.' });
        return;
      }
      const seat = msg.seat === 'b' ? 'b' : 'w';
      const res = kickSeatFromRoom(room, seat, {
        id: callerIdentity.userId,
        role: callerIdentity.role,
        title: callerIdentity.title,
        username: callerIdentity.name,
      });
      if (res.error) sendJson(ws, { type: 'error', message: res.error });
      return;
    }

    if (type === 'staff_add_player') {
      if (db.isRolePowerDisabled(callerIdentity.role)) {
        sendJson(ws, { type: 'error', message: 'All powers for your rank are currently disabled by God.' });
        return;
      }
      if (!isStaffRole(callerIdentity.role)) {
        sendJson(ws, { type: 'error', message: 'Staff privileges required.' });
        return;
      }
      const res = addPlayerToRoom(room, msg.identifier, msg.seat);
      if (res.error) sendJson(ws, { type: 'error', message: res.error });
      return;
    }

    const isSpectator = Boolean(room.spectators?.has(ws));

    if (type === 'chat_message' && isSpectator) {
      if (callerIdentity.muted) {
        sendJson(ws, { type: 'error', message: 'You are muted and cannot send chat messages.' });
        return;
      }
      const now = Date.now();
      if (!isStaffRole(callerIdentity.role) && now - ws.lastChatAt < 750) {
        sendJson(ws, { type: 'error', message: 'Chat rate limit: slow down slightly.' });
        return;
      }
      ws.lastChatAt = now;
      const text = isStaffRole(callerIdentity.role)
        ? String(msg.text || '').trim().slice(0, 240)
        : sanitizeChatText(msg.text);
      if (!text) return;
      const payload = {
        type: 'chat_message',
        senderName: `${callerIdentity.name || 'Spectator'} (Spec)`,
        senderRole: callerIdentity.role || null,
        senderTitle: callerIdentity.title || null,
        text,
        ts: now,
      };
      if (room.players.w?.ws) sendJson(room.players.w.ws, payload);
      if (room.players.b?.ws) sendJson(room.players.b.ws, payload);
      for (const specWs of room.spectators) {
        if (specWs && specWs.readyState === 1) sendJson(specWs, payload);
      }
      return;
    }

    if (!senderColor) {
      sendJson(ws, { type: 'error', message: 'You are not a player in this room.' });
      return;
    }

    if (type === 'make_move') {
      if (room.status !== 'playing') return;
      if (room.chess.turn() !== senderColor) {
        sendJson(ws, { type: 'error', message: 'Not your turn.' });
        return;
      }

      if (updateActiveClock(room)) return;

      const applied = applyVariantMove(
        room.chess.fen(),
        room.exoticPieces || {},
        msg.from,
        msg.to,
        msg.promotion || 'q',
        room.variant || 'standard',
        room.checkCounts || { w: 0, b: 0 }
      );

      if (!applied) {
        sendJson(ws, { type: 'error', message: 'Illegal move rejected by server.' });
        return;
      }

      room.chess = createSafeChess(applied.fen);
      room.exoticPieces = applied.exoticPieces;
      room.checkCounts = applied.checkCounts;
      const moveResult = applied.move;

      room.totalPlies = (room.totalPlies ?? 0) + 1;

      if (
        room.totalPlies > 1 &&
        room.timeControl?.initialSeconds > 0 &&
        room.timeControl?.incrementSeconds > 0
      ) {
        room.clocks[senderColor] += room.timeControl.incrementSeconds;
      }
      room.lastTickAt = Date.now();
      room.drawOfferedBy = null;

      const effectiveGameOver = applied.gameOver;

      if (effectiveGameOver) {
        broadcastRoomState(room, 'move_made', { lastMove: moveResult });
        finalizeGame(room, effectiveGameOver.result, effectiveGameOver.reason);
      } else {
        broadcastRoomState(room, 'move_made', { lastMove: moveResult });
      }
      return;
    }

    if (type === 'resign') {
      if (room.status !== 'playing') return;
      const plies = room.totalPlies ?? room.chess.history().length;
      if (plies < 2) {
        finalizeGame(room, '*', 'Game aborted before move 2', true);
      } else {
        finalizeGame(
          room,
          senderColor === 'w' ? '0-1' : '1-0',
          `${senderColor === 'w' ? 'White' : 'Black'} resigned`
        );
      }
      return;
    }

    if (type === 'offer_draw') {
      if (room.status !== 'playing') return;
      room.drawOfferedBy = senderColor;
      broadcastRoomState(room, 'draw_offered');
      return;
    }

    if (type === 'respond_draw') {
      if (room.status !== 'playing' || !room.drawOfferedBy || room.drawOfferedBy === senderColor) {
        return;
      }
      if (msg.accept) {
        room.drawOfferedBy = null;
        finalizeGame(room, '1/2-1/2', 'Draw by mutual agreement');
      } else {
        room.drawOfferedBy = null;
        broadcastRoomState(room, 'draw_declined');
      }
      return;
    }

    if (type === 'rematch_request') {
      if (room.status !== 'ended') return;
      room.rematchVotes.add(senderColor);
      if (room.rematchVotes.size >= 2 && room.players.w?.ws && room.players.b?.ws) {
        const prevW = room.players.w;
        room.players.w = room.players.b;
        room.players.b = prevW;
        startRoomGame(room);
      } else {
        const opp = senderColor === 'w' ? room.players.b?.ws : room.players.w?.ws;
        if (opp) sendJson(opp, { type: 'rematch_offered', by: senderColor });
      }
      return;
    }

    if (type === 'chat_message') {
      const sender = room.players[senderColor];
      const isStaff = isStaffRole(sender?.role);
      if (!isStaff && sender?.muted) {
        sendJson(ws, { type: 'error', message: 'You are muted and cannot send chat messages.' });
        return;
      }
      const now = Date.now();
      if (!isStaff && now - ws.lastChatAt < 750) {
        sendJson(ws, { type: 'error', message: 'Chat rate limit: slow down slightly.' });
        return;
      }
      ws.lastChatAt = now;
      const text = isStaff ? String(msg.text || '').trim().slice(0, 240) : sanitizeChatText(msg.text);
      if (!text) return;
      const payload = {
        type: 'chat_message',
        senderColor,
        senderName: sender?.name || senderColor.toUpperCase(),
        senderRole: sender?.role || null,
        senderTitle: sender?.title || null,
        text,
        ts: now,
      };
      if (room.players.w?.ws) sendJson(room.players.w.ws, payload);
      if (room.players.b?.ws) sendJson(room.players.b.ws, payload);
      if (room.spectators) {
        for (const specWs of room.spectators) {
          if (specWs && specWs.readyState === 1) sendJson(specWs, payload);
        }
      }
    }
    } catch (err) {
      console.error('WS message handler error:', err);
      sendJson(ws, { type: 'error', message: 'Action failed safely — room preserved.' });
    }
  });

  ws.on('close', () => {
    if (ws.trackedUserId && activeUserSockets.get(ws.trackedUserId) === ws) {
      activeUserSockets.delete(ws.trackedUserId);
    }
    cleanupClientRooms(ws);
  });
});

// Check active rooms once per second for clock timeout and opening abort
const clockTimer = setInterval(() => {
  for (const room of rooms.values()) {
    if (room.status === 'playing') {
      updateActiveClock(room);
    }
  }
}, 1000);

// Keep WebSockets alive through cloud proxies (Render, Railway, Cloudflare) while searching/waiting
const heartbeatTimer = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    try {
      client.ping();
    } catch {
      // ignore ping errors on closing socket
    }
  }
}, 25_000);

server.on('close', () => {
  clearInterval(clockTimer);
  clearInterval(heartbeatTimer);
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use — 3D Chess is likely already running at http://localhost:${PORT}`);
    process.exit(0);
  }
  console.error('Server error:', err);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`3D Chess server listening on http://localhost:${PORT}`);
});
