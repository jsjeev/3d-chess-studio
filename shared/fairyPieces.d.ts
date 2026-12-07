import { Color, PieceSymbol, Square } from 'chess.js';

export type ExoticPieceSymbol = 'a' | 'c' | 'm' | 'g' | 'u' | 'd' | 'h';
export type AnyPieceSymbol = PieceSymbol | ExoticPieceSymbol;

export interface ExoticPieceInfo {
  type: ExoticPieceSymbol;
  name: string;
  combo: string;
  description: string;
}

export type ExoticPieceMap = Record<string, { type: ExoticPieceSymbol; color: Color }>;

export interface HybridMove {
  from: Square;
  to: Square;
  piece: AnyPieceSymbol;
  color: Color;
  captured: AnyPieceSymbol | null;
  promotion?: string | null;
  san?: string;
  flags: string;
}

export const EXOTIC_PIECES: Record<ExoticPieceSymbol, ExoticPieceInfo>;
export const EXOTIC_SYMBOLS: Set<string>;
export const STANDARD_SYMBOLS: Set<string>;

export function createSafeChess(fen?: string): import('chess.js').Chess;
export function isExoticType(type: string): type is ExoticPieceSymbol;
export function isInCheckHybrid(fen: string, exoticPieces?: ExoticPieceMap, colorOverride?: Color | null): boolean;
export function getHybridLegalMoves(fen: string, exoticPieces?: ExoticPieceMap, square?: Square | null): HybridMove[];
export function applyHybridMove(
  fen: string,
  exoticPieces: ExoticPieceMap,
  from: Square,
  to: Square,
  promotion?: Exclude<PieceSymbol, 'p' | 'k'>
): {
  fen: string;
  exoticPieces: ExoticPieceMap;
  move: {
    from: Square;
    to: Square;
    color: Color;
    piece: AnyPieceSymbol;
    captured?: AnyPieceSymbol;
    promotion?: string;
    flags: string;
    san: string;
  };
  gameOver: { result: '1-0' | '0-1' | '1/2-1/2'; reason: string } | null;
} | null;
