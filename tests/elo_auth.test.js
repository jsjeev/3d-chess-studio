import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.resolve(__dirname, '../server/index.js');
const TEST_PORT = 3201;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const WS_URL = `ws://127.0.0.1:${TEST_PORT}/ws`;

function waitForServer(child) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server start timeout')), 5000);
    child.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on('data', (chunk) => console.error(chunk.toString()));
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}`));
    });
  });
}

function connectWs(token) {
  return new Promise((resolve, reject) => {
    const url = token ? `${WS_URL}?token=${encodeURIComponent(token)}` : WS_URL;
    const ws = new WebSocket(url);
    const queue = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (waiters.length > 0) waiters.shift()(msg);
      else queue.push(msg);
    });

    const nextMsg = (timeoutMs = 3000) =>
      new Promise((res, rej) => {
        if (queue.length > 0) return res(queue.shift());
        const t = setTimeout(() => rej(new Error('WS message timeout')), timeoutMs);
        waiters.push((msg) => {
          clearTimeout(t);
          res(msg);
        });
      });

    ws.on('open', () => resolve({ ws, nextMsg }));
    ws.on('error', reject);
  });
}

test('Auth, Owner 9999 Elo, Fair Play exemptions, Admin promotion, and Live Match Powers', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-test-'));
  const tmpDb = path.join(tmpDir, 'db.json');
  const tmpRoles = path.join(tmpDir, 'roles.config.json');
  fs.writeFileSync(
    tmpRoles,
    JSON.stringify({ ownerEmails: ['js.jeev2k@gmail.com'], adminEmails: [] })
  );

  const child = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      AUTH_SECRET: 'test-constant-deploy-secret',
      CHESS_DB_PATH: tmpDb,
      CHESS_ROLES_PATH: tmpRoles,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(() => {
    child.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await waitForServer(child);

  // 1. Register Owner + regular Player
  const ownerReg = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'js.jeev2k@gmail.com',
      username: 'SupremeOwner',
      password: 'password123',
    }),
  });
  assert.equal(ownerReg.status, 201);
  const ownerData = await ownerReg.json();
  assert.equal(ownerData.user.role, 'god');
  assert.equal(ownerData.user.title, 'God');
  assert.equal(ownerData.user.elo, 9999);
  assert.equal(ownerData.user.fairPlayAccepted, true);

  const playerReg = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'challenger@example.com',
      username: 'Challenger1',
      password: 'password123',
    }),
  });
  assert.equal(playerReg.status, 201);
  const playerData = await playerReg.json();
  assert.equal(playerData.user.role, 'player');
  assert.equal(playerData.user.elo, 1200);
  assert.equal(playerData.user.fairPlayAccepted, false);

  // 2. Fair play gate blocks regular player before acceptance, but NOT Owner
  const wsPlayer = await connectWs(playerData.token);
  wsPlayer.ws.send(JSON.stringify({ type: 'create_room', rated: true, colorPref: 'w' }));
  const gateErr = await wsPlayer.nextMsg();
  assert.equal(gateErr.type, 'error');
  assert.match(gateErr.message, /Fair Play/i);

  // Regular player accepts Fair Play
  const fpRes = await fetch(`${BASE_URL}/api/auth/accept-fair-play`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${playerData.token}` },
  });
  assert.equal(fpRes.status, 200);

  // 3. Owner creates a Rated room & Player joins; Owner stays 9999 Elo even after a rated loss
  const wsOwner = await connectWs(ownerData.token);
  wsOwner.ws.send(
    JSON.stringify({
      type: 'create_room',
      rated: true,
      colorPref: 'w',
      timeControl: { id: 'blitz-5', label: '5 + 0 Blitz', initialSeconds: 300, incrementSeconds: 0 },
    })
  );
  const created = await wsOwner.nextMsg();
  assert.equal(created.type, 'room_created');
  assert.equal(created.rated, true);

  wsPlayer.ws.send(JSON.stringify({ type: 'join_room', roomCode: created.roomCode }));
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  // Owner adds a White Amazon (Queen + Knight, 'm') on d5 mid-game and moves it via Knight-leap to f6!
  wsOwner.ws.send(
    JSON.stringify({
      type: 'owner_edit_board',
      roomCode: created.roomCode,
      action: 'add',
      square: 'd5',
      pieceType: 'm',
      color: 'w',
    })
  );
  const edit1Owner = await wsOwner.nextMsg();
  const edit1Player = await wsPlayer.nextMsg();
  assert.equal(edit1Owner.type, 'board_edited');
  assert.equal(edit1Player.type, 'board_edited');
  assert.equal(edit1Owner.exoticPieces.d5.type, 'm');
  assert.equal(edit1Owner.exoticPieces.d5.color, 'w');

  // Move White Amazon from d5 to f6 (knight jump capture) — delivers check to Black King on e8!
  wsOwner.ws.send(
    JSON.stringify({
      type: 'make_move',
      roomCode: created.roomCode,
      from: 'd5',
      to: 'f6',
    })
  );
  const moveExOwner = await wsOwner.nextMsg();
  const moveExPlayer = await wsPlayer.nextMsg();
  assert.equal(moveExOwner.type, 'move_made');
  assert.equal(moveExPlayer.type, 'move_made');
  assert.equal(moveExOwner.exoticPieces.f6.type, 'm');
  assert.equal(moveExOwner.exoticPieces.d5, undefined);

  // Regular player tries owner_edit_board and is rejected
  wsPlayer.ws.send(
    JSON.stringify({
      type: 'owner_edit_board',
      roomCode: created.roomCode,
      action: 'remove',
      square: 'd5',
    })
  );
  const nonOwnerErr = await wsPlayer.nextMsg();
  assert.equal(nonOwnerErr.type, 'error');
  assert.match(nonOwnerErr.message, /Super Admin Tier 1\+ or Owner/i);

  // Owner instantly ends match in 1 click (0-1 for test) and keeps 9999 Elo
  wsOwner.ws.send(
    JSON.stringify({
      type: 'owner_end_match',
      roomCode: created.roomCode,
      result: '0-1',
      applyElo: true,
    })
  );
  const overOwner = await wsOwner.nextMsg();
  const overPlayer = await wsPlayer.nextMsg();
  assert.equal(overOwner.type, 'game_over');
  assert.equal(overOwner.reason, 'Match ended instantly by God');
  assert.equal(overOwner.eloUpdates.w.after, 9999);
  assert.equal(overOwner.eloUpdates.w.delta, 0);
  assert.ok(overPlayer.eloUpdates.b.after >= 1200);
  assert.equal(overPlayer.earnedSlayerTitle?.title, 'Godslayer');
  assert.equal(overPlayer.earnedSlayerTitle?.newlyEarned, true);

  // Challenger1 can choose whether to equip/hide earned cool titles (locked Kingslayer denied)
  const lockedTitleRes = await fetch(`${BASE_URL}/api/auth/equipped-title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ title: 'Kingslayer' }),
  });
  assert.equal(lockedTitleRes.status, 400);

  const hideTitleRes = await fetch(`${BASE_URL}/api/auth/equipped-title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ title: null }),
  });
  assert.equal(hideTitleRes.status, 200);
  const hiddenTitleJson = await hideTitleRes.json();
  assert.equal(hiddenTitleJson.user.activeEarnedTitle, null);

  const equipGodslayerRes = await fetch(`${BASE_URL}/api/auth/equipped-title`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ title: 'Godslayer' }),
  });
  assert.equal(equipGodslayerRes.status, 200);
  const equippedJson = await equipGodslayerRes.json();
  assert.equal(equippedJson.user.activeEarnedTitle, 'Godslayer');
  assert.ok(equippedJson.user.earnedTitles.includes('Godslayer'));

  // 4. Owner promotes Challenger1 to Admin, Admin is blocked from Owner-only powers
  const promRes = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerData.token}`,
    },
    body: JSON.stringify({ makeAdmin: true }),
  });
  assert.equal(promRes.status, 200);
  const promJson = await promRes.json();
  assert.equal(promJson.user.role, 'admin');
  assert.equal(promJson.user.title, 'Admin');

  // Admin cannot promote another player or instant-end a room
  const adminPromoteErr = await fetch(`${BASE_URL}/api/staff/users/${ownerData.user.id}/admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${playerData.token}`,
    },
    body: JSON.stringify({ makeAdmin: false }),
  });
  assert.equal(adminPromoteErr.status, 403);

  // 5. Admin kicks cannot kick Owner, but Owner can kick Admin and add a player
  const kickOwnerRes = await fetch(`${BASE_URL}/api/staff/rooms/${created.roomCode}/kick`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${playerData.token}`,
    },
    body: JSON.stringify({ seat: 'w' }),
  });
  assert.equal(kickOwnerRes.status, 400);

  wsOwner.ws.send(
    JSON.stringify({
      type: 'staff_kick_player',
      roomCode: created.roomCode,
      seat: 'b',
    })
  );
  const kickedMsg = await wsPlayer.nextMsg();
  assert.equal(kickedMsg.type, 'kicked');
  const kickedOwnerNotice = await wsOwner.nextMsg();
  assert.equal(kickedOwnerNotice.type, 'opponent_status');

  // 6. Super Admin Tier 1 -> Tier 2 -> Tier 3 + Extreme Owner Powers
  const saT1Res = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'super_admin_1' }),
  });
  assert.equal(saT1Res.status, 200);
  const saT1Json = await saT1Res.json();
  assert.equal(saT1Json.user.role, 'super_admin_1');
  assert.equal(saT1Json.user.title, 'Super Admin T1');

  // Start a fresh live room between Owner and Challenger1
  wsOwner.ws.send(JSON.stringify({ type: 'create_room', rated: false }));
  const r2Created = await wsOwner.nextMsg();
  wsPlayer.ws.send(JSON.stringify({ type: 'join_room', roomCode: r2Created.roomCode }));
  await wsOwner.nextMsg(); // game_start
  await wsPlayer.nextMsg();

  // Super Admin T1 can spawn a standard Knight, blocked from Amazon & Clear Enemy
  const t1Std = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/edit-board`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ action: 'add', square: 'e4', pieceType: 'n', color: 'b' }),
  });
  assert.equal(t1Std.status, 200);
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  const t1ExoticDenied = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/edit-board`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ action: 'add', square: 'd4', pieceType: 'm', color: 'b' }),
  });
  assert.equal(t1ExoticDenied.status, 403);

  // Promote to Super Admin T2: unlocks exotic pieces + flip_turn, blocked from Owner clear_enemy
  const saT2Res = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'super_admin_2' }),
  });
  assert.equal(saT2Res.status, 200);
  const t2Exotic = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/edit-board`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ action: 'add', square: 'd4', pieceType: 'm', color: 'b' }),
  });
  assert.equal(t2Exotic.status, 200);
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  const t2Flip = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ power: 'flip_turn', targetColor: 'b' }),
  });
  assert.equal(t2Flip.status, 200);
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  // Promote to Super Admin T3: unlocks promote_pawns & royal_escort, blocked from Owner amazon_swarm
  const saT3Res = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'super_admin_3' }),
  });
  assert.equal(saT3Res.status, 200);
  const t3Escort = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ power: 'royal_escort', targetColor: 'b' }),
  });
  assert.equal(t3Escort.status, 200);
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  const t3SwarmDenied = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ power: 'amazon_swarm', targetColor: 'b' }),
  });
  assert.equal(t3SwarmDenied.status, 403);

  // Owner Extreme Powers: Amazon Swarm & Clear Enemy
  const ownerSwarm = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ power: 'amazon_swarm', targetColor: 'w' }),
  });
  assert.equal(ownerSwarm.status, 200);
  const swarmJson = await ownerSwarm.json();
  assert.equal(swarmJson.exoticPieces.a2.type, 'm');
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  const ownerClear = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ power: 'clear_enemy', targetColor: 'w' }),
  });
  assert.equal(ownerClear.status, 200);
  await wsOwner.nextMsg();
  await wsPlayer.nextMsg();

  // Co-Owner role + new extreme powers + safe Force Turn / Steal Turn + room_missing check
  const coRes = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'co_owner' }),
  });
  assert.equal(coRes.status, 200);
  const coJson = await coRes.json();
  assert.equal(coJson.user.role, 'co_owner');
  assert.equal(coJson.user.title, 'Co-Owner');

  // Co-Owner uses dragon_squadron, nightrider_cavalry (as Black), steal_piece (steals White's Amazon), meteor_strike, flip_turn, claim_turn
  for (const p of ['dragon_squadron', 'nightrider_cavalry', 'steal_piece', 'meteor_strike', 'flip_turn', 'claim_turn']) {
    const pRes = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
      body: JSON.stringify({ power: p, targetColor: 'b' }),
    });
    assert.equal(pRes.status, 200);
    await wsOwner.nextMsg();
    await wsPlayer.nextMsg();
  }

  // Regular/Co-Owner cannot assign Owner or use God-exclusive powers
  const badOwnerAssign = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ role: 'owner' }),
  });
  assert.equal(badOwnerAssign.status, 403);

  // God (js.jeev2k@gmail.com) CAN trigger all exclusive God powers AND promote someone to Owner!
  for (const gp of ['god_fortress', 'god_judgment', 'god_swap_armies', 'god_snap', 'god_ascension', 'smite_clock']) {
    const gRes = await fetch(`${BASE_URL}/api/staff/rooms/${r2Created.roomCode}/power`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
      body: JSON.stringify({ power: gp, targetColor: 'w' }),
    });
    assert.equal(gRes.status, 200);
    await wsOwner.nextMsg();
    await wsPlayer.nextMsg();
  }

  // Test Coin Shop & Secret Skin Gating
  const godSecretEquip = await fetch(`${BASE_URL}/api/shop/equip`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ skinId: 'secret-cosmic-godforge', isSecret: true }),
  });
  assert.equal(godSecretEquip.status, 200);
  const godSecretData = await godSecretEquip.json();
  assert.equal(godSecretData.user.equippedSkin, 'secret-cosmic-godforge');

  // Promote Challenger1 -> Owner (the Owner option exclusive to God)
  const makeOwner = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'owner' }),
  });
  assert.equal(makeOwner.status, 200);
  const makeOwnerData = await makeOwner.json();
  assert.equal(makeOwnerData.user.role, 'owner');
  assert.equal(makeOwnerData.user.title, 'Owner');

  // 6b. Secret God Power Seal: Owner cannot access /api/god/power-lock (403)
  const deniedLock = await fetch(`${BASE_URL}/api/god/power-lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ disableAllStaffPowers: true }),
  });
  assert.equal(deniedLock.status, 403);

  // God enables Secret Total Power Seal -> disables all Admin..Owner powers + pushes WS sync
  const godSealOn = await fetch(`${BASE_URL}/api/god/power-lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ disableAllStaffPowers: true, disabledPowerRoles: [] }),
  });
  assert.equal(godSealOn.status, 200);
  const godSealJson = await godSealOn.json();
  assert.equal(godSealJson.powerLock.disableAllStaffPowers, true);

  const ownerSyncOn = await wsOwner.nextMsg();
  const playerSyncOn = await wsPlayer.nextMsg();
  assert.equal(ownerSyncOn.type, 'power_seal_sync');
  assert.equal(ownerSyncOn.powersSuppressed, false);
  assert.equal(playerSyncOn.type, 'power_seal_sync');
  assert.equal(playerSyncOn.powersSuppressed, true);

  // Owner is blocked from staff HTTP mutations & WS live powers while sealed
  const blockedOwnerCoins = await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/coins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${playerData.token}` },
    body: JSON.stringify({ coins: 500 }),
  });
  assert.equal(blockedOwnerCoins.status, 403);

  wsPlayer.ws.send(
    JSON.stringify({
      type: 'staff_extreme_power',
      roomCode: r2Created.roomCode,
      power: 'promote_pawns',
      targetColor: 'b',
    })
  );
  const sealedWsErr = await wsPlayer.nextMsg();
  assert.equal(sealedWsErr.type, 'error');
  assert.match(sealedWsErr.message, /disabled by God/i);

  // God still keeps 100% of his powers while everyone else is sealed (demotes & unseals)
  await fetch(`${BASE_URL}/api/staff/users/${playerData.user.id}/role`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ role: 'co_owner' }),
  });

  const godSealOff = await fetch(`${BASE_URL}/api/god/power-lock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerData.token}` },
    body: JSON.stringify({ disableAllStaffPowers: false, disabledPowerRoles: [] }),
  });
  assert.equal(godSealOff.status, 200);
  const ownerSyncOff = await wsOwner.nextMsg();
  const playerSyncOff = await wsPlayer.nextMsg();
  assert.equal(ownerSyncOff.type, 'power_seal_sync');
  assert.equal(playerSyncOff.type, 'power_seal_sync');
  assert.equal(playerSyncOff.powersSuppressed, false);

  // Non-existent room returns room_missing instead of crashing or locking
  wsOwner.ws.send(JSON.stringify({ type: 'make_move', roomCode: 'DEAD99', from: 'e2', to: 'e4' }));
  const missingRoomMsg = await wsOwner.nextMsg();
  assert.equal(missingRoomMsg.type, 'room_missing');

  wsOwner.ws.close();
  wsPlayer.ws.close();

  // 7. Simulate Render redeploy wiping db.json while AUTH_SECRET stays constant:
  //    Refresh /api/auth/me first so playerData gets latest role-signed token, then wipe db & roles!
  const meRefresh = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${playerData.token}` },
  });
  assert.equal(meRefresh.status, 200);
  const refreshedJson = await meRefresh.json();
  assert.equal(refreshedJson.user.role, 'co_owner');
  assert.ok(refreshedJson.token);

  // Stop server, wipe db.json, restart server with same AUTH_SECRET
  child.kill();
  await new Promise((r) => setTimeout(r, 250));
  fs.rmSync(tmpDb, { force: true });

  const childAfterDeploy = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      AUTH_SECRET: 'test-constant-deploy-secret',
      CHESS_DB_PATH: tmpDb,
      CHESS_ROLES_PATH: tmpRoles,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => childAfterDeploy.kill());
  await waitForServer(childAfterDeploy);

  const restoredOwnerMe = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${ownerData.token}` },
  });
  assert.equal(restoredOwnerMe.status, 200);
  const restoredOwner = await restoredOwnerMe.json();
  assert.equal(restoredOwner.user.email, 'js.jeev2k@gmail.com');
  assert.equal(restoredOwner.user.role, 'god');
  assert.equal(restoredOwner.user.elo, 9999);

  const restoredSaMe = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Authorization: `Bearer ${refreshedJson.token}` },
  });
  assert.equal(restoredSaMe.status, 200);
  const restoredSa = await restoredSaMe.json();
  assert.equal(restoredSa.user.email, 'challenger@example.com');
  assert.equal(restoredSa.user.role, 'co_owner');
  assert.ok(restoredSa.user.earnedTitles.includes('Godslayer'));
  assert.equal(restoredSa.user.activeEarnedTitle, 'Godslayer');
});

test('Render updates without AUTH_SECRET never log users out across container wipes', async (t) => {
  const renderTestPort = 3202;
  const renderBaseUrl = `http://127.0.0.1:${renderTestPort}`;
  const tmpDir1 = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-render-a-'));
  const tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'chess-render-b-'));
  const tmpDb1 = path.join(tmpDir1, 'db.json');
  const tmpRoles = path.join(tmpDir1, 'roles.json');
  fs.writeFileSync(tmpRoles, JSON.stringify({ godEmails: ['js.jeev2k@gmail.com'] }), 'utf8');

  t.after(() => {
    fs.rmSync(tmpDir1, { recursive: true, force: true });
    fs.rmSync(tmpDir2, { recursive: true, force: true });
  });

  const envWithoutAuthSecret = { ...process.env };
  delete envWithoutAuthSecret.AUTH_SECRET;
  delete envWithoutAuthSecret.CHESS_DATA_DIR;
  delete envWithoutAuthSecret.RENDER_DISK_PATH;

  const s1 = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...envWithoutAuthSecret,
      PORT: String(renderTestPort),
      RENDER: 'true',
      RENDER_SERVICE_ID: 'srv-dcb9jdqvcj2c73ci1s9g',
      RENDER_SERVICE_NAME: '3d-chess-studio',
      CHESS_DB_PATH: tmpDb1,
      CHESS_ROLES_PATH: tmpRoles,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForServer(s1);

  const regRes = await fetch(`${renderBaseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'persistent_user@example.com',
      username: 'PersistentOne',
      password: 'password123',
    }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  assert.ok(regJson.token);

  s1.kill();
  await new Promise((r) => setTimeout(r, 250));

  // Start fresh container with brand-new ephemeral db path & zero AUTH_SECRET -> session must survive!
  const s2 = spawn(process.execPath, [SERVER_PATH], {
    env: {
      ...envWithoutAuthSecret,
      PORT: String(renderTestPort),
      RENDER: 'true',
      RENDER_SERVICE_ID: 'srv-dcb9jdqvcj2c73ci1s9g',
      RENDER_SERVICE_NAME: '3d-chess-studio',
      CHESS_DB_PATH: path.join(tmpDir2, 'db.json'),
      CHESS_ROLES_PATH: tmpRoles,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => s2.kill());
  await waitForServer(s2);

  const meAfterUpdate = await fetch(`${renderBaseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${regJson.token}` },
  });
  assert.equal(meAfterUpdate.status, 200);
  const meJson = await meAfterUpdate.json();
  assert.equal(meJson.user.email, 'persistent_user@example.com');
  assert.equal(meJson.user.username, 'PersistentOne');

  // Verify AI Review status, game report & interactive coach endpoints
  const aiStatus = await fetch(`${renderBaseUrl}/api/ai/status`);
  assert.equal(aiStatus.status, 200);
  const aiStatusJson = await aiStatus.json();
  assert.ok(aiStatusJson.provider);

  const aiReviewRes = await fetch(`${renderBaseUrl}/api/ai/review-game`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pgn: '1. e4 e5 2. Nf3 Nc6',
      openingName: 'C44 King\'s Knight Opening',
      summary: { whiteAccuracy: 91.4, blackAccuracy: 78.2, counts: { w: {}, b: { blunder: 1 } } },
      keyMoments: [{ moveNumber: 4, color: 'b', san: 'f6', cpLoss: 240, bestMoveSan: 'Nf6' }],
    }),
  });
  assert.equal(aiReviewRes.status, 200);
  const aiReviewJson = await aiReviewRes.json();
  assert.ok(aiReviewJson.headline && aiReviewJson.narrative);
  assert.ok(Array.isArray(aiReviewJson.takeaways) && aiReviewJson.takeaways.length > 0);

  const aiChatRes = await fetch(`${renderBaseUrl}/api/ai/coach-chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: 'What is White\'s best plan?',
      fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      topLines: [{ multipv: 1, depth: 12, scoreCp: 32, bestMoveUci: 'f1b5', bestMoveSan: 'Bb5', pvSan: ['Bb5', 'a6', 'Ba4'] }],
    }),
  });
  assert.equal(aiChatRes.status, 200);
  const aiChatJson = await aiChatRes.json();
  assert.match(aiChatJson.answer, /Bb5/);
});
