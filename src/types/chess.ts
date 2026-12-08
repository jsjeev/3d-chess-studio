export type GameMode = 'bot' | 'offline' | 'online' | 'analysis' | 'lessons' | 'puzzles';

export type BoardVariantId =
  | 'standard'
  | 'exotic_clash'
  | 'amazon_boss'
  | 'king_of_the_hill'
  | 'three_check'
  | 'atomic'
  | 'horde'
  | 'chess960';

export type AnnotationColor = 'red' | 'green' | 'blue' | 'yellow';

export interface BoardAnnotationArrow {
  from: string;
  to: string;
  color: AnnotationColor;
}

export type PlayerColor = 'w' | 'b';

export type BotDifficulty = 'novice' | 'casual' | 'club' | 'master' | 'grandmaster';

export interface BotProfile {
  id: BotDifficulty;
  name: string;
  rating: number;
  description: string;
  maxDepth: number;
  timeLimitMs: number;
  randomness: number;
}

export interface TimeControl {
  id: string;
  label: string;
  initialSeconds: number; // 0 = unlimited
  incrementSeconds: number;
}

export interface EngineLine {
  multipv: number;
  scoreCp: number; // Always from White's perspective (+ = White better, - = Black better)
  mateIn?: number; // Positive = White mates in N, Negative = Black mates in N
  pvUci: string[];
  pvSan: string[];
  bestMoveUci: string;
  bestMoveSan: string;
  depth: number;
  nodes: number;
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'book'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: PlayerColor;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  mateBefore?: number;
  mateAfter?: number;
  bestMoveUci?: string;
  bestMoveSan?: string;
  bestLineSan?: string[];
  tacticalMotifs?: string[];
  cpLoss: number;
  classification: MoveClassification;
  explanation?: string;
  coachingTip?: string;
  reviewHighlights?: Record<string, AnnotationColor>;
  reviewArrows?: BoardAnnotationArrow[];
}

export interface PhaseAccuracySummary {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface AiGameCoachReport {
  provider: 'gemini' | 'openai' | 'neural-gm';
  liveLlm: boolean;
  headline: string;
  narrative: string;
  takeaways: string[];
}

export interface GameSummary {
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstElo?: number;
  blackEstElo?: number;
  criticalPly?: number;
  phases?: {
    w: PhaseAccuracySummary;
    b: PhaseAccuracySummary;
  };
  aiReport?: AiGameCoachReport;
  counts: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
}

export interface SavedGame {
  id: string;
  createdAt: string;
  mode: 'bot' | 'offline' | 'online';
  whiteName: string;
  blackName: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  reason: string;
  pgn: string;
  moveCount: number;
}

export interface MoveRecord {
  ply: number;
  moveNumber: number;
  color: PlayerColor;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  captured?: string;
  flags: string;
  fenBefore: string;
  fenAfter: string;
  exoticBefore?: import('../../shared/fairyPieces').ExoticPieceMap;
  exoticAfter?: import('../../shared/fairyPieces').ExoticPieceMap;
}

export type BoardThemeId = 'classic' | 'walnut' | 'emerald' | 'obsidian' | 'marble' | 'neon' | 'gold' | 'lava';

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  lightSquare: string;
  darkSquare: string;
  frameColor: string;
  coordColor: string;
}

import type { UserRole } from '../../shared/roles';
export type { UserRole };

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  provider: 'local' | 'google' | 'microsoft';
  role: UserRole;
  title: string | null;
  activeEarnedTitle?: string | null;
  elo: number;
  peakElo: number;
  wins: number;
  losses: number;
  draws: number;
  ratedGames: number;
  coins?: number;
  unlockedSkins?: string[];
  equippedSkin?: string;
  fairPlayAccepted: boolean;
  banned?: boolean;
  muted?: boolean;
  powersSuppressed?: boolean;
  earnedTitles?: string[];
  godPowerLock?: import('../../shared/roles').PowerLockState;
  createdAt: string;
}

export interface FairPlayReport {
  id: string;
  reporterId: string | null;
  reporterName: string;
  reportedId: string | null;
  reportedName: string;
  roomCode: string | null;
  reason: string;
  details: string;
  pgn: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolvedBy?: string;
  createdAt: string;
}

export interface StaffRoomSummary {
  code: string;
  status: 'waiting' | 'playing' | 'ended';
  rated: boolean;
  plies: number;
  players: {
    w: OnlinePlayerSummary | null;
    b: OnlinePlayerSummary | null;
  };
}

export interface PublicRoomSummary {
  code: string;
  status: 'waiting' | 'playing';
  rated: boolean;
  variant: string;
  variantName: string;
  timeLabel: string;
  spectatorCount: number;
  players: {
    w: OnlinePlayerSummary | null;
    b: OnlinePlayerSummary | null;
  };
}

export interface AuthProviders {
  local: boolean;
  google: boolean;
  microsoft: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  username: string;
  role: UserRole;
  title: string | null;
  activeEarnedTitle?: string | null;
  elo: number;
  peakElo: number;
  wins: number;
  losses: number;
  draws: number;
  ratedGames: number;
}

export interface RatedMatchRecord {
  id: string;
  whiteId: string;
  blackId: string;
  whiteName: string;
  blackName: string;
  whiteEloBefore: number;
  blackEloBefore: number;
  whiteDelta: number;
  blackDelta: number;
  result: string;
  reason: string;
  pgn: string;
  createdAt: string;
}

export interface EloDeltaSummary {
  before: number;
  after: number;
  delta: number;
}

export interface OnlinePlayerSummary {
  id: string | null;
  name: string;
  elo: number | null;
  role: UserRole;
  title: string | null;
  activeEarnedTitle?: string | null;
  isGuest: boolean;
  connected: boolean;
}

export interface OnlineRoomState {
  status: 'disconnected' | 'connecting' | 'waiting' | 'searching' | 'playing' | 'ended';
  roomCode: string | null;
  rated: boolean;
  playerColor: PlayerColor | null;
  isSpectator?: boolean;
  spectatorCount?: number;
  opponentConnected: boolean;
  opponentName: string;
  drawOfferedBy: PlayerColor | null;
  eloUpdates: { w: EloDeltaSummary; b: EloDeltaSummary } | null;
  error: string | null;
}
