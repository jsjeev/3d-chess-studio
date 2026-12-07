import React, { useMemo, useRef } from 'react';
import { Square } from 'chess.js';
import { AnyPieceSymbol, createSafeChess, ExoticPieceMap } from '../../shared/fairyPieces';
import { AnnotationColor, BoardAnnotationArrow, BoardTheme, PlayerColor } from '../types/chess';
import { PieceSvg } from './PieceSvg';

export const ANNOTATION_HEX: Record<AnnotationColor, string> = {
  red: '#eb6150',
  green: '#81b64c',
  blue: '#52b0df',
  yellow: '#f7c631',
};

export function getAnnotationColorFromEvent(e: {
  shiftKey?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}): AnnotationColor {
  if (e.shiftKey) return 'green';
  if (e.altKey) return 'blue';
  if (e.ctrlKey || e.metaKey) return 'yellow';
  return 'red';
}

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
  highlightedSquares?: Record<string, AnnotationColor>;
  drawnArrows?: BoardAnnotationArrow[];
  interactive: boolean;
  onSquareClick: (square: Square) => void;
  onToggleHighlight?: (square: string, color: AnnotationColor) => void;
  onToggleArrow?: (from: string, to: string, color: AnnotationColor) => void;
  onClearAnnotations?: () => void;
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
  highlightedSquares = {},
  drawnArrows = [],
  interactive,
  onSquareClick,
  onToggleHighlight,
  onToggleArrow,
  onClearAnnotations,
}) => {
  const rightDownSqRef = useRef<string | null>(null);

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

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const sqBtn = el?.closest('[data-square]') as HTMLElement | null;
    return sqBtn?.dataset.square || null;
  };

  const allArrows: { from: string; to: string; hex: string; key: string }[] = [
    ...drawnArrows.map((a, idx) => ({
      from: a.from,
      to: a.to,
      hex: ANNOTATION_HEX[a.color],
      key: `drawn-${idx}-${a.from}-${a.to}-${a.color}`,
    })),
    ...(bestMoveArrow
      ? [{ from: bestMoveArrow.from, to: bestMoveArrow.to, hex: '#22c55e', key: 'best-move' }]
      : []),
  ];

  return (
    <div
      className="board-2d-stage"
      aria-label="2D Chess Board"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="board-2d-frame" style={{ backgroundColor: theme.frameColor }}>
        <div
          className="board-2d-grid-wrap"
          onPointerDown={(e) => {
            if (e.button === 2) {
              rightDownSqRef.current = getSquareFromPoint(e.clientX, e.clientY);
            } else if (e.button === 0) {
              onClearAnnotations?.();
            }
          }}
          onPointerUp={(e) => {
            if (e.button !== 2) return;
            const fromSq = rightDownSqRef.current;
            rightDownSqRef.current = null;
            if (!fromSq) return;
            const toSq = getSquareFromPoint(e.clientX, e.clientY) || fromSq;
            const color = getAnnotationColorFromEvent(e);
            if (fromSq === toSq) {
              onToggleHighlight?.(fromSq, color);
            } else {
              onToggleArrow?.(fromSq, toSq, color);
            }
          }}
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
                const hlColor = highlightedSquares[sq];
                const legalCapture = legalMap.get(sq);
                const hasLegalDot = legalMap.has(sq);

                return (
                  <button
                    key={sq}
                    type="button"
                    data-square={sq}
                    onClick={() => {
                      if (interactive) onSquareClick(sq);
                    }}
                    className={`mini-square ${isSelected ? 'is-selected' : ''} ${
                      isLast ? 'is-last' : ''
                    } ${isCheck ? 'is-check' : ''}`}
                    style={{
                      backgroundColor: isLight ? theme.lightSquare : theme.darkSquare,
                    }}
                    title={sq}
                  >
                    {hlColor && (
                      <span
                        className="square-annotation-overlay"
                        style={{ backgroundColor: ANNOTATION_HEX[hlColor] }}
                      />
                    )}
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

          {allArrows.length > 0 && (
            <svg className="mini-arrow-overlay" viewBox="0 0 100 100">
              <defs>
                {(['red', 'green', 'blue', 'yellow'] as AnnotationColor[]).map((c) => (
                  <marker
                    key={c}
                    id={`board2d-arrow-${c}`}
                    markerWidth="4"
                    markerHeight="4"
                    refX="2.4"
                    refY="2"
                    orient="auto"
                  >
                    <path d="M0,0 L4,2 L0,4 Z" fill={ANNOTATION_HEX[c]} />
                  </marker>
                ))}
                <marker
                  id="board2d-arrow-best"
                  markerWidth="4"
                  markerHeight="4"
                  refX="2.4"
                  refY="2"
                  orient="auto"
                >
                  <path d="M0,0 L4,2 L0,4 Z" fill="#22c55e" />
                </marker>
              </defs>
              {allArrows.map((arr) => {
                const p1 = squareToPercent(arr.from);
                const p2 = squareToPercent(arr.to);
                const dx = p2.x - p1.x;
                const dy = p2.y - p1.y;
                const len = Math.hypot(dx, dy) || 1;
                const ux = dx / len;
                const uy = dy / len;
                const markerKey =
                  arr.key === 'best-move'
                    ? 'best'
                    : (Object.keys(ANNOTATION_HEX).find(
                        (k) => ANNOTATION_HEX[k as AnnotationColor] === arr.hex
                      ) ?? 'red');
                return (
                  <line
                    key={arr.key}
                    x1={p1.x + ux * 1.4}
                    y1={p1.y + uy * 1.4}
                    x2={p2.x - ux * 2.2}
                    y2={p2.y - uy * 2.2}
                    stroke={arr.hex}
                    strokeWidth="2.3"
                    strokeOpacity="0.86"
                    strokeLinecap="round"
                    markerEnd={`url(#board2d-arrow-${markerKey})`}
                  />
                );
              })}
            </svg>
          )}
        </div>
      </div>
    </div>
  );
};
