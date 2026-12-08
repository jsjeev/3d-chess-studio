import React, { useMemo, useState } from 'react';
import { Square } from 'chess.js';
import { Minimize2, Maximize2, Compass } from 'lucide-react';
import { AnyPieceSymbol, createSafeChess, ExoticPieceMap } from '../../shared/fairyPieces';
import { AnnotationColor, BoardAnnotationArrow, BoardTheme, PlayerColor } from '../types/chess';
import { ANNOTATION_HEX } from './ChessBoard2D';
import { PieceSvg } from './PieceSvg';

interface MiniChessBoardProps {
  fen: string;
  exoticPieces?: ExoticPieceMap;
  orientation: PlayerColor;
  theme: BoardTheme;
  selectedSquare: Square | null;
  legalMoves: { to: Square; isCapture: boolean }[];
  lastMove: { from: string; to: string } | null;
  checkSquare: Square | null;
  bestMoveArrow: { from: string; to: string } | null;
  highlightedSquares?: Record<string, AnnotationColor>;
  drawnArrows?: BoardAnnotationArrow[];
  interactive: boolean;
  onSquareClick: (square: Square) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const MiniChessBoard: React.FC<MiniChessBoardProps> = ({
  fen,
  exoticPieces = {},
  orientation,
  theme,
  selectedSquare,
  legalMoves,
  lastMove,
  checkSquare,
  bestMoveArrow,
  highlightedSquares = {},
  drawnArrows = [],
  interactive,
  onSquareClick,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [sizeMode, setSizeMode] = useState<'xs' | 'sm' | 'md' | 'lg'>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 768 ? 'xs' : 'md'
  );

  const boardSizePx =
    sizeMode === 'xs' ? 124 : sizeMode === 'sm' ? 168 : sizeMode === 'md' ? 224 : 280;

  const piecesMap = useMemo(() => {
    const chess = createSafeChess(fen);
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
    <div className="mini-board-dock" aria-label="2D Corner Mini Chessboard">
      <div className="mini-board-header">
        <div className="mini-board-title">
          <Compass size={13} />
          <span>2D Radar ({orientation === 'w' ? 'White' : 'Black'})</span>
        </div>
        <div className="mini-board-actions">
          {!collapsed && (
            <button
              type="button"
              className="mini-icon-btn"
              title="Cycle 2D board size"
              onClick={() =>
                setSizeMode((prev) =>
                  prev === 'xs' ? 'sm' : prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'xs'
                )
              }
            >
              {sizeMode.toUpperCase()}
            </button>
          )}
          <button
            type="button"
            className="mini-icon-btn"
            title={collapsed ? 'Expand 2D board' : 'Minimize 2D board'}
            onClick={() => setCollapsed((c) => !c)}
          >
            {collapsed ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div
          className="mini-board-grid-wrap"
          style={{ width: boardSizePx, height: boardSizePx }}
        >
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
                        className="mini-coord mini-coord-rank"
                        style={{ color: isLight ? theme.darkSquare : theme.lightSquare }}
                      >
                        {rank}
                      </span>
                    )}
                    {rowIdx === 7 && (
                      <span
                        className="mini-coord mini-coord-file"
                        style={{ color: isLight ? theme.darkSquare : theme.lightSquare }}
                      >
                        {file}
                      </span>
                    )}

                    {hasLegalDot && !legalCapture && <span className="mini-legal-dot" />}
                    {hasLegalDot && legalCapture && <span className="mini-legal-ring" />}
                    {highlightedSquares[sq] && (
                      <span
                        className="square-annotation-overlay"
                        style={{ backgroundColor: ANNOTATION_HEX[highlightedSquares[sq]] }}
                      />
                    )}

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

          {(bestMoveArrow || drawnArrows.length > 0) && (
            <svg className="mini-arrow-overlay" viewBox="0 0 100 100">
              <defs>
                <marker
                  id="mini-best-arrow"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.5"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 Z" fill="#22c55e" />
                </marker>
                {(['red', 'green', 'blue', 'yellow'] as AnnotationColor[]).map((c) => (
                  <marker
                    key={c}
                    id={`mini-ann-arrow-${c}`}
                    markerWidth="4"
                    markerHeight="4"
                    refX="2.5"
                    refY="2"
                    orient="auto"
                  >
                    <path d="M0,0 L4,2 L0,4 Z" fill={ANNOTATION_HEX[c]} />
                  </marker>
                ))}
              </defs>
              {drawnArrows.map((arr, idx) => {
                const p1 = squareToPercent(arr.from);
                const p2 = squareToPercent(arr.to);
                return (
                  <line
                    key={`${arr.from}-${arr.to}-${idx}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={ANNOTATION_HEX[arr.color]}
                    strokeWidth="2.8"
                    strokeOpacity="0.9"
                    strokeLinecap="round"
                    markerEnd={`url(#mini-ann-arrow-${arr.color})`}
                  />
                );
              })}
              {bestMoveArrow && (() => {
                const p1 = squareToPercent(bestMoveArrow.from);
                const p2 = squareToPercent(bestMoveArrow.to);
                return (
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#22c55e"
                    strokeWidth="2.8"
                    strokeOpacity="0.88"
                    strokeLinecap="round"
                    markerEnd="url(#mini-best-arrow)"
                  />
                );
              })()}
            </svg>
          )}
        </div>
      )}
    </div>
  );
};
