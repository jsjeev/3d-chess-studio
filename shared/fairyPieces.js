import { Chess } from 'chess.js';

export const EXOTIC_PIECES = {
  a: {
    type: 'a',
    name: 'Archbishop',
    combo: 'Knight + Bishop',
    description: 'Slides diagonally like a Bishop and leaps like a Knight.',
  },
  c: {
    type: 'c',
    name: 'Chancellor',
    combo: 'Rook + Knight',
    description: 'Slides orthogonally like a Rook and leaps like a Knight.',
  },
  m: {
    type: 'm',
    name: 'Amazon',
    combo: 'Queen + Knight',
    description: 'Moves like a Queen or leaps like a Knight.',
  },
  g: {
    type: 'g',
    name: 'Royal Guard',
    combo: 'King + Rook',
    description: 'Slides like a Rook and steps 1 square diagonally like a King.',
  },
  u: {
    type: 'u',
    name: 'Centaur',
    combo: 'King + Knight',
    description: 'Steps 1 square in any direction and leaps like a Knight.',
  },
  d: {
    type: 'd',
    name: 'Dragon',
    combo: 'King + Bishop',
    description: 'Slides diagonally like a Bishop and steps 1 square orthogonally.',
  },
  h: {
    type: 'h',
    name: 'Nightrider',
    combo: 'Super-Knight',
    description: 'Repeats Knight leaps along the same vector until blocked.',
  },
};

export const EXOTIC_SYMBOLS = new Set(Object.keys(EXOTIC_PIECES));
export const STANDARD_SYMBOLS = new Set(['p', 'n', 'b', 'r', 'q', 'k']);

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function isExoticType(type) {
  return EXOTIC_SYMBOLS.has(type);
}

export function squareToRC(sq) {
  const col = sq.charCodeAt(0) - 97;
  const row = 8 - parseInt(sq[1], 10);
  return [row, col];
}

export function rcToSquare(row, col) {
  return `${FILES[col]}${8 - row}`;
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const ORTHO_DELTAS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

const DIAG_DELTAS = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

const ALL_KING_DELTAS = [...ORTHO_DELTAS, ...DIAG_DELTAS];

export function createSafeChess(fen) {
  if (!fen) return new Chess();
  try {
    return new Chess(fen);
  } catch {
    try {
      return new Chess(fen, { skipValidation: true });
    } catch {
      return new Chess();
    }
  }
}

export function buildUnifiedGrid(fen, exoticPieces = {}) {
  const chess = createSafeChess(fen);
  const board = chess.board();
  const grid = Array.from({ length: 8 }, () => new Array(8).fill(null));

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell) {
        grid[r][c] = { type: cell.type, color: cell.color };
      }
    }
  }

  for (const [sq, piece] of Object.entries(exoticPieces || {})) {
    if (!piece || !/^[a-h][1-8]$/.test(sq)) continue;
    const [r, c] = squareToRC(sq);
    grid[r][c] = { type: piece.type, color: piece.color };
  }

  return { chess, grid };
}

export function isSquareAttackedHybrid(grid, targetR, targetC, byColor) {
  // Pawn attacks
  const pawnFromRow = byColor === 'w' ? targetR + 1 : targetR - 1;
  if (inBounds(pawnFromRow, targetC - 1)) {
    const p = grid[pawnFromRow][targetC - 1];
    if (p && p.color === byColor && p.type === 'p') return true;
  }
  if (inBounds(pawnFromRow, targetC + 1)) {
    const p = grid[pawnFromRow][targetC + 1];
    if (p && p.color === byColor && p.type === 'p') return true;
  }

  // Knight leaps (n, a, c, m, u)
  for (const [dr, dc] of KNIGHT_DELTAS) {
    const r = targetR + dr;
    const c = targetC + dc;
    if (!inBounds(r, c)) continue;
    const p = grid[r][c];
    if (p && p.color === byColor && (p.type === 'n' || p.type === 'a' || p.type === 'c' || p.type === 'm' || p.type === 'u')) {
      return true;
    }
  }

  // Nightrider repeated knight rays (h)
  for (const [dr, dc] of KNIGHT_DELTAS) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p) {
        if (p.color === byColor && p.type === 'h') return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // 1-step King & hybrid steppers (k, g, u, d)
  for (const [dr, dc] of ALL_KING_DELTAS) {
    const r = targetR + dr;
    const c = targetC + dc;
    if (!inBounds(r, c)) continue;
    const p = grid[r][c];
    if (!p || p.color !== byColor) continue;
    if (p.type === 'k' || p.type === 'u') return true;
    if (p.type === 'g' && dr !== 0 && dc !== 0) return true;
    if (p.type === 'd' && (dr === 0 || dc === 0)) return true;
  }

  // Orthogonal rays (r, q, c, m, g)
  for (const [dr, dc] of ORTHO_DELTAS) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p) {
        if (
          p.color === byColor &&
          (p.type === 'r' || p.type === 'q' || p.type === 'c' || p.type === 'm' || p.type === 'g')
        ) {
          return true;
        }
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Diagonal rays (b, q, a, m, d)
  for (const [dr, dc] of DIAG_DELTAS) {
    let r = targetR + dr;
    let c = targetC + dc;
    while (inBounds(r, c)) {
      const p = grid[r][c];
      if (p) {
        if (
          p.color === byColor &&
          (p.type === 'b' || p.type === 'q' || p.type === 'a' || p.type === 'm' || p.type === 'd')
        ) {
          return true;
        }
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function findKingHybrid(grid, color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (p && p.color === color && p.type === 'k') return [r, c];
    }
  }
  return null;
}

export function isInCheckHybrid(fen, exoticPieces = {}, colorOverride = null) {
  const { chess, grid } = buildUnifiedGrid(fen, exoticPieces);
  const color = colorOverride || chess.turn();
  const king = findKingHybrid(grid, color);
  if (!king) return false;
  return isSquareAttackedHybrid(grid, king[0], king[1], color === 'w' ? 'b' : 'w');
}

function cloneGrid(grid) {
  return grid.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function getPseudoMovesForPiece(grid, fenParts, r, c, piece) {
  const moves = [];
  const from = rcToSquare(r, c);
  const enemy = piece.color === 'w' ? 'b' : 'w';
  const epSquare = fenParts[3] && fenParts[3] !== '-' ? fenParts[3] : null;
  const castling = fenParts[2] || '-';

  const pushRay = (deltas) => {
    for (const [dr, dc] of deltas) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const occ = grid[nr][nc];
        if (!occ) {
          moves.push({ from, to: rcToSquare(nr, nc), piece: piece.type, color: piece.color, captured: null });
        } else {
          if (occ.color === enemy) {
            moves.push({ from, to: rcToSquare(nr, nc), piece: piece.type, color: piece.color, captured: occ.type });
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  };

  const pushLeaps = (deltas) => {
    for (const [dr, dc] of deltas) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const occ = grid[nr][nc];
      if (!occ || occ.color === enemy) {
        moves.push({
          from,
          to: rcToSquare(nr, nc),
          piece: piece.type,
          color: piece.color,
          captured: occ ? occ.type : null,
        });
      }
    }
  };

  switch (piece.type) {
    case 'p': {
      const dir = piece.color === 'w' ? -1 : 1;
      const startRow = piece.color === 'w' ? 6 : 1;
      const promoRow = piece.color === 'w' ? 0 : 7;

      const oneR = r + dir;
      if (inBounds(oneR, c) && !grid[oneR][c]) {
        const to = rcToSquare(oneR, c);
        if (oneR === promoRow) {
          for (const pr of ['q', 'r', 'b', 'n']) {
            moves.push({ from, to, piece: 'p', color: piece.color, captured: null, promotion: pr });
          }
        } else {
          moves.push({ from, to, piece: 'p', color: piece.color, captured: null });
          const twoR = r + dir * 2;
          if (r === startRow && inBounds(twoR, c) && !grid[twoR][c]) {
            moves.push({ from, to: rcToSquare(twoR, c), piece: 'p', color: piece.color, captured: null, isDoublePush: true });
          }
        }
      }

      for (const dc of [-1, 1]) {
        const cr = r + dir;
        const cc = c + dc;
        if (!inBounds(cr, cc)) continue;
        const targetSq = rcToSquare(cr, cc);
        const occ = grid[cr][cc];
        if (occ && occ.color === enemy) {
          if (cr === promoRow) {
            for (const pr of ['q', 'r', 'b', 'n']) {
              moves.push({ from, to: targetSq, piece: 'p', color: piece.color, captured: occ.type, promotion: pr });
            }
          } else {
            moves.push({ from, to: targetSq, piece: 'p', color: piece.color, captured: occ.type });
          }
        } else if (epSquare && epSquare === targetSq) {
          moves.push({ from, to: targetSq, piece: 'p', color: piece.color, captured: 'p', isEnPassant: true });
        }
      }
      break;
    }
    case 'n':
      pushLeaps(KNIGHT_DELTAS);
      break;
    case 'b':
      pushRay(DIAG_DELTAS);
      break;
    case 'r':
      pushRay(ORTHO_DELTAS);
      break;
    case 'q':
      pushRay(ORTHO_DELTAS);
      pushRay(DIAG_DELTAS);
      break;
    case 'k': {
      pushLeaps(ALL_KING_DELTAS);
      // Castling checks
      const homeRow = piece.color === 'w' ? 7 : 0;
      if (r === homeRow && c === 4 && !isSquareAttackedHybrid(grid, homeRow, 4, enemy)) {
        const kFlag = piece.color === 'w' ? 'K' : 'k';
        const qFlag = piece.color === 'w' ? 'Q' : 'q';
        if (
          castling.includes(kFlag) &&
          !grid[homeRow][5] &&
          !grid[homeRow][6] &&
          grid[homeRow][7]?.type === 'r' &&
          grid[homeRow][7]?.color === piece.color &&
          !isSquareAttackedHybrid(grid, homeRow, 5, enemy) &&
          !isSquareAttackedHybrid(grid, homeRow, 6, enemy)
        ) {
          moves.push({ from, to: rcToSquare(homeRow, 6), piece: 'k', color: piece.color, captured: null, castle: 'k' });
        }
        if (
          castling.includes(qFlag) &&
          !grid[homeRow][3] &&
          !grid[homeRow][2] &&
          !grid[homeRow][1] &&
          grid[homeRow][0]?.type === 'r' &&
          grid[homeRow][0]?.color === piece.color &&
          !isSquareAttackedHybrid(grid, homeRow, 3, enemy) &&
          !isSquareAttackedHybrid(grid, homeRow, 2, enemy)
        ) {
          moves.push({ from, to: rcToSquare(homeRow, 2), piece: 'k', color: piece.color, captured: null, castle: 'q' });
        }
      }
      break;
    }
    case 'a': // Knight + Bishop
      pushLeaps(KNIGHT_DELTAS);
      pushRay(DIAG_DELTAS);
      break;
    case 'c': // Rook + Knight
      pushLeaps(KNIGHT_DELTAS);
      pushRay(ORTHO_DELTAS);
      break;
    case 'm': // Queen + Knight
      pushLeaps(KNIGHT_DELTAS);
      pushRay(ORTHO_DELTAS);
      pushRay(DIAG_DELTAS);
      break;
    case 'g': // King + Rook
      pushRay(ORTHO_DELTAS);
      pushLeaps(DIAG_DELTAS);
      break;
    case 'u': // King + Knight
      pushLeaps(KNIGHT_DELTAS);
      pushLeaps(ALL_KING_DELTAS);
      break;
    case 'd': // King + Bishop
      pushRay(DIAG_DELTAS);
      pushLeaps(ORTHO_DELTAS);
      break;
    case 'h': // Nightrider
      pushRay(KNIGHT_DELTAS);
      break;
  }

  return moves;
}

export function getHybridLegalMoves(fen, exoticPieces = {}, square = null) {
  const hasExotic = exoticPieces && Object.keys(exoticPieces).length > 0;
  if (!hasExotic) {
    try {
      const c = new Chess(fen);
      const list = square ? c.moves({ square, verbose: true }) : c.moves({ verbose: true });
      return list.map((m) => ({
        from: m.from,
        to: m.to,
        piece: m.piece,
        color: m.color,
        captured: m.captured || null,
        promotion: m.promotion || null,
        san: m.san,
        flags: m.flags,
      }));
    } catch {
      // Fall through to hybrid generator when an extreme board power creates a non-standard FEN
    }
  }

  const { chess, grid } = buildUnifiedGrid(fen, exoticPieces);
  const turn = chess.turn();
  const enemy = turn === 'w' ? 'b' : 'w';
  const fenParts = fen.split(' ');
  const legal = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = grid[r][c];
      if (!p || p.color !== turn) continue;
      const sq = rcToSquare(r, c);
      if (square && sq !== square) continue;

      const pseudo = getPseudoMovesForPiece(grid, fenParts, r, c, p);
      for (const m of pseudo) {
        if (m.captured === 'k') continue;
        const nextGrid = cloneGrid(grid);
        const [fr, fc] = squareToRC(m.from);
        const [tr, tc] = squareToRC(m.to);
        const moving = nextGrid[fr][fc];
        nextGrid[fr][fc] = null;
        nextGrid[tr][tc] = m.promotion
          ? { type: m.promotion, color: moving.color }
          : moving;

        if (m.isEnPassant) {
          nextGrid[fr][tc] = null;
        } else if (m.castle === 'k') {
          nextGrid[fr][5] = nextGrid[fr][7];
          nextGrid[fr][7] = null;
        } else if (m.castle === 'q') {
          nextGrid[fr][3] = nextGrid[fr][0];
          nextGrid[fr][0] = null;
        }

        const kingPos = findKingHybrid(nextGrid, turn);
        if (!kingPos || !isSquareAttackedHybrid(nextGrid, kingPos[0], kingPos[1], enemy)) {
          legal.push({
            ...m,
            flags: m.captured ? 'c' : m.castle ? m.castle : 'n',
          });
        }
      }
    }
  }

  return legal;
}

function buildSan(move, isCheck, isMate) {
  let base = '';
  if (move.castle === 'k') {
    base = 'O-O';
  } else if (move.castle === 'q') {
    base = 'O-O-O';
  } else if (move.piece === 'p') {
    base = move.captured ? `${move.from[0]}x${move.to}` : move.to;
    if (move.promotion) base += `=${move.promotion.toUpperCase()}`;
  } else {
    const sym = move.piece.toUpperCase();
    base = `${sym}${move.from}${move.captured ? 'x' : ''}${move.to}`;
  }
  if (isMate) return `${base}#`;
  if (isCheck) return `${base}+`;
  return base;
}

export function applyHybridMove(fen, exoticPieces = {}, from, to, promotion = 'q') {
  const hasExotic = exoticPieces && Object.keys(exoticPieces).length > 0;
  if (!hasExotic) {
    try {
      const chess = new Chess(fen);
      const moved = chess.move({ from, to, promotion });
      if (moved) {
        let gameOver = null;
        if (chess.isCheckmate()) {
          gameOver = { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'Checkmate' };
        } else if (chess.isStalemate()) {
          gameOver = { result: '1/2-1/2', reason: 'Stalemate' };
        } else if (chess.isThreefoldRepetition()) {
          gameOver = { result: '1/2-1/2', reason: 'Threefold repetition' };
        } else if (chess.isInsufficientMaterial()) {
          gameOver = { result: '1/2-1/2', reason: 'Insufficient material' };
        } else if (chess.isDraw()) {
          gameOver = { result: '1/2-1/2', reason: 'Draw' };
        }
        return {
          fen: chess.fen(),
          exoticPieces: {},
          move: moved,
          gameOver,
        };
      }
    } catch {
      // Fall through to hybrid handler if extreme powers caused non-standard FEN
    }
  }

  const legal = getHybridLegalMoves(fen, exoticPieces, from);
  const chosen = legal.find(
    (m) => m.to === to && (!m.promotion || m.promotion === promotion)
  );
  if (!chosen) return null;

  const { chess } = buildUnifiedGrid(fen, exoticPieces);
  const nextExotic = { ...(exoticPieces || {}) };
  const turn = chess.turn();
  const nextTurn = turn === 'w' ? 'b' : 'w';

  const movingExotic = nextExotic[from] || null;
  const movingStandard = movingExotic ? null : chess.get(from);

  // Remove captured piece from target square
  delete nextExotic[to];
  if (chess.get(to)) chess.remove(to);

  if (chosen.isEnPassant) {
    const epVictimSq = `${to[0]}${from[1]}`;
    delete nextExotic[epVictimSq];
    if (chess.get(epVictimSq)) chess.remove(epVictimSq);
  }

  if (movingExotic) {
    delete nextExotic[from];
    nextExotic[to] = movingExotic;
  } else if (movingStandard) {
    chess.remove(from);
    chess.put(
      {
        type: chosen.promotion || movingStandard.type,
        color: movingStandard.color,
      },
      to
    );
    if (chosen.castle === 'k') {
      const rank = turn === 'w' ? '1' : '8';
      chess.remove(`h${rank}`);
      chess.put({ type: 'r', color: turn }, `f${rank}`);
    } else if (chosen.castle === 'q') {
      const rank = turn === 'w' ? '1' : '8';
      chess.remove(`a${rank}`);
      chess.put({ type: 'r', color: turn }, `d${rank}`);
    }
  }

  // Update FEN metadata: turn, castling, en-passant, halfmove, fullmove
  const parts = chess.fen().split(' ');
  parts[1] = nextTurn;

  let castling = parts[2] || '-';
  const stripCastle = (ch) => {
    castling = castling.replace(ch, '');
  };
  if (from === 'e1' || to === 'e1') { stripCastle('K'); stripCastle('Q'); }
  if (from === 'h1' || to === 'h1') stripCastle('K');
  if (from === 'a1' || to === 'a1') stripCastle('Q');
  if (from === 'e8' || to === 'e8') { stripCastle('k'); stripCastle('q'); }
  if (from === 'h8' || to === 'h8') stripCastle('k');
  if (from === 'a8' || to === 'a8') stripCastle('q');
  parts[2] = castling.length > 0 ? castling : '-';

  if (chosen.isDoublePush) {
    const midRank = turn === 'w' ? '3' : '6';
    parts[3] = `${from[0]}${midRank}`;
  } else {
    parts[3] = '-';
  }

  const prevHalf = parseInt(parts[4] || '0', 10);
  parts[4] = chosen.piece === 'p' || chosen.captured ? '0' : String(prevHalf + 1);
  const prevFull = parseInt(parts[5] || '1', 10);
  parts[5] = turn === 'b' ? String(prevFull + 1) : String(prevFull);

  const nextFen = parts.join(' ');
  const inCheck = isInCheckHybrid(nextFen, nextExotic, nextTurn);
  const oppLegal = getHybridLegalMoves(nextFen, nextExotic);

  let gameOver = null;
  let isMate = false;
  if (oppLegal.length === 0) {
    if (inCheck) {
      isMate = true;
      gameOver = {
        result: turn === 'w' ? '1-0' : '0-1',
        reason: 'Checkmate',
      };
    } else {
      gameOver = {
        result: '1/2-1/2',
        reason: 'Stalemate',
      };
    }
  }

  const san = buildSan(chosen, inCheck, isMate);
  return {
    fen: nextFen,
    exoticPieces: nextExotic,
    move: {
      from,
      to,
      color: turn,
      piece: chosen.piece,
      captured: chosen.captured || undefined,
      promotion: chosen.promotion || undefined,
      flags: chosen.flags,
      san,
    },
    gameOver,
  };
}
