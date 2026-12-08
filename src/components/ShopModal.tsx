import React, { useMemo, useState } from 'react';
import { Check, Coins, Crown, Lock, Search, Sparkles, X } from 'lucide-react';
import {
  ALL_PIECE_SKINS,
  PUBLIC_PIECE_SKINS,
  SECRET_PIECE_SKINS,
  PieceSkin,
  SkinCategory,
} from '../constants/pieceSkins';
import { getRolePermissions } from '../../shared/roles';
import { UserRole } from '../types/chess';
import { PieceSvg } from './PieceSvg';

interface ShopModalProps {
  coins: number;
  userRole?: UserRole | null;
  unlockedIds: string[];
  equippedSkinId: string;
  onBuyOrEquip: (skin: PieceSkin) => Promise<string | null> | string | null;
  onClose: () => void;
}

const CATEGORIES: ('All' | SkinCategory)[] = [
  'All',
  'Secret Mythic',
  'Woodcraft',
  'Precious Metals',
  'Gemstones & Crystal',
  'Neon & Cyber',
  'Galaxy & Cosmic',
  'Marble & Stone',
  'Elemental Forces',
  'Carbon & Tech',
  'Artisan & Mosaic',
  'Tournament Legends',
];

export const ShopModal: React.FC<ShopModalProps> = ({
  coins,
  userRole,
  unlockedIds,
  equippedSkinId,
  onBuyOrEquip,
  onClose,
}) => {
  const perms = getRolePermissions(userRole);
  const [category, setCategory] = useState<'All' | SkinCategory>('All');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleSkins = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_PIECE_SKINS.filter((skin) => {
      if (category !== 'All' && skin.category !== category) return false;
      if (q) {
        return (
          skin.name.toLowerCase().includes(q) ||
          skin.category.toLowerCase().includes(q) ||
          skin.pattern.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [category, query]);

  const isSkinUnlocked = (skin: PieceSkin) => {
    if (skin.isSecret) return perms.hasSecretSkins;
    if (perms.hasAllPublicSkins) return true;
    return skin.id === 'classic-boxwood' || skin.price === 0 || unlockedIds.includes(skin.id);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="dialog-modal wide-modal"
        style={{ width: 'min(780px, 96vw)', maxHeight: '88vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Sparkles size={18} color="#fbbf24" />
            <h3 style={{ margin: 0 }}>Piece Texture Studio & Coin Shop</h3>
            <span className="pill-badge">
              {PUBLIC_PIECE_SKINS.length} Textures + {SECRET_PIECE_SKINS.length} Secret
            </span>
          </div>
          <div className="inline-flex-center">
            <span className="coin-pill">
              <Coins size={13} />{' '}
              {perms.isOwner || perms.isGod ? '∞ Coins' : `${coins} Coins`}
            </span>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="shop-perks-banner">
          {perms.hasSecretSkins ? (
            <span>
              <Crown size={13} color="#fbbf24" /> <strong>Royal / God Privilege:</strong> All{' '}
              {PUBLIC_PIECE_SKINS.length} textures + all {SECRET_PIECE_SKINS.length} Secret Mythic
              skins unlocked FREE!
            </span>
          ) : perms.hasAllPublicSkins ? (
            <span>
              <Sparkles size={13} color="#a78bfa" /> <strong>Staff Rank Perk:</strong> All{' '}
              {PUBLIC_PIECE_SKINS.length} public piece textures are unlocked FREE! (Co-Owner, Owner
              & God unlock Secret Mythic skins)
            </span>
          ) : (
            <span>
              Earn Coins by winning games, solving Lessons & Puzzles, and unlocking Achievements!
              Admins+ get all 100 public textures free.
            </span>
          )}
        </div>

        <div className="openings-search-row">
          <Search size={14} />
          <input
            type="text"
            className="text-input"
            placeholder="Search 110 piece textures (Gold, Cyber, Ruby, Cosmic, Neon)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="shop-category-pills">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`seg-btn ${category === cat ? 'is-active' : ''} ${
                cat === 'Secret Mythic' ? 'is-secret-tab' : ''
              }`}
              onClick={() => setCategory(cat)}
            >
              {cat === 'Secret Mythic' ? '👑 Secret (10)' : cat}
            </button>
          ))}
        </div>

        {error && <div className="error-text">{error}</div>}

        <div className="shop-grid">
          {visibleSkins.map((skin) => {
            const unlocked = isSkinUnlocked(skin);
            const equipped = equippedSkinId === skin.id;
            const lockedSecret = Boolean(skin.isSecret && !perms.hasSecretSkins);

            return (
              <div
                key={skin.id}
                className={`shop-skin-card ${equipped ? 'is-equipped' : ''} ${
                  skin.isSecret ? 'is-secret-card' : ''
                }`}
              >
                <div className="shop-skin-preview">
                  <div className="shop-piece-box">
                    <PieceSvg type="n" color="w" skinOverride={skin} />
                  </div>
                  <div className="shop-piece-box">
                    <PieceSvg type="q" color="b" skinOverride={skin} />
                  </div>
                </div>

                <div className="shop-skin-info">
                  <strong>{skin.name}</strong>
                  <span className="muted-text">
                    {skin.isSecret
                      ? `👑 Secret • ${skin.pattern.replace('_', ' ')}`
                      : `${skin.category} • ${skin.pattern.replace('_', ' ')}`}
                  </span>
                </div>

                <button
                  type="button"
                  className={`btn-xs full-width ${
                    equipped
                      ? 'btn-primary'
                      : lockedSecret
                      ? 'btn-secondary'
                      : unlocked
                      ? 'btn-secondary'
                      : 'btn-primary'
                  }`}
                  disabled={busyId === skin.id || lockedSecret}
                  onClick={async () => {
                    setError(null);
                    setBusyId(skin.id);
                    try {
                      const err = await onBuyOrEquip(skin);
                      if (err) setError(err);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                >
                  {equipped ? (
                    <>
                      <Check size={12} /> Equipped
                    </>
                  ) : lockedSecret ? (
                    <>
                      <Lock size={12} /> Co-Owner+ Secret
                    </>
                  ) : unlocked ? (
                    'Equip Texture'
                  ) : (
                    <>
                      <Coins size={12} /> Buy {skin.price}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
