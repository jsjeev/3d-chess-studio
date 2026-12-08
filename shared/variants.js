import {
  applyHybridMove,
  createSafeChess,
  getHybridLegalMoves,
  rcToSquare,
  squareToRC,
} from './fairyPieces.js';

export function generateChess960Fen() {
  const rank = new Array(8).fill(null);
  const lightSquares = [1, 3, 5, 7];
  const darkSquares = [0, 2, 4, 6];

  rank[lightSquares[Math.floor(Math.random() * 4)]] = 'B';
  rank[darkSquares[Math.floor(Math.random() * 4)]] = 'B';

  const empty1 = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty1.push(i);
  const qIdx = empty1[Math.floor(Math.random() * empty1.length)];
  rank[qIdx] = 'Q';

  const empty2 = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty2.push(i);
  const n1Pos = empty2.splice(Math.floor(Math.random() * empty2.length), 1)[0];
  const n2Pos = empty2.splice(Math.floor(Math.random() * empty2.length), 1)[0];
  rank[n1Pos] = 'N';
  rank[n2Pos] = 'N';

  const empty3 = [];
  for (let i = 0; i < 8; i++) if (!rank[i]) empty3.push(i);
  rank[empty3[0]] = 'R';
  rank[empty3[1]] = 'K';
  rank[empty3[2]] = 'R';

  const whiteBack = rank.join('');
  const blackBack = whiteBack.toLowerCase();
  const castling = whiteBack === 'RNBQKBNR' ? 'KQkq' : '-';
  return `${blackBack}/pppppppp/8/8/8/8/PPPPPPPP/${whiteBack} w ${castling} - 0 1`;
}

export const BOARD_VARIANTS = {
  standard: {
    id: 'standard',
    name: 'Classic Chess',
    description: 'Traditional 8x8 chess starting position.',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
  exotic_clash: {
    id: 'exotic_clash',
    name: 'Exotic Hybrid Clash',
    description: 'Armies armed with Amazons, Archbishops, Chancellors, Dragons, Royal Guards & Nightriders!',
    fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    exoticPieces: {
      a1: { type: 'h', color: 'w' },
      b1: { type: 'a', color: 'w' },
      c1: { type: 'g', color: 'w' },
      d1: { type: 'm', color: 'w' },
      f1: { type: 'd', color: 'w' },
      g1: { type: 'c', color: 'w' },
      h1: { type: 'h', color: 'w' },
      a8: { type: 'h', color: 'b' },
      b8: { type: 'a', color: 'b' },
      c8: { type: 'g', color: 'b' },
      d8: { type: 'm', color: 'b' },
      f8: { type: 'd', color: 'b' },
      g8: { type: 'c', color: 'b' },
      h8: { type: 'h', color: 'b' },
    },
  },
  amazon_boss: {
    id: 'amazon_boss',
    name: 'Amazon Boss Battle',
    description: 'White commands 2 Amazons + 2 Royal Guards against Black’s full classical army!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/4K3 w kq - 0 1',
    exoticPieces: {
      c1: { type: 'g', color: 'w' },
      d1: { type: 'm', color: 'w' },
      f1: { type: 'm', color: 'w' },
      g1: { type: 'g', color: 'w' },
    },
  },
  king_of_the_hill: {
    id: 'king_of_the_hill',
    name: 'King of the Hill',
    description: 'Win by Checkmate OR by marching your King to the center (d4, e4, d5, e5)!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
  three_check: {
    id: 'three_check',
    name: 'Three-Check',
    description: 'Deliver 3 checks to the opponent’s King anywhere in the game to win instantly!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
  atomic: {
    id: 'atomic',
    name: 'Atomic Chess',
    description: 'Every capture triggers a 3x3 blast destroying adjacent non-pawn pieces! Blow up the enemy King to win.',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
  horde: {
    id: 'horde',
    name: 'Horde Chess',
    description: 'Massive swarm of 36 White Pawns vs Black’s full classical army!',
    fen: 'rnbqkbnr/pppppppp/8/1PP2PP1/PPPPPPPP/PPPPPPPP/PPPPPPPP/PPPPPPPP w kq - 0 1',
    exoticPieces: {},
  },
  chess960: {
    id: 'chess960',
    name: 'Chess960 (Fischer Random)',
    description: 'Randomized starting back rank every game — pure creativity, zero memorized openings!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
};

export const HILL_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);

export function getVariantConfig(variantId) {
  const base = BOARD_VARIANTS[variantId] || BOARD_VARIANTS.standard;
  if (base.id === 'chess960') {
    return {
      ...base,
      fen: generateChess960Fen(),
    };
  }
  return base;
}

function applyAtomicExplosion(fen, exoticPieces, centerSquare, moverColor) {
  const chess = createSafeChess(fen);
  const nextExotic = { ...(exoticPieces || {}) };
  const [cr, cc] = squareToRC(centerSquare);

  let wKingExploded = false;
  let bKingExploded = false;

  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = cr + dr;
      const c = cc + dc;
      if (r < 0 || r >= 8 || c < 0 || c >= 8) continue;
      const sq = rcToSquare(r, c);
      const isCenter = dr === 0 && dc === 0;

      if (nextExotic[sq]) {
        if (isCenter || nextExotic[sq].type !== 'p') {
          delete nextExotic[sq];
        }
      }

      const stdPiece = chess.get(sq);
      if (stdPiece) {
        if (stdPiece.type === 'k') {
          if (stdPiece.color === 'w') wKingExploded = true;
          else bKingExploded = true;
          chess.remove(sq);
        } else if (isCenter || stdPiece.type !== 'p') {
          chess.remove(sq);
        }
      }
    }
  }

  return {
    fen: chess.fen(),
    exoticPieces: nextExotic,
    ownKingExploded: moverColor === 'w' ? wKingExploded : bKingExploded,
    enemyKingExploded: moverColor === 'w' ? bKingExploded : wKingExploded,
  };
}

export function getVariantLegalMoves(fen, exoticPieces = {}, square = null, variantId = 'standard') {
  const baseMoves = getHybridLegalMoves(fen, exoticPieces, square);
  if (variantId !== 'atomic') return baseMoves;

  const grid = createSafeChess(fen).board();
  return baseMoves.filter((m) => {
    if (!m.captured) return true;
    const [cr, cc] = squareToRC(m.to);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = cr + dr;
        const c = cc + dc;
        if (r < 0 || r >= 8 || c < 0 || c >= 8) continue;
        const piece = grid[r][c];
        if (piece && piece.type === 'k' && piece.color === m.color) {
          return false;
        }
      }
    }
    return true;
  });
}

function countSidePieces(fen, exoticPieces, side) {
  const chess = createSafeChess(fen);
  let count = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === side) count += 1;
    }
  }
  for (const p of Object.values(exoticPieces || {})) {
    if (p && p.color === side) count += 1;
  }
  return count;
}

export function applyVariantMove(
  fen,
  exoticPieces = {},
  from,
  to,
  promotion = 'q',
  variantId = 'standard',
  checkCounts = { w: 0, b: 0 }
) {
  const applied = applyHybridMove(fen, exoticPieces, from, to, promotion);
  if (!applied) return null;

  let nextFen = applied.fen;
  let nextExotic = applied.exoticPieces;
  let nextGameOver = applied.gameOver;
  const mover = applied.move.color;
  const nextCheckCounts = {
    w: checkCounts?.w || 0,
    b: checkCounts?.b || 0,
  };

  if (variantId === 'atomic' && (applied.move.captured || applied.move.flags.includes('e'))) {
    const exp = applyAtomicExplosion(nextFen, nextExotic, to, mover);
    if (exp.ownKingExploded) {
      return null;
    }
    nextFen = exp.fen;
    nextExotic = exp.exoticPieces;
    if (exp.enemyKingExploded) {
      nextGameOver = {
        result: mover === 'w' ? '1-0' : '0-1',
        reason: 'Atomic Explosion (Enemy King Destroyed!)',
      };
    }
  }

  if (!nextGameOver && variantId === 'king_of_the_hill' && applied.move.piece === 'k' && HILL_SQUARES.has(to)) {
    nextGameOver = {
      result: mover === 'w' ? '1-0' : '0-1',
      reason: `King of the Hill (${to.toUpperCase()})`,
    };
  }

  if (variantId === 'three_check' && (applied.move.san.includes('+') || applied.move.san.includes('#'))) {
    nextCheckCounts[mover] += 1;
    if (!nextGameOver && nextCheckCounts[mover] >= 3) {
      nextGameOver = {
        result: mover === 'w' ? '1-0' : '0-1',
        reason: `Three-Check Victory (${mover === 'w' ? 'White' : 'Black'} 3/3 Checks!)`,
      };
    }
  }

  if (!nextGameOver && variantId === 'horde') {
    const whiteLeft = countSidePieces(nextFen, nextExotic, 'w');
    if (whiteLeft === 0) {
      nextGameOver = {
        result: '0-1',
        reason: 'Black Wiped Out the Horde!',
      };
    }
  }

  return {
    fen: nextFen,
    exoticPieces: nextExotic,
    move: applied.move,
    gameOver: nextGameOver,
    checkCounts: nextCheckCounts,
  };
}
