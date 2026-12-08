import { ExoticPieceMap } from './fairyPieces';

export type VariantId =
  | 'standard'
  | 'exotic_clash'
  | 'amazon_boss'
  | 'king_of_the_hill'
  | 'three_check'
  | 'atomic'
  | 'horde'
  | 'chess960';

export interface VariantConfig {
  id: VariantId;
  name: string;
  description: string;
  fen: string;
  exoticPieces: ExoticPieceMap;
}

export const BOARD_VARIANTS: Record<VariantId, VariantConfig>;
export const HILL_SQUARES: Set<string>;
export function generateChess960Fen(): string;
export function getVariantConfig(variantId?: string | null): VariantConfig;
export function getVariantLegalMoves(
  fen: string,
  exoticPieces?: ExoticPieceMap,
  square?: string | null,
  variantId?: string | null
): {
  from: string;
  to: string;
  piece: string;
  color: 'w' | 'b';
  captured: string | null;
  promotion: string | null;
  san?: string;
  flags: string;
}[];
export function applyVariantMove(
  fen: string,
  exoticPieces: ExoticPieceMap | undefined,
  from: string,
  to: string,
  promotion: string | undefined,
  variantId: string | undefined,
  checkCounts?: { w: number; b: number }
): {
  fen: string;
  exoticPieces: ExoticPieceMap;
  move: {
    from: string;
    to: string;
    color: 'w' | 'b';
    piece: string;
    captured?: string;
    promotion?: string;
    flags: string;
    san: string;
  };
  gameOver: { result: '1-0' | '0-1' | '1/2-1/2'; reason: string } | null;
  checkCounts: { w: number; b: number };
} | null;
