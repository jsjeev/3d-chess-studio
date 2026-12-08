export type UserRole =
  | 'god'
  | 'owner'
  | 'co_owner'
  | 'super_admin_3'
  | 'super_admin_2'
  | 'super_admin_1'
  | 'admin'
  | 'player';

export interface PowerLockState {
  disableAllStaffPowers: boolean;
  disabledPowerRoles: Exclude<UserRole, 'god' | 'player'>[];
  allowEarnedSlayerTitles?: boolean;
}

export interface SlayerTitleDef {
  rankRole: Exclude<UserRole, 'player'>;
  title: string;
  icon: string;
  description: string;
  tierRank: number;
}

export interface RolePermissions {
  isStaff: boolean;
  isCoOwner: boolean;
  isOwner: boolean;
  isGod: boolean;
  superAdminTier: 0 | 1 | 2 | 3;
  powersSuppressed: boolean;
  hasAllPublicSkins: boolean;
  hasSecretSkins: boolean;
  canModeratePlayers: boolean;
  canAdjustElo: boolean;
  canAddTime: boolean;
  canSpawnStandardPieces: boolean;
  canManageAdmins: boolean;
  canSpawnExoticPieces: boolean;
  canFlipTurn: boolean;
  canEndMatch: boolean;
  canPromotePawns: boolean;
  canSpawnRoyalEscort: boolean;
  canManageSuperAdmins: boolean;
  canUseExtremePowers: boolean;
  canAssignOwner: boolean;
  canUseGodPowers: boolean;
}

export const GOD_EMAIL: string;
export const ROLE_RANK: Record<UserRole, number>;
export const ROLE_TITLES: Record<UserRole, string | null>;
export const ASSIGNABLE_ROLES: Exclude<UserRole, 'god'>[];
export const STAFF_RANK_ROLES: Exclude<UserRole, 'god' | 'player'>[];

export function isRolePowersSuppressed(
  role?: string | null,
  powerLock?: PowerLockState | boolean | null
): boolean;
export function getRoleRank(role?: string | null): number;
export function isStaffRole(role?: string | null): boolean;
export function getSuperAdminTier(role?: string | null): 0 | 1 | 2 | 3;
export function isSuperAdminRole(role?: string | null): boolean;
export function getRoleTitle(role?: string | null): string | null;
export function canModerateTarget(
  actorRole?: string | null,
  targetRole?: string | null,
  isSelf?: boolean
): boolean;
export function canAssignRole(actorRole?: string | null, nextRole?: string | null): boolean;
export function getRolePermissions(
  role?: string | null,
  powerLock?: PowerLockState | null
): RolePermissions;

export const SLAYER_TITLE_DEFS: SlayerTitleDef[];
export function getSlayerTitleForDefeatedRole(defeatedRole?: string | null): SlayerTitleDef | null;
export function getSlayerTitleDef(titleName?: string | null): SlayerTitleDef | null;
