import React from 'react';
import { AnalyzedMove } from '../types/chess';

interface EvalChartProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

function clampEval(cp: number): number {
  return Math.max(-800, Math.min(800, cp));
}

export const EvalChart: React.FC<EvalChartProps> = ({ moves, currentPly, onSelectPly }) => {
  if (moves.length === 0) return null;

  const width = 320;
  const height = 84;
  const midY = height / 2;

  const points = [
    { ply: 0, cp: moves[0]?.evalBeforeCp ?? 0, classification: 'good' as const },
    ...moves.map((m) => ({
      ply: m.ply,
      cp: m.evalAfterCp,
      classification: m.classification,
    })),
  ];

  const coords = points.map((p, idx) => {
    const x = (idx / Math.max(1, points.length - 1)) * width;
    const norm = clampEval(p.cp) / 800; // -1..+1
    const y = midY - norm * (midY - 6);
    return { x, y, ...p };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${width} ${midY} L 0 ${midY} Z`;

  const currentPt = coords[Math.min(currentPly, coords.length - 1)];

  return (
    <div className="eval-chart-box">
      <div className="eval-chart-header">
        <span>Advantage Graph</span>
        <span className="muted-text">Click point to jump</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="eval-chart-svg"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const targetPly = Math.round(ratio * (points.length - 1));
          onSelectPly(targetPly);
        }}
      >
        <rect x="0" y="0" width={width} height={midY} fill="#1e293b" opacity="0.45" />
        <rect x="0" y={midY} width={width} height={midY} fill="#0b0f17" opacity="0.7" />
        <line x1="0" y1={midY} x2={width} y2={midY} stroke="#475569" strokeDasharray="3 3" strokeWidth="1" />

        <path d={areaPath} fill="#e2e8f0" opacity="0.28" />
        <path d={linePath} fill="none" stroke="#f8fafc" strokeWidth="1.7" />

        {coords.map((c) => {
          if (c.classification === 'blunder' || c.classification === 'mistake' || c.classification === 'brilliant') {
            const dotColor =
              c.classification === 'blunder'
                ? '#ef4444'
                : c.classification === 'mistake'
                ? '#f97316'
                : '#22d3ee';
            return <circle key={c.ply} cx={c.x} cy={c.y} r="2.7" fill={dotColor} />;
          }
          return null;
        })}

        {currentPt && (
          <>
            <line
              x1={currentPt.x}
              y1="0"
              x2={currentPt.x}
              y2={height}
              stroke="#38bdf8"
              strokeWidth="1.2"
              opacity="0.8"
            />
            <circle cx={currentPt.x} cy={currentPt.y} r="3.8" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.2" />
          </>
        )}
      </svg>
    </div>
  );
};
