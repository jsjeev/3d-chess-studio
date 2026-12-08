export const DEFAULT_ELO = 1200;
export const OWNER_MAX_ELO = 9999;
const MIN_ELO = 100;

export function getKFactor(elo, ratedGames) {
  if (ratedGames < 10) return 40;
  if (elo < 2100) return 24;
  return 16;
}

export function expectedScore(ratingA, ratingB) {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

/**
 * Computes Elo rating updates for a completed rated game.
 * Owner accounts stay locked at OWNER_MAX_ELO (9999).
 * @param {{ elo: number, ratedGames: number, role?: string }} white
 * @param {{ elo: number, ratedGames: number, role?: string }} black
 * @param {'1-0' | '0-1' | '1/2-1/2'} result
 */
export function calculateEloUpdate(white, black, result) {
  const wScore = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
  const bScore = 1 - wScore;

  const wExp = expectedScore(white.elo, black.elo);
  const bExp = expectedScore(black.elo, white.elo);

  const wK = getKFactor(white.elo, white.ratedGames);
  const bK = getKFactor(black.elo, black.ratedGames);

  const wDelta = Math.round(wK * (wScore - wExp));
  const bDelta = Math.round(bK * (bScore - bExp));

  const whiteIsOwner = white.role === 'god' || white.role === 'owner';
  const blackIsOwner = black.role === 'god' || black.role === 'owner';

  const whiteNew = whiteIsOwner
    ? OWNER_MAX_ELO
    : Math.max(MIN_ELO, white.elo + wDelta);
  const blackNew = blackIsOwner
    ? OWNER_MAX_ELO
    : Math.max(MIN_ELO, black.elo + bDelta);

  return {
    whiteDelta: whiteIsOwner ? 0 : whiteNew - white.elo,
    blackDelta: blackIsOwner ? 0 : blackNew - black.elo,
    whiteNew,
    blackNew,
  };
}
