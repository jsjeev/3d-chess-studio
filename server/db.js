import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ELO, OWNER_MAX_ELO } from './elo.js';
import { getRoleRank, getRoleTitle, isStaffRole } from '../shared/roles.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
function getRolesConfigPath() {
  if (process.env.CHESS_ROLES_PATH) {
    return path.resolve(process.env.CHESS_ROLES_PATH);
  }
  return path.join(__dirname, 'roles.config.json');
}

function getDbPath() {
  if (process.env.CHESS_DB_PATH) {
    return path.resolve(process.env.CHESS_DB_PATH);
  }
  return path.join(__dirname, 'data', 'db.json');
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function parseEnvEmailList(val) {
  return (val || '').split(',').map(normalizeEmail).filter(Boolean);
}

export function loadRoleLists() {
  const rolesPath = getRolesConfigPath();
  let fileConfig = {
    ownerEmails: [],
    coOwnerEmails: [],
    superAdmin3Emails: [],
    superAdmin2Emails: [],
    superAdmin1Emails: [],
    adminEmails: [],
  };
  try {
    if (fs.existsSync(rolesPath)) {
      const parsed = JSON.parse(fs.readFileSync(rolesPath, 'utf8'));
      fileConfig = {
        ownerEmails: Array.isArray(parsed.ownerEmails) ? parsed.ownerEmails : [],
        coOwnerEmails: Array.isArray(parsed.coOwnerEmails) ? parsed.coOwnerEmails : [],
        superAdmin3Emails: Array.isArray(parsed.superAdmin3Emails) ? parsed.superAdmin3Emails : [],
        superAdmin2Emails: Array.isArray(parsed.superAdmin2Emails) ? parsed.superAdmin2Emails : [],
        superAdmin1Emails: Array.isArray(parsed.superAdmin1Emails) ? parsed.superAdmin1Emails : [],
        adminEmails: Array.isArray(parsed.adminEmails) ? parsed.adminEmails : [],
      };
    }
  } catch {
    // ignore malformed roles config
  }

  return {
    ownerEmails: new Set([...fileConfig.ownerEmails.map(normalizeEmail), ...parseEnvEmailList(process.env.OWNER_EMAILS)]),
    coOwnerEmails: new Set([...fileConfig.coOwnerEmails.map(normalizeEmail), ...parseEnvEmailList(process.env.CO_OWNER_EMAILS)]),
    superAdmin3Emails: new Set([...fileConfig.superAdmin3Emails.map(normalizeEmail), ...parseEnvEmailList(process.env.SUPER_ADMIN_3_EMAILS)]),
    superAdmin2Emails: new Set([...fileConfig.superAdmin2Emails.map(normalizeEmail), ...parseEnvEmailList(process.env.SUPER_ADMIN_2_EMAILS)]),
    superAdmin1Emails: new Set([...fileConfig.superAdmin1Emails.map(normalizeEmail), ...parseEnvEmailList(process.env.SUPER_ADMIN_1_EMAILS)]),
    adminEmails: new Set([...fileConfig.adminEmails.map(normalizeEmail), ...parseEnvEmailList(process.env.ADMIN_EMAILS)]),
  };
}

export function resolveRoleForEmail(email) {
  const norm = normalizeEmail(email);
  if (!norm) return { role: 'player', title: null };
  const lists = loadRoleLists();
  const checks = [
    ['owner', lists.ownerEmails],
    ['co_owner', lists.coOwnerEmails],
    ['super_admin_3', lists.superAdmin3Emails],
    ['super_admin_2', lists.superAdmin2Emails],
    ['super_admin_1', lists.superAdmin1Emails],
    ['admin', lists.adminEmails],
  ];
  for (const [role, set] of checks) {
    if (set.has(norm)) {
      return { role, title: getRoleTitle(role) };
    }
  }
  return { role: 'player', title: null };
}

class JsonDatabase {
  constructor() {
    this.data = { users: [], reports: [], matches: [] };
    this.loadedPath = null;
  }

  ensureLoaded() {
    const dbPath = getDbPath();
    if (this.loadedPath === dbPath) return;
    this.loadedPath = dbPath;
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(dbPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
        this.data = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          reports: Array.isArray(parsed.reports) ? parsed.reports : [],
          matches: Array.isArray(parsed.matches) ? parsed.matches : [],
        };
      } catch {
        this.data = { users: [], reports: [], matches: [] };
      }
    } else {
      this.save();
    }
  }

  save() {
    const dbPath = getDbPath();
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  }

  syncUserRole(user) {
    if (!user) return null;
    const resolved = resolveRoleForEmail(user.email);
    let dirty = false;

    if (resolved.role === 'owner' && (user.role !== 'owner' || user.title !== 'Owner')) {
      user.role = 'owner';
      user.title = 'Owner';
      dirty = true;
    } else if (getRoleRank(resolved.role) > getRoleRank(user.role)) {
      user.role = resolved.role;
      user.title = resolved.title;
      dirty = true;
    }

    if (user.role === 'owner') {
      if (user.elo !== OWNER_MAX_ELO || user.peakElo !== OWNER_MAX_ELO) {
        user.elo = OWNER_MAX_ELO;
        user.peakElo = OWNER_MAX_ELO;
        dirty = true;
      }
      if (!user.fairPlayAccepted) {
        user.fairPlayAccepted = true;
        dirty = true;
      }
    } else if (isStaffRole(user.role) && !user.fairPlayAccepted) {
      user.fairPlayAccepted = true;
      dirty = true;
    }

    if (dirty) this.save();
    return user;
  }

  sanitizeUser(user) {
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      provider: user.provider,
      role: user.role,
      title: user.title,
      elo: user.role === 'owner' ? OWNER_MAX_ELO : user.elo,
      peakElo: user.role === 'owner' ? OWNER_MAX_ELO : user.peakElo,
      wins: user.wins,
      losses: user.losses,
      draws: user.draws,
      ratedGames: user.ratedGames,
      fairPlayAccepted: isStaffRole(user.role) ? true : Boolean(user.fairPlayAccepted),
      banned: Boolean(user.banned),
      muted: Boolean(user.muted),
      createdAt: user.createdAt,
    };
  }

  findUserById(id) {
    this.ensureLoaded();
    const user = this.data.users.find((u) => u.id === id);
    return user ? this.syncUserRole(user) : null;
  }

  findUserByEmail(email) {
    this.ensureLoaded();
    const norm = normalizeEmail(email);
    const user = this.data.users.find((u) => normalizeEmail(u.email) === norm);
    return user ? this.syncUserRole(user) : null;
  }

  findUserByUsername(username) {
    this.ensureLoaded();
    const norm = String(username || '').trim().toLowerCase();
    return this.data.users.find((u) => u.username.toLowerCase() === norm) || null;
  }

  createUser({ email, username, passwordHash = null, provider = 'local', providerId = null }) {
    this.ensureLoaded();
    const normEmail = normalizeEmail(email);
    const { role, title } = resolveRoleForEmail(normEmail);
    const now = new Date().toISOString();

    // Ensure unique username
    let cleanName = String(username || normEmail.split('@')[0] || 'Player')
      .replace(/[^a-zA-Z0-9_ -]/g, '')
      .trim()
      .slice(0, 20);
    if (!cleanName) cleanName = 'Player';

    let finalName = cleanName;
    let suffix = 1;
    while (this.findUserByUsername(finalName)) {
      finalName = `${cleanName.slice(0, 16)}${suffix++}`;
    }

    const isOwner = role === 'owner';
    const isStaff = isStaffRole(role);
    const initialElo = isOwner ? OWNER_MAX_ELO : DEFAULT_ELO;

    const user = {
      id: `usr_${crypto.randomUUID()}`,
      email: normEmail,
      username: finalName,
      passwordHash,
      provider,
      providerId,
      role,
      title,
      elo: initialElo,
      peakElo: initialElo,
      wins: 0,
      losses: 0,
      draws: 0,
      ratedGames: 0,
      fairPlayAccepted: isStaff,
      banned: false,
      muted: false,
      createdAt: now,
      lastLoginAt: now,
    };

    this.data.users.push(user);
    this.save();
    return user;
  }

  restoreUserFromSession(userId, profile) {
    this.ensureLoaded();
    const normEmail = normalizeEmail(profile?.email);
    if (!normEmail) return null;

    const existing = this.findUserByEmail(normEmail);
    if (existing) {
      if (isStaffRole(profile?.role) && getRoleRank(profile.role) > getRoleRank(existing.role)) {
        existing.role = profile.role;
        existing.title = getRoleTitle(profile.role);
        existing.fairPlayAccepted = true;
        this.save();
      }
      return this.syncUserRole(existing);
    }

    const resolvedFromEnv = resolveRoleForEmail(normEmail);
    const validSessionRole = [
      'player',
      'admin',
      'super_admin_1',
      'super_admin_2',
      'super_admin_3',
      'co_owner',
    ].includes(profile?.role)
      ? profile.role
      : 'player';
    const role =
      getRoleRank(resolvedFromEnv.role) >= getRoleRank(validSessionRole)
        ? resolvedFromEnv.role
        : validSessionRole;
    const title = getRoleTitle(role);
    const isOwner = role === 'owner';
    const elo = isOwner
      ? OWNER_MAX_ELO
      : Math.max(100, Math.min(9999, Math.round(Number(profile?.elo) || DEFAULT_ELO)));
    const peakElo = isOwner ? OWNER_MAX_ELO : Math.max(elo, Math.round(Number(profile?.peakElo) || elo));
    const now = new Date().toISOString();

    let cleanName = String(profile?.username || normEmail.split('@')[0] || 'Player')
      .replace(/[^a-zA-Z0-9_ -]/g, '')
      .trim()
      .slice(0, 20);
    if (!cleanName) cleanName = 'Player';
    let finalName = cleanName;
    let suffix = 1;
    while (this.findUserByUsername(finalName)) {
      finalName = `${cleanName.slice(0, 16)}${suffix++}`;
    }

    const restored = {
      id: userId || `usr_${crypto.randomUUID()}`,
      email: normEmail,
      username: finalName,
      passwordHash: null,
      provider: profile?.provider || 'local',
      providerId: null,
      role,
      title,
      elo,
      peakElo,
      wins: Number(profile?.wins) || 0,
      losses: Number(profile?.losses) || 0,
      draws: Number(profile?.draws) || 0,
      ratedGames: Number(profile?.ratedGames) || 0,
      fairPlayAccepted: isStaffRole(role) ? true : Boolean(profile?.fairPlayAccepted),
      banned: false,
      muted: false,
      createdAt: now,
      lastLoginAt: now,
    };

    this.data.users.push(restored);
    this.save();
    return this.syncUserRole(restored);
  }

  upsertOAuthUser({ email, name, provider, providerId }) {
    this.ensureLoaded();
    let user = this.findUserByEmail(email);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      if (!user.providerId) {
        user.providerId = providerId;
      }
      this.syncUserRole(user);
      this.save();
      return user;
    }
    return this.createUser({
      email,
      username: name || email.split('@')[0],
      provider,
      providerId,
    });
  }

  acceptFairPlay(userId) {
    this.ensureLoaded();
    const user = this.findUserById(userId);
    if (!user) return null;
    user.fairPlayAccepted = true;
    this.save();
    return user;
  }

  recordRatedResult(whiteId, blackId, result, reason, pgn, eloUpdate) {
    this.ensureLoaded();
    const white = this.findUserById(whiteId);
    const black = this.findUserById(blackId);
    if (!white || !black) return null;

    const whiteBefore = white.role === 'owner' ? OWNER_MAX_ELO : white.elo;
    const blackBefore = black.role === 'owner' ? OWNER_MAX_ELO : black.elo;

    white.elo = white.role === 'owner' ? OWNER_MAX_ELO : eloUpdate.whiteNew;
    white.peakElo = white.role === 'owner' ? OWNER_MAX_ELO : Math.max(white.peakElo, white.elo);
    white.ratedGames += 1;

    black.elo = black.role === 'owner' ? OWNER_MAX_ELO : eloUpdate.blackNew;
    black.peakElo = black.role === 'owner' ? OWNER_MAX_ELO : Math.max(black.peakElo, black.elo);
    black.ratedGames += 1;

    if (result === '1-0') {
      white.wins += 1;
      black.losses += 1;
    } else if (result === '0-1') {
      black.wins += 1;
      white.losses += 1;
    } else {
      white.draws += 1;
      black.draws += 1;
    }

    const match = {
      id: `mat_${crypto.randomUUID()}`,
      whiteId,
      blackId,
      whiteName: white.username,
      blackName: black.username,
      whiteEloBefore: whiteBefore,
      blackEloBefore: blackBefore,
      whiteDelta: eloUpdate.whiteDelta,
      blackDelta: eloUpdate.blackDelta,
      result,
      reason,
      pgn,
      createdAt: new Date().toISOString(),
    };

    this.data.matches.unshift(match);
    if (this.data.matches.length > 200) {
      this.data.matches.length = 200;
    }
    this.save();
    return match;
  }

  addReport({ reporterId, reporterName, reportedId, reportedName, roomCode, reason, details, pgn }) {
    this.ensureLoaded();
    const report = {
      id: `rep_${crypto.randomUUID()}`,
      reporterId: reporterId || null,
      reporterName: String(reporterName || 'Anonymous').slice(0, 24),
      reportedId: reportedId || null,
      reportedName: String(reportedName || 'Opponent').slice(0, 24),
      roomCode: roomCode || null,
      reason: String(reason || 'Fair play concern').slice(0, 80),
      details: String(details || '').slice(0, 500),
      pgn: String(pgn || '').slice(0, 6000),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.data.reports.unshift(report);
    if (this.data.reports.length > 300) {
      this.data.reports.length = 300;
    }
    this.save();
    return report;
  }

  getLeaderboard(limit = 25) {
    this.ensureLoaded();
    return [...this.data.users]
      .map((u) => this.syncUserRole(u))
      .sort((a, b) => b.elo - a.elo || b.wins - a.wins)
      .slice(0, limit)
      .map((u, idx) => ({
        rank: idx + 1,
        id: u.id,
        username: u.username,
        role: u.role,
        title: u.title,
        elo: u.elo,
        peakElo: u.peakElo,
        wins: u.wins,
        losses: u.losses,
        draws: u.draws,
        ratedGames: u.ratedGames,
      }));
  }

  getMatchesForUser(userId, limit = 15) {
    this.ensureLoaded();
    return this.data.matches
      .filter((m) => m.whiteId === userId || m.blackId === userId)
      .slice(0, limit);
  }

  listUsers() {
    this.ensureLoaded();
    return this.data.users.map((u) => this.sanitizeUser(this.syncUserRole(u)));
  }

  setUserRole(targetUserId, nextRole) {
    this.ensureLoaded();
    const target = this.findUserById(targetUserId);
    if (!target) return { error: 'User not found.' };
    if (target.role === 'owner') return { error: 'Cannot change an Owner role.' };

    const validRoles = [
      'player',
      'admin',
      'super_admin_1',
      'super_admin_2',
      'super_admin_3',
      'co_owner',
    ];
    if (!validRoles.includes(nextRole)) return { error: 'Invalid role.' };

    const norm = normalizeEmail(target.email);
    const rolesPath = getRolesConfigPath();
    let fileConfig = {
      ownerEmails: [],
      coOwnerEmails: [],
      superAdmin3Emails: [],
      superAdmin2Emails: [],
      superAdmin1Emails: [],
      adminEmails: [],
    };
    try {
      if (fs.existsSync(rolesPath)) {
        fileConfig = { ...fileConfig, ...JSON.parse(fs.readFileSync(rolesPath, 'utf8')) };
      }
    } catch {
      // ignore
    }

    const toSet = (arr) => new Set((Array.isArray(arr) ? arr : []).map(normalizeEmail));
    const roleSets = {
      admin: toSet(fileConfig.adminEmails),
      super_admin_1: toSet(fileConfig.superAdmin1Emails),
      super_admin_2: toSet(fileConfig.superAdmin2Emails),
      super_admin_3: toSet(fileConfig.superAdmin3Emails),
      co_owner: toSet(fileConfig.coOwnerEmails),
    };
    for (const set of Object.values(roleSets)) {
      set.delete(norm);
    }
    if (roleSets[nextRole]) {
      roleSets[nextRole].add(norm);
    }

    target.role = nextRole;
    target.title = getRoleTitle(nextRole);
    if (isStaffRole(nextRole)) {
      target.fairPlayAccepted = true;
    }

    fs.writeFileSync(
      rolesPath,
      JSON.stringify(
        {
          ownerEmails: Array.isArray(fileConfig.ownerEmails) ? fileConfig.ownerEmails : [],
          coOwnerEmails: Array.from(roleSets.co_owner),
          superAdmin3Emails: Array.from(roleSets.super_admin_3),
          superAdmin2Emails: Array.from(roleSets.super_admin_2),
          superAdmin1Emails: Array.from(roleSets.super_admin_1),
          adminEmails: Array.from(roleSets.admin),
        },
        null,
        2
      ),
      'utf8'
    );
    this.save();
    return { user: this.sanitizeUser(target) };
  }

  setUserAdminRole(targetUserId, makeAdmin) {
    return this.setUserRole(targetUserId, makeAdmin ? 'admin' : 'player');
  }

  setUserBan(targetUserId, banned) {
    this.ensureLoaded();
    const target = this.findUserById(targetUserId);
    if (!target) return { error: 'User not found.' };
    target.banned = Boolean(banned);
    this.save();
    return { user: this.sanitizeUser(target) };
  }

  setUserMute(targetUserId, muted) {
    this.ensureLoaded();
    const target = this.findUserById(targetUserId);
    if (!target) return { error: 'User not found.' };
    target.muted = Boolean(muted);
    this.save();
    return { user: this.sanitizeUser(target) };
  }

  setUserElo(targetUserId, newElo) {
    this.ensureLoaded();
    const target = this.findUserById(targetUserId);
    if (!target) return { error: 'User not found.' };
    if (target.role === 'owner') return { error: 'Owner Elo is locked at 9999.' };
    const clamped = Math.max(100, Math.min(9999, Math.round(Number(newElo) || DEFAULT_ELO)));
    target.elo = clamped;
    target.peakElo = Math.max(target.peakElo, clamped);
    this.save();
    return { user: this.sanitizeUser(target) };
  }

  listReports() {
    this.ensureLoaded();
    return this.data.reports;
  }

  resolveReport(reportId, status, resolvedBy) {
    this.ensureLoaded();
    const rep = this.data.reports.find((r) => r.id === reportId);
    if (!rep) return null;
    rep.status = status;
    rep.resolvedBy = resolvedBy;
    rep.resolvedAt = new Date().toISOString();
    this.save();
    return rep;
  }
}

export const db = new JsonDatabase();
