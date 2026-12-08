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

function sqCoords(sq: string): [number, number] {
  return [sq.charCodeAt(0) - 97, Number(sq[1]) - 1];
}

function toSq(fileIdx: number, rankIdx: number): Square | null {
  if (fileIdx < 0 || fileIdx > 7 || rankIdx < 0 || rankIdx > 7) return null;
  return `${String.fromCharCode(97 + fileIdx)}${rankIdx + 1}` as Square;
}

function getSquaresAttackedByPiece(chess: Chess, fromSquare: Square, pieceColor: Color): Square[] {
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

function detectPinOrSkewer(
  chess: Chess,
  fromSq: Square,
  moverColor: Color,
  pieceType: PieceSymbol
): { kind: 'pin' | 'skewer'; pinnedSq: Square; pinnedType: PieceSymbol; backSq: Square; backType: PieceSymbol } | null {
  if (pieceType !== 'b' && pieceType !== 'r' && pieceType !== 'q') return null;
  const dirs: [number, number][] = [];
  if (pieceType === 'r' || pieceType === 'q') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
  if (pieceType === 'b' || pieceType === 'q') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);

  const [f0, r0] = sqCoords(fromSq);
  for (const [df, dr] of dirs) {
    let first: { sq: Square; type: PieceSymbol } | null = null;
    for (let step = 1; step < 8; step++) {
      const sq = toSq(f0 + df * step, r0 + dr * step);
      if (!sq) break;
      const pc = chess.get(sq);
      if (!pc) continue;
      if (pc.color === moverColor) break;
      if (!first) {
        first = { sq, type: pc.type };
      } else {
        if (pc.type === 'k' || PIECE_VALUES[pc.type] > PIECE_VALUES[first.type]) {
          return {
            kind: 'pin',
            pinnedSq: first.sq,
            pinnedType: first.type,
            backSq: sq,
            backType: pc.type,
          };
        }
        if (PIECE_VALUES[first.type] >= 5 && PIECE_VALUES[pc.type] >= 3) {
          return {
            kind: 'skewer',
            pinnedSq: first.sq,
            pinnedType: first.type,
            backSq: sq,
            backType: pc.type,
          };
        }
        break;
      }
    }
  }
  return null;
}

function detectPassedPawn(chess: Chess, sq: Square, moverColor: Color): boolean {
  const [f, r] = sqCoords(sq);
  const dir = moverColor === 'w' ? 1 : -1;
  for (let nr = r + dir; nr >= 0 && nr <= 7; nr += dir) {
    for (let nf = f - 1; nf <= f + 1; nf++) {
      const checkSq = toSq(nf, nr);
      if (!checkSq) continue;
      const pc = chess.get(checkSq);
      if (pc && pc.color !== moverColor && pc.type === 'p') {
        return false;
      }
    }
  }
  return true;
}

function detectOpenFileRook(chess: Chess, sq: Square): { open: boolean; semiOpen: boolean; onSeventh: boolean } {
  const [f, r] = sqCoords(sq);
  let whitePawns = 0;
  let blackPawns = 0;
  for (let rr = 0; rr < 8; rr++) {
    const checkSq = toSq(f, rr);
    if (!checkSq) continue;
    const pc = chess.get(checkSq);
    if (pc && pc.type === 'p') {
      if (pc.color === 'w') whitePawns++;
      else blackPawns++;
    }
  }
  return {
    open: whitePawns === 0 && blackPawns === 0,
    semiOpen: whitePawns + blackPawns === 1,
    onSeventh: r === 6 || r === 1,
  };
}

function detectHangingFriendlyTargets(chessAfter: Chess, moverColor: Color): { sq: Square; type: PieceSymbol; attackerFrom: Square }[] {
  // Note: chessAfter already has opponent on turn!
  const oppMoves = chessAfter.moves({ verbose: true });
  const hanging: { sq: Square; type: PieceSymbol; attackerFrom: Square }[] = [];
  for (const om of oppMoves) {
    if (!om.captured || om.captured === 'p') continue;
    const pc = chessAfter.get(om.to as Square);
    if (!pc || pc.color !== moverColor) continue;
    // Clone after capture to see if mover can recapture cleanly
    try {
      const test = new Chess(chessAfter.fen());
      test.move({ from: om.from, to: om.to, promotion: om.promotion });
      const recaptures = test.moves({ verbose: true }).filter((rm) => rm.to === om.to);
      if (recaptures.length === 0 || PIECE_VALUES[pc.type] > PIECE_VALUES[om.piece]) {
        hanging.push({ sq: om.to as Square, type: pc.type, attackerFrom: om.from as Square });
      }
    } catch {
      // ignore
    }
  }
  return hanging;
}

export interface MoveCoachFeedback {
  explanation: string;
  coachingTip: string;
  reviewHighlights: Record<string, AnnotationColor>;
  reviewArrows: BoardAnnotationArrow[];
  tacticalMotifs: string[];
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
  const tacticalMotifs: string[] = [];

  const fenParts = move.fenBefore.split(' ');
  const isStandard = !move.exoticBefore || Object.keys(move.exoticBefore).length === 0;
  let movedPieceName = 'Piece';
  let moverTargets: Square[] = [];
  let movedPieceType: PieceSymbol = 'p';
  const isCheck = move.san.includes('+');
  const isCheckmate = move.san.includes('#');
  const isCastle = move.flags.includes('k') || move.flags.includes('q');
  const isBadMove =
    classification === 'inaccuracy' ||
    classification === 'mistake' ||
    classification === 'blunder';

  let pinInfo: ReturnType<typeof detectPinOrSkewer> = null;
  let isPassedPawn = false;
  let rookInfo: ReturnType<typeof detectOpenFileRook> | null = null;
  let hangingPieces: ReturnType<typeof detectHangingFriendlyTargets> = [];
  let uncastledLate = false;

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
      pinInfo = detectPinOrSkewer(afterChess, move.to as Square, move.color, movedPieceType);
      if (movedPieceType === 'p') {
        isPassedPawn = detectPassedPawn(afterChess, move.to as Square, move.color);
      }
      if (movedPieceType === 'r') {
        rookInfo = detectOpenFileRook(afterChess, move.to as Square);
      }
      if (isBadMove) {
        hangingPieces = detectHangingFriendlyTargets(afterChess, move.color);
      }
      const kingSq = move.color === 'w' ? 'e1' : 'e8';
      const kingPiece = afterChess.get(kingSq as Square);
      uncastledLate = Boolean(
        move.moveNumber >= 10 &&
          !isCastle &&
          kingPiece &&
          kingPiece.type === 'k' &&
          kingPiece.color === move.color
      );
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
        tacticalMotifs.push('Double Attack / Fork');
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

  if (pinInfo) {
    tacticalMotifs.push(pinInfo.kind === 'pin' ? 'Pin' : 'Skewer');
    if (!isBadMove) {
      highlights[pinInfo.pinnedSq] = 'yellow';
      highlights[pinInfo.backSq] = 'blue';
      arrows.push({ from: move.to, to: pinInfo.backSq, color: 'blue' });
    }
  }
  if (isPassedPawn) tacticalMotifs.push('Passed Pawn');
  if (rookInfo?.open) tacticalMotifs.push('Open File');
  if (rookInfo?.onSeventh) tacticalMotifs.push('7th-Rank Invasion');
  if (hangingPieces.length > 0) tacticalMotifs.push('Piece Left Vulnerable');
  if (isCastle) tacticalMotifs.push('King Castled');
  if (isCheckmate) tacticalMotifs.push('Checkmate');
  else if (isCheck) tacticalMotifs.push('Check');

  // Visual arrows & square highlights
  if (isBadMove) {
    const badColor: AnnotationColor = classification === 'inaccuracy' ? 'yellow' : 'red';
    highlights[move.to] = badColor;
    arrows.push({ from: move.from, to: move.to, color: badColor });

    if (bestFrom && bestTo && (bestFrom !== move.from || bestTo !== move.to)) {
      highlights[bestTo] = 'green';
      arrows.push({ from: bestFrom, to: bestTo, color: 'green' });
    }
    if (replyFrom && replyTo && cpLoss >= 75) {
      arrows.push({ from: replyFrom, to: replyTo, color: 'blue' });
      if (!highlights[replyTo]) highlights[replyTo] = 'blue';
    } else if (hangingPieces[0]) {
      arrows.push({ from: hangingPieces[0].attackerFrom, to: hangingPieces[0].sq, color: 'blue' });
      highlights[hangingPieces[0].sq] = 'blue';
    }
  } else {
    highlights[move.to] = 'green';
    arrows.push({ from: move.from, to: move.to, color: 'green' });
  }

  const pvLineText = bestBefore?.pvSan?.slice(0, 4).join(' ');
  const replyLineText = bestAfter?.pvSan?.slice(0, 4).join(' ');
  const lossPawns = (Math.round(cpLoss) / 100).toFixed(1);
  let explanation = '';
  let coachingTip = '';

  if (isCheckmate) {
    explanation = `Checkmate with ${move.san}! You sealed off every escape square and concluded the attack decisively.`;
    coachingTip = 'Sharp finishing technique — prioritize forcing checks around an exposed King.';
  } else if (classification === 'brilliant') {
    explanation = `${move.san} is a Brilliant sacrifice! Giving up material shatters enemy coordination and creates decisive threats${
      pvLineText ? ` along ${pvLineText}` : ''
    }.`;
    coachingTip = 'Dynamic sacrifices shine when your remaining pieces swarm the weakened King.';
  } else if (classification === 'great') {
    explanation = `${move.san} is a Great move — the single strongest resource in a razor-sharp position.`;
    coachingTip = 'Careful calculation under tension helped you find the only move that keeps control.';
  } else if (classification === 'best' || classification === 'good') {
    if (forkTargetNames.length >= 2) {
      explanation = `Lethal fork! ${movedPieceName} on ${move.to} hits ${forkTargetNames.slice(0, 2).join(' and ')} simultaneously.`;
      coachingTip = 'Double attacks force material concessions whenever enemy pieces are loosely defended.';
    } else if (pinInfo) {
      explanation = `${
        pinInfo.kind === 'pin' ? 'Strong pin!' : 'Sharp skewer!'
      } ${movedPieceName} on ${move.to} paralyzes Black/White's ${PIECE_NAMES[pinInfo.pinnedType]} on ${pinInfo.pinnedSq} in front of the ${PIECE_NAMES[pinInfo.backType]} on ${pinInfo.backSq}.`;
      coachingTip = 'Pile additional attackers onto pinned pieces — they often cannot escape.';
    } else if (isPassedPawn) {
      explanation = `Dangerous passed pawn advance! ${move.san} pushes ahead with no opposing pawns left to block its path to promotion.`;
      coachingTip = 'Push passed pawns with Rook support from behind to tie down enemy pieces.';
    } else if (rookInfo?.open) {
      explanation = `Text-book Rook activity! ${move.san} seizes control of an open file${
        rookInfo.onSeventh ? ' and infiltrates the 7th rank' : ''
      }.`;
      coachingTip = 'Rooks belong on open files and the 7th rank where they pressure pawns and the King.';
    } else if (isCastle) {
      explanation = `Excellent king safety! Castling tucks your King behind a healthy pawn shield and connects your Rooks.`;
      coachingTip = 'Prioritizing king safety early lets you launch central strikes without back-rank worries.';
    } else if (move.promotion) {
      explanation = `Decisive promotion to ${PIECE_NAMES[move.promotion as PieceSymbol] || 'Queen'}!`;
      coachingTip = 'Convert endgame passed pawns aggressively when enemy heavy pieces are distracted.';
    } else if (move.captured) {
      const capName = PIECE_NAMES[move.captured as PieceSymbol] || 'piece';
      explanation = `Clean capture of the ${capName} on ${move.to}${isCheck ? ' with check' : ''}. Keeps your army smoothly coordinated.`;
      coachingTip = 'Simplifying or claiming hanging material consolidates a lasting advantage.';
    } else if (isCheck) {
      explanation = `${movedPieceName} checks on ${move.to}, forcing your opponent’s King to spend a tempo defending.`;
      coachingTip = 'Forcing checks maintain the initiative and limit defensive options.';
    } else if (CENTER_SQUARES.has(move.to) && (movedPieceType === 'p' || movedPieceType === 'n' || movedPieceType === 'b')) {
      explanation = `Commanding central play! ${move.san} claims space on ${move.to} and opens key diagonals and outposts.`;
      coachingTip = 'Controlling e4/d4/e5/d5 creates natural squares for Knights and Bishops alike.';
    } else {
      explanation =
        classification === 'best'
          ? `${move.san} is Stockfish’s #1 move here, improving coordination${pvLineText ? ` (ideal line: ${pvLineText})` : ''}.`
          : `${move.san} is a practical choice that preserves balance${uncastledLate ? ', though castling soon is advisable' : ''}.`;
      coachingTip = uncastledLate
        ? 'Your King is still in the center past move 10 — look for a safe moment to castle.'
        : 'Keep checking for opponent counterplay before committing your pieces deeper.';
    }
  } else {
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
      explanation = `Costly ${classification}! ${move.san} walks into a forced mate in ${mateSteps}${
        replySan ? ` starting with ${replySan}` : ''
      }.`;
      coachingTip = bestSan
        ? `Play ${bestSan} (Green arrow${pvLineText ? `: ${pvLineText}` : ''}) to defend your King safely.`
        : 'Always scan checks and mating nets around your King first.';
    } else if (missedMate) {
      explanation = `${move.san} misses a forced checkmate! You had a decisive mating attack (-${lossPawns} pawn swing).`;
      coachingTip = bestSan
        ? `${bestSan} (Green arrow) unleashed the winning attack${pvLineText ? `: ${pvLineText}` : ''}.`
        : 'Check forcing captures and checks first when enemy King defenders are few.';
    } else if (hangingPieces.length > 0) {
      const victim = hangingPieces[0];
      explanation = `Tactical oversight! ${move.san} leaves your ${PIECE_NAMES[victim.type]} on ${victim.sq} vulnerable (${
        replyLineText ? `refutation: ${replyLineText}` : `drops ~${lossPawns} pawns`
      }).`;
      coachingTip = bestSan
        ? `Play ${bestSan} (Green arrow) to protect your ${PIECE_NAMES[victim.type]} and stay solid.`
        : 'Before finalizing a move, check whether every piece remains adequately defended.';
    } else if (replySan && isStandard) {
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
          ? 'Critical blunder!'
          : classification === 'mistake'
          ? 'Clear mistake!'
          : 'Slight inaccuracy!'
      } ${move.san} concedes ~${lossPawns} pawns because of ${replySan}${replyCapturesText}${
        replyLineText ? ` (${replyLineText})` : ''
      }.`;
      coachingTip = bestSan
        ? `Green arrow shows ${bestSan}${pvLineText ? ` → ${pvLineText}` : ''}, keeping the position under control.`
        : 'Pause for a quick threat scan on what your opponent attacks after your move.';
    } else {
      explanation = `${move.san} slips ~${lossPawns} pawns of advantage compared to the top engine plan.`;
      coachingTip = bestSan
        ? `Follow ${bestSan} (Green arrow) for stronger piece coordination.`
        : 'Double-check king safety and loose pieces before committing.';
    }
  }

  return {
    explanation,
    coachingTip,
    reviewHighlights: highlights,
    reviewArrows: arrows,
    tacticalMotifs,
  };
}
