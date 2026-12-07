import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  AnnotationColor,
  BoardAnnotationArrow,
  EngineLine,
  MoveClassification,
  MoveRecord,
} from '../types/chess';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const CENTER_SQUARES = new Set(['e4', 'd4', 'e5', 'd5']);

function getSquaresAttackedByPiece(chess: Chess, fromSquare: Square, pieceColor: Color): Square[] {
  // Check enemy targets hit by piece at `fromSquare` by switching turn to `pieceColor`
  const parts = chess.fen().split(' ');
  parts[1] = pieceColor;
  parts[3] = '-';
  try {
    const temp = new Chess(parts.join(' '));
    const moves = temp.moves({ square: fromSquare, verbose: true });
    return moves.filter((m) => m.captured).map((m) => m.to);
  } catch {
    return [];
  }
}

export interface MoveCoachFeedback {
  explanation: string;
  coachingTip: string;
  reviewHighlights: Record<string, AnnotationColor>;
  reviewArrows: BoardAnnotationArrow[];
}

export function buildMoveCoachFeedback(params: {
  move: MoveRecord;
  classification: MoveClassification;
  cpLoss: number;
  bestBefore?: EngineLine;
  bestAfter?: EngineLine;
}): MoveCoachFeedback {
  const { move, classification, cpLoss, bestBefore, bestAfter } = params;
  const highlights: Record<string, AnnotationColor> = {};
  const arrows: BoardAnnotationArrow[] = [];

  const fenParts = move.fenBefore.split(' ');
  const isStandard = !move.exoticBefore || Object.keys(move.exoticBefore).length === 0;
  let movedPieceName = 'Piece';
  let moverTargets: Square[] = [];
  let movedPieceType: PieceSymbol = 'p';
  let isCheck = move.san.includes('+');
  let isCheckmate = move.san.includes('#');
  let isCastle = move.flags.includes('k') || move.flags.includes('q');

  if (isStandard && fenParts.length >= 4) {
    try {
      const beforeChess = new Chess(move.fenBefore);
      const piece = beforeChess.get(move.from as Square);
      if (piece) {
        movedPieceType = piece.type;
        movedPieceName = PIECE_NAMES[piece.type] || 'Piece';
      }
      const afterChess = new Chess(move.fenAfter);
      moverTargets = getSquaresAttackedByPiece(afterChess, move.to as Square, move.color);
    } catch {
      // safe fallback
    }
  }

  const bestUci = bestBefore?.bestMoveUci;
  const bestSan = bestBefore?.bestMoveSan;
  const bestFrom = bestUci && bestUci.length >= 4 ? bestUci.slice(0, 2) : null;
  const bestTo = bestUci && bestUci.length >= 4 ? bestUci.slice(2, 4) : null;

  const replyUci = bestAfter?.bestMoveUci;
  const replySan = bestAfter?.bestMoveSan;
  const replyFrom = replyUci && replyUci.length >= 4 ? replyUci.slice(0, 2) : null;
  const replyTo = replyUci && replyUci.length >= 4 ? replyUci.slice(2, 4) : null;

  const isBadMove =
    classification === 'inaccuracy' ||
    classification === 'mistake' ||
    classification === 'blunder';

  // Detect valuable simultaneous attacks (fork)
  let forkTargetNames: string[] = [];
  if (isStandard && moverTargets.length >= 2) {
    try {
      const afterChess = new Chess(move.fenAfter);
      const rawTargets = moverTargets.map((sq) => ({ sq, piece: afterChess.get(sq) }));
      const targets: { sq: Square; piece: NonNullable<(typeof rawTargets)[number]['piece']> }[] = [];
      for (const item of rawTargets) {
        if (
          item.piece &&
          item.piece.color !== move.color &&
          (item.piece.type === 'k' || PIECE_VALUES[item.piece.type] >= 3)
        ) {
          targets.push({ sq: item.sq, piece: item.piece });
        }
      }
      if (targets.length >= 2) {
        forkTargetNames = targets.map((t) => `${PIECE_NAMES[t.piece.type]} (${t.sq})`);
        if (!isBadMove) {
          for (const t of targets.slice(0, 2)) {
            highlights[t.sq] = 'blue';
            arrows.push({ from: move.to, to: t.sq, color: 'blue' });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // Visual arrows & square highlights
  if (isBadMove) {
    const badColor: AnnotationColor = classification === 'inaccuracy' ? 'yellow' : 'red';
    highlights[move.to] = badColor;
    arrows.push({ from: move.from, to: move.to, color: badColor });

    if (bestFrom && bestTo && (bestFrom !== move.from || bestTo !== move.to)) {
      highlights[bestTo] = 'green';
      arrows.push({ from: bestFrom, to: bestTo, color: 'green' });
    }
    if (replyFrom && replyTo && cpLoss >= 90) {
      arrows.push({ from: replyFrom, to: replyTo, color: 'blue' });
      if (!highlights[replyTo]) highlights[replyTo] = 'blue';
    }
  } else {
    highlights[move.to] = 'green';
    arrows.push({ from: move.from, to: move.to, color: 'green' });
  }

  // Plain-English explanation & actionable coaching tip
  const lossPawns = (Math.round(cpLoss) / 100).toFixed(1);
  let explanation = '';
  let coachingTip = '';

  if (isCheckmate) {
    explanation = `Checkmate with ${move.san}! You trapped the opponent's King and won the game cleanly.`;
    coachingTip = 'Strong finish — always check forcing checks and mating nets first.';
  } else if (classification === 'brilliant') {
    explanation = `${move.san} is a Brilliant sacrifice! Giving up material breaks open defenses and creates a winning attack.`;
    coachingTip = 'Look for bold sacrifices when enemy pieces cannot defend the King.';
  } else if (classification === 'great') {
    explanation = `${move.san} is a Great move — the only strong reply in a sharp position.`;
    coachingTip = 'Calculating critical forcing lines helped you spot the one move that holds or wins.';
  } else if (classification === 'best' || classification === 'good') {
    if (forkTargetNames.length >= 2) {
      explanation = `Sharp tactic! ${movedPieceName} on ${move.to} forks ${forkTargetNames.slice(0, 2).join(' and ')}.`;
      coachingTip = 'Keep looking for double attacks where one move hits two targets at once.';
    } else if (isCastle) {
      explanation = `Great king safety! Castling tucks your King behind pawns and activates the Rook.`;
      coachingTip = 'Try to castle within the first 8–10 moves before opening the center.';
    } else if (move.promotion) {
      explanation = `Pawn promotion to ${PIECE_NAMES[move.promotion as PieceSymbol] || 'Queen'}! Massive material boost.`;
      coachingTip = 'Passed pawns become lethal weapons as pieces get traded off.';
    } else if (move.captured) {
      const capName = PIECE_NAMES[move.captured as PieceSymbol] || 'piece';
      explanation = `Clean capture of the ${capName} on ${move.to}${isCheck ? ' with check' : ''}. Keeps your position strong.`;
      coachingTip = 'Trading favorably or grabbing undefended material builds lasting advantages.';
    } else if (isCheck) {
      explanation = `${movedPieceName} delivers check on ${move.to}, forcing your opponent to react immediately.`;
      coachingTip = 'Forcing checks restrict your opponent’s options and seize the initiative.';
    } else if (CENTER_SQUARES.has(move.to) && (movedPieceType === 'p' || movedPieceType === 'n' || movedPieceType === 'b')) {
      explanation = `Strong positional move! ${move.san} fights for the center (${move.to}) and gives your pieces room.`;
      coachingTip = 'Controlling e4, d4, e5, and d5 helps every piece reach active squares faster.';
    } else if (movedPieceType === 'n' || movedPieceType === 'b') {
      explanation = `Solid piece move — ${move.san} brings your ${movedPieceName} into a more active square.`;
      coachingTip = classification === 'best'
        ? 'You matched Stockfish’s #1 choice in this position!'
        : 'Solid choice that maintains balance without weakening your structure.';
    } else {
      explanation =
        classification === 'best'
          ? `${move.san} is Stockfish’s top move here, keeping maximum pressure and solid defense.`
          : `${move.san} is a solid practical move that keeps your position healthy.`;
      coachingTip = 'Stay alert for opponent threats after every move before finalizing your plan.';
    }
  } else {
    // Inaccuracy / Mistake / Blunder
    const enemyMovedIntoMate =
      bestAfter?.mateIn !== undefined &&
      ((move.color === 'w' && bestAfter.mateIn < 0) ||
        (move.color === 'b' && bestAfter.mateIn > 0));
    const missedMate =
      bestBefore?.mateIn !== undefined &&
      ((move.color === 'w' && bestBefore.mateIn > 0) ||
        (move.color === 'b' && bestBefore.mateIn < 0));

    if (enemyMovedIntoMate && bestAfter?.mateIn !== undefined) {
      const mateSteps = Math.abs(bestAfter.mateIn);
      explanation = `Costly ${classification}! ${move.san} allows a forced checkmate in ${mateSteps} move${mateSteps === 1 ? '' : 's'}${replySan ? ` starting with ${replySan}` : ''}.`;
      coachingTip = bestSan
        ? `Play ${bestSan} (Green arrow) instead to guard your King and escape danger.`
        : 'Double-check checks around your King before making a quiet move.';
    } else if (missedMate) {
      explanation = `${move.san} misses a forced checkmate! You had a winning attack available (-${lossPawns} eval swing).`;
      coachingTip = bestSan
        ? `${bestSan} (Green arrow) started the winning mating attack!`
        : 'Look carefully for checks and captures when the enemy King looks exposed.';
    } else if (replySan && isStandard) {
      // Check if Stockfish's best reply captures something
      let replyCapturesText = '';
      try {
        const afterChess = new Chess(move.fenAfter);
        if (replyTo) {
          const victim = afterChess.get(replyTo as Square);
          if (victim && victim.color === move.color) {
            replyCapturesText = ` capturing your ${PIECE_NAMES[victim.type]} on ${replyTo}`;
          }
        }
      } catch {
        // ignore
      }
      explanation = `${
        classification === 'blunder'
          ? 'Big mistake!'
          : classification === 'mistake'
          ? 'Missed threat!'
          : 'Small slip!'
      } Playing ${move.san} drops about ${lossPawns} pawns of advantage because your opponent can respond with ${replySan}${replyCapturesText}.`;
      coachingTip = bestSan
        ? `Instead of the Red arrow (${move.san}), follow the Green arrow (${bestSan}) to stay ahead.`
        : 'Check what your opponent attacks next before committing your piece.';
    } else {
      explanation = `${move.san} is a ${classification}, losing ~${lossPawns} pawns of advantage compared to the strongest line.`;
      coachingTip = bestSan
        ? `Follow the Green arrow (${bestSan}) — it keeps better coordination and safety.`
        : 'Pause for a quick blunder check: is this square defended?';
    }
  }

  return {
    explanation,
    coachingTip,
    reviewHighlights: highlights,
    reviewArrows: arrows,
  };
}
