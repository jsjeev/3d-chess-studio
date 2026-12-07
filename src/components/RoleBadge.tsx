import React from 'react';
import { Crown, Flame, Shield, ShieldAlert, Zap } from 'lucide-react';
import { getSuperAdminTier, isStaffRole } from '../../shared/roles';

interface RoleBadgeProps {
  role?: string | null;
  title?: string | null;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role, title }) => {
  if (!title && !isStaffRole(role)) return null;

  const isOwner = role === 'owner' || title?.toLowerCase() === 'owner';
  const isCoOwner = role === 'co_owner' || title?.toLowerCase() === 'co-owner';
  const tier = getSuperAdminTier(role);
  const label =
    title ||
    (isOwner ? 'Owner' : isCoOwner ? 'Co-Owner' : tier ? `Super Admin T${tier}` : 'Admin');

  let variantClass = 'is-admin';
  let Icon = Shield;
  if (isOwner) {
    variantClass = 'is-owner';
    Icon = Crown;
  } else if (isCoOwner) {
    variantClass = 'is-co-owner';
    Icon = Crown;
  } else if (tier === 3) {
    variantClass = 'is-super-3';
    Icon = Flame;
  } else if (tier === 2) {
    variantClass = 'is-super-2';
    Icon = Zap;
  } else if (tier === 1) {
    variantClass = 'is-super-1';
    Icon = ShieldAlert;
  }

  return (
    <span className={`role-badge ${variantClass}`} title={`${label} title`}>
      <Icon size={10} />
      <span>{label.toUpperCase()}</span>
    </span>
  );
};
