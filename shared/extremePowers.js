import { Chess } from 'chess.js';
import { EXOTIC_PIECES, EXOTIC_SYMBOLS } from './fairyPieces.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function isSquareEmpty(chess, exoticPieces, sq) {
  return !chess.get(sq) && !exoticPieces[sq];
}

function getTargetColorFromFen(fen, targetColor) {
  if (targetColor === 'w' || targetColor === 'b') return targetColor;
  return (fen.split(' ')[1] === 'b' ? 'b' : 'w');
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

export function applyExtremeBoardPower(fen, exoticPieces = {}, options = {}) {
  const { power, targetColor, actorLabel = 'Owner' } = options;
  const chess = new Chess(fen);
  const nextExotic = { ...(exoticPieces || {}) };
  const color = getTargetColorFromFen(fen, targetColor);
  const sideLabel = color === 'w' ? 'White' : 'Black';

  if (power === 'flip_turn') {
    const parts = chess.fen().split(' ');
    const nextTurn = parts[1] === 'w' ? 'b' : 'w';
    parts[1] = nextTurn;
    parts[3] = '-';
    const nextChess = new Chess(parts.join(' '));
    return {
      fen: nextChess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} forced turn to ${nextTurn === 'w' ? 'White' : 'Black'}!`,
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
          chess.remove(sq);
          chess.put({ type: 'q', color }, sq);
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
    candidates.push(...(color === 'w' ? ['d2', 'e2', 'c2', 'f2', 'd3', 'e3'] : ['d7', 'e7', 'c7', 'f7', 'd6', 'e6']));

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
          chess.remove(sq);
          nextExotic[sq] = { type: 'm', color };
          converted++;
        }
      }
    }
    if (converted === 0) {
      const fallbackSquares = color === 'w' ? ['d3', 'e3', 'c3', 'f3', 'd4', 'e4'] : ['d6', 'e6', 'c6', 'f6', 'd5', 'e5'];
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

  if (power === 'clear_enemy') {
    const enemy = color === 'w' ? 'b' : 'w';
    let removed = 0;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        const sq = `${FILES[f]}${8 - r}`;
        if (p && p.color === enemy && p.type !== 'k') {
          chess.remove(sq);
          removed++;
        }
        if (nextExotic[sq] && nextExotic[sq].color === enemy) {
          delete nextExotic[sq];
          removed++;
        }
      }
    }
    if (removed === 0) {
      return { error: 'Enemy has no non-King pieces left to clear.' };
    }
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} obliterated ${removed} ${enemy === 'w' ? 'White' : 'Black'} pieces!`,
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
  const chess = new Chess(fen);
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
    if (existingStd) chess.remove(square);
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
    if (existingStd) chess.remove(square);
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
    chess.put({ type: normalizedType, color: normalizedColor }, square);
    return {
      fen: chess.fen(),
      exoticPieces: nextExotic,
      notice: `${actorLabel} placed ${normalizedColor === 'w' ? 'White' : 'Black'} ${normalizedType.toUpperCase()} on ${square}`,
    };
  }

  return { error: 'Unsupported piece type.' };
}
