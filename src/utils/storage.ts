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
