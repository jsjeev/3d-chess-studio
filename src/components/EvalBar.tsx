import React from 'react';
import { cpToWinPercent } from '../engine/analyzer';
import { PlayerColor } from '../types/chess';

interface EvalBarProps {
  scoreCp: number;
  mateIn?: number;
  orientation: PlayerColor;
}

export const EvalBar: React.FC<EvalBarProps> = ({ scoreCp, mateIn, orientation }) => {
  let whitePercent = cpToWinPercent(scoreCp);
  if (mateIn !== undefined) {
    if (mateIn === 0) {
      whitePercent = scoreCp >= 0 ? 100 : 0;
    } else {
      whitePercent = mateIn > 0 ? 100 : 0;
    }
  }

  const label =
    mateIn !== undefined
      ? mateIn === 0
        ? '#'
        : `M${Math.abs(mateIn)}`
      : `${scoreCp >= 0 ? '+' : ''}${(scoreCp / 100).toFixed(1)}`;

  const whiteAdvantage =
    mateIn !== undefined ? (mateIn === 0 ? scoreCp >= 0 : mateIn > 0) : scoreCp >= 0;

  return (
    <div className="eval-bar-shell" title={`Evaluation: ${label}`}>
      <div className="eval-bar-track">
        {orientation === 'w' ? (
          <>
            <div className="eval-bar-black" style={{ height: `${100 - whitePercent}%` }} />
            <div className="eval-bar-white" style={{ height: `${whitePercent}%` }} />
          </>
        ) : (
          <>
            <div className="eval-bar-white" style={{ height: `${whitePercent}%` }} />
            <div className="eval-bar-black" style={{ height: `${100 - whitePercent}%` }} />
          </>
        )}
      </div>
      <div className={`eval-bar-label ${whiteAdvantage ? 'is-white' : 'is-black'}`}>
        {label}
      </div>
    </div>
  );
};
