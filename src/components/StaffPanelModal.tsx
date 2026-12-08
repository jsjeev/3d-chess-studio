import React, { useEffect, useState } from 'react';
import {
  Ban,
  Crown,
  DoorOpen,
  EyeOff,
  Flame,
  Lock,
  Microscope,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Unlock,
  UserMinus,
  UserPlus,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  AnyPieceSymbol,
  EXOTIC_PIECES,
  ExoticPieceSymbol,
  isExoticType,
} from '../../shared/fairyPieces';
import { ExtremeBoardPowerId, StaffMatchPowerId } from '../../shared/extremePowers';
import {
  ASSIGNABLE_ROLES,
  STAFF_RANK_ROLES,
  PowerLockState,
  canAssignRole,
  canModerateTarget,
  getRolePermissions,
  getRoleRank,
  ROLE_TITLES,
} from '../../shared/roles';
import {
  addRoomPlayerApi,
  fetchStaffOverview,
  fetchStaffRoomsApi,
  kickRoomPlayerApi,
  ownerEditRoomBoardApi,
  ownerEndRoomApi,
  resolveReportApi,
  setGodPowerLockApi,
  setUserBanApi,
  setUserCoinsApi,
  setUserEloApi,
  setUserMuteApi,
  setUserRoleApi,
  staffTriggerRoomPowerApi,
} from '../services/authClient';
import {
  FairPlayReport,
  PlayerColor,
  StaffRoomSummary,
  UserProfile,
  UserRole,
} from '../types/chess';
import { PieceSvg } from './PieceSvg';
import { RoleBadge } from './RoleBadge';

interface StaffPanelModalProps {
  currentUser: UserProfile;
  onRefreshSelf: () => void;
  onLoadPgnInAnalysis: (pgn: string) => void;
  onSpawnOnBoard: (
    action: 'add' | 'remove',
    square: string,
    pieceType: Exclude<AnyPieceSymbol, 'k'>,
    color: PlayerColor
  ) => string | null;
  onTriggerLocalPower: (
    power: ExtremeBoardPowerId,
    targetColor: PlayerColor
  ) => string | null;
  onEnableClickToPlace: (
    pieceType: Exclude<AnyPieceSymbol, 'k'>,
    color: PlayerColor
  ) => void;
  onRoleChangeEffect?: (
    direction: 'promoted' | 'demoted',
    username: string,
    newTitle: string
  ) => void;
  onClose: () => void;
}

const ALL_SPAWN_OPTIONS: { type: Exclude<AnyPieceSymbol, 'k'>; label: string; group: 'exotic' | 'standard' }[] = [
  { type: 'm', label: 'Amazon (Queen + Knight)', group: 'exotic' },
  { type: 'a', label: 'Archbishop (Knight + Bishop)', group: 'exotic' },
  { type: 'c', label: 'Chancellor (Rook + Knight)', group: 'exotic' },
  { type: 'g', label: 'Royal Guard (King + Rook)', group: 'exotic' },
  { type: 'u', label: 'Centaur (King + Knight)', group: 'exotic' },
  { type: 'd', label: 'Dragon (King + Bishop)', group: 'exotic' },
  { type: 'h', label: 'Nightrider (Super-Knight)', group: 'exotic' },
  { type: 'q', label: 'Queen', group: 'standard' },
  { type: 'r', label: 'Rook', group: 'standard' },
  { type: 'b', label: 'Bishop', group: 'standard' },
  { type: 'n', label: 'Knight', group: 'standard' },
  { type: 'p', label: 'Pawn', group: 'standard' },
];

export const StaffPanelModal: React.FC<StaffPanelModalProps> = ({
  currentUser,
  onRefreshSelf,
  onLoadPgnInAnalysis,
  onSpawnOnBoard,
  onTriggerLocalPower,
  onEnableClickToPlace,
  onRoleChangeEffect,
  onClose,
}) => {
  const perms = getRolePermissions(
    currentUser.role,
    currentUser.powersSuppressed
      ? { disableAllStaffPowers: true, disabledPowerRoles: [] }
      : null
  );
  const isGod = perms.isGod;
  const isOwner = perms.isOwner;
  const isCoOwner = currentUser.role === 'co_owner';
  const tier = perms.superAdminTier;
  const [tab, setTab] = useState<'users' | 'rooms' | 'pieces' | 'reports'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<FairPlayReport[]>([]);
  const [rooms, setRooms] = useState<StaffRoomSummary[]>([]);
  const [powerLock, setPowerLock] = useState<PowerLockState>(
    currentUser.godPowerLock || { disableAllStaffPowers: false, disabledPowerRoles: [] }
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [eloEdits, setEloEdits] = useState<Record<string, string>>({});
  const [addTargetByRoom, setAddTargetByRoom] = useState<Record<string, string>>({});

  // Piece Spawner inside Staff Panel
  const [pieceType, setPieceType] = useState<Exclude<AnyPieceSymbol, 'k'>>(
    perms.canSpawnExoticPieces ? 'm' : 'q'
  );
  const [pieceColor, setPieceColor] = useState<PlayerColor>('w');
  const [targetSquare, setTargetSquare] = useState('d5');
  const [selectedRoomCode, setSelectedRoomCode] = useState<string>('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [overview, roomRes] = await Promise.all([
        fetchStaffOverview(),
        fetchStaffRoomsApi(),
      ]);
      setUsers(overview.users);
      setReports(overview.reports);
      if (overview.godPowerLock) {
        setPowerLock(overview.godPowerLock);
      }
      setRooms(roomRes.rooms);
      if (roomRes.rooms.length > 0 && !selectedRoomCode) {
        const playingRoom = roomRes.rooms.find((r) => r.status === 'playing') || roomRes.rooms[0];
        setSelectedRoomCode(playingRoom.code);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAction = async (fn: () => Promise<unknown>) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      await loadAll();
      onRefreshSelf();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="dialog-modal wide-modal"
        style={{ width: 'min(700px, 96vw)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <div className="inline-flex-center" style={{ gap: 8 }}>
            {isGod ? (
              <Sparkles size={18} color="#fde047" />
            ) : isOwner ? (
              <Crown size={18} color="#fbbf24" />
            ) : isCoOwner ? (
              <Crown size={18} color="#fdba74" />
            ) : tier === 3 ? (
              <Flame size={18} color="#fb7185" />
            ) : tier === 2 ? (
              <Zap size={18} color="#38bdf8" />
            ) : tier === 1 ? (
              <ShieldAlert size={18} color="#a78bfa" />
            ) : (
              <Shield size={18} color="#c4b5fd" />
            )}
            <h3 style={{ margin: 0 }}>
              {isGod
                ? 'God Command Center'
                : isOwner
                ? 'Owner Command Center'
                : isCoOwner
                ? 'Co-Owner Command Center'
                : tier > 0
                ? `Super Admin T${tier} Command Center`
                : 'Admin Moderation Panel'}
            </h3>
            <RoleBadge role={currentUser.role} title={currentUser.title} />
          </div>
          <div className="inline-flex-center" style={{ gap: 6 }}>
            <button type="button" className="icon-btn" onClick={loadAll} title="Refresh">
              <RefreshCw size={14} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="muted-text">
          {isGod
            ? 'God Supreme Powers (js.jeev2k@gmail.com Exclusive): Every Owner/Co-Owner/Super Admin power + Assign Owner • Divine Ascension • Thanos Snap • Immortal Fortress • Reality Flip • Divine Judgment • Smite Clock (0:01) • Grant Coins • All 110 Secret Skins FREE.'
            : isOwner || isCoOwner
            ? `${isOwner ? 'Owner' : 'Co-Owner'} Extreme Powers: ${isOwner ? 'Elo 9999 • Assign Co-Owner & T1-T3 • ' : 'Assign Super Admins T1-T3 & Admins • '}All 110 Secret Skins FREE • Amazon Swarm • Steal Piece • Meteor Strike • Nightrider & Dragon Squads • Steal Turn • Clear Enemy • Resurrect Army • Drain Clock.`
            : tier === 3
            ? 'Super Admin T3 Powers: Promote Admins • Instant End Match • Pawns to Queens • Royal Escort • Force Turn • Spawn Exotic Pieces • +Time • Adjust Elo & Moderate T1/T2.'
            : tier === 2
            ? 'Super Admin T2 Powers: Promote Admins • Spawn Exotic & Standard Pieces • Force Turn • +Time • Adjust Elo & Moderate T1/Admin/Players.'
            : tier === 1
            ? 'Super Admin T1 Powers: Spawn Standard Pieces • +Time Warp • Adjust Regular Elo • Mute/Ban/Kick Admins & Players.'
            : 'Admin Powers: Fair Play Exempt • Kick/Add Players in Rooms • Mute/Ban Regular Players • Review Reports.'}
        </div>

        <div
          className="subtab-row"
          style={{ gridTemplateColumns: perms.canSpawnStandardPieces ? 'repeat(4, 1fr)' : 'repeat(3, 1fr)' }}
        >
          <button
            type="button"
            className={`subtab-btn ${tab === 'users' ? 'is-active' : ''}`}
            onClick={() => setTab('users')}
          >
            Players ({users.length})
          </button>
          <button
            type="button"
            className={`subtab-btn ${tab === 'rooms' ? 'is-active' : ''}`}
            onClick={() => setTab('rooms')}
          >
            Live Rooms ({rooms.length})
          </button>
          {perms.canSpawnStandardPieces && (
            <button
              type="button"
              className={`subtab-btn ${tab === 'pieces' ? 'is-active' : ''}`}
              onClick={() => setTab('pieces')}
            >
              <Sparkles size={12} /> Pieces & Powers
            </button>
          )}
          <button
            type="button"
            className={`subtab-btn ${tab === 'reports' ? 'is-active' : ''}`}
            onClick={() => setTab('reports')}
          >
            Reports ({reports.filter((r) => r.status === 'open').length})
          </button>
        </div>

        {error && <div className="error-text">{error}</div>}
        {notice && <div className="accepted-pill">{notice}</div>}
        {!isGod && perms.powersSuppressed && (
          <div className="error-text">
            <Lock size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Powers for your rank are currently disabled.
          </div>
        )}

        {isGod && (
          <div
            className={`god-secret-seal-card ${
              powerLock.disableAllStaffPowers || powerLock.disabledPowerRoles.length > 0
                ? 'is-sealed'
                : ''
            }`}
          >
            <div className="staff-row-top">
              <div className="inline-flex-center" style={{ gap: 6 }}>
                <EyeOff size={14} color="#fde047" />
                <strong style={{ color: '#fde047', fontSize: 13 }}>
                  Secret Ability: Power Seal (Disable Other Rankings)
                </strong>
              </div>
              <button
                type="button"
                className={`btn-xs ${powerLock.disableAllStaffPowers ? 'btn-danger' : 'is-god-btn'}`}
                onClick={() =>
                  handleAction(async () => {
                    const nextAll = !powerLock.disableAllStaffPowers;
                    const res = await setGodPowerLockApi({
                      disableAllStaffPowers: nextAll,
                      disabledPowerRoles: powerLock.disabledPowerRoles,
                    });
                    setPowerLock(res.powerLock);
                    setNotice(
                      nextAll
                        ? 'Secret God Seal ACTIVE: All Admin, Super Admin, Co-Owner & Owner powers disabled!'
                        : 'Secret God Seal lifted: Non-God rank powers restored.'
                    );
                  })
                }
              >
                {powerLock.disableAllStaffPowers ? <Unlock size={12} /> : <Lock size={12} />}{' '}
                {powerLock.disableAllStaffPowers
                  ? "Unseal ALL Ranks' Powers"
                  : "Disable ALL Ranks' Powers (Admin → Owner)"}
              </button>
            </div>
            <div className="god-seal-role-grid">
              {STAFF_RANK_ROLES.map((r) => {
                const locked =
                  powerLock.disableAllStaffPowers || powerLock.disabledPowerRoles.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={powerLock.disableAllStaffPowers}
                    className={`btn-xs ${locked ? 'btn-danger' : 'btn-secondary'}`}
                    onClick={() =>
                      handleAction(async () => {
                        const exists = powerLock.disabledPowerRoles.includes(r);
                        const nextRoles = exists
                          ? powerLock.disabledPowerRoles.filter((x) => x !== r)
                          : [...powerLock.disabledPowerRoles, r];
                        const res = await setGodPowerLockApi({
                          disableAllStaffPowers: false,
                          disabledPowerRoles: nextRoles,
                        });
                        setPowerLock(res.powerLock);
                        setNotice(
                          `${ROLE_TITLES[r]} powers ${exists ? 'restored' : 'sealed'}.`
                        );
                      })
                    }
                  >
                    {locked ? <Lock size={10} /> : <Unlock size={10} />} {ROLE_TITLES[r]}
                  </button>
                );
              })}
              <button
                type="button"
                className={`btn-xs ${
                  powerLock.allowEarnedSlayerTitles !== false ? 'btn-primary' : 'btn-danger'
                }`}
                onClick={() =>
                  handleAction(async () => {
                    const nextAllow = !(powerLock.allowEarnedSlayerTitles !== false);
                    const res = await setGodPowerLockApi({
                      disableAllStaffPowers: powerLock.disableAllStaffPowers,
                      disabledPowerRoles: powerLock.disabledPowerRoles,
                      allowEarnedSlayerTitles: nextAllow,
                    });
                    setPowerLock(res.powerLock);
                    setNotice(
                      nextAllow
                        ? 'Earned Slayer Titles ENABLED: Players earn cool titles for defeating ranked staff!'
                        : 'Earned Slayer Titles PAUSED by God.'
                    );
                  })
                }
              >
                <Crown size={10} /> Rank-Defeat Titles:{' '}
                {powerLock.allowEarnedSlayerTitles !== false ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="empty-state">Loading staff data...</div>
        ) : (
          <>
            {tab === 'users' && (
              <div className="staff-scroll-list">
                {users.length === 0 ? (
                  <div className="empty-state">No registered users yet.</div>
                ) : (
                  users.map((u) => {
                    const canModerate = canModerateTarget(
                      currentUser.role,
                      u.role,
                      currentUser.id === u.id
                    );
                    const assignableForActor = ASSIGNABLE_ROLES.filter((r) =>
                      canAssignRole(currentUser.role, r)
                    );
                    const canChangeRole =
                      canModerate &&
                      perms.canManageAdmins &&
                      assignableForActor.length > 0;
                    return (
                      <div key={u.id} className="staff-row-card">
                        <div className="staff-row-top">
                          <div className="inline-flex-center" style={{ gap: 6, flexWrap: 'wrap' }}>
                            <strong>{u.username}</strong>
                            <RoleBadge
                              role={u.role}
                              title={u.title}
                              earnedTitle={u.activeEarnedTitle}
                            />
                            <span className="muted-text">({u.email})</span>
                            {u.banned && <span className="status-tag-danger">BANNED</span>}
                            {u.muted && <span className="status-tag-warn">MUTED</span>}
                          </div>
                          <span className="leader-elo">{u.elo} Elo</span>
                        </div>

                        <div className="staff-actions-bar">
                          {canChangeRole && (
                            <select
                              className="control-select"
                              style={{ width: 'auto', minWidth: 138, padding: '4px 8px', fontSize: 11 }}
                              value={u.role}
                              onChange={(e) => {
                                const prevRank = getRoleRank(u.role);
                                const nextRole = e.target.value as UserRole;
                                const nextRank = getRoleRank(nextRole);
                                handleAction(async () => {
                                  await setUserRoleApi(u.id, nextRole);
                                  if (nextRank > prevRank) {
                                    onRoleChangeEffect?.(
                                      'promoted',
                                      u.username,
                                      ROLE_TITLES[nextRole] || 'Player'
                                    );
                                  } else if (nextRank < prevRank) {
                                    onRoleChangeEffect?.(
                                      'demoted',
                                      u.username,
                                      ROLE_TITLES[nextRole] || 'Player'
                                    );
                                  }
                                });
                              }}
                            >
                              {assignableForActor.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_TITLES[r] || 'Player'}
                                </option>
                              ))}
                              {!assignableForActor.includes(u.role as Exclude<UserRole, 'god'>) && (
                                <option value={u.role}>{ROLE_TITLES[u.role] || u.role}</option>
                              )}
                            </select>
                          )}

                          {(isGod || (isOwner && perms.canModeratePlayers)) && u.role !== 'god' && u.role !== 'owner' && (
                            <button
                              type="button"
                              className="btn-xs btn-secondary"
                              onClick={() =>
                                handleAction(() =>
                                  setUserCoinsApi(u.id, Number(u.coins ?? 250) + 500)
                                )
                              }
                            >
                              +500 Coins ({u.coins ?? 250})
                            </button>
                          )}

                          {perms.canAdjustElo && canModerate && (
                            <div className="inline-flex-center" style={{ gap: 4 }}>
                              <input
                                type="number"
                                className="elo-mini-input"
                                min={100}
                                max={9999}
                                placeholder={String(u.elo)}
                                value={eloEdits[u.id] ?? ''}
                                onChange={(e) =>
                                  setEloEdits((p) => ({ ...p, [u.id]: e.target.value }))
                                }
                              />
                              <button
                                type="button"
                                className="btn-xs btn-secondary"
                                onClick={() =>
                                  handleAction(() =>
                                    setUserEloApi(
                                      u.id,
                                      Number(eloEdits[u.id] || u.elo)
                                    )
                                  )
                                }
                              >
                                Set Elo
                              </button>
                            </div>
                          )}

                          {canModerate && perms.canModeratePlayers && (
                            <>
                              <button
                                type="button"
                                className="btn-xs btn-secondary"
                                onClick={() =>
                                  handleAction(() => setUserMuteApi(u.id, !u.muted))
                                }
                              >
                                <VolumeX size={12} /> {u.muted ? 'Unmute' : 'Mute'}
                              </button>
                              <button
                                type="button"
                                className="btn-xs btn-danger"
                                onClick={() =>
                                  handleAction(() => setUserBanApi(u.id, !u.banned))
                                }
                              >
                                <Ban size={12} /> {u.banned ? 'Unban' : 'Ban'}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'rooms' && (
              <div className="staff-scroll-list">
                {rooms.length === 0 ? (
                  <div className="empty-state">No active online rooms right now.</div>
                ) : (
                  rooms.map((r) => (
                    <div key={r.code} className="staff-row-card">
                      <div className="staff-row-top">
                        <div className="inline-flex-center" style={{ gap: 8 }}>
                          <strong className="room-code-mini">{r.code}</strong>
                          <span className="result-pill">{r.status.toUpperCase()}</span>
                          <span className="muted-text">
                            {r.rated ? 'Rated' : 'Casual'} • {r.plies} plies
                          </span>
                        </div>
                        {perms.canEndMatch && r.status === 'playing' && (
                          <div className="inline-flex-center" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="btn-xs btn-danger"
                              onClick={() =>
                                handleAction(() => ownerEndRoomApi(r.code, '1-0'))
                              }
                            >
                              End 1-0
                            </button>
                            <button
                              type="button"
                              className="btn-xs btn-danger"
                              onClick={() =>
                                handleAction(() => ownerEndRoomApi(r.code, '1/2-1/2'))
                              }
                            >
                              End Draw
                            </button>
                            <button
                              type="button"
                              className="btn-xs btn-danger"
                              onClick={() =>
                                handleAction(() => ownerEndRoomApi(r.code, '0-1'))
                              }
                            >
                              End 0-1
                            </button>
                          </div>
                        )}
                      </div>

                      {r.status === 'playing' && perms.canAddTime && (
                        <div className="staff-actions-bar">
                          {(
                            [
                              { id: 'add_time', label: '+60s White', targetColor: 'w', show: perms.canAddTime },
                              { id: 'add_time', label: '+60s Black', targetColor: 'b', show: perms.canAddTime },
                              { id: 'claim_turn', label: 'Steal Turn W', targetColor: 'w', show: perms.canFlipTurn },
                              { id: 'flip_turn', label: 'Flip Turn (T2+)', targetColor: 'w', show: perms.canFlipTurn },
                              { id: 'promote_pawns', label: 'Pawns→Q W (T3+)', targetColor: 'w', show: perms.canPromotePawns },
                              { id: 'royal_escort', label: 'Escort W (T3+)', targetColor: 'w', show: perms.canSpawnRoyalEscort },
                              { id: 'steal_piece', label: 'Steal Piece', targetColor: 'w', show: perms.canUseExtremePowers },
                              { id: 'meteor_strike', label: 'Meteor Strike', targetColor: 'w', show: perms.canUseExtremePowers },
                              { id: 'dragon_squadron', label: 'Dragon Squad', targetColor: 'w', show: perms.canUseExtremePowers },
                              { id: 'nightrider_cavalry', label: 'Nightriders', targetColor: 'w', show: perms.canUseExtremePowers },
                              { id: 'amazon_swarm', label: 'Amazon Swarm W', targetColor: 'w', show: perms.canUseExtremePowers },
                              { id: 'clear_enemy', label: 'Nuke Black Army', targetColor: 'w', show: perms.canUseExtremePowers },
                            ] as { id: StaffMatchPowerId; label: string; targetColor: 'w' | 'b'; show: boolean }[]
                          )
                            .filter((p) => p.show)
                            .map((p) => (
                              <button
                                key={`${p.id}-${p.label}`}
                                type="button"
                                className={`btn-xs ${
                                  p.id === 'clear_enemy' || p.id === 'amazon_swarm'
                                    ? 'btn-danger'
                                    : 'btn-secondary'
                                }`}
                                onClick={() =>
                                  handleAction(() =>
                                    staffTriggerRoomPowerApi(r.code, {
                                      power: p.id,
                                      targetColor: p.targetColor,
                                    })
                                  )
                                }
                              >
                                <Zap size={10} /> {p.label}
                              </button>
                            ))}
                        </div>
                      )}

                      <div className="staff-seats-row">
                        <div className="seat-pill">
                          <span>W: {r.players.w ? r.players.w.name : 'Empty'}</span>
                          {r.players.w && perms.canModeratePlayers && (
                            <button
                              type="button"
                              className="btn-xs btn-danger"
                              onClick={() =>
                                handleAction(() => kickRoomPlayerApi(r.code, 'w'))
                              }
                            >
                              <UserMinus size={11} /> Kick
                            </button>
                          )}
                        </div>
                        <div className="seat-pill">
                          <span>B: {r.players.b ? r.players.b.name : 'Empty'}</span>
                          {r.players.b && perms.canModeratePlayers && (
                            <button
                              type="button"
                              className="btn-xs btn-danger"
                              onClick={() =>
                                handleAction(() => kickRoomPlayerApi(r.code, 'b'))
                              }
                            >
                              <UserMinus size={11} /> Kick
                            </button>
                          )}
                        </div>
                      </div>

                      {(!r.players.w || !r.players.b) && perms.canModeratePlayers && (
                        <div className="chat-input-row">
                          <input
                            type="text"
                            className="text-input"
                            placeholder="Add player (username or email)..."
                            value={addTargetByRoom[r.code] ?? ''}
                            onChange={(e) =>
                              setAddTargetByRoom((p) => ({ ...p, [r.code]: e.target.value }))
                            }
                          />
                          <button
                            type="button"
                            className="btn-xs btn-primary"
                            onClick={() =>
                              handleAction(() =>
                                addRoomPlayerApi(r.code, addTargetByRoom[r.code] ?? '')
                              )
                            }
                          >
                            <UserPlus size={12} /> Add
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'pieces' && perms.canSpawnStandardPieces && (
              <div className="staff-scroll-list">
                <div className="staff-row-card">
                  <div className="card-title" style={{ color: '#fbbf24' }}>
                    <span>
                      Choose Piece ({perms.canSpawnExoticPieces ? 'Exotic & Standard' : 'Standard — T1'})
                    </span>
                    <div className="segmented-3" style={{ gridTemplateColumns: '1fr 1fr', width: 140 }}>
                      <button
                        type="button"
                        className={`seg-btn ${pieceColor === 'w' ? 'is-active' : ''}`}
                        onClick={() => setPieceColor('w')}
                      >
                        White
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${pieceColor === 'b' ? 'is-active' : ''}`}
                        onClick={() => setPieceColor('b')}
                      >
                        Black
                      </button>
                    </div>
                  </div>

                  <div className="piece-palette-grid">
                    {ALL_SPAWN_OPTIONS.filter(
                      (opt) => opt.group === 'standard' || perms.canSpawnExoticPieces
                    ).map((opt) => (
                      <button
                        key={opt.type}
                        type="button"
                        className={`piece-palette-btn ${pieceType === opt.type ? 'is-active' : ''}`}
                        onClick={() => setPieceType(opt.type)}
                      >
                        <span className="piece-palette-icon">
                          <PieceSvg type={opt.type} color={pieceColor} />
                        </span>
                        <span className="piece-palette-text">
                          <strong>
                            {isExoticType(opt.type)
                              ? EXOTIC_PIECES[opt.type as ExoticPieceSymbol].name
                              : opt.label}
                          </strong>
                          {isExoticType(opt.type) && (
                            <small>{EXOTIC_PIECES[opt.type as ExoticPieceSymbol].combo}</small>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>

                  {isExoticType(pieceType) && (
                    <div className="exotic-preview-row">
                      <span className="exotic-preview-icon">
                        <PieceSvg type={pieceType} color={pieceColor} />
                      </span>
                      <span className="muted-text">
                        <strong>{EXOTIC_PIECES[pieceType].name} ({EXOTIC_PIECES[pieceType].combo}):</strong>{' '}
                        {EXOTIC_PIECES[pieceType].description}
                      </span>
                    </div>
                  )}

                  <div className="btn-row" style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ flex: 1 }}
                      onClick={() => {
                        onEnableClickToPlace(pieceType, pieceColor);
                        onClose();
                      }}
                    >
                      <PlusCircle size={14} /> Click Any Square on 3D Board to Place
                    </button>
                  </div>

                  <div className="divider-line">
                    <span>or place / remove by square coordinate</span>
                  </div>

                  <div className="chat-input-row">
                    <input
                      type="text"
                      className="text-input"
                      style={{ width: 84, flex: 'none' }}
                      maxLength={2}
                      placeholder="d5"
                      value={targetSquare}
                      onChange={(e) => setTargetSquare(e.target.value.toLowerCase())}
                    />
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        setError(null);
                        const err = onSpawnOnBoard('add', targetSquare, pieceType, pieceColor);
                        if (err) setError(err);
                        else setNotice(`Placed piece on ${targetSquare}!`);
                      }}
                    >
                      <PlusCircle size={13} /> Spawn on {targetSquare || 'sq'}
                    </button>
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => {
                        setError(null);
                        const err = onSpawnOnBoard('remove', targetSquare, pieceType, pieceColor);
                        if (err) setError(err);
                        else setNotice(`Removed piece from ${targetSquare}!`);
                      }}
                    >
                      <MinusCircle size={13} /> Remove {targetSquare || 'sq'}
                    </button>
                  </div>

                  {rooms.some((r) => r.status === 'playing') && (
                    <>
                      <div className="divider-line">
                        <span>or edit a live online room directly</span>
                      </div>
                      <div className="chat-input-row">
                        <select
                          className="control-select"
                          value={selectedRoomCode}
                          onChange={(e) => setSelectedRoomCode(e.target.value)}
                        >
                          {rooms
                            .filter((r) => r.status === 'playing')
                            .map((r) => (
                              <option key={r.code} value={r.code}>
                                Room {r.code} ({r.players.w?.name || 'W'} vs {r.players.b?.name || 'B'})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() =>
                            handleAction(async () => {
                              await ownerEditRoomBoardApi(selectedRoomCode, {
                                action: 'add',
                                square: targetSquare,
                                pieceType,
                                color: pieceColor,
                              });
                              setNotice(`Spawned in room ${selectedRoomCode} on ${targetSquare}!`);
                            })
                          }
                        >
                          Spawn in Room
                        </button>
                      </div>
                    </>
                  )}

                  {perms.canFlipTurn && (
                    <>
                      <div className="divider-line">
                        <span>extreme board powers (current local board)</span>
                      </div>
                      <div className="staff-actions-bar">
                        {(
                          [
                            { id: 'claim_turn', label: 'Steal Turn (To Side)', show: perms.canFlipTurn },
                            { id: 'flip_turn', label: 'Force Turn Flip', show: perms.canFlipTurn },
                            { id: 'promote_pawns', label: 'Pawns → Queens', show: perms.canPromotePawns },
                            { id: 'royal_escort', label: 'Royal Escort (G+C)', show: perms.canSpawnRoyalEscort },
                            { id: 'steal_piece', label: 'Steal Best Enemy', show: perms.canUseExtremePowers },
                            { id: 'meteor_strike', label: 'Meteor Strike (-3)', show: perms.canUseExtremePowers },
                            { id: 'dragon_squadron', label: 'Dragon Squadron', show: perms.canUseExtremePowers },
                            { id: 'nightrider_cavalry', label: 'Nightrider Cavalry', show: perms.canUseExtremePowers },
                            { id: 'amazon_swarm', label: 'Amazon Swarm', show: perms.canUseExtremePowers },
                            { id: 'resurrect_army', label: 'Resurrect Army', show: perms.canUseExtremePowers },
                            { id: 'clear_enemy', label: 'Clear Enemy Pieces', show: perms.canUseExtremePowers },
                            { id: 'god_ascension', label: '✨ Divine Ascension', show: perms.canUseGodPowers },
                            { id: 'god_snap', label: '🫰 Thanos Snap (1/2)', show: perms.canUseGodPowers },
                            { id: 'god_fortress', label: '🏰 Immortal Fortress', show: perms.canUseGodPowers },
                            { id: 'god_swap_armies', label: '🌀 Reality Flip (Swap)', show: perms.canUseGodPowers },
                            { id: 'god_judgment', label: '⚡ Divine Judgment', show: perms.canUseGodPowers },
                          ] as { id: ExtremeBoardPowerId; label: string; show: boolean }[]
                        )
                          .filter((p) => p.show)
                          .map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              className={`btn-xs ${
                                p.id.startsWith('god_')
                                  ? 'is-god-btn'
                                  : p.id === 'clear_enemy' || p.id === 'amazon_swarm'
                                  ? 'btn-danger'
                                  : 'btn-primary'
                              }`}
                              onClick={() => {
                                setError(null);
                                const err = onTriggerLocalPower(p.id, pieceColor);
                                if (err) setError(err);
                                else setNotice(`Activated ${p.label} for ${pieceColor === 'w' ? 'White' : 'Black'}!`);
                              }}
                            >
                              <Zap size={11} /> {p.label}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {tab === 'reports' && (
              <div className="staff-scroll-list">
                {reports.length === 0 ? (
                  <div className="empty-state">No fair play reports submitted.</div>
                ) : (
                  reports.map((rep) => (
                    <div key={rep.id} className="staff-row-card">
                      <div className="staff-row-top">
                        <strong>
                          {rep.reportedName}{' '}
                          <span className="muted-text">reported by {rep.reporterName}</span>
                        </strong>
                        <span className="result-pill">{rep.status.toUpperCase()}</span>
                      </div>
                      <div className="muted-text">
                        {rep.reason} {rep.details ? `— ${rep.details}` : ''}
                      </div>
                      <div className="staff-actions-bar">
                        {rep.pgn && (
                          <button
                            type="button"
                            className="btn-xs btn-secondary"
                            onClick={() => {
                              onLoadPgnInAnalysis(rep.pgn);
                              onClose();
                            }}
                          >
                            <Microscope size={12} /> Analyze PGN
                          </button>
                        )}
                        {rep.status === 'open' && perms.canModeratePlayers && (
                          <>
                            <button
                              type="button"
                              className="btn-xs btn-primary"
                              onClick={() =>
                                handleAction(() => resolveReportApi(rep.id, 'resolved'))
                              }
                            >
                              <DoorOpen size={12} /> Resolve
                            </button>
                            <button
                              type="button"
                              className="btn-xs btn-secondary"
                              onClick={() =>
                                handleAction(() => resolveReportApi(rep.id, 'dismissed'))
                              }
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
