export const GOD_EMAIL = 'js.jeev2k@gmail.com';

export const ROLE_RANK = {
  player: 0,
  admin: 1,
  super_admin_1: 2,
  super_admin_2: 3,
  super_admin_3: 4,
  co_owner: 5,
  owner: 6,
  god: 7,
};

export const ROLE_TITLES = {
  player: null,
  admin: 'Admin',
  super_admin_1: 'Super Admin T1',
  super_admin_2: 'Super Admin T2',
  super_admin_3: 'Super Admin T3',
  co_owner: 'Co-Owner',
  owner: 'Owner',
  god: 'God',
};

export const ASSIGNABLE_ROLES = [
  'player',
  'admin',
  'super_admin_1',
  'super_admin_2',
  'super_admin_3',
  'co_owner',
  'owner',
];

export function getRoleRank(role) {
  return ROLE_RANK[role] ?? 0;
}

export function isStaffRole(role) {
  return getRoleRank(role) >= ROLE_RANK.admin;
}

export function getSuperAdminTier(role) {
  if (role === 'super_admin_1') return 1;
  if (role === 'super_admin_2') return 2;
  if (role === 'super_admin_3') return 3;
  return 0;
}

export function isSuperAdminRole(role) {
  return getSuperAdminTier(role) > 0;
}

export function getRoleTitle(role) {
  return ROLE_TITLES[role] ?? null;
}

export function canModerateTarget(actorRole, targetRole, isSelf = false) {
  if (isSelf) return false;
  if (targetRole === 'god') return false;
  if (actorRole === 'god') return true;
  if (targetRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  return getRoleRank(actorRole) > getRoleRank(targetRole);
}

export function canAssignRole(actorRole, nextRole) {
  if (nextRole === 'god') return false;
  if (!ASSIGNABLE_ROLES.includes(nextRole)) return false;
  if (actorRole === 'god') return true;
  if (nextRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  if (actorRole === 'co_owner') {
    return nextRole !== 'co_owner';
  }
  if (actorRole === 'super_admin_2' || actorRole === 'super_admin_3') {
    return nextRole === 'player' || nextRole === 'admin';
  }
  return false;
}

export const STAFF_RANK_ROLES = [
  'admin',
  'super_admin_1',
  'super_admin_2',
  'super_admin_3',
  'co_owner',
  'owner',
];

export function isRolePowersSuppressed(role, powerLock) {
  if (!role || role === 'god' || role === 'player') return false;
  if (!powerLock) return false;
  if (powerLock.disableAllStaffPowers) return true;
  if (Array.isArray(powerLock.disabledPowerRoles) && powerLock.disabledPowerRoles.includes(role)) {
    return true;
  }
  return false;
}

export function getRolePermissions(role, powerLock = null) {
  const rank = getRoleRank(role);
  const suppressed = isRolePowersSuppressed(role, powerLock);
  return {
    isStaff: rank >= ROLE_RANK.admin,
    isCoOwner: rank >= ROLE_RANK.co_owner,
    isOwner: rank >= ROLE_RANK.owner,
    isGod: rank >= ROLE_RANK.god,
    superAdminTier: getSuperAdminTier(role),
    powersSuppressed: suppressed,
    hasAllPublicSkins: rank >= ROLE_RANK.admin,
    hasSecretSkins: rank >= ROLE_RANK.co_owner,
    canModeratePlayers: !suppressed && rank >= ROLE_RANK.admin,
    canAdjustElo: !suppressed && rank >= ROLE_RANK.super_admin_1,
    canAddTime: !suppressed && rank >= ROLE_RANK.super_admin_1,
    canSpawnStandardPieces: !suppressed && rank >= ROLE_RANK.super_admin_1,
    canManageAdmins: !suppressed && rank >= ROLE_RANK.super_admin_2,
    canSpawnExoticPieces: !suppressed && rank >= ROLE_RANK.super_admin_2,
    canFlipTurn: !suppressed && rank >= ROLE_RANK.super_admin_2,
    canEndMatch: !suppressed && rank >= ROLE_RANK.super_admin_3,
    canPromotePawns: !suppressed && rank >= ROLE_RANK.super_admin_3,
    canSpawnRoyalEscort: !suppressed && rank >= ROLE_RANK.super_admin_3,
    canManageSuperAdmins: !suppressed && rank >= ROLE_RANK.co_owner,
    canUseExtremePowers: !suppressed && rank >= ROLE_RANK.co_owner,
    canAssignOwner: rank >= ROLE_RANK.god,
    canUseGodPowers: rank >= ROLE_RANK.god,
  };
}

export const SLAYER_TITLE_DEFS = [
  {
    rankRole: 'god',
    title: 'Godslayer',
    icon: '⚔️',
    description: 'Defeated God (9999 Elo) in an online match',
    tierRank: 7,
  },
  {
    rankRole: 'owner',
    title: 'Kingslayer',
    icon: '👑',
    description: 'Defeated an Owner in an online match',
    tierRank: 6,
  },
  {
    rankRole: 'co_owner',
    title: 'Thronebreaker',
    icon: '🗡️',
    description: 'Defeated a Co-Owner in an online match',
    tierRank: 5,
  },
  {
    rankRole: 'super_admin_3',
    title: 'Titanbane',
    icon: '🔥',
    description: 'Defeated a Super Admin T3 in an online match',
    tierRank: 4,
  },
  {
    rankRole: 'super_admin_2',
    title: 'Stormbreaker',
    icon: '⚡',
    description: 'Defeated a Super Admin T2 in an online match',
    tierRank: 3,
  },
  {
    rankRole: 'super_admin_1',
    title: 'Vanguard Slayer',
    icon: '🛡️',
    description: 'Defeated a Super Admin T1 in an online match',
    tierRank: 2,
  },
  {
    rankRole: 'admin',
    title: 'Sentinel Hunter',
    icon: '🏹',
    description: 'Defeated an Admin in an online match',
    tierRank: 1,
  },
];

export function getSlayerTitleForDefeatedRole(defeatedRole) {
  return SLAYER_TITLE_DEFS.find((d) => d.rankRole === defeatedRole) || null;
}

export function getSlayerTitleDef(titleName) {
  if (!titleName) return null;
  return SLAYER_TITLE_DEFS.find((d) => d.title === titleName) || null;
}
