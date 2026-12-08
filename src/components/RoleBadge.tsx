import React from 'react';
import { Crown, Flame, Shield, ShieldAlert, Sparkles, Swords, Zap } from 'lucide-react';
import { getSlayerTitleDef, getSuperAdminTier, isStaffRole } from '../../shared/roles';

interface RoleBadgeProps {
  role?: string | null;
  title?: string | null;
  earnedTitle?: string | null;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role, title, earnedTitle }) => {
  const hasRole = Boolean(title || isStaffRole(role));
  const slayerDef = getSlayerTitleDef(earnedTitle);
  if (!hasRole && !slayerDef) return null;

  const isGod = role === 'god' || title?.toLowerCase() === 'god';
  const isOwner = role === 'owner' || title?.toLowerCase() === 'owner';
  const isCoOwner = role === 'co_owner' || title?.toLowerCase() === 'co-owner';
  const tier = getSuperAdminTier(role);
  const label =
    title ||
    (isGod
      ? 'God'
      : isOwner
      ? 'Owner'
      : isCoOwner
      ? 'Co-Owner'
      : tier
      ? `Super Admin T${tier}`
      : 'Admin');

  let variantClass = 'is-admin';
  let Icon = Shield;
  if (isGod) {
    variantClass = 'is-god';
    Icon = Sparkles;
  } else if (isOwner) {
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
    <>
      {hasRole && (
        <span className={`role-badge ${variantClass}`} title={`${label} rank`}>
          <Icon size={10} />
          <span>{label.toUpperCase()}</span>
        </span>
      )}
      {slayerDef && (
        <span
          className={`slayer-title-pill tier-${slayerDef.tierRank}`}
          title={slayerDef.description}
        >
          <Swords size={10} />
          <span>{slayerDef.title.toUpperCase()}</span>
        </span>
      )}
    </>
  );
};
