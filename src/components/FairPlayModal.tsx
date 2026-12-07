import React, { useState } from 'react';
import { CheckCircle2, Scale, ShieldAlert, X } from 'lucide-react';

interface FairPlayModalProps {
  alreadyAccepted: boolean;
  onAccept: () => Promise<void> | void;
  onClose: () => void;
}

export const FairPlayModal: React.FC<FairPlayModalProps> = ({
  alreadyAccepted,
  onAccept,
  onClose,
}) => {
  const [checked, setChecked] = useState(alreadyAccepted);
  const [saving, setSaving] = useState(false);

  const handleConfirm = async () => {
    if (!checked) return;
    setSaving(true);
    try {
      await onAccept();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal wide-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Scale size={17} color="#38bdf8" />
            <h3 style={{ margin: 0 }}>Online Chess Rules & Fair Play Policy</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="rules-list">
          <div className="rule-item">
            <strong>1. Zero External Assistance (Fair Play)</strong>
            <p>
              Do not use chess engines, bots, tablebases, evaluation bars, or outside human
              advice during live online matches. Rated games are monitored and players can
              submit games for staff review.
            </p>
          </div>
          <div className="rule-item">
            <strong>2. Server-Enforced FIDE Chess Rules</strong>
            <p>
              All legal moves, castling, en passant, promotion, checkmate, stalemate,
              threefold repetition, 50-move draw, insufficient material, and clock timeouts
              are strictly enforced by the server.
            </p>
          </div>
          <div className="rule-item">
            <strong>3. Opening Abort & Abandonment Policy</strong>
            <p>
              If fewer than 2 plies are played within 45 seconds, the game aborts with zero
              Elo change. Disconnecting mid-game starts a 45-second reconnect grace timer
              before forfeiting to your opponent.
            </p>
          </div>
          <div className="rule-item">
            <strong>4. Sportsmanship & Integrity</strong>
            <p>
              No deliberate stalling when lost, no win-trading or sandbagging Elo, and keep
              in-game chat respectful. Violations can be reported directly from the match panel.
            </p>
          </div>
        </div>

        {alreadyAccepted ? (
          <div className="accepted-pill">
            <CheckCircle2 size={15} /> You have agreed to the Fair Play & Online Rules.
          </div>
        ) : (
          <>
            <label className="toggle-pill">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              <span>
                I understand and agree to play fairly without engines or external help.
              </span>
            </label>
            <button
              type="button"
              className="btn-primary full-width"
              disabled={!checked || saving}
              onClick={handleConfirm}
            >
              <ShieldAlert size={14} />{' '}
              {saving ? 'Saving...' : 'Accept Fair Play Rules & Continue'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
