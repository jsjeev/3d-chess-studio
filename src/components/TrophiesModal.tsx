import React, { useState } from 'react';
import { Calendar, CheckCircle2, Coins, Crown, Lock, Play, Swords, Trophy, X } from 'lucide-react';
import { SLAYER_TITLE_DEFS } from '../../shared/roles';
import { ACHIEVEMENTS } from '../constants/achievements';
import { CHESS_PUZZLES } from '../constants/lessonsAndPuzzles';

interface TrophiesModalProps {
  unlockedIds: string[];
  dailySolvedToday: boolean;
  isSignedIn: boolean;
  earnedTitles?: string[];
  activeEarnedTitle?: string | null;
  onEquipEarnedTitle?: (title: string | null) => Promise<string | null>;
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
  isSignedIn,
  earnedTitles = [],
  activeEarnedTitle = null,
  onEquipEarnedTitle,
  onPlayDailyPuzzle,
  onClose,
}) => {
  const dailyIdx = getDailyPuzzleIndex();
  const dailyPuzzle = CHESS_PUZZLES[dailyIdx] ?? CHESS_PUZZLES[0];
  const [titleError, setTitleError] = useState<string | null>(null);
  const [busyTitle, setBusyTitle] = useState<string | null>(null);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="dialog-modal wide-modal"
        style={{ width: 'min(720px, 96vw)', maxHeight: '88vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Trophy size={18} color="#fbbf24" />
            <h3 style={{ margin: 0 }}>Daily Puzzle, Slayer Titles & Achievements</h3>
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

        <div className="slayer-section-box">
          <div className="staff-row-top">
            <div className="inline-flex-center" style={{ gap: 6 }}>
              <Swords size={15} color="#f43f5e" />
              <strong>Earned Slayer Titles (Defeat Ranked Staff in Online Matches)</strong>
            </div>
            {activeEarnedTitle && onEquipEarnedTitle && (
              <button
                type="button"
                className="btn-xs btn-secondary"
                disabled={busyTitle === '__hide__'}
                onClick={async () => {
                  setTitleError(null);
                  setBusyTitle('__hide__');
                  const err = await onEquipEarnedTitle(null);
                  if (err) setTitleError(err);
                  setBusyTitle(null);
                }}
              >
                Hide Equipped Title
              </button>
            )}
          </div>
          {!isSignedIn && (
            <div className="muted-text" style={{ fontSize: 12 }}>
              Sign in and defeat an Admin, Super Admin, Co-Owner, Owner, or God online to earn these legendary titles!
            </div>
          )}
          {titleError && <div className="error-text">{titleError}</div>}
          <div className="slayer-titles-grid">
            {SLAYER_TITLE_DEFS.map((def) => {
              const unlocked = earnedTitles.includes(def.title);
              const equipped = activeEarnedTitle === def.title;
              return (
                <div
                  key={def.title}
                  className={`slayer-title-card ${unlocked ? 'is-unlocked' : ''} ${
                    equipped ? 'is-equipped' : ''
                  }`}
                >
                  <div className="slayer-card-head">
                    <span className={`slayer-title-pill tier-${def.tierRank}`}>
                      {def.icon} {def.title.toUpperCase()}
                    </span>
                    {unlocked ? (
                      <button
                        type="button"
                        className={`btn-xs ${equipped ? 'btn-primary' : 'btn-secondary'}`}
                        disabled={busyTitle === def.title || !onEquipEarnedTitle}
                        onClick={async () => {
                          if (!onEquipEarnedTitle) return;
                          setTitleError(null);
                          setBusyTitle(def.title);
                          const err = await onEquipEarnedTitle(equipped ? null : def.title);
                          if (err) setTitleError(err);
                          setBusyTitle(null);
                        }}
                      >
                        {equipped ? 'Equipped ✓' : 'Equip'}
                      </button>
                    ) : (
                      <span className="muted-text" style={{ fontSize: 11 }}>
                        <Lock size={10} /> Locked
                      </span>
                    )}
                  </div>
                  <div className="muted-text" style={{ fontSize: 11 }}>
                    <Crown size={10} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                    {def.description}
                  </div>
                </div>
              );
            })}
          </div>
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
