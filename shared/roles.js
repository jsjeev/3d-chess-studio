export const ROLE_RANK = {
  player: 0,
  admin: 1,
  super_admin_1: 2,
  super_admin_2: 3,
  super_admin_3: 4,
  co_owner: 5,
  owner: 6,
};

export const ROLE_TITLES = {
  player: null,
  admin: 'Admin',
  super_admin_1: 'Super Admin T1',
  super_admin_2: 'Super Admin T2',
  super_admin_3: 'Super Admin T3',
  co_owner: 'Co-Owner',
  owner: 'Owner',
};

export const ASSIGNABLE_ROLES = [
  'player',
  'admin',
  'super_admin_1',
  'super_admin_2',
  'super_admin_3',
  'co_owner',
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
  if (targetRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  return getRoleRank(actorRole) > getRoleRank(targetRole);
}

export function canAssignRole(actorRole, nextRole) {
  if (nextRole === 'owner') return false;
  if (!ASSIGNABLE_ROLES.includes(nextRole)) return false;
  if (actorRole === 'owner') return true;
  if (actorRole === 'co_owner') {
    return nextRole !== 'co_owner';
  }
  if (actorRole === 'super_admin_2' || actorRole === 'super_admin_3') {
    return nextRole === 'player' || nextRole === 'admin';
  }
  return false;
}

export function getRolePermissions(role) {
  const rank = getRoleRank(role);
  return {
    isStaff: rank >= ROLE_RANK.admin,
    isCoOwner: rank >= ROLE_RANK.co_owner,
    isOwner: rank >= ROLE_RANK.owner,
    superAdminTier: getSuperAdminTier(role),
    canModeratePlayers: rank >= ROLE_RANK.admin,
    canAdjustElo: rank >= ROLE_RANK.super_admin_1,
    canAddTime: rank >= ROLE_RANK.super_admin_1,
    canSpawnStandardPieces: rank >= ROLE_RANK.super_admin_1,
    canManageAdmins: rank >= ROLE_RANK.super_admin_2,
    canSpawnExoticPieces: rank >= ROLE_RANK.super_admin_2,
    canFlipTurn: rank >= ROLE_RANK.super_admin_2,
    canEndMatch: rank >= ROLE_RANK.super_admin_3,
    canPromotePawns: rank >= ROLE_RANK.super_admin_3,
    canSpawnRoyalEscort: rank >= ROLE_RANK.super_admin_3,
    canManageSuperAdmins: rank >= ROLE_RANK.co_owner,
    canUseExtremePowers: rank >= ROLE_RANK.co_owner,
  };
}
