import React, { useState } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import { AuthProviders, UserProfile } from '../types/chess';
import { loginAccount, registerAccount } from '../services/authClient';

interface AuthModalProps {
  providers: AuthProviders;
  initialError?: string | null;
  onSuccess: (user: UserProfile) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  providers,
  initialError = null,
  onSuccess,
  onClose,
}) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        tab === 'login'
          ? await loginAccount(email, password)
          : await registerAccount(email, username, password);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = (provider: 'google' | 'microsoft') => {
    const enabled = provider === 'google' ? providers.google : providers.microsoft;
    if (!enabled) {
      setError(
        provider === 'google'
          ? 'Google OAuth requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server .env file. You can register with your Google email below right now!'
          : 'Microsoft OAuth requires MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET in the server .env file. You can register with your Microsoft email below right now!'
      );
      return;
    }
    window.location.href = `/api/auth/${provider}`;
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="dialog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-header">
          <h3>{tab === 'login' ? 'Sign In to Play Rated' : 'Create Chess Account'}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="subtab-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={`subtab-btn ${tab === 'login' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('login');
              setError(null);
            }}
          >
            <LogIn size={13} /> Sign In
          </button>
          <button
            type="button"
            className={`subtab-btn ${tab === 'register' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('register');
              setError(null);
            }}
          >
            <UserPlus size={13} /> Register
          </button>
        </div>

        <div className="oauth-stack">
          <button
            type="button"
            className="oauth-btn"
            onClick={() => handleOAuth('google')}
          >
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path
                fill="#EA4335"
                d="M12 5c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 1.09 14.97 0 12 0 7.31 0 3.26 2.69 1.29 6.61l3.67 2.84C5.83 6.84 8.66 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.94 3.71-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M4.96 14.55A7.01 7.01 0 0 1 4.6 12c0-.88.15-1.74.36-2.55L1.29 6.61A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.29 5.39l3.67-2.84z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.34 0-6.17-2.25-7.18-5.27l-3.67 2.84C3.26 21.31 7.31 24 12 24z"
              />
            </svg>
            <span>Continue with Google</span>
            {!providers.google && <span className="oauth-tag">Setup Needed</span>}
          </button>

          <button
            type="button"
            className="oauth-btn"
            onClick={() => handleOAuth('microsoft')}
          >
            <svg viewBox="0 0 21 21" width="16" height="16">
              <rect x="1" y="1" width="9" height="9" fill="#f25022" />
              <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
              <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
              <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
            </svg>
            <span>Continue with Microsoft</span>
            {!providers.microsoft && <span className="oauth-tag">Setup Needed</span>}
          </button>
        </div>

        <div className="divider-line">
          <span>or with email</span>
        </div>

        {error && <div className="error-text">{error}</div>}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field-label">Email Address</label>
          <input
            type="email"
            className="text-input"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          {tab === 'register' && (
            <>
              <label className="field-label">Username (shown on board & leaderboard)</label>
              <input
                type="text"
                className="text-input"
                required
                minLength={2}
                maxLength={20}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="GrandmasterYou"
              />
            </>
          )}

          <label className="field-label">Password</label>
          <input
            type="password"
            className="text-input"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 6 characters"
          />

          <button type="submit" className="btn-primary full-width" disabled={loading}>
            {loading
              ? 'Please wait...'
              : tab === 'login'
              ? 'Sign In'
              : 'Create Account (Starts at 1200 Elo)'}
          </button>
        </form>

        <p className="muted-text" style={{ margin: 0, textAlign: 'center' }}>
          Registered Owner & Admin emails automatically receive their title badge.
        </p>
      </div>
    </div>
  );
};
