import { Chess } from 'chess.js';
import { findOpeningForFen } from '../services/openingsService';
import { analyzePosition } from './chessAI';
import { buildMoveCoachFeedback } from './moveCoach';
import { AnalyzedMove, EngineLine, GameSummary, MoveClassification, MoveRecord } from '../types/chess';

/**
 * Converts centipawn evaluation (White's perspective) to White's win probability [0..100].
 * Uses standard logistic curve calibrated to chess engine centipawns.
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-2000, Math.min(2000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

export function classifyMove(
  playedUci: string,
  bestUci: string | undefined,
  winBeforeForMover: number,
  winAfterForMover: number,
  cpLoss: number,
  isSacrifice: boolean,
  wasOnlyGoodMove: boolean
): MoveClassification {
  if (bestUci && playedUci === bestUci) {
    if (isSacrifice && winAfterForMover >= 45) return 'brilliant';
    if (wasOnlyGoodMove) return 'great';
    return 'best';
  }

  const winDrop = Math.max(0, winBeforeForMover - winAfterForMover);

  if (winDrop <= 5.5 && cpLoss <= 65) return 'good';
  if (winDrop <= 11 || cpLoss <= 120) return 'inaccuracy';
  if (winDrop <= 21 || cpLoss <= 260) return 'mistake';
  return 'blunder';
}

export function computeGameSummary(moves: AnalyzedMove[]): GameSummary {
  const emptyCounts = (): Record<MoveClassification, number> => ({
    brilliant: 0,
    great: 0,
    best: 0,
    book: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  });

  const counts = {
    w: emptyCounts(),
    b: emptyCounts(),
  };

  const accLists: { w: number[]; b: number[] } = { w: [], b: [] };

  for (const m of moves) {
    counts[m.color][m.classification]++;
    const winBefore = m.color === 'w' ? cpToWinPercent(m.evalBeforeCp) : 100 - cpToWinPercent(m.evalBeforeCp);
    const winAfter = m.color === 'w' ? cpToWinPercent(m.evalAfterCp) : 100 - cpToWinPercent(m.evalAfterCp);
    const winLoss = Math.max(0, winBefore - winAfter);
    const moveAcc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669));
    accLists[m.color].push(moveAcc);
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 100 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  return {
    whiteAccuracy: avg(accLists.w),
    blackAccuracy: avg(accLists.b),
    counts,
  };
}

export function getMaterialBalance(fen: string): number {
  try {
    const chess = new Chess(fen);
    const vals: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    let sum = 0;
    for (const row of chess.board()) {
      for (const sq of row) {
        if (!sq) continue;
        sum += sq.color === 'w' ? vals[sq.type] : -vals[sq.type];
      }
    }
    return sum;
  } catch {
    return 0;
  }
}

export function buildAnalyzedMoveFromLines(
  m: MoveRecord,
  beforeLines: EngineLine[],
  afterLines: EngineLine[]
): AnalyzedMove {
  const playedUci = m.from + m.to + (m.promotion ?? '');
  const bestBefore = beforeLines[0];
  const secondBefore = beforeLines[1];
  const bestAfter = afterLines[0];

  const evalBeforeCp = bestBefore?.scoreCp ?? 0;
  const mateBefore = bestBefore?.mateIn;
  const evalAfterCp = bestAfter?.scoreCp ?? 0;
  const mateAfter = bestAfter?.mateIn;

  const winBeforeForMover =
    m.color === 'w' ? cpToWinPercent(evalBeforeCp) : 100 - cpToWinPercent(evalBeforeCp);
  const winAfterForMover =
    m.color === 'w' ? cpToWinPercent(evalAfterCp) : 100 - cpToWinPercent(evalAfterCp);

  const cpFromMoverBefore = m.color === 'w' ? evalBeforeCp : -evalBeforeCp;
  const cpFromMoverAfter = m.color === 'w' ? evalAfterCp : -evalAfterCp;
  const cpLoss = Math.max(0, cpFromMoverBefore - cpFromMoverAfter);

  const matBefore = getMaterialBalance(m.fenBefore);
  const matAfter = getMaterialBalance(m.fenAfter);
  const matDeltaForMover = m.color === 'w' ? matAfter - matBefore : matBefore - matAfter;
  const isSacrifice = matDeltaForMover <= -2 && cpLoss <= 30;

  let wasOnlyGoodMove = false;
  if (bestBefore && secondBefore) {
    const gap =
      m.color === 'w'
        ? bestBefore.scoreCp - secondBefore.scoreCp
        : secondBefore.scoreCp - bestBefore.scoreCp;
    wasOnlyGoodMove = gap >= 160;
  }

  const rawClassification = classifyMove(
    playedUci,
    bestBefore?.bestMoveUci,
    winBeforeForMover,
    winAfterForMover,
    cpLoss,
    isSacrifice,
    wasOnlyGoodMove
  );

  const bookOpening = m.ply <= 14 && cpLoss <= 45 ? findOpeningForFen(m.fenAfter) : null;
  const classification: MoveClassification =
    bookOpening && rawClassification !== 'brilliant' && rawClassification !== 'great'
      ? 'book'
      : rawClassification;

  const coach = buildMoveCoachFeedback({
    move: m,
    classification,
    cpLoss,
    bestBefore,
    bestAfter,
  });

  const explanation =
    classification === 'book' && bookOpening
      ? `Opening Book (ECO ${bookOpening.e}): ${bookOpening.n}.`
      : coach.explanation;
  const coachingTip =
    classification === 'book' && bookOpening
      ? `Standard theory in the ${bookOpening.n} — keep developing pieces and castle safely.`
      : coach.coachingTip;

  return {
    ply: m.ply,
    moveNumber: m.moveNumber,
    color: m.color,
    san: m.san,
    from: m.from,
    to: m.to,
    promotion: m.promotion,
    fenBefore: m.fenBefore,
    fenAfter: m.fenAfter,
    evalBeforeCp,
    evalAfterCp,
    mateBefore,
    mateAfter,
    bestMoveUci: bestBefore?.bestMoveUci,
    bestMoveSan: bestBefore?.bestMoveSan,
    cpLoss,
    classification,
    explanation,
    coachingTip,
    reviewHighlights: coach.reviewHighlights,
    reviewArrows: coach.reviewArrows,
  };
}

export function reviewFullGame(
  moves: MoveRecord[],
  onProgress?: (done: number, total: number) => void,
  shouldAbort?: () => boolean
): AnalyzedMove[] {
  const analyzed: AnalyzedMove[] = [];
  if (moves.length === 0) return analyzed;

  // Evaluate starting position
  let prevLines = analyzePosition(moves[0].fenBefore, 3, 220, 2);

  for (let i = 0; i < moves.length; i++) {
    if (shouldAbort?.()) break;

    const m = moves[i];
    const afterLines = analyzePosition(m.fenAfter, 3, 240, 2);
    analyzed.push(buildAnalyzedMoveFromLines(m, prevLines, afterLines));

    prevLines = afterLines;
    onProgress?.(i + 1, moves.length);
  }

  return analyzed;
}
