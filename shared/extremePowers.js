import { createSafeChess, EXOTIC_PIECES, EXOTIC_SYMBOLS } from './fairyPieces.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PIECE_VALUE_PRIORITY = {
  m: 13,
  c: 11,
  a: 10,
  q: 9,
  g: 8,
  h: 7,
  d: 6,
  u: 5.5,
  r: 5,
  b: 3.5,
  n: 3,
  p: 1,
};

function isSquareEmpty(chess, exoticPieces, sq) {
  return !chess.get(sq) && !exoticPieces[sq];
}

function getTargetColorFromFen(fen, targetColor) {
  if (targetColor === 'w' || targetColor === 'b') return targetColor;
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

function findKingSquare(chess, color) {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type === 'k' && p.color === color) {
        return `${FILES[f]}${8 - r}`;
      }
    }
  }
  return null;
}

function safePut(chess, piece, sq) {
  try {
    return chess.put(piece, sq);
  } catch {
    return false;
  }
}

function safeRemove(chess, sq) {
  try {
    return chess.remove(sq);
  } catch {
    return null;
  }
}

function collectEnemyNonKingTargets(chess, nextExotic, enemyColor) {
  const targets = [];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${8 - r}`;
      const ex = nextExotic[sq];
      if (ex && ex.color === enemyColor) {
        targets.push({ sq, type: ex.type, isExotic: true, score: PIECE_VALUE_PRIORITY[ex.type] || 5 });
        continue;
      }
      const p = board[r][f];
      if (p && p.color === enemyColor && p.type !== 'k') {
        targets.push({ sq, type: p.type, isExotic: false, score: PIECE_VALUE_PRIORITY[p.type] || 1 });
      }
    }
  }
  targets.sort((a, b) => b.score - a.score);
  return targets;
}

export function applyExtremeBoardPower(fen, exoticPieces = {}, options = {}) {
  const { power, targetColor, actorLabel = 'Owner' } = options;
  const chess = createSafeChess(fen);
  const nextExotic = { ...(exoticPieces || {}) };
  const color = getTargetColorFromFen(fen, targetColor);
  const sideLabel = color === 'w' ? 'White' : 'Black';

  if (power === 'flip_turn' || power === 'claim_turn') {
    const parts = chess.fen().split(' ');
    const nextTurn =
      power === 'claim_turn' ? color : parts[1] === 'w' ? 'b' : 'w';
    parts[1] = nextTurn;
    parts[3] = '-';
    const nextChess = createSafeChess(parts.join(' '));
    return {
      fen: nextChess.fen(),
      exoticPieces: nextExotic,
      notice:
        power === 'claim_turn'
          ? `${actorLabel} claimed the move (${nextTurn === 'w' ? 'White' : 'Black'}'s turn)!`
          : `${actorLabel} forced turn to ${nextTurn === 'w' ? 'White' : 'Black'}!`,
    };
  }

  if (power === 'promote_pawns') {
    let count = 0;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.type === 'p' && p.color === color) {
          const sq = `${FILES[f]}${8 - r}`;
          safeRemove(chess, sq);
          safePut(chess, { type: 'q', color }, sq);
          count++;
        }
      }
    }
    if (count === 0) {
      return { error: `No ${sideLabel} pawns remaining to promote.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} promoted ${count} ${sideLabel} Pawn(s) to Queens!`,
    };
  }

  if (power === 'royal_escort') {
    const kingSq = findKingSquare(chess, color);
    const candidates = [];
    if (kingSq) {
      const kf = FILES.indexOf(kingSq[0]);
      const kr = Number(kingSq[1]);
      const rankOffsets = color === 'w' ? [1, 0, -1] : [-1, 0, 1];
      for (const dr of rankOffsets) {
        for (const df of [-1, 0, 1]) {
          if (dr === 0 && df === 0) continue;
          const nf = kf + df;
          const nr = kr + dr;
          if (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
            candidates.push(`${FILES[nf]}${nr}`);
          }
        }
      }
    }
    candidates.push(
      ...(color === 'w' ? ['d2', 'e2', 'c2', 'f2', 'd3', 'e3'] : ['d7', 'e7', 'c7', 'f7', 'd6', 'e6'])
    );

    const escortTypes = ['g', 'c'];
    let placed = 0;
    for (const sq of candidates) {
      if (placed >= escortTypes.length) break;
      if (isSquareEmpty(chess, nextExotic, sq)) {
        nextExotic[sq] = { type: escortTypes[placed], color };
        placed++;
      }
    }
    if (placed === 0) {
      return { error: `No empty squares near ${sideLabel}'s King for Royal Escort.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} summoned ${sideLabel}'s Royal Escort (${placed} hybrid guardians)!`,
    };
  }

  if (power === 'amazon_swarm') {
    let converted = 0;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (p && p.type === 'p' && p.color === color) {
          const sq = `${FILES[f]}${8 - r}`;
          safeRemove(chess, sq);
          nextExotic[sq] = { type: 'm', color };
          converted++;
        }
      }
    }
    if (converted === 0) {
      const fallbackSquares =
        color === 'w' ? ['d3', 'e3', 'c3', 'f3', 'd4', 'e4'] : ['d6', 'e6', 'c6', 'f6', 'd5', 'e5'];
      for (const sq of fallbackSquares) {
        if (converted >= 3) break;
        if (isSquareEmpty(chess, nextExotic, sq)) {
          nextExotic[sq] = { type: 'm', color };
          converted++;
        }
      }
    }
    if (converted === 0) {
      return { error: 'No eligible squares to summon Amazons.' };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} unleashed Amazon Swarm (${converted} ${sideLabel} Amazons)!`,
    };
  }

  if (power === 'nightrider_cavalry') {
    const squares =
      color === 'w'
        ? ['b3', 'c3', 'f3', 'g3', 'a3', 'h3']
        : ['b6', 'c6', 'f6', 'g6', 'a6', 'h6'];
    let spawned = 0;
    for (const sq of squares) {
      if (spawned >= 4) break;
      if (isSquareEmpty(chess, nextExotic, sq)) {
        nextExotic[sq] = { type: 'h', color };
        spawned++;
      }
    }
    if (spawned === 0) {
      return { error: `No empty 3rd-rank squares for ${sideLabel} Nightrider Cavalry.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} deployed Nightrider Cavalry (${spawned} Super-Knights)!`,
    };
  }

  if (power === 'dragon_squadron') {
    const plan =
      color === 'w'
        ? [
            ['d4', 'd'],
            ['e4', 'a'],
            ['b4', 'd'],
            ['g4', 'a'],
            ['c4', 'd'],
            ['f4', 'a'],
          ]
        : [
            ['d5', 'd'],
            ['e5', 'a'],
            ['b5', 'd'],
            ['g5', 'a'],
            ['c5', 'd'],
            ['f5', 'a'],
          ];
    let spawned = 0;
    for (const [sq, pieceType] of plan) {
      if (spawned >= 4) break;
      if (isSquareEmpty(chess, nextExotic, sq)) {
        nextExotic[sq] = { type: pieceType, color };
        spawned++;
      }
    }
    if (spawned === 0) {
      return { error: `No empty central squares for ${sideLabel} Dragon Squadron.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} summoned Dragon Squadron (${spawned} Dragons & Archbishops)!`,
    };
  }

  if (power === 'steal_piece') {
    const enemy = color === 'w' ? 'b' : 'w';
    const targets = collectEnemyNonKingTargets(chess, nextExotic, enemy);
    if (targets.length === 0) {
      return { error: 'Opponent has no stealable pieces left.' };
    }
    const chosen = targets[0];
    if (chosen.isExotic) {
      nextExotic[chosen.sq] = { type: chosen.type, color };
    } else {
      safeRemove(chess, chosen.sq);
      safePut(chess, { type: chosen.type, color }, chosen.sq);
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} stole enemy piece on ${chosen.sq} for ${sideLabel}!`,
    };
  }

  if (power === 'meteor_strike') {
    const enemy = color === 'w' ? 'b' : 'w';
    const targets = collectEnemyNonKingTargets(chess, nextExotic, enemy).slice(0, 3);
    if (targets.length === 0) {
      return { error: 'No enemy pieces left for Meteor Strike.' };
    }
    for (const t of targets) {
      if (t.isExotic) delete nextExotic[t.sq];
      else safeRemove(chess, t.sq);
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} called Meteor Strike, blasting ${targets.length} enemy piece(s)!`,
    };
  }

  if (power === 'clear_enemy') {
    const enemy = color === 'w' ? 'b' : 'w';
    const targets = collectEnemyNonKingTargets(chess, nextExotic, enemy);
    if (targets.length === 0) {
      return { error: 'Enemy has no non-King pieces left to clear.' };
    }
    for (const t of targets) {
      if (t.isExotic) delete nextExotic[t.sq];
      else safeRemove(chess, t.sq);
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} obliterated ${targets.length} ${enemy === 'w' ? 'White' : 'Black'} pieces!`,
    };
  }

  if (power === 'resurrect_army') {
    const backRank = color === 'w' ? 1 : 8;
    const frontRank = color === 'w' ? 2 : 7;
    let spawned = 0;
    for (let f = 0; f < 8; f++) {
      const backSq = `${FILES[f]}${backRank}`;
      if (isSquareEmpty(chess, nextExotic, backSq)) {
        nextExotic[backSq] = { type: 'm', color };
        spawned++;
      }
      const frontSq = `${FILES[f]}${frontRank}`;
      if (isSquareEmpty(chess, nextExotic, frontSq)) {
        nextExotic[frontSq] = { type: 'g', color };
        spawned++;
      }
    }
    if (spawned === 0) {
      return { error: `${sideLabel}'s home ranks are already completely full.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} resurrected ${spawned} ${sideLabel} Amazons & Royal Guards!`,
    };
  }

  if (power === 'god_ascension') {
    const board = chess.board();
    let count = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${8 - r}`;
        const ex = nextExotic[sq];
        if (ex && ex.color === color && ex.type !== 'm') {
          nextExotic[sq] = { type: 'm', color };
          count++;
        }
        const p = board[r][f];
        if (p && p.color === color && p.type !== 'k') {
          safeRemove(chess, sq);
          nextExotic[sq] = { type: 'm', color };
          count++;
        }
      }
    }
    if (count === 0) {
      return { error: `All ${sideLabel} pieces have already ascended.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} invoked Divine Ascension — all ${count} ${sideLabel} pieces became Amazons!`,
    };
  }

  if (power === 'god_snap') {
    const enemy = color === 'w' ? 'b' : 'w';
    const targets = collectEnemyNonKingTargets(chess, nextExotic, enemy);
    if (targets.length === 0) {
      return { error: 'No enemy pieces left to snap.' };
    }
    const snapCount = Math.max(1, Math.ceil(targets.length / 2));
    for (let i = 0; i < snapCount; i++) {
      const t = targets[i];
      if (t.isExotic) delete nextExotic[t.sq];
      else safeRemove(chess, t.sq);
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} snapped! ${snapCount} ${enemy === 'w' ? 'White' : 'Black'} piece(s) turned to dust!`,
    };
  }

  if (power === 'god_fortress') {
    const homeRank = color === 'w' ? 1 : 8;
    const shieldRank = color === 'w' ? 2 : 7;
    let built = 0;
    for (let f = 0; f < 8; f++) {
      const sq1 = `${FILES[f]}${homeRank}`;
      if (isSquareEmpty(chess, nextExotic, sq1)) {
        safePut(chess, { type: 'r', color }, sq1);
        built++;
      }
      const sq2 = `${FILES[f]}${shieldRank}`;
      if (isSquareEmpty(chess, nextExotic, sq2)) {
        nextExotic[sq2] = { type: 'g', color };
        built++;
      }
    }
    if (built === 0) {
      return { error: `${sideLabel}'s back ranks have no empty squares for Fortress.` };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} raised the Immortal Fortress (${built} Rooks & Royal Guards)!`,
    };
  }

  if (power === 'god_swap_armies') {
    const board = chess.board();
    let swapped = 0;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${8 - r}`;
        const ex = nextExotic[sq];
        if (ex) {
          nextExotic[sq] = { type: ex.type, color: ex.color === 'w' ? 'b' : 'w' };
          swapped++;
        }
        const p = board[r][f];
        if (p && p.type !== 'k') {
          safeRemove(chess, sq);
          safePut(chess, { type: p.type, color: p.color === 'w' ? 'b' : 'w' }, sq);
          swapped++;
        }
      }
    }
    if (swapped === 0) {
      return { error: 'No non-King pieces on board to swap.' };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} triggered Reality Flip — every army swapped allegiance!`,
    };
  }

  if (power === 'god_judgment') {
    const enemy = color === 'w' ? 'b' : 'w';
    const enemyKingSq = findKingSquare(chess, enemy);
    const targets = [];
    if (enemyKingSq) {
      const kf = FILES.indexOf(enemyKingSq[0]);
      const kr = Number(enemyKingSq[1]);
      for (let dr = -1; dr <= 1; dr++) {
        for (let df = -1; df <= 1; df++) {
          if (dr === 0 && df === 0) continue;
          const nf = kf + df;
          const nr = kr + dr;
          if (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
            targets.push(`${FILES[nf]}${nr}`);
          }
        }
      }
    }
    let spawned = 0;
    for (const sq of targets) {
      if (spawned >= 2) break;
      const existingStd = chess.get(sq);
      const existingEx = nextExotic[sq];
      if (!existingStd && !existingEx) {
        nextExotic[sq] = { type: 'm', color };
        spawned++;
      } else if (existingStd && existingStd.type !== 'k' && existingStd.color === enemy) {
        safeRemove(chess, sq);
        nextExotic[sq] = { type: 'm', color };
        spawned++;
      }
    }
    if (spawned === 0) {
      return { error: 'No space around enemy King for Divine Judgment.' };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} delivered Divine Judgment — ${spawned} Amazon(s) dropped beside the enemy King!`,
    };
  }

  return { error: `Unknown power "${power}".` };
}

export function applySingleBoardPieceEdit(
  fen,
  exoticPieces = {},
  { action, square, pieceType, color = 'w', actorLabel = 'Staff', allowExotic = true }
) {
  if (!/^[a-h][1-8]$/.test(square)) {
    return { error: 'Invalid square coordinate (use a1–h8).' };
  }
  const chess = createSafeChess(fen);
  const nextExotic = { ...(exoticPieces || {}) };
  const existingStd = chess.get(square);
  const existingExotic = nextExotic[square] || null;

  if (action === 'remove') {
    if (!existingStd && !existingExotic) {
      return { error: `No piece on ${square}.` };
    }
    if (existingStd?.type === 'k') {
      return { error: 'Kings cannot be removed.' };
    }
    if (existingExotic) delete nextExotic[square];
    if (existingStd) safeRemove(chess, square);
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} removed piece from ${square}`,
    };
  }

  const normalizedType = String(pieceType || 'q').toLowerCase();
  const normalizedColor = color === 'b' ? 'b' : 'w';
  if (existingStd?.type === 'k') {
    return { error: 'Cannot overwrite a King.' };
  }

  if (EXOTIC_SYMBOLS.has(normalizedType)) {
    if (!allowExotic) {
      return { error: 'Exotic hybrid pieces require Super Admin Tier 2+ or Owner.' };
    }
    if (existingStd) safeRemove(chess, square);
    nextExotic[square] = { type: normalizedType, color: normalizedColor };
    const info = EXOTIC_PIECES[normalizedType];
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} spawned ${normalizedColor === 'w' ? 'White' : 'Black'} ${info.name} (${info.combo}) on ${square}`,
    };
  }

  if (['q', 'r', 'b', 'n', 'p'].includes(normalizedType)) {
    delete nextExotic[square];
    safePut(chess, { type: normalizedType, color: normalizedColor }, square);
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} placed ${normalizedColor === 'w' ? 'White' : 'Black'} ${normalizedType.toUpperCase()} on ${square}`,
    };
  }

  return { error: 'Unsupported piece type.' };
}
