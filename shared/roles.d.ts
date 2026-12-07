export type UserRole =
  | 'owner'
  | 'co_owner'
  | 'super_admin_3'
  | 'super_admin_2'
  | 'super_admin_1'
  | 'admin'
  | 'player';

export interface RolePermissions {
  isStaff: boolean;
  isCoOwner: boolean;
  isOwner: boolean;
  superAdminTier: 0 | 1 | 2 | 3;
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
}

export const ROLE_RANK: Record<UserRole, number>;
export const ROLE_TITLES: Record<UserRole, string | null>;
export const ASSIGNABLE_ROLES: Exclude<UserRole, 'owner'>[];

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
export function getRolePermissions(role?: string | null): RolePermissions;
