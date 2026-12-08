import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, getDataDir } from './db.js';
import {
  canAssignRole,
  canModerateTarget,
  getRolePermissions,
  isStaffRole,
} from '../shared/roles.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedSecret = null;
function getAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (cachedSecret) return cachedSecret;

  const dataDir = getDataDir();
  const hasPersistentDisk =
    Boolean(process.env.CHESS_DATA_DIR || process.env.RENDER_DISK_PATH) ||
    dataDir === '/var/data';

  // On Render without a manually configured AUTH_SECRET or persistent disk, derive a
  // deterministic key from Render's immutable service identity so updates never log users out.
  if (!hasPersistentDisk && (process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.RENDER_EXTERNAL_HOSTNAME)) {
    const seed =
      process.env.RENDER_SERVICE_ID ||
      process.env.RENDER_EXTERNAL_HOSTNAME ||
      process.env.GOD_EMAILS ||
      '3d-chess-studio-render';
    cachedSecret = crypto
      .createHmac('sha256', '3d-chess-studio-render-persistent-session-key-v1')
      .update(`${seed}:${process.env.RENDER_SERVICE_NAME || '3d-chess-studio'}`)
      .digest('hex');
    return cachedSecret;
  }

  const secretPath = path.join(dataDir, 'auth.secret');
  const dir = path.dirname(secretPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(secretPath)) {
    cachedSecret = fs.readFileSync(secretPath, 'utf8').trim();
  } else {
    cachedSecret = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, cachedSecret, 'utf8');
  }
  return cachedSecret;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSessionToken(userOrId) {
  const userObj = userOrId && typeof userOrId === 'object' ? userOrId : db.findUserById(userOrId);
  const userId = typeof userOrId === 'string' ? userOrId : userObj?.id;
  const payload = {
    sub: userId,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 365, // 365 days, auto-renewed on /api/auth/me
    ...(userObj
      ? {
          profile: {
            email: userObj.email,
            username: userObj.username,
            provider: userObj.provider || 'local',
            role: userObj.role || 'player',
            elo: userObj.elo,
            peakElo: userObj.peakElo,
            wins: userObj.wins,
            losses: userObj.losses,
            draws: userObj.draws,
            ratedGames: userObj.ratedGames,
            coins: userObj.coins ?? 250,
            unlockedSkins: userObj.unlockedSkins || ['classic-boxwood'],
            equippedSkin: userObj.equippedSkin || 'classic-boxwood',
            earnedTitles: Array.isArray(userObj.earnedTitles) ? userObj.earnedTitles : [],
            activeEarnedTitle: userObj.activeEarnedTitle || null,
            fairPlayAccepted: Boolean(userObj.fairPlayAccepted),
          },
        }
      : {}),
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.sub || !payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function extractBearerToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

export function resolveUserFromPayload(payload) {
  if (!payload || !payload.sub) return null;
  const found = db.findUserById(payload.sub);
  if (found) return found;
  if (payload.profile?.email) {
    return db.restoreUserFromSession(payload.sub, payload.profile);
  }
  return null;
}

export function getAuthenticatedUser(req) {
  const token = extractBearerToken(req);
  const payload = verifySessionToken(token);
  if (!payload) return null;
  return resolveUserFromPayload(payload);
}

const oauthStates = new Map();

function createOAuthState(provider) {
  const state = crypto.randomBytes(24).toString('hex');
  oauthStates.set(state, { provider, expiresAt: Date.now() + 10 * 60 * 1000 });
  return state;
}

function consumeOAuthState(state, provider) {
  const entry = oauthStates.get(state);
  oauthStates.delete(state);
  if (!entry || entry.provider !== provider || entry.expiresAt < Date.now()) {
    return false;
  }
  return true;
}

function getBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function getOAuthConfig() {
  return {
    googleEnabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    microsoftEnabled: Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET),
  };
}

export function registerAuthRoutes(app, options = {}) {
  app.get('/api/auth/providers', (_req, res) => {
    const cfg = getOAuthConfig();
    res.json({
      local: true,
      google: cfg.googleEnabled,
      microsoft: cfg.microsoftEnabled,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (username.length < 2 || username.length > 20) {
      return res.status(400).json({ error: 'Username must be between 2 and 20 characters.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (db.findUserByEmail(email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = db.createUser({
      email,
      username,
      passwordHash: hashPassword(password),
      provider: 'local',
    });

    const token = createSessionToken(user);
    return res.status(201).json({ token, user: db.sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = db.findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.provider !== 'local' && !user.passwordHash) {
      return res.status(400).json({
        error: `This account uses ${user.provider.toUpperCase()} sign-in.`,
      });
    }
    if (!verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.banned) {
      return res.status(403).json({ error: 'This account has been banned by staff.' });
    }

    user.lastLoginAt = new Date().toISOString();
    db.syncUserRole(user);
    db.save();

    const token = createSessionToken(user);
    return res.json({ token, user: db.sanitizeUser(user) });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Not signed in.' });
    }
    if (user.banned) {
      return res.status(403).json({ error: 'This account has been banned.' });
    }
    const matches = db.getMatchesForUser(user.id, 15);
    const token = createSessionToken(user);
    return res.json({ user: db.sanitizeUser(user), matches, token });
  });

  app.post('/api/auth/accept-fair-play', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const updated = db.acceptFairPlay(user.id);
    return res.json({ user: db.sanitizeUser(updated), token: createSessionToken(updated) });
  });

  app.post('/api/auth/equipped-title', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Sign in required.' });
    }
    const result = db.setEquippedEarnedTitle(user.id, req.body?.title ?? null);
    if (result.error) return res.status(400).json({ error: result.error });
    const fresh = db.findUserById(user.id);
    return res.json({ user: result.user, token: createSessionToken(fresh) });
  });

  // Google OAuth 2.0
  app.get('/api/auth/google', (req, res) => {
    const cfg = getOAuthConfig();
    if (!cfg.googleEnabled) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Google OAuth is not configured on the server yet (set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env).'));
    }
    const state = createOAuthState('google');
    const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (req, res) => {
    const { code, state, error } = req.query;
    if (error) {
      return res.redirect('/?auth_error=' + encodeURIComponent(String(error)));
    }
    if (!code || !state || !consumeOAuthState(String(state), 'google')) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Invalid or expired Google OAuth state.'));
    }

    try {
      const redirectUri = `${getBaseUrl(req)}/api/auth/google/callback`;
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Google token exchange failed.');
      }

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = await profileRes.json();
      if (!profile.email) {
        throw new Error('Google account did not return an email address.');
      }

      const user = db.upsertOAuthUser({
        email: profile.email,
        name: profile.name || profile.given_name || profile.email.split('@')[0],
        provider: 'google',
        providerId: profile.sub,
      });

      const sessionToken = createSessionToken(user);
      return res.redirect(`/?auth_token=${encodeURIComponent(sessionToken)}`);
    } catch (err) {
      return res.redirect('/?auth_error=' + encodeURIComponent(String(err.message || err)));
    }
  });

  // Microsoft OAuth 2.0 (Entra ID / MSA)
  app.get('/api/auth/microsoft', (req, res) => {
    const cfg = getOAuthConfig();
    if (!cfg.microsoftEnabled) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Microsoft OAuth is not configured on the server yet (set MICROSOFT_CLIENT_ID & MICROSOFT_CLIENT_SECRET in .env).'));
    }
    const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
    const state = createOAuthState('microsoft');
    const redirectUri = `${getBaseUrl(req)}/api/auth/microsoft/callback`;
    const params = new URLSearchParams({
      client_id: process.env.MICROSOFT_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile email User.Read',
      state,
      prompt: 'select_account',
    });
    return res.redirect(
      `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${params.toString()}`
    );
  });

  app.get('/api/auth/microsoft/callback', async (req, res) => {
    const { code, state, error, error_description } = req.query;
    if (error) {
      return res.redirect('/?auth_error=' + encodeURIComponent(String(error_description || error)));
    }
    if (!code || !state || !consumeOAuthState(String(state), 'microsoft')) {
      return res.redirect('/?auth_error=' + encodeURIComponent('Invalid or expired Microsoft OAuth state.'));
    }

    try {
      const tenant = process.env.MICROSOFT_TENANT_ID || 'common';
      const redirectUri = `${getBaseUrl(req)}/api/auth/microsoft/callback`;
      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: process.env.MICROSOFT_CLIENT_ID,
            client_secret: process.env.MICROSOFT_CLIENT_SECRET,
            code: String(code),
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            scope: 'openid profile email User.Read',
          }),
        }
      );
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Microsoft token exchange failed.');
      }

      const profileRes = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profile = await profileRes.json();
      const email = profile.mail || profile.userPrincipalName;
      if (!email) {
        throw new Error('Microsoft account did not return an email address.');
      }

      const user = db.upsertOAuthUser({
        email,
        name: profile.displayName || email.split('@')[0],
        provider: 'microsoft',
        providerId: profile.id,
      });

      const sessionToken = createSessionToken(user);
      return res.redirect(`/?auth_token=${encodeURIComponent(sessionToken)}`);
    } catch (err) {
      return res.redirect('/?auth_error=' + encodeURIComponent(String(err.message || err)));
    }
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ leaderboard: db.getLeaderboard(30) });
  });

  app.post('/api/reports', (req, res) => {
    const reporter = getAuthenticatedUser(req);
    const report = db.addReport({
      reporterId: reporter?.id || null,
      reporterName: reporter?.username || req.body?.reporterName || 'Player',
      reportedId: req.body?.reportedId || null,
      reportedName: req.body?.reportedName || 'Opponent',
      roomCode: req.body?.roomCode || null,
      reason: req.body?.reason || 'Fair play violation',
      details: req.body?.details || '',
      pgn: req.body?.pgn || '',
    });
    res.status(201).json({ ok: true, reportId: report.id });
  });

  // Staff (God + Owner + Admin) Endpoints
  function requireStaff(req, res, { allowSuppressed = false } = {}) {
    const user = getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in required.' });
      return null;
    }
    if (!isStaffRole(user.role)) {
      res.status(403).json({ error: 'Staff privileges required.' });
      return null;
    }
    if (!allowSuppressed && db.isRolePowerDisabled(user.role)) {
      res.status(403).json({ error: 'All powers for your rank are currently disabled by God.' });
      return null;
    }
    return user;
  }

  function applyRoleAssignment(req, res, targetId, nextRole) {
    const actor = requireStaff(req, res);
    if (!actor) return;
    if (!canAssignRole(actor.role, nextRole)) {
      return res.status(403).json({ error: `Your role cannot assign "${nextRole}".` });
    }
    const target = db.findUserById(targetId);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (!canModerateTarget(actor.role, target.role, actor.id === target.id)) {
      return res.status(403).json({ error: 'Insufficient rank to modify this user.' });
    }
    const result = db.setUserRole(target.id, nextRole);
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json({ user: result.user });
  }

  app.get('/api/staff/overview', (req, res) => {
    const actor = requireStaff(req, res, { allowSuppressed: true });
    if (!actor) return;
    res.json({
      users: db.listUsers(),
      reports: db.listReports(),
      ...(actor.role === 'god' ? { godPowerLock: db.getPowerLockSettings() } : {}),
    });
  });

  app.get('/api/god/power-lock', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (user.role !== 'god') {
      return res.status(403).json({ error: 'Exclusive God ability required.' });
    }
    return res.json({ powerLock: db.getPowerLockSettings() });
  });

  app.post('/api/god/power-lock', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (user.role !== 'god') {
      return res.status(403).json({ error: 'Exclusive God ability required.' });
    }
    const current = db.getPowerLockSettings();
    const nextDisableAll =
      typeof req.body?.disableAllStaffPowers === 'boolean'
        ? req.body.disableAllStaffPowers
        : current.disableAllStaffPowers;
    const nextDisabledRoles = Array.isArray(req.body?.disabledPowerRoles)
      ? req.body.disabledPowerRoles
      : current.disabledPowerRoles;
    const nextAllowSlayerTitles =
      typeof req.body?.allowEarnedSlayerTitles === 'boolean'
        ? req.body.allowEarnedSlayerTitles
        : current.allowEarnedSlayerTitles;
    const updated = db.setPowerLockSettings({
      disableAllStaffPowers: nextDisableAll,
      disabledPowerRoles: nextDisabledRoles,
      allowEarnedSlayerTitles: nextAllowSlayerTitles,
    });
    if (typeof options.onPowerLockChange === 'function') {
      options.onPowerLockChange(updated);
    }
    return res.json({ powerLock: updated, user: db.sanitizeUser(user) });
  });

  app.post('/api/staff/users/:id/role', (req, res) => {
    const nextRole = String(req.body?.role || '').trim();
    return applyRoleAssignment(req, res, req.params.id, nextRole);
  });

  app.post('/api/staff/users/:id/admin', (req, res) => {
    const nextRole = Boolean(req.body?.makeAdmin) ? 'admin' : 'player';
    return applyRoleAssignment(req, res, req.params.id, nextRole);
  });

  app.post('/api/staff/users/:id/elo', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const perms = getRolePermissions(actor.role);
    if (!perms.canAdjustElo) {
      return res.status(403).json({ error: 'Super Admin Tier 1+ or Owner privileges required.' });
    }
    const target = db.findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'god' || target.role === 'owner') {
      return res.status(403).json({ error: `${target.title} Elo is locked at 9999.` });
    }
    if (actor.role !== 'god' && actor.role !== 'owner' && !canModerateTarget(actor.role, target.role, false)) {
      return res.status(403).json({ error: 'Cannot adjust Elo for an equal or higher rank.' });
    }
    const result = db.setUserElo(target.id, req.body?.elo);
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json({ user: result.user });
  });

  app.post('/api/staff/users/:id/ban', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const target = db.findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (!canModerateTarget(actor.role, target.role, actor.id === target.id)) {
      return res.status(403).json({ error: 'Insufficient rank to ban this user.' });
    }
    const result = db.setUserBan(target.id, Boolean(req.body?.banned));
    return res.json({ user: result.user });
  });

  app.post('/api/staff/users/:id/mute', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const target = db.findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (!canModerateTarget(actor.role, target.role, actor.id === target.id)) {
      return res.status(403).json({ error: 'Insufficient rank to mute this user.' });
    }
    const result = db.setUserMute(target.id, Boolean(req.body?.muted));
    return res.json({ user: result.user });
  });

  app.post('/api/staff/users/:id/coins', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const perms = getRolePermissions(actor.role);
    if (!perms.canUseGodPowers && !perms.isOwner) {
      return res.status(403).json({ error: 'Owner or God privileges required.' });
    }
    const result = db.setUserCoins(req.params.id, req.body?.coins);
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json({ user: result.user });
  });

  app.post('/api/shop/reward', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const amt = Math.max(1, Math.min(150, Math.round(Number(req.body?.amount) || 0)));
    const updated = db.awardCoins(user.id, amt);
    return res.json({ user: updated, token: createSessionToken(db.findUserById(user.id)) });
  });

  app.post('/api/shop/buy', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to buy skins with your Coins.' });
    const perms = getRolePermissions(user.role);
    const skinId = String(req.body?.skinId || '').trim();
    const price = Number(req.body?.price || 0);
    const isSecret = Boolean(req.body?.isSecret);
    if (!skinId) return res.status(400).json({ error: 'skinId required.' });
    const result = db.buyPieceSkin(
      user.id,
      skinId,
      price,
      isSecret,
      perms.hasAllPublicSkins,
      perms.hasSecretSkins
    );
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json({ user: result.user, token: createSessionToken(db.findUserById(user.id)) });
  });

  app.post('/api/shop/equip', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) return res.status(401).json({ error: 'Sign in to save equipped skin.' });
    const perms = getRolePermissions(user.role);
    const skinId = String(req.body?.skinId || '').trim();
    const isSecret = Boolean(req.body?.isSecret);
    if (!skinId) return res.status(400).json({ error: 'skinId required.' });
    const result = db.equipPieceSkin(
      user.id,
      skinId,
      isSecret,
      perms.hasAllPublicSkins,
      perms.hasSecretSkins
    );
    if (result.error) return res.status(400).json({ error: result.error });
    return res.json({ user: result.user, token: createSessionToken(db.findUserById(user.id)) });
  });

  app.post('/api/staff/reports/:id/resolve', (req, res) => {
    const actor = requireStaff(req, res);
    if (!actor) return;
    const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
    const updated = db.resolveReport(req.params.id, status, actor.username);
    if (!updated) return res.status(404).json({ error: 'Report not found.' });
    return res.json({ report: updated });
  });
}
