import React, { useEffect, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { fetchLeaderboard } from '../services/authClient';
import { LeaderboardEntry, RatedMatchRecord, UserProfile } from '../types/chess';
import { RoleBadge } from './RoleBadge';

interface LeaderboardModalProps {
  currentUser: UserProfile | null;
  recentMatches: RatedMatchRecord[];
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  currentUser,
  recentMatches,
  onClose,
}) => {
  const [tab, setTab] = useState<'leaders' | 'profile'>('leaders');
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchLeaderboard()
      .then(setLeaders)
      .catch(() => setLeaders([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Trophy size={17} color="#f59e0b" />
            <h3 style={{ margin: 0 }}>Online Elo Leaderboard & Profile</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="subtab-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={`subtab-btn ${tab === 'leaders' ? 'is-active' : ''}`}
            onClick={() => setTab('leaders')}
          >
            Top Players
          </button>
          <button
            type="button"
            className={`subtab-btn ${tab === 'profile' ? 'is-active' : ''}`}
            onClick={() => setTab('profile')}
          >
            My Rating & Matches
          </button>
        </div>

        {tab === 'leaders' && (
          <div className="leaderboard-list">
            {loading ? (
              <div className="empty-state">Loading leaderboard...</div>
            ) : leaders.length === 0 ? (
              <div className="empty-state">
                No registered players yet. Create an account to claim Rank #1!
              </div>
            ) : (
              leaders.map((entry) => (
                <div
                  key={entry.id}
                  className={`leader-row ${currentUser?.id === entry.id ? 'is-me' : ''}`}
                >
                  <span className="leader-rank">#{entry.rank}</span>
                  <div className="leader-name-wrap">
                    <span className="leader-name">{entry.username}</span>
                    <RoleBadge
                      role={entry.role}
                      title={entry.title}
                      earnedTitle={entry.activeEarnedTitle}
                    />
                  </div>
                  <span className="leader-record">
                    {entry.wins}W / {entry.losses}L / {entry.draws}D
                  </span>
                  <span className="leader-elo">{entry.elo}</span>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'profile' && (
          <div className="profile-pane">
            {!currentUser ? (
              <div className="empty-state">
                Sign in with an account to track your Elo rating, peak rating, and rated game
                history.
              </div>
            ) : (
              <>
                <div className="profile-header-card">
                  <div>
                    <div className="inline-flex-center" style={{ gap: 8 }}>
                      <strong style={{ fontSize: 16 }}>{currentUser.username}</strong>
                      <RoleBadge
                        role={currentUser.role}
                        title={currentUser.title}
                        earnedTitle={currentUser.activeEarnedTitle}
                      />
                    </div>
                    <div className="muted-text" style={{ marginTop: 2 }}>
                      {currentUser.email} • Provider: {currentUser.provider.toUpperCase()}
                    </div>
                  </div>
                  <div className="profile-elo-big">
                    <span>Current Elo</span>
                    <strong>{currentUser.elo}</strong>
                  </div>
                </div>

                <div className="stats-grid-4">
                  <div className="stat-box">
                    <span>Peak Elo</span>
                    <strong>{currentUser.peakElo}</strong>
                  </div>
                  <div className="stat-box">
                    <span>Wins</span>
                    <strong style={{ color: '#22c55e' }}>{currentUser.wins}</strong>
                  </div>
                  <div className="stat-box">
                    <span>Losses</span>
                    <strong style={{ color: '#ef4444' }}>{currentUser.losses}</strong>
                  </div>
                  <div className="stat-box">
                    <span>Draws</span>
                    <strong>{currentUser.draws}</strong>
                  </div>
                </div>

                <div className="card-title">Recent Rated Games</div>
                <div className="leaderboard-list" style={{ maxHeight: 180 }}>
                  {recentMatches.length === 0 ? (
                    <div className="empty-state">No rated online games played yet.</div>
                  ) : (
                    recentMatches.map((m) => {
                      const isWhite = m.whiteId === currentUser.id;
                      const delta = isWhite ? m.whiteDelta : m.blackDelta;
                      return (
                        <div key={m.id} className="leader-row">
                          <span className="result-pill">{m.result}</span>
                          <div className="leader-name-wrap">
                            <span className="leader-name">
                              {m.whiteName} vs {m.blackName}
                            </span>
                            <span className="muted-text">{m.reason}</span>
                          </div>
                          <span
                            className="leader-elo"
                            style={{ color: delta >= 0 ? '#22c55e' : '#ef4444' }}
                          >
                            {delta >= 0 ? `+${delta}` : delta}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
