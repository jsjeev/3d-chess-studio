import { ExoticPieceMap } from './fairyPieces';

export type VariantId = 'standard' | 'exotic_clash' | 'amazon_boss' | 'king_of_the_hill';

export interface VariantConfig {
  id: VariantId;
  name: string;
  description: string;
  fen: string;
  exoticPieces: ExoticPieceMap;
}

export const BOARD_VARIANTS: Record<VariantId, VariantConfig>;
export const HILL_SQUARES: Set<string>;
export function getVariantConfig(variantId?: string | null): VariantConfig;
