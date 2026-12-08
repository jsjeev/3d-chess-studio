import { Color } from 'chess.js';
import { AnyPieceSymbol, ExoticPieceMap } from './fairyPieces';

export type ExtremeBoardPowerId =
  | 'claim_turn'
  | 'flip_turn'
  | 'promote_pawns'
  | 'royal_escort'
  | 'amazon_swarm'
  | 'nightrider_cavalry'
  | 'dragon_squadron'
  | 'steal_piece'
  | 'meteor_strike'
  | 'clear_enemy'
  | 'resurrect_army'
  | 'god_ascension'
  | 'god_snap'
  | 'god_fortress'
  | 'god_swap_armies'
  | 'god_judgment';

export type StaffMatchPowerId = ExtremeBoardPowerId | 'add_time' | 'drain_clock' | 'smite_clock';

export function applyExtremeBoardPower(
  fen: string,
  exoticPieces: ExoticPieceMap | undefined,
  options: {
    power: ExtremeBoardPowerId;
    targetColor?: Color | null;
    actorLabel?: string;
  }
): { fen: string; exoticPieces: ExoticPieceMap; notice: string } | { error: string };

export function applySingleBoardPieceEdit(
  fen: string,
  exoticPieces: ExoticPieceMap | undefined,
  options: {
    action: 'add' | 'remove';
    square: string;
    pieceType?: AnyPieceSymbol;
    color?: Color;
    actorLabel?: string;
    allowExotic?: boolean;
  }
): { fen: string; exoticPieces: ExoticPieceMap; notice: string } | { error: string };
