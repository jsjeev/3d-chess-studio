import React from 'react';
import { Crown, Shield } from 'lucide-react';

interface RoleBadgeProps {
  role?: string | null;
  title?: string | null;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({ role, title }) => {
  if (!title && role !== 'owner' && role !== 'admin') return null;

  const isOwner = role === 'owner' || title?.toLowerCase() === 'owner';
  const label = title || (isOwner ? 'Owner' : 'Admin');

  return (
    <span className={`role-badge ${isOwner ? 'is-owner' : 'is-admin'}`} title={`${label} title`}>
      {isOwner ? <Crown size={10} /> : <Shield size={10} />}
      <span>{label.toUpperCase()}</span>
    </span>
  );
};
