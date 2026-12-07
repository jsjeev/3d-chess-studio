import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitFairPlayReport } from '../services/authClient';

interface ReportModalProps {
  reporterName: string;
  reportedId: string | null;
  reportedName: string;
  roomCode: string | null;
  pgn: string;
  onClose: () => void;
}

const REPORT_REASONS = [
  'Suspected chess engine / external assistance',
  'Deliberate stalling / time wasting',
  'Abusive or inappropriate chat',
  'Sandbagging / rating manipulation',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  reporterName,
  reportedId,
  reportedName,
  roomCode,
  pgn,
  onClose,
}) => {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await submitFairPlayReport({
        reporterName,
        reportedId,
        reportedName,
        roomCode,
        reason,
        details,
        pgn,
      });
      setSubmitted(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Flag size={16} color="#ef4444" />
            <h3 style={{ margin: 0 }}>Report Fair Play Issue</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {submitted ? (
          <div className="accepted-pill">
            Report submitted for Owner/Admin review with game PGN attached.
          </div>
        ) : (
          <form className="auth-form" onSubmit={handleSubmit}>
            <div className="muted-text">
              Reporting: <strong>{reportedName}</strong>
              {roomCode ? ` (Room ${roomCode})` : ''}
            </div>

            <label className="field-label">Reason</label>
            <select
              className="control-select"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {REPORT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <label className="field-label">Additional Details (optional)</label>
            <textarea
              className="pgn-textarea"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe what happened..."
            />

            <button type="submit" className="btn-danger full-width" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Fair Play Report'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
