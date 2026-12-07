import { AuthProviders, LeaderboardEntry, RatedMatchRecord, UserProfile } from '../types/chess';

const TOKEN_KEY = 'grandmaster_3d_chess_auth_token_v1';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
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
  return res;
}

export async function fetchCurrentUser(): Promise<{
  user: UserProfile;
  matches: RatedMatchRecord[];
  token?: string;
} | null> {
  if (!getStoredToken()) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await apiFetch<{
        user: UserProfile;
        matches: RatedMatchRecord[];
        token?: string;
      }>('/api/auth/me');
      if (res.token) {
        setStoredToken(res.token);
      }
      return res;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        setStoredToken(null);
        return null;
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
  }
  return null;
}

export async function acceptFairPlayPolicy(): Promise<UserProfile> {
  const res = await apiFetch<{ user: UserProfile }>('/api/auth/accept-fair-play', {
    method: 'POST',
  });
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
}> {
  return apiFetch('/api/staff/overview');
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
