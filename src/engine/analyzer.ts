import { Chess } from 'chess.js';
import { findOpeningForFen } from '../services/openingsService';
import { analyzePosition } from './chessAI';
import { buildMoveCoachFeedback } from './moveCoach';
import {
  AnalyzedMove,
  EngineLine,
  GameSummary,
  MoveClassification,
  MoveRecord,
  PhaseAccuracySummary,
} from '../types/chess';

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

function accToEstElo(acc: number): number {
  return Math.max(600, Math.min(2850, Math.round(900 + (acc - 45) * 32)));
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
  const phaseAcc: {
    w: { opening: number[]; middlegame: number[]; endgame: number[] };
    b: { opening: number[]; middlegame: number[]; endgame: number[] };
  } = {
    w: { opening: [], middlegame: [], endgame: [] },
    b: { opening: [], middlegame: [], endgame: [] },
  };

  let criticalMove: AnalyzedMove | undefined;

  for (const m of moves) {
    counts[m.color][m.classification]++;
    const winBefore = m.color === 'w' ? cpToWinPercent(m.evalBeforeCp) : 100 - cpToWinPercent(m.evalBeforeCp);
    const winAfter = m.color === 'w' ? cpToWinPercent(m.evalAfterCp) : 100 - cpToWinPercent(m.evalAfterCp);
    const winLoss = Math.max(0, winBefore - winAfter);
    const moveAcc = Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669));
    accLists[m.color].push(moveAcc);

    const bucket = m.ply <= 16 ? 'opening' : m.ply <= 40 ? 'middlegame' : 'endgame';
    phaseAcc[m.color][bucket].push(moveAcc);

    if (!criticalMove || m.cpLoss > criticalMove.cpLoss) {
      criticalMove = m;
    }
  }

  const avg = (arr: number[]) =>
    arr.length === 0 ? 100 : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;
  const optAvg = (arr: number[]): number | null =>
    arr.length === 0 ? null : Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;

  const whiteAccuracy = avg(accLists.w);
  const blackAccuracy = avg(accLists.b);
  const phases: { w: PhaseAccuracySummary; b: PhaseAccuracySummary } = {
    w: {
      opening: optAvg(phaseAcc.w.opening),
      middlegame: optAvg(phaseAcc.w.middlegame),
      endgame: optAvg(phaseAcc.w.endgame),
    },
    b: {
      opening: optAvg(phaseAcc.b.opening),
      middlegame: optAvg(phaseAcc.b.middlegame),
      endgame: optAvg(phaseAcc.b.endgame),
    },
  };

  const wErr = counts.w.blunder + counts.w.mistake;
  const bErr = counts.b.blunder + counts.b.mistake;
  const baselineTakeaways: string[] = [];
  if (wErr + bErr > 0 && criticalMove) {
    baselineTakeaways.push(
      `Turning Point: Move ${criticalMove.moveNumber}${criticalMove.color === 'w' ? '.' : '...'} (${criticalMove.san}) swung ${(criticalMove.cpLoss / 100).toFixed(1)} pawns${
        criticalMove.bestMoveSan ? `; ${criticalMove.bestMoveSan} was strongest.` : '.'
      }`
    );
  } else {
    baselineTakeaways.push('Solid accuracy from both sides with minimal tactical misses.');
  }
  if (counts.w.brilliant + counts.b.brilliant + counts.w.great + counts.b.great > 0) {
    baselineTakeaways.push(
      `Sharp Tactics: Found ${counts.w.brilliant + counts.b.brilliant} Brilliant and ${counts.w.great + counts.b.great} Great move(s)!`
    );
  }
  baselineTakeaways.push('Click "Ask AI Coach" below to question any move or plan on the board.');

  return {
    whiteAccuracy,
    blackAccuracy,
    whiteEstElo: accToEstElo(whiteAccuracy),
    blackEstElo: accToEstElo(blackAccuracy),
    criticalPly: criticalMove && criticalMove.cpLoss >= 60 ? criticalMove.ply : moves[0]?.ply,
    phases,
    aiReport: {
      provider: 'neural-gm',
      liveLlm: false,
      headline:
        whiteAccuracy >= 90 && blackAccuracy >= 90
          ? 'High-Accuracy Master Clash'
          : Math.abs(whiteAccuracy - blackAccuracy) >= 12
          ? `${whiteAccuracy > blackAccuracy ? 'White' : 'Black'} Dominated Accuracy`
          : 'Dynamic Tactical Battle',
      narrative: `White played at ${whiteAccuracy}% accuracy (~${accToEstElo(whiteAccuracy)} Elo) vs Black's ${blackAccuracy}% (~${accToEstElo(blackAccuracy)} Elo).${
        criticalMove && criticalMove.cpLoss >= 80
          ? ` The biggest turning point occurred on move ${criticalMove.moveNumber}${
              criticalMove.color === 'w' ? '.' : '...'
            } (${criticalMove.san}).`
          : ''
      }`,
      takeaways: baselineTakeaways,
    },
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
  const isEngineBest = Boolean(bestBefore?.bestMoveUci && playedUci === bestBefore.bestMoveUci);
  const rawCpLoss = isEngineBest ? 0 : Math.max(0, cpFromMoverBefore - cpFromMoverAfter);
  const cpLoss = Math.min(1500, rawCpLoss);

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
    bestLineSan: bestBefore?.pvSan?.slice(0, 6),
    tacticalMotifs: coach.tacticalMotifs,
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
