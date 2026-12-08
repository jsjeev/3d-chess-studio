import React from 'react';
import { Calendar, CheckCircle2, Coins, Lock, Play, Trophy, X } from 'lucide-react';
import { ACHIEVEMENTS } from '../constants/achievements';
import { CHESS_PUZZLES } from '../constants/lessonsAndPuzzles';

interface TrophiesModalProps {
  unlockedIds: string[];
  dailySolvedToday: boolean;
  onPlayDailyPuzzle: (puzzleIndex: number) => void;
  onClose: () => void;
}

export function getDailyPuzzleIndex(): number {
  const dateStr = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) % 9973;
  }
  return hash % CHESS_PUZZLES.length;
}

export const TrophiesModal: React.FC<TrophiesModalProps> = ({
  unlockedIds,
  dailySolvedToday,
  onPlayDailyPuzzle,
  onClose,
}) => {
  const dailyIdx = getDailyPuzzleIndex();
  const dailyPuzzle = CHESS_PUZZLES[dailyIdx] ?? CHESS_PUZZLES[0];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="dialog-modal wide-modal"
        style={{ width: 'min(680px, 96vw)', maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Trophy size={18} color="#fbbf24" />
            <h3 style={{ margin: 0 }}>Daily Puzzle & Achievements</h3>
            <span className="pill-badge">
              {unlockedIds.length}/{ACHIEVEMENTS.length} Unlocked
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="daily-puzzle-hero">
          <div className="daily-puzzle-info">
            <div className="inline-flex-center">
              <Calendar size={15} color="#38bdf8" />
              <strong>Today’s Global Daily Puzzle: {dailyPuzzle.title}</strong>
            </div>
            <p className="muted-text" style={{ margin: '4px 0 0' }}>
              {dailyPuzzle.goal} (Reward: +40 Coins & +40 XP)
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onPlayDailyPuzzle(dailyIdx);
              onClose();
            }}
          >
            {dailySolvedToday ? (
              <>
                <CheckCircle2 size={14} /> Solved Today ✓
              </>
            ) : (
              <>
                <Play size={14} /> Play Daily
              </>
            )}
          </button>
        </div>

        <div className="achievements-grid">
          {ACHIEVEMENTS.map((ach) => {
            const done = unlockedIds.includes(ach.id);
            return (
              <div key={ach.id} className={`achievement-card ${done ? 'is-unlocked' : ''}`}>
                <div className="ach-icon">{ach.icon}</div>
                <div className="ach-body">
                  <strong>{ach.title}</strong>
                  <p className="muted-text" style={{ margin: 0 }}>
                    {ach.description}
                  </p>
                </div>
                <span className={`ach-reward-pill ${done ? 'is-done' : ''}`}>
                  {done ? (
                    'Unlocked ✓'
                  ) : (
                    <>
                      <Lock size={10} /> +<Coins size={10} /> {ach.coinReward}
                    </>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
