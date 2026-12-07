import { Chess, Move, PieceSymbol } from 'chess.js';
import { BOT_PROFILES } from '../constants/chessConfig';
import { BotDifficulty, EngineLine } from '../types/chess';

const MATE_SCORE = 100000;
const INF = 1000000;

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-Square Tables (from White's perspective, index 0 = a8, index 63 = h1)
const PAWN_PST = [
   0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 14, 22, 32, 32, 22, 14, 12,
   6,  6, 12, 28, 28, 12,  6,  6,
   2,  2,  4, 24, 24,  4,  2,  2,
   4, -4,-10,  0,  0,-10, -4,  4,
   6, 10, 10,-22,-22, 10, 10,  6,
   0,  0,  0,  0,  0,  0,  0,  0,
];

const KNIGHT_PST = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 12, 16, 16, 12,  0,-30,
  -30,  5, 16, 22, 22, 16,  5,-30,
  -30,  0, 16, 22, 22, 16,  0,-30,
  -30,  6, 12, 16, 16, 12,  6,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];

const BISHOP_PST = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  8, 12, 12,  8,  0,-10,
  -10,  6,  6, 12, 12,  6,  6,-10,
  -10,  0, 12, 12, 12, 12,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  6,  0,  0,  0,  0,  6,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];

const ROOK_PST = [
   0,  0,  0,  0,  0,  0,  0,  0,
   6, 12, 12, 12, 12, 12, 12,  6,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  6,  6,  0,  0,  0,
];

const QUEEN_PST = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
   -5,  0,  5,  5,  5,  5,  0, -5,
    0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];

const KING_MG_PST = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
   20, 20,  0,  0,  0,  0, 20, 20,
   20, 32, 10,  0,  0, 10, 32, 20,
];

const KING_EG_PST = [
  -50,-40,-30,-20,-20,-30,-40,-50,
  -30,-20,-10,  0,  0,-10,-20,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 30, 40, 40, 30,-10,-30,
  -30,-10, 20, 30, 30, 20,-10,-30,
  -30,-30,  0,  0,  0,  0,-30,-30,
  -50,-30,-30,-30,-30,-30,-30,-50,
];

const PST_MAP: Record<Exclude<PieceSymbol, 'k'>, number[]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
};

type TTFlag = 0 | 1 | 2; // 0 = EXACT, 1 = LOWER, 2 = UPPER
interface TTEntry {
  depth: number;
  score: number;
  flag: TTFlag;
  bestMoveUci?: string;
}

const MAX_TT_SIZE = 60000;

function moveToUci(move: Move): string {
  return move.from + move.to + (move.promotion ?? '');
}

function getFenKey(chess: Chess): string {
  const parts = chess.fen().split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
}

export function evaluateStatic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return -MATE_SCORE;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let whiteScore = 0;
  let blackScore = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let nonPawnMaterial = 0;
  const whitePawnFiles = new Array(8).fill(0);
  const blackPawnFiles = new Array(8).fill(0);

  let whiteKingIdx = 60;
  let blackKingIdx = 4;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const idx = r * 8 + c;
      const mirrorIdx = (7 - r) * 8 + c;
      const val = PIECE_VALUES[piece.type];

      if (piece.type !== 'p' && piece.type !== 'k') {
        nonPawnMaterial += val;
      }

      if (piece.color === 'w') {
        whiteScore += val;
        if (piece.type === 'k') {
          whiteKingIdx = idx;
        } else {
          whiteScore += PST_MAP[piece.type][idx];
          if (piece.type === 'b') whiteBishops++;
          if (piece.type === 'p') whitePawnFiles[c]++;
        }
      } else {
        blackScore += val;
        if (piece.type === 'k') {
          blackKingIdx = mirrorIdx;
        } else {
          blackScore += PST_MAP[piece.type][mirrorIdx];
          if (piece.type === 'b') blackBishops++;
          if (piece.type === 'p') blackPawnFiles[c]++;
        }
      }
    }
  }

  // Endgame phase blending (0 = opening/middlegame, 1 = pure endgame)
  const egWeight = Math.max(0, Math.min(1, 1 - nonPawnMaterial / 4800));
  const mgWeight = 1 - egWeight;

  whiteScore += Math.round(KING_MG_PST[whiteKingIdx] * mgWeight + KING_EG_PST[whiteKingIdx] * egWeight);
  blackScore += Math.round(KING_MG_PST[blackKingIdx] * mgWeight + KING_EG_PST[blackKingIdx] * egWeight);

  if (whiteBishops >= 2) whiteScore += 30;
  if (blackBishops >= 2) blackScore += 30;

  // Pawn structure: doubled and isolated pawn penalties
  for (let f = 0; f < 8; f++) {
    if (whitePawnFiles[f] > 1) whiteScore -= 14 * (whitePawnFiles[f] - 1);
    if (blackPawnFiles[f] > 1) blackScore -= 14 * (blackPawnFiles[f] - 1);

    if (whitePawnFiles[f] > 0) {
      const hasNeighbor = (f > 0 && whitePawnFiles[f - 1] > 0) || (f < 7 && whitePawnFiles[f + 1] > 0);
      if (!hasNeighbor) whiteScore -= 12;
    }
    if (blackPawnFiles[f] > 0) {
      const hasNeighbor = (f > 0 && blackPawnFiles[f - 1] > 0) || (f < 7 && blackPawnFiles[f + 1] > 0);
      if (!hasNeighbor) blackScore -= 12;
    }
  }

  const raw = whiteScore - blackScore;
  return chess.turn() === 'w' ? raw : -raw;
}

class SearchContext {
  tt = new Map<string, TTEntry>();
  killers: [string | null, string | null][] = Array.from({ length: 64 }, () => [null, null]);
  history = new Map<string, number>();
  nodes = 0;
  startTime = 0;
  timeLimitMs = 1000;
  aborted = false;

  checkTime() {
    if ((this.nodes & 255) === 0) {
      if (performance.now() - this.startTime > this.timeLimitMs) {
        this.aborted = true;
      }
    }
  }

  scoreMove(move: Move, ply: number, ttMoveUci?: string): number {
    const uci = moveToUci(move);
    if (uci === ttMoveUci) return 10_000_000;

    let score = 0;
    if (move.captured) {
      const victimVal = PIECE_VALUES[move.captured];
      const attackerVal = PIECE_VALUES[move.piece];
      score += 1_000_000 + victimVal * 10 - attackerVal;
    }
    if (move.promotion) {
      score += 900_000 + PIECE_VALUES[move.promotion];
    }
    if (!move.captured) {
      const k = this.killers[ply];
      if (k && (k[0] === uci || k[1] === uci)) {
        score += 500_000;
      } else {
        score += this.history.get(uci) ?? 0;
      }
    }
    if (move.san.includes('+')) score += 40_000;
    return score;
  }

  orderMoves(moves: Move[], ply: number, ttMoveUci?: string): Move[] {
    return moves
      .map((m) => ({ m, s: this.scoreMove(m, ply, ttMoveUci) }))
      .sort((a, b) => b.s - a.s)
      .map((x) => x.m);
  }

  quiesce(chess: Chess, alpha: number, beta: number, qPly: number): number {
    this.nodes++;
    this.checkTime();
    if (this.aborted) return alpha;

    const standPat = evaluateStatic(chess);
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;
    if (qPly >= 3) return alpha;

    const captures = chess
      .moves({ verbose: true })
      .filter((m) => m.captured || m.promotion);

    if (captures.length === 0) return alpha;

    const ordered = this.orderMoves(captures, 60);
    for (const move of ordered) {
      // Delta pruning: skip hopeless captures unless promotion
      if (!move.promotion && move.captured) {
        const gain = PIECE_VALUES[move.captured] + 180;
        if (standPat + gain < alpha) continue;
      }
      chess.move(move);
      const score = -this.quiesce(chess, -beta, -alpha, qPly + 1);
      chess.undo();
      if (this.aborted) return alpha;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  negamax(chess: Chess, depth: number, alpha: number, beta: number, ply: number): number {
    this.nodes++;
    this.checkTime();
    if (this.aborted) return 0;

    if (ply > 0 && (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial())) {
      return 0;
    }

    const alphaOrig = alpha;
    const key = getFenKey(chess);
    const ttEntry = this.tt.get(key);
    if (ttEntry && ttEntry.depth >= depth && ply > 0) {
      if (ttEntry.flag === 0) return ttEntry.score;
      if (ttEntry.flag === 1) alpha = Math.max(alpha, ttEntry.score);
      else if (ttEntry.flag === 2) beta = Math.min(beta, ttEntry.score);
      if (alpha >= beta) return ttEntry.score;
    }

    if (depth <= 0) {
      return this.quiesce(chess, alpha, beta, 0);
    }

    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) {
      if (chess.inCheck()) {
        return -MATE_SCORE + ply;
      }
      return 0;
    }

    const ordered = this.orderMoves(legalMoves, ply, ttEntry?.bestMoveUci);
    let bestScore = -INF;
    let bestMoveUci: string | undefined;

    for (const move of ordered) {
      const extension = chess.inCheck() && ply < 10 ? 1 : 0;
      chess.move(move);
      const score = -this.negamax(chess, depth - 1 + extension, -beta, -alpha, ply + 1);
      chess.undo();

      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMoveUci = moveToUci(move);
      }
      if (score > alpha) {
        alpha = score;
      }
      if (alpha >= beta) {
        if (!move.captured && ply < 64) {
          const uci = moveToUci(move);
          const k = this.killers[ply];
          if (k[0] !== uci) {
            k[1] = k[0];
            k[0] = uci;
          }
          this.history.set(uci, (this.history.get(uci) ?? 0) + depth * depth);
        }
        break;
      }
    }

    if (this.tt.size >= MAX_TT_SIZE) {
      this.tt.clear();
    }
    const flag: TTFlag = bestScore <= alphaOrig ? 2 : bestScore >= beta ? 1 : 0;
    this.tt.set(key, { depth, score: bestScore, flag, bestMoveUci });

    return bestScore;
  }
}

function extractPv(chess: Chess, tt: Map<string, TTEntry>, maxLen = 8): { pvUci: string[]; pvSan: string[] } {
  const pvUci: string[] = [];
  const pvSan: string[] = [];
  const visited = new Set<string>();
  const copy = new Chess(chess.fen());

  for (let i = 0; i < maxLen; i++) {
    const key = getFenKey(copy);
    if (visited.has(key)) break;
    visited.add(key);
    const entry = tt.get(key);
    if (!entry?.bestMoveUci) break;
    const moves = copy.moves({ verbose: true });
    const found = moves.find((m) => moveToUci(m) === entry.bestMoveUci);
    if (!found) break;
    pvUci.push(entry.bestMoveUci);
    pvSan.push(found.san);
    copy.move(found);
  }
  return { pvUci, pvSan };
}

function scoreToMateIn(score: number, turn: 'w' | 'b'): { scoreCp: number; mateIn?: number } {
  // score is from side-to-move perspective
  const whiteScore = turn === 'w' ? score : -score;
  if (Math.abs(whiteScore) > MATE_SCORE - 500) {
    const pliesToMate = MATE_SCORE - Math.abs(whiteScore);
    const movesToMate = Math.max(1, Math.ceil(pliesToMate / 2));
    return {
      scoreCp: whiteScore > 0 ? 30000 - pliesToMate * 10 : -30000 + pliesToMate * 10,
      mateIn: whiteScore > 0 ? movesToMate : -movesToMate,
    };
  }
  return { scoreCp: whiteScore };
}

export function analyzePosition(
  fen: string,
  maxDepth = 4,
  timeLimitMs = 900,
  multiPv = 3
): EngineLine[] {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) {
    const inCheck = chess.inCheck();
    const isWhiteTurn = chess.turn() === 'w';
    return [
      {
        multipv: 1,
        scoreCp: inCheck ? (isWhiteTurn ? -30000 : 30000) : 0,
        mateIn: inCheck ? 0 : undefined,
        pvUci: [],
        pvSan: [inCheck ? 'Checkmate' : 'Stalemate'],
        bestMoveUci: '',
        bestMoveSan: inCheck ? 'Checkmate' : 'Stalemate',
        depth: 0,
        nodes: 1,
      },
    ];
  }

  const ctx = new SearchContext();
  ctx.startTime = performance.now();
  ctx.timeLimitMs = timeLimitMs;

  const turn = chess.turn();
  const rootScores = new Map<string, { move: Move; score: number }>();

  let completedDepth = 0;

  for (let depth = 1; depth <= maxDepth; depth++) {
    const depthResults: { move: Move; score: number }[] = [];
    const orderedRoot =
      depth === 1
        ? ctx.orderMoves(legalMoves, 0)
        : [...legalMoves].sort((a, b) => {
            const sa = rootScores.get(moveToUci(a))?.score ?? -INF;
            const sb = rootScores.get(moveToUci(b))?.score ?? -INF;
            return sb - sa;
          });

    for (const move of orderedRoot) {
      chess.move(move);
      // Never abort before completing depth 1 across all legal moves
      if (depth === 1) ctx.aborted = false;
      const score = -ctx.negamax(chess, depth - 1, -INF, INF, 1);
      chess.undo();
      if (depth > 1 && ctx.aborted) break;
      depthResults.push({ move, score });
    }

    if (depth > 1 && ctx.aborted) break;

    completedDepth = depth;
    depthResults.sort((a, b) => b.score - a.score);
    rootScores.clear();
    for (const r of depthResults) {
      rootScores.set(moveToUci(r.move), r);
    }

    // Stop early on forced mate
    if (depthResults[0] && Math.abs(depthResults[0].score) > MATE_SCORE - 100) {
      break;
    }
  }

  const finalList = Array.from(rootScores.values()).sort((a, b) => b.score - a.score);
  return finalList.slice(0, Math.max(1, multiPv)).map((item, idx) => {
    const converted = scoreToMateIn(item.score, turn);
    chess.move(item.move);
    const subPv = extractPv(chess, ctx.tt, 6);
    chess.undo();
    return {
      multipv: idx + 1,
      scoreCp: converted.scoreCp,
      mateIn: converted.mateIn,
      pvUci: [moveToUci(item.move), ...subPv.pvUci],
      pvSan: [item.move.san, ...subPv.pvSan],
      bestMoveUci: moveToUci(item.move),
      bestMoveSan: item.move.san,
      depth: Math.max(1, completedDepth),
      nodes: ctx.nodes,
    };
  });
}

// Small opening book for natural variety on first few moves
const OPENING_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['d7d5', 'g8f6', 'e7e6'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'f1c4', 'b1c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'b1c3', 'c2c3'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['b8c6', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['f1b5', 'f1c4', 'd2d4'],
};

export function pickBotMove(fen: string, difficulty: BotDifficulty): { uci: string; san: string; lines: EngineLine[] } {
  const profile = BOT_PROFILES[difficulty];
  const chess = new Chess(fen);
  const key = getFenKey(chess);

  // Use opening book for Club+ bots to give authentic varied openings
  if (difficulty !== 'novice' && OPENING_BOOK[key]) {
    const bookChoices = OPENING_BOOK[key];
    const picked = bookChoices[Math.floor(Math.random() * bookChoices.length)];
    const found = chess.moves({ verbose: true }).find((m) => moveToUci(m) === picked);
    if (found) {
      return {
        uci: picked,
        san: found.san,
        lines: [
          {
            multipv: 1,
            scoreCp: 15,
            pvUci: [picked],
            pvSan: [found.san],
            bestMoveUci: picked,
            bestMoveSan: found.san,
            depth: 1,
            nodes: 1,
          },
        ],
      };
    }
  }

  const lines = analyzePosition(fen, profile.maxDepth, profile.timeLimitMs, 5);
  if (lines.length === 0 || !lines[0].bestMoveUci) {
    return { uci: '', san: '', lines: [] };
  }

  if (profile.randomness > 0 && lines.length > 1) {
    const turn = chess.turn();
    // Convert best score back to side-to-move perspective
    const bestFromSide = turn === 'w' ? lines[0].scoreCp : -lines[0].scoreCp;
    const candidates = lines.filter((line) => {
      const s = turn === 'w' ? line.scoreCp : -line.scoreCp;
      return bestFromSide - s <= profile.randomness * 2.5;
    });
    if (candidates.length > 1) {
      // Weighted pick biased slightly toward better moves for casual/club, flatter for novice
      const idx =
        difficulty === 'novice'
          ? Math.floor(Math.random() * candidates.length)
          : Math.floor(Math.pow(Math.random(), 1.8) * candidates.length);
      const chosen = candidates[idx];
      return { uci: chosen.bestMoveUci, san: chosen.bestMoveSan, lines };
    }
  }

  return { uci: lines[0].bestMoveUci, san: lines[0].bestMoveSan, lines };
}
