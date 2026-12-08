import {
  AuthProviders,
  LeaderboardEntry,
  PublicRoomSummary,
  RatedMatchRecord,
  UserProfile,
} from '../types/chess';

const TOKEN_KEY = 'grandmaster_3d_chess_auth_token_v1';
const CACHED_USER_KEY = 'grandmaster_3d_chess_cached_user_v1';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getCachedUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.id ? (parsed as UserProfile) : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: UserProfile | null) {
  try {
    if (user) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchAuthProviders(): Promise<AuthProviders> {
  return apiFetch<AuthProviders>('/api/auth/providers');
}

export async function registerAccount(
  email: string,
  username: string,
  password: string
): Promise<{ token: string; user: UserProfile }> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, username, password }),
  });
  setStoredToken(res.token);
  setCachedUser(res.user);
  return res;
}

export async function loginAccount(
  email: string,
  password: string
): Promise<{ token: string; user: UserProfile }> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(res.token);
  setCachedUser(res.user);
  return res;
}

export async function fetchCurrentUser(): Promise<{
  user: UserProfile;
  matches: RatedMatchRecord[];
  token?: string;
} | null> {
  if (!getStoredToken()) return null;
  const delays = [1500, 2500, 3500, 5000, 6000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const res = await apiFetch<{
        user: UserProfile;
        matches: RatedMatchRecord[];
        token?: string;
      }>('/api/auth/me');
      if (res.token) {
        setStoredToken(res.token);
      }
      if (res.user) {
        setCachedUser(res.user);
      }
      return res;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        setStoredToken(null);
        return null;
      }
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      }
    }
  }
  const cached = getCachedUser();
  return cached ? { user: cached, matches: [] } : null;
}

export async function acceptFairPlayPolicy(): Promise<UserProfile> {
  const res = await apiFetch<{ user: UserProfile; token?: string }>('/api/auth/accept-fair-play', {
    method: 'POST',
  });
  if (res.token) setStoredToken(res.token);
  setCachedUser(res.user);
  return res.user;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const res = await apiFetch<{ leaderboard: LeaderboardEntry[] }>('/api/leaderboard');
  return res.leaderboard;
}

export async function submitFairPlayReport(payload: {
  reporterName: string;
  reportedId: string | null;
  reportedName: string;
  roomCode: string | null;
  reason: string;
  details: string;
  pgn: string;
}): Promise<{ ok: boolean; reportId: string }> {
  return apiFetch<{ ok: boolean; reportId: string }>('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchStaffOverview(): Promise<{
  users: UserProfile[];
  reports: import('../types/chess').FairPlayReport[];
  godPowerLock?: import('../../shared/roles').PowerLockState;
}> {
  return apiFetch('/api/staff/overview');
}

export async function setGodPowerLockApi(payload: {
  disableAllStaffPowers?: boolean;
  disabledPowerRoles?: import('../../shared/roles').UserRole[];
  allowEarnedSlayerTitles?: boolean;
}): Promise<{ powerLock: import('../../shared/roles').PowerLockState; user: UserProfile }> {
  return apiFetch('/api/god/power-lock', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function setEquippedTitleApi(
  title: string | null
): Promise<{ user: UserProfile; token?: string }> {
  const res = await apiFetch<{ user: UserProfile; token?: string }>('/api/auth/equipped-title', {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  if (res.token) setStoredToken(res.token);
  setCachedUser(res.user);
  return res;
}

export async function setUserRoleApi(
  userId: string,
  role: import('../../shared/roles').UserRole
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/role`, {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
}

export async function setUserAdminRoleApi(
  userId: string,
  makeAdmin: boolean
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/admin`, {
    method: 'POST',
    body: JSON.stringify({ makeAdmin }),
  });
}

export async function setUserEloApi(
  userId: string,
  elo: number
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/elo`, {
    method: 'POST',
    body: JSON.stringify({ elo }),
  });
}

export async function setUserBanApi(
  userId: string,
  banned: boolean
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/ban`, {
    method: 'POST',
    body: JSON.stringify({ banned }),
  });
}

export async function setUserMuteApi(
  userId: string,
  muted: boolean
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/mute`, {
    method: 'POST',
    body: JSON.stringify({ muted }),
  });
}

export async function resolveReportApi(
  reportId: string,
  status: 'resolved' | 'dismissed'
): Promise<{ report: import('../types/chess').FairPlayReport }> {
  return apiFetch(`/api/staff/reports/${encodeURIComponent(reportId)}/resolve`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export async function fetchStaffRoomsApi(): Promise<{
  rooms: import('../types/chess').StaffRoomSummary[];
}> {
  return apiFetch('/api/staff/rooms');
}

export async function kickRoomPlayerApi(code: string, seat: 'w' | 'b') {
  return apiFetch(`/api/staff/rooms/${encodeURIComponent(code)}/kick`, {
    method: 'POST',
    body: JSON.stringify({ seat }),
  });
}

export async function addRoomPlayerApi(
  code: string,
  identifier: string,
  seat?: 'w' | 'b'
) {
  return apiFetch(`/api/staff/rooms/${encodeURIComponent(code)}/add-player`, {
    method: 'POST',
    body: JSON.stringify({ identifier, seat }),
  });
}

export async function ownerEndRoomApi(
  code: string,
  result: '1-0' | '0-1' | '1/2-1/2'
) {
  return apiFetch(`/api/staff/rooms/${encodeURIComponent(code)}/end`, {
    method: 'POST',
    body: JSON.stringify({ result }),
  });
}

export async function ownerEditRoomBoardApi(
  code: string,
  payload: {
    action: 'add' | 'remove';
    square: string;
    pieceType?: string;
    color?: 'w' | 'b';
  }
) {
  return apiFetch(`/api/staff/rooms/${encodeURIComponent(code)}/edit-board`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function staffTriggerRoomPowerApi(
  code: string,
  payload: {
    power: import('../../shared/extremePowers').StaffMatchPowerId;
    targetColor?: 'w' | 'b';
    seconds?: number;
  }
) {
  return apiFetch(`/api/staff/rooms/${encodeURIComponent(code)}/power`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function setUserCoinsApi(
  userId: string,
  coins: number
): Promise<{ user: UserProfile }> {
  return apiFetch(`/api/staff/users/${encodeURIComponent(userId)}/coins`, {
    method: 'POST',
    body: JSON.stringify({ coins }),
  });
}

export async function buySkinApi(
  skinId: string,
  price: number,
  isSecret: boolean
): Promise<{ user: UserProfile; token?: string }> {
  const res = await apiFetch<{ user: UserProfile; token?: string }>('/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify({ skinId, price, isSecret }),
  });
  if (res.token) setStoredToken(res.token);
  setCachedUser(res.user);
  return res;
}

export async function equipSkinApi(
  skinId: string,
  isSecret: boolean
): Promise<{ user: UserProfile; token?: string }> {
  const res = await apiFetch<{ user: UserProfile; token?: string }>('/api/shop/equip', {
    method: 'POST',
    body: JSON.stringify({ skinId, isSecret }),
  });
  if (res.token) setStoredToken(res.token);
  setCachedUser(res.user);
  return res;
}

export async function rewardCoinsApi(
  amount: number
): Promise<{ user: UserProfile; token?: string } | null> {
  if (!getStoredToken()) return null;
  try {
    const res = await apiFetch<{ user: UserProfile; token?: string }>('/api/shop/reward', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    });
    if (res.token) setStoredToken(res.token);
    setCachedUser(res.user);
    return res;
  } catch {
    return null;
  }
}

export async function fetchPublicRoomsApi(): Promise<PublicRoomSummary[]> {
  try {
    const res = await apiFetch<{ rooms: PublicRoomSummary[] }>('/api/rooms/public');
    return Array.isArray(res.rooms) ? res.rooms : [];
  } catch {
    return [];
  }
}
