import { SavedGame } from '../types/chess';

const STORAGE_KEY = 'grandmaster_3d_chess_saved_games_v1';
const MAX_SAVED_GAMES = 30;

export function loadSavedGames(): SavedGame[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCompletedGame(game: SavedGame): SavedGame[] {
  const existing = loadSavedGames().filter((g) => g.id !== game.id);
  const next = [game, ...existing].slice(0, MAX_SAVED_GAMES);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function deleteSavedGame(id: string): SavedGame[] {
  const next = loadSavedGames().filter((g) => g.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export interface PlayerProgressStats {
  xp: number;
  streakDays: number;
  lastActiveDate: string;
  puzzleRushBest: number;
  guestCoins: number;
  guestUnlockedSkins: string[];
  guestEquippedSkin: string;
  defeatedBotIds: string[];
  unlockedAchievements: string[];
  dailyPuzzleSolvedDate: string | null;
}

const PROGRESS_KEY = 'grandmaster_3d_player_progress_v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getLevelFromXp(xp: number): { level: number; title: string; progressPct: number } {
  const level = Math.max(1, Math.floor(xp / 100) + 1);
  const progressPct = xp % 100;
  const title =
    level >= 15
      ? 'Grandmaster'
      : level >= 10
      ? 'Master'
      : level >= 6
      ? 'Tactician'
      : level >= 3
      ? 'Club Player'
      : 'Apprentice';
  return { level, title, progressPct };
}

export function loadPlayerProgress(): PlayerProgressStats {
  const defaults: PlayerProgressStats = {
    xp: 0,
    streakDays: 1,
    lastActiveDate: todayIsoDate(),
    puzzleRushBest: 0,
    guestCoins: 250,
    guestUnlockedSkins: ['classic-boxwood'],
    guestEquippedSkin: 'classic-boxwood',
    defeatedBotIds: [],
    unlockedAchievements: [],
    dailyPuzzleSolvedDate: null,
  };
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerProgressStats>;
    return {
      xp: Number(parsed.xp || 0),
      streakDays: Math.max(1, Number(parsed.streakDays || 1)),
      lastActiveDate: String(parsed.lastActiveDate || todayIsoDate()),
      puzzleRushBest: Number(parsed.puzzleRushBest || 0),
      guestCoins: Number(parsed.guestCoins ?? 250),
      guestUnlockedSkins: Array.isArray(parsed.guestUnlockedSkins)
        ? parsed.guestUnlockedSkins
        : ['classic-boxwood'],
      guestEquippedSkin: String(parsed.guestEquippedSkin || 'classic-boxwood'),
      defeatedBotIds: Array.isArray(parsed.defeatedBotIds) ? parsed.defeatedBotIds : [],
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements)
        ? parsed.unlockedAchievements
        : [],
      dailyPuzzleSolvedDate: parsed.dailyPuzzleSolvedDate || null,
    };
  } catch {
    return defaults;
  }
}

export function savePlayerProgress(next: PlayerProgressStats): PlayerProgressStats {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function awardPlayerXp(
  amount: number,
  newRushScore?: number,
  coinDelta = 0
): PlayerProgressStats {
  const prev = loadPlayerProgress();
  const today = todayIsoDate();
  let streakDays = prev.streakDays;
  if (prev.lastActiveDate !== today) {
    const prevDate = new Date(prev.lastActiveDate);
    const curDate = new Date(today);
    const diffDays = Math.round((curDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
    streakDays = diffDays === 1 ? prev.streakDays + 1 : 1;
  }
  return savePlayerProgress({
    ...prev,
    xp: Math.max(0, prev.xp + amount),
    streakDays,
    lastActiveDate: today,
    puzzleRushBest:
      typeof newRushScore === 'number'
        ? Math.max(prev.puzzleRushBest, newRushScore)
        : prev.puzzleRushBest,
    guestCoins: Math.max(0, Math.min(999999, prev.guestCoins + coinDelta)),
  });
}
