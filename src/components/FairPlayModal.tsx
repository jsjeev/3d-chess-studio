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
            <h3 style={{ margin: 0 }}>Fair Play Charter & Community Guidelines</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="rules-list">
          <div className="rule-item">
            <strong>1. Zero Live Engine or External Assistance</strong>
            <p>
              During live Rated & Casual online games, using Stockfish, solvers, browser extensions,
              tablebases, or outside coaching is strictly prohibited. You ARE encouraged to use
              Stockfish 19, Lessons, Puzzles, and AI Review in Practice & Analysis modes!
            </p>
          </div>
          <div className="rule-item">
            <strong>2. One Fair Account & Anti-Sandbagging</strong>
            <p>
              Do not throw games, artificially lower Elo, win-trade with alternate accounts, or
              farm Coins/XP via fake disconnects. Rated Elo games require an honest competitive
              effort from start to finish.
            </p>
          </div>
          <div className="rule-item">
            <strong>3. Clock Etiquette, Opening Abort & Disconnect Protection</strong>
            <p>
              Never intentionally let long clocks run down when lost (stalling). Games with under
              2 plies abort automatically after 45s with no Elo change; mid-game disconnects grant a
              45s reconnection grace period.
            </p>
          </div>
          <div className="rule-item">
            <strong>4. Respectful Chat & Positive Sportsmanship</strong>
            <p>
              Keep room and spectator chat friendly. Slurs, harassment, spamming, or abusive
              messages result in automatic filtering, chat mutes, or permanent account bans.
            </p>
          </div>
          <div className="rule-item">
            <strong>5. Automated Server Rules & Staff Review Escalation</strong>
            <p>
              All moves, clocks, and variant mechanics (Three-Check, Atomic, Horde, Chess960,
              Crazyhouse, King of the Hill) are verified server-side. Moderators, Super Admins,
              Co-Owners, Owners, and God review fair play reports and enforce: Warning → Chat Mute
              → Elo Adjustment/Reset → Account Ban.
            </p>
          </div>
          <div className="rule-item">
            <strong>6. Custom Staff & Variant Sandbox Disclosure</strong>
            <p>
              When Co-Owners, Owners, or God trigger special Sandbox/Chaos powers in custom rooms,
              system announcements clearly display the exact staff action badge in chat for
              transparency.
            </p>
          </div>
        </div>

        {alreadyAccepted ? (
          <div className="accepted-pill">
            <CheckCircle2 size={15} /> You have agreed to the Fair Play Charter & Online Rules.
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
                I pledge to play honestly without engines/assistance in live games and follow community rules.
              </span>
            </label>
            <button
              type="button"
              className="btn-primary full-width"
              disabled={!checked || saving}
              onClick={handleConfirm}
            >
              <ShieldAlert size={14} />{' '}
              {saving ? 'Saving Pledge...' : 'Accept Fair Play Charter & Continue'}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
