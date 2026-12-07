import React, { useMemo } from 'react';
import { Chess, Square } from 'chess.js';
import { AnyPieceSymbol, ExoticPieceMap } from '../../shared/fairyPieces';
import { BoardTheme, PlayerColor } from '../types/chess';
import { PieceSvg } from './PieceSvg';

interface ChessBoard2DProps {
  fen: string;
  exoticPieces?: ExoticPieceMap;
  orientation: PlayerColor;
  theme: BoardTheme;
  selectedSquare: Square | null;
  legalMoves: { to: Square; isCapture: boolean }[];
  lastMove: { from: string; to: string } | null;
  checkSquare: Square | null;
  bestMoveArrow: { from: string; to: string } | null;
  interactive: boolean;
  onSquareClick: (square: Square) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const ChessBoard2D: React.FC<ChessBoard2DProps> = ({
  fen,
  exoticPieces = {},
  orientation,
  theme,
  selectedSquare,
  legalMoves,
  lastMove,
  checkSquare,
  bestMoveArrow,
  interactive,
  onSquareClick,
}) => {
  const piecesMap = useMemo(() => {
    const chess = new Chess(fen);
    const board = chess.board();
    const map = new Map<Square, { type: AnyPieceSymbol; color: 'w' | 'b' }>();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const sq = `${FILES[f]}${RANKS[r]}` as Square;
        const exotic = exoticPieces?.[sq];
        if (exotic) {
          map.set(sq, { type: exotic.type, color: exotic.color });
          continue;
        }
        const cell = board[r][f];
        if (cell) {
          map.set(sq, { type: cell.type, color: cell.color });
        }
      }
    }
    return map;
  }, [fen, exoticPieces]);

  const legalMap = useMemo(() => {
    const m = new Map<Square, boolean>();
    for (const lm of legalMoves) m.set(lm.to, lm.isCapture);
    return m;
  }, [legalMoves]);

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  const squareToPercent = (sq: string) => {
    const f = sq[0] as (typeof FILES)[number];
    const r = sq[1] as (typeof RANKS)[number];
    const col = displayFiles.indexOf(f);
    const row = displayRanks.indexOf(r);
    return {
      x: (col + 0.5) * 12.5,
      y: (row + 0.5) * 12.5,
    };
  };

  return (
    <div className="board-2d-stage" aria-label="2D Chess Board">
      <div
        className="board-2d-frame"
        style={{ backgroundColor: theme.frameColor }}
      >
        <div className="board-2d-grid-wrap">
          <div className="mini-board-grid">
            {displayRanks.map((rank, rowIdx) =>
              displayFiles.map((file, colIdx) => {
                const sq = `${file}${rank}` as Square;
                const fileCode = file.charCodeAt(0) - 97;
                const rankCode = parseInt(rank, 10) - 1;
                const isLight = (fileCode + rankCode) % 2 === 1;
                const piece = piecesMap.get(sq);
                const isSelected = selectedSquare === sq;
                const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
                const isCheck = checkSquare === sq;
                const legalCapture = legalMap.get(sq);
                const hasLegalDot = legalMap.has(sq);

                return (
                  <button
                    key={sq}
                    type="button"
                    disabled={!interactive}
                    onClick={() => interactive && onSquareClick(sq)}
                    className={`mini-square ${isSelected ? 'is-selected' : ''} ${
                      isLast ? 'is-last' : ''
                    } ${isCheck ? 'is-check' : ''}`}
                    style={{
                      backgroundColor: isLight ? theme.lightSquare : theme.darkSquare,
                    }}
                    title={sq}
                  >
                    {colIdx === 0 && (
                      <span
                        className="board2d-coord board2d-coord-rank"
                        style={{ color: isLight ? theme.darkSquare : theme.lightSquare }}
                      >
                        {rank}
                      </span>
                    )}
                    {rowIdx === 7 && (
                      <span
                        className="board2d-coord board2d-coord-file"
                        style={{ color: isLight ? theme.darkSquare : theme.lightSquare }}
                      >
                        {file}
                      </span>
                    )}

                    {hasLegalDot && !legalCapture && <span className="mini-legal-dot" />}
                    {hasLegalDot && legalCapture && <span className="mini-legal-ring" />}

                    {piece && (
                      <span className="mini-piece">
                        <PieceSvg type={piece.type} color={piece.color} />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {bestMoveArrow && (
            <svg className="mini-arrow-overlay" viewBox="0 0 100 100">
              <defs>
                <marker
                  id="board2d-best-arrow"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 Z" fill="#22c55e" />
                </marker>
              </defs>
              {(() => {
                const p1 = squareToPercent(bestMoveArrow.from);
                const p2 = squareToPercent(bestMoveArrow.to);
                return (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#22c55e"
                    strokeWidth="2.4"
                    strokeOpacity="0.9"
                    strokeLinecap="round"
                    markerEnd="url(#board2d-best-arrow)"
                  />
                );
              })()}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};
