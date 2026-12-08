import { useCallback, useEffect, useMemo, useRef, useState, Component, ReactNode } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  Award,
  BookOpen,
  Bot,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Globe,
  Handshake,
  Lightbulb,
  LogIn,
  LogOut,
  Microscope,
  MinusCircle,
  PlusCircle,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Scale,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Trophy,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BOARD_THEMES, BOT_PROFILES, TIME_CONTROLS } from './constants/chessConfig';
import { ACHIEVEMENTS } from './constants/achievements';
import { CHESSCOM_BOTS, ChessComBotProfile } from './constants/botsCatalog';
import { getPieceSkinById, PieceSkin } from './constants/pieceSkins';
import {
  AnyPieceSymbol,
  EXOTIC_PIECES,
  ExoticPieceMap,
  createSafeChess,
  isExoticType,
  isInCheckHybrid,
} from '../shared/fairyPieces';
import {
  BOARD_VARIANTS,
  applyVariantMove,
  getVariantConfig,
  getVariantLegalMoves,
} from '../shared/variants';
import {
  applyExtremeBoardPower,
  applySingleBoardPieceEdit,
  ExtremeBoardPowerId,
  StaffMatchPowerId,
} from '../shared/extremePowers';
import { getRolePermissions, getRoleRank, isStaffRole } from '../shared/roles';
import {
  CHESS_LESSONS,
  CHESS_PUZZLES,
  InteractiveChallenge,
} from './constants/lessonsAndPuzzles';
import { engineClient } from './engine/engineClient';
import {
  acceptFairPlayPolicy,
  buySkinApi,
  equipSkinApi,
  fetchAuthProviders,
  fetchCurrentUser,
  fetchPublicRoomsApi,
  getCachedUser,
  getStoredToken,
  rewardCoinsApi,
  setEquippedTitleApi,
  setGodPowerLockApi,
  setStoredToken,
} from './services/authClient';
import {
  findLatestOpeningInHistory,
  loadOpeningsBook,
  OpeningEntry,
} from './services/openingsService';
import { requestAiGameReviewApi } from './services/aiReviewClient';
import { onlineClient, ServerRoomPayload } from './services/onlineClient';
import {
  AnalyzedMove,
  AnnotationColor,
  AuthProviders,
  BoardAnnotationArrow,
  BoardVariantId,
  BotDifficulty,
  EloDeltaSummary,
  EngineLine,
  GameMode,
  GameSummary,
  MoveClassification,
  MoveRecord,
  OnlinePlayerSummary,
  OnlineRoomState,
  PlayerColor,
  PublicRoomSummary,
  RatedMatchRecord,
  SavedGame,
  UserProfile,
} from './types/chess';
import { soundManager } from './utils/sound';
import {
  awardPlayerXp,
  deleteSavedGame,
  getLevelFromXp,
  loadPlayerProgress,
  loadSavedGames,
  PlayerProgressStats,
  saveCompletedGame,
  savePlayerProgress,
} from './utils/storage';
import { AnalysisPanel } from './components/AnalysisPanel';
import { AuthModal } from './components/AuthModal';
import { BotArenaModal } from './components/BotArenaModal';
import { CameraPreset, ChessBoard3D } from './components/ChessBoard3D';
import { ChessBoard2D } from './components/ChessBoard2D';
import { ConfettiBurst } from './components/ConfettiBurst';
import { EvalBar } from './components/EvalBar';
import { FairPlayModal } from './components/FairPlayModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MiniChessBoard } from './components/MiniChessBoard';
import { PieceSkinProvider, PieceSvg } from './components/PieceSvg';
import { PromotionModal } from './components/PromotionModal';
import { ReportModal } from './components/ReportModal';
import { RoleBadge } from './components/RoleBadge';
import { ShopModal } from './components/ShopModal';
import { StaffPanelModal } from './components/StaffPanelModal';
import { getDailyPuzzleIndex, TrophiesModal } from './components/TrophiesModal';

const START_FEN = new Chess().fen();

const CLS_SYMBOL: Record<MoveClassification, { sym: string; color: string }> = {
  brilliant: { sym: '!!', color: '#22d3ee' },
  great: { sym: '!', color: '#38bdf8' },
  best: { sym: '★', color: '#22c55e' },
  book: { sym: '📖', color: '#a78bfa' },
  good: { sym: '', color: '#86efac' },
  inaccuracy: { sym: '?!', color: '#eab308' },
  mistake: { sym: '?', color: '#f97316' },
  blunder: { sym: '??', color: '#ef4444' },
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function getCapturedAndMaterial(fen: string) {
  const startCounts: Record<Exclude<PieceSymbol, 'k'>, number> = {
    p: 8,
    n: 2,
    b: 2,
    r: 2,
    q: 1,
  };
  const values: Record<Exclude<PieceSymbol, 'k'>, number> = {
    p: 1,
    n: 3,
    b: 3,
    r: 5,
    q: 9,
  };
  const present = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
  };
  const chess = createSafeChess(fen);
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.type === 'k') continue;
      present[sq.color][sq.type]++;
    }
  }

  const order: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: Exclude<PieceSymbol, 'k'>[] = [];
  const capturedByBlack: Exclude<PieceSymbol, 'k'>[] = [];
  let wMat = 0;
  let bMat = 0;

  for (const t of order) {
    const missingB = Math.max(0, startCounts[t] - present.b[t]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(t);
    const missingW = Math.max(0, startCounts[t] - present.w[t]);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(t);
    wMat += present.w[t] * values[t];
    bMat += present.b[t] * values[t];
  }

  return {
    capturedByWhite,
    capturedByBlack,
    diff: wMat - bMat,
  };
}

class SafeBoardBoundary extends Component<
  { children: ReactNode; onRecover: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: 20,
            textAlign: 'center',
          }}
        >
          <strong>Board recovered from an extreme position error.</strong>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRecover();
            }}
          >
            Reload Board
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [mode, setMode] = useState<GameMode>('bot');
  const [themeId, setThemeId] = useState<string>('classic');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [orientation, setOrientation] = useState<PlayerColor>('w');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('white');
  const [cameraTrigger, setCameraTrigger] = useState(0);

  // Core game state
  const [baseFen, setBaseFen] = useState<string>(START_FEN);
  const [baseExoticPieces, setBaseExoticPieces] = useState<ExoticPieceMap>({});
  const [moveHistory, setMoveHistory] = useState<MoveRecord[]>([]);
  const [viewPly, setViewPly] = useState<number>(0);
  const [exploreFen, setExploreFen] = useState<string | null>(null);
  const [exploreLastMove, setExploreLastMove] = useState<{ from: string; to: string } | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);
  const [gameOver, setGameOver] = useState<{
    result: '1-0' | '0-1' | '1/2-1/2' | '*';
    reason: string;
    eloUpdates?: { w: EloDeltaSummary; b: EloDeltaSummary } | null;
    dismissed?: boolean;
  } | null>(null);

  // Auth, Elo & Fair Play State (hydrate immediately from cached profile so updates/cold starts never flash logged out)
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() =>
    getStoredToken() ? getCachedUser() : null
  );
  const [recentRatedMatches, setRecentRatedMatches] = useState<RatedMatchRecord[]>([]);
  const [authProviders, setAuthProviders] = useState<AuthProviders>({
    local: true,
    google: false,
    microsoft: false,
  });
  const [guestFairPlayAccepted, setGuestFairPlayAccepted] = useState<boolean>(() => {
    try {
      return localStorage.getItem('grandmaster_3d_guest_fairplay') === '1';
    } catch {
      return false;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalError, setAuthModalError] = useState<string | null>(null);
  const [showFairPlayModal, setShowFairPlayModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showShopModal, setShowShopModal] = useState(false);
  const [showBotArenaModal, setShowBotArenaModal] = useState(false);
  const [showTrophiesModal, setShowTrophiesModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [ownerEditMode, setOwnerEditMode] = useState<'add' | 'remove' | null>(null);
  const [ownerPieceType, setOwnerPieceType] = useState<Exclude<AnyPieceSymbol, 'k'>>('m');
  const [ownerPieceColor, setOwnerPieceColor] = useState<PlayerColor>('w');
  const [ownerMultiPlace, setOwnerMultiPlace] = useState(false);
  const [staffAddInput, setStaffAddInput] = useState('');

  // Dedicated Mobile Phone UI state
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false
  );
  const [mobileTab, setMobileTab] = useState<'board' | 'play' | 'moves'>('board');
  const [mobileShowRadar, setMobileShowRadar] = useState(true);
  const [is2DMode, setIs2DMode] = useState(false);

  // Bot & Offline Settings
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('club');
  const [selectedBotId, setSelectedBotId] = useState<string>('antonio');
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [botColorPref, setBotColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [playerSideInBot, setPlayerSideInBot] = useState<PlayerColor>('w');
  const [botThinking, setBotThinking] = useState(false);
  const [variantId, setVariantId] = useState<BoardVariantId>('standard');
  const [checkCounts, setCheckCounts] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const [premove, setPremove] = useState<{ from: Square; to: Square } | null>(null);
  const [playerStats, setPlayerStats] = useState<PlayerProgressStats>(() => loadPlayerProgress());
  const [openingsLoaded, setOpeningsLoaded] = useState(false);
  const [rushMode, setRushMode] = useState(false);
  const [rushActive, setRushActive] = useState(false);
  const [rushScore, setRushScore] = useState(0);
  const [rushStrikes, setRushStrikes] = useState(0);
  const [rushSeconds, setRushSeconds] = useState(180);
  const [timeControlId, setTimeControlId] = useState<string>('rapid-10');
  const [clocks, setClocks] = useState<{ w: number; b: number }>({ w: 600, b: 600 });
  const [autoFlipOffline, setAutoFlipOffline] = useState(false);
  const [hintArrow, setHintArrow] = useState<{ from: string; to: string } | null>(null);
  const [highlightedSquares, setHighlightedSquares] = useState<Record<string, AnnotationColor>>({});
  const [drawnArrows, setDrawnArrows] = useState<BoardAnnotationArrow[]>([]);
  const [confettiState, setConfettiState] = useState<{ key: number; text: string | null }>({
    key: 0,
    text: null,
  });
  const [sadNotice, setSadNotice] = useState<string | null>(null);
  const [activeLessonIndex, setActiveLessonIndex] = useState(0);
  const [activePuzzleIndex, setActivePuzzleIndex] = useState(0);
  const [challengeStatus, setChallengeStatus] = useState<{
    state: 'playing' | 'solved' | 'wrong';
    message: string;
  }>({ state: 'playing', message: '' });
  const [challengeShowHint, setChallengeShowHint] = useState(false);
  const [solvedChallengeIds, setSolvedChallengeIds] = useState<Record<string, boolean>>({});
  const lastKnownRoleRef = useRef<string | null>(null);

  // Online Multiplayer State
  const [playerName, setPlayerName] = useState('Player');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [onlineColorPref, setOnlineColorPref] = useState<'w' | 'b' | 'random'>('random');
  const [onlineRated, setOnlineRated] = useState(false);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomState>({
    status: 'disconnected',
    roomCode: null,
    rated: false,
    playerColor: null,
    opponentConnected: false,
    opponentName: 'Opponent',
    drawOfferedBy: null,
    eloUpdates: null,
    error: null,
  });
  const [onlinePlayers, setOnlinePlayers] = useState<{
    w: OnlinePlayerSummary | null;
    b: OnlinePlayerSummary | null;
  }>({
    w: null,
    b: null,
  });
  const [chatMessages, setChatMessages] = useState<
    { senderName: string; senderTitle?: string | null; senderRole?: string; text: string; ts: number }[]
  >([]);
  const [chatInput, setChatInput] = useState('');
  const [rematchOfferedBy, setRematchOfferedBy] = useState<PlayerColor | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Analysis State
  const [engineEnabled, setEngineEnabled] = useState(true);
  const [showBestArrow, setShowBestArrow] = useState(true);
  const [showReviewAnnotations, setShowReviewAnnotations] = useState(true);
  const [engineName, setEngineName] = useState<'Stockfish 19' | 'Hybrid AI'>('Stockfish 19');
  const [engineLines, setEngineLines] = useState<EngineLine[]>([]);
  const [engineThinking, setEngineThinking] = useState(false);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
  const [gameSummary, setGameSummary] = useState<GameSummary | null>(null);
  const [reviewProgress, setReviewProgress] = useState<{ done: number; total: number } | null>(null);
  const [savedGames, setSavedGames] = useState<SavedGame[]>(() => loadSavedGames());

  const gameSessionIdRef = useRef(1);
  const savedCurrentGameRef = useRef(false);
  const baseStateRef = useRef<{ fen: string; exotic: ExoticPieceMap }>({
    fen: START_FEN,
    exotic: {},
  });
  const onlineColorRef = useRef<PlayerColor | null>(null);
  const premoveRef = useRef<{ from: Square; to: Square } | null>(null);
  const onlineMetaRef = useRef<{
    roomCode: string | null;
    status: OnlineRoomState['status'];
    playerName: string;
    fairPlayAccepted: boolean;
  }>({
    roomCode: null,
    status: 'disconnected',
    playerName: 'Player',
    fairPlayAccepted: false,
  });

  useEffect(() => {
    baseStateRef.current = { fen: baseFen, exotic: baseExoticPieces };
  }, [baseFen, baseExoticPieces]);

  useEffect(() => {
    onlineColorRef.current = onlineRoom.playerColor;
    onlineMetaRef.current = {
      roomCode: onlineRoom.roomCode,
      status: onlineRoom.status,
      playerName,
      fairPlayAccepted: currentUser ? currentUser.fairPlayAccepted : guestFairPlayAccepted,
    };
  }, [
    onlineRoom.playerColor,
    onlineRoom.roomCode,
    onlineRoom.status,
    playerName,
    currentUser,
    guestFairPlayAccepted,
  ]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const timeControl = useMemo(
    () => TIME_CONTROLS.find((t) => t.id === timeControlId) ?? TIME_CONTROLS[0],
    [timeControlId]
  );

  const theme = BOARD_THEMES[themeId] ?? BOARD_THEMES.walnut;

  const displayedFen = useMemo(() => {
    if (mode === 'analysis' && exploreFen !== null) return exploreFen;
    if (viewPly === 0 || moveHistory.length === 0) return baseFen;
    const idx = Math.min(viewPly, moveHistory.length) - 1;
    return moveHistory[idx].fenAfter;
  }, [mode, exploreFen, viewPly, moveHistory, baseFen]);

  const displayedExoticPieces = useMemo<ExoticPieceMap>(() => {
    if (mode === 'analysis' && exploreFen !== null) return {};
    if (viewPly === 0 || moveHistory.length === 0) return baseExoticPieces;
    const idx = Math.min(viewPly, moveHistory.length) - 1;
    return moveHistory[idx].exoticAfter ?? {};
  }, [mode, exploreFen, viewPly, moveHistory, baseExoticPieces]);

  const displayedChess = useMemo(() => createSafeChess(displayedFen), [displayedFen]);

  const displayedInCheck = useMemo(
    () => isInCheckHybrid(displayedFen, displayedExoticPieces),
    [displayedFen, displayedExoticPieces]
  );

  const lastMove = useMemo(() => {
    if (mode === 'analysis' && exploreFen !== null) return exploreLastMove;
    if (viewPly === 0 || moveHistory.length === 0) return null;
    const idx = Math.min(viewPly, moveHistory.length) - 1;
    return { from: moveHistory[idx].from, to: moveHistory[idx].to };
  }, [mode, exploreFen, exploreLastMove, viewPly, moveHistory]);

  const checkSquare = useMemo(() => {
    if (!displayedInCheck) return null;
    const turn = displayedChess.turn();
    const board = displayedChess.board();
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f];
        if (cell && cell.type === 'k' && cell.color === turn) {
          return `${files[f]}${8 - r}` as Square;
        }
      }
    }
    return null;
  }, [displayedInCheck, displayedChess]);

  const legalMovesForSelected = useMemo(() => {
    if (!selectedSquare) return [];
    const moves = getVariantLegalMoves(
      displayedFen,
      displayedExoticPieces,
      selectedSquare,
      variantId
    );
    return moves.map((m) => ({
      to: m.to as Square,
      isCapture: Boolean(m.captured || m.flags.includes('e')),
    }));
  }, [displayedFen, displayedExoticPieces, selectedSquare, variantId]);

  const currentOpening = useMemo<OpeningEntry | null>(() => {
    if (!openingsLoaded) return null;
    return findLatestOpeningInHistory([baseFen, ...moveHistory.map((m) => m.fenAfter)]);
  }, [openingsLoaded, baseFen, moveHistory]);

  const materialInfo = useMemo(() => getCapturedAndMaterial(displayedFen), [displayedFen]);

  const activeReviewMove = useMemo(() => {
    if (mode !== 'analysis' || !showReviewAnnotations || exploreFen !== null || viewPly <= 0) {
      return undefined;
    }
    return analyzedMoves[viewPly - 1];
  }, [mode, showReviewAnnotations, exploreFen, viewPly, analyzedMoves]);

  const effectiveHighlights = useMemo(() => {
    const base = activeReviewMove?.reviewHighlights
      ? { ...activeReviewMove.reviewHighlights, ...highlightedSquares }
      : { ...highlightedSquares };
    if (premove) {
      base[premove.from] = 'yellow';
      base[premove.to] = 'red';
    }
    return base;
  }, [activeReviewMove, highlightedSquares, premove]);

  const effectiveArrows = useMemo(() => {
    const list = activeReviewMove?.reviewArrows
      ? [...activeReviewMove.reviewArrows, ...drawnArrows]
      : [...drawnArrows];
    if (premove) {
      list.push({ from: premove.from, to: premove.to, color: 'yellow' });
    }
    return list;
  }, [activeReviewMove, drawnArrows, premove]);

  const bestMoveArrow = useMemo(() => {
    if (activeReviewMove?.reviewArrows && activeReviewMove.reviewArrows.length > 0) {
      return null;
    }
    if (mode === 'analysis' && engineEnabled && showBestArrow && engineLines[0]?.bestMoveUci) {
      const uci = engineLines[0].bestMoveUci;
      return { from: uci.slice(0, 2), to: uci.slice(2, 4) };
    }
    if (hintArrow) return hintArrow;
    return null;
  }, [activeReviewMove, mode, engineEnabled, showBestArrow, engineLines, hintArrow]);

  const currentPgn = useMemo(() => {
    const c = createSafeChess(baseFen === START_FEN ? undefined : baseFen);
    for (const m of moveHistory) {
      try {
        c.move({ from: m.from, to: m.to, promotion: m.promotion });
      } catch {
        break;
      }
    }
    return c.pgn();
  }, [baseFen, moveHistory]);

  const rolePerms = useMemo(
    () =>
      getRolePermissions(
        currentUser?.role,
        currentUser?.powersSuppressed
          ? { disableAllStaffPowers: true, disabledPowerRoles: [] }
          : null
      ),
    [currentUser?.role, currentUser?.powersSuppressed]
  );

  const activeBotProfile = useMemo(
    () => CHESSCOM_BOTS.find((b) => b.id === selectedBotId) ?? CHESSCOM_BOTS[4],
    [selectedBotId]
  );

  const equippedSkinId =
    currentUser?.equippedSkin || playerStats.guestEquippedSkin || 'classic-boxwood';
  const equippedSkin = useMemo(() => getPieceSkinById(equippedSkinId), [equippedSkinId]);
  const activeCoins = currentUser ? Number(currentUser.coins ?? 250) : playerStats.guestCoins;
  const activeUnlockedSkins = currentUser?.unlockedSkins || playerStats.guestUnlockedSkins;

  const isBoardInteractive = useMemo(() => {
    if (mode === 'analysis') return true;
    if (gameOver) return false;
    if (viewPly !== moveHistory.length) return false;
    if (mode === 'lessons' || mode === 'puzzles') {
      return challengeStatus.state !== 'solved';
    }
    if ((mode === 'bot' || mode === 'offline') && rolePerms.canSpawnStandardPieces && ownerEditMode !== null) {
      return true;
    }
    if (mode === 'offline') return true;
    if (mode === 'bot') return !botThinking && displayedChess.turn() === playerSideInBot;
    if (mode === 'online') {
      if (onlineRoom.isSpectator) return false;
      if (
        onlineRoom.status === 'playing' &&
        rolePerms.canSpawnStandardPieces &&
        ownerEditMode !== null
      ) {
        return true;
      }
      return onlineRoom.status === 'playing' && onlineRoom.playerColor !== null;
    }
    return false;
  }, [
    mode,
    gameOver,
    viewPly,
    moveHistory.length,
    challengeStatus.state,
    botThinking,
    displayedChess,
    playerSideInBot,
    onlineRoom.status,
    onlineRoom.playerColor,
    rolePerms.canSpawnStandardPieces,
    ownerEditMode,
  ]);

  // Sync sound setting
  useEffect(() => {
    soundManager.enabled = soundEnabled;
  }, [soundEnabled]);

  // Detect live promotion / demotion when user profile refreshes
  useEffect(() => {
    if (!currentUser?.role) {
      lastKnownRoleRef.current = null;
      return;
    }
    const prevRole = lastKnownRoleRef.current;
    if (prevRole && prevRole !== currentUser.role) {
      const prevRank = getRoleRank(prevRole);
      const nextRank = getRoleRank(currentUser.role);
      if (nextRank > prevRank) {
        soundManager.playPromotionCelebration();
        setConfettiState((p) => ({ key: p.key + 1, text: `Promoted to ${currentUser.title}!` }));
      } else if (nextRank < prevRank) {
        soundManager.playSadDemote();
        setSadNotice(`Role changed to ${currentUser.title}`);
      }
    }
    lastKnownRoleRef.current = currentUser.role;
  }, [currentUser?.role, currentUser?.title]);

  useEffect(() => {
    if (!sadNotice) return;
    const t = setTimeout(() => setSadNotice(null), 4200);
    return () => clearTimeout(t);
  }, [sadNotice]);

  useEffect(() => {
    if (mode !== 'online' || onlineRoom.status !== 'disconnected') return;
    let alive = true;
    const pull = () => {
      fetchPublicRoomsApi()
        .then((list) => {
          if (alive) setPublicRooms(list);
        })
        .catch(() => {});
    };
    pull();
    const timer = setInterval(pull, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [mode, onlineRoom.status]);

  const grantCoinsAndAchievement = useCallback(
    (
      xpAmt: number,
      coinAmt: number,
      achievementId?: string,
      defeatedBotId?: string,
      markDailyDate?: boolean
    ) => {
      let extraCoins = 0;
      let unlockedTitle: string | null = null;
      const cur = loadPlayerProgress();
      const nextDefeated =
        defeatedBotId && !cur.defeatedBotIds.includes(defeatedBotId)
          ? [...cur.defeatedBotIds, defeatedBotId]
          : cur.defeatedBotIds;
      const nextAchs = [...cur.unlockedAchievements];

      const tryUnlock = (id: string) => {
        if (!nextAchs.includes(id)) {
          const def = ACHIEVEMENTS.find((a) => a.id === id);
          if (def) {
            nextAchs.push(id);
            extraCoins += def.coinReward;
            unlockedTitle = `${def.icon} Achievement: ${def.title}! (+${def.coinReward} Coins)`;
          }
        }
      };

      if (achievementId) tryUnlock(achievementId);
      if (nextDefeated.length >= 3) tryUnlock('bot-slayer');

      const totalCoinsEarned = coinAmt + extraCoins;
      const afterXp = awardPlayerXp(xpAmt, undefined, currentUser ? 0 : totalCoinsEarned);
      const updated = savePlayerProgress({
        ...afterXp,
        defeatedBotIds: nextDefeated,
        unlockedAchievements: nextAchs,
        dailyPuzzleSolvedDate: markDailyDate
          ? new Date().toISOString().slice(0, 10)
          : afterXp.dailyPuzzleSolvedDate,
      });
      setPlayerStats(updated);

      if (currentUser && totalCoinsEarned > 0) {
        rewardCoinsApi(totalCoinsEarned)
          .then((res) => {
            if (res?.user) setCurrentUser(res.user);
          })
          .catch(() => {});
      }

      if (unlockedTitle) {
        soundManager.playPromotionCelebration();
        setConfettiState((p) => ({ key: p.key + 1, text: unlockedTitle }));
      }
    },
    [currentUser]
  );

  const handleBuyOrEquipSkin = useCallback(
    async (skin: PieceSkin): Promise<string | null> => {
      if (currentUser) {
        try {
          const unlocked =
            rolePerms.hasAllPublicSkins ||
            (skin.isSecret && rolePerms.hasSecretSkins) ||
            skin.price === 0 ||
            activeUnlockedSkins.includes(skin.id);
          const res = unlocked
            ? await equipSkinApi(skin.id, Boolean(skin.isSecret))
            : await buySkinApi(skin.id, skin.price, Boolean(skin.isSecret));
          setCurrentUser(res.user);
          grantCoinsAndAchievement(15, 0, 'skin-collector');
          soundManager.playClick();
          return null;
        } catch (err) {
          return err instanceof Error ? err.message : 'Failed to unlock skin.';
        }
      }

      if (skin.isSecret && !rolePerms.hasSecretSkins) {
        return 'Secret Mythic skins require Co-Owner, Owner, or God rank.';
      }
      const cur = loadPlayerProgress();
      const already =
        skin.id === 'classic-boxwood' ||
        skin.price === 0 ||
        cur.guestUnlockedSkins.includes(skin.id);
      if (!already && cur.guestCoins < skin.price) {
        return `Need ${skin.price} Coins (you have ${cur.guestCoins}). Play games or puzzles to earn Coins!`;
      }
      const next = savePlayerProgress({
        ...cur,
        guestCoins: already ? cur.guestCoins : cur.guestCoins - skin.price,
        guestUnlockedSkins: already
          ? cur.guestUnlockedSkins
          : [...cur.guestUnlockedSkins, skin.id],
        guestEquippedSkin: skin.id,
      });
      setPlayerStats(next);
      grantCoinsAndAchievement(15, 0, 'skin-collector');
      soundManager.playClick();
      return null;
    },
    [currentUser, rolePerms.hasAllPublicSkins, rolePerms.hasSecretSkins, activeUnlockedSkins, grantCoinsAndAchievement]
  );

  const toggleHighlight = useCallback((square: string, color: AnnotationColor) => {
    setHighlightedSquares((prev) => {
      const next = { ...prev };
      if (next[square] === color) {
        delete next[square];
      } else {
        next[square] = color;
      }
      return next;
    });
  }, []);

  const toggleArrow = useCallback((from: string, to: string, color: AnnotationColor) => {
    setDrawnArrows((prev) => {
      const exists = prev.some((a) => a.from === from && a.to === to && a.color === color);
      if (exists) {
        return prev.filter((a) => !(a.from === from && a.to === to && a.color === color));
      }
      return [...prev.filter((a) => !(a.from === from && a.to === to)), { from, to, color }];
    });
  }, []);

  const clearAnnotations = useCallback(() => {
    setHighlightedSquares({});
    setDrawnArrows([]);
  }, []);

  // Check URL query ?room=CODE, ?auth_token=..., ?auth_error=... and restore user session
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const authTokenParam = params.get('auth_token');
    const authErrorParam = params.get('auth_error');

    if (authTokenParam) {
      setStoredToken(authTokenParam);
      onlineClient.identify(authTokenParam);
      params.delete('auth_token');
    }
    if (authErrorParam) {
      setAuthModalError(authErrorParam);
      setShowAuthModal(true);
      params.delete('auth_error');
    }
    if (roomParam) {
      setMode('online');
      setJoinCodeInput(roomParam.toUpperCase());
    }
    if (authTokenParam || authErrorParam) {
      const cleanQs = params.toString();
      window.history.replaceState({}, '', cleanQs ? `/?${cleanQs}` : window.location.pathname);
    }

    fetchAuthProviders()
      .then(setAuthProviders)
      .catch(() => {});

    fetchCurrentUser()
      .then((res) => {
        if (res?.user) {
          setCurrentUser(res.user);
          setRecentRatedMatches(res.matches);
          setPlayerName(res.user.username);
          setOnlineRated(true);
        } else {
          setCurrentUser(null);
        }
      })
      .catch(() => {});

    loadOpeningsBook()
      .then((list) => {
        if (list.length > 0) setOpeningsLoaded(true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    premoveRef.current = premove;
  }, [premove]);

  useEffect(() => {
    if (!rushActive || mode !== 'puzzles') return;
    const t = setInterval(() => {
      setRushSeconds((prev) => {
        if (prev <= 1) {
          setRushActive(false);
          soundManager.playGameEnd();
          setPlayerStats(awardPlayerXp(rushScore * 5, rushScore));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [rushActive, mode, rushScore]);

  const persistGameResult = useCallback(
    (
      gameMode: 'bot' | 'offline' | 'online',
      result: '1-0' | '0-1' | '1/2-1/2',
      reason: string,
      history: MoveRecord[],
      whiteName: string,
      blackName: string
    ) => {
      if (savedCurrentGameRef.current || history.length === 0) return;
      savedCurrentGameRef.current = true;

      const c = new Chess();
      c.header('White', whiteName, 'Black', blackName, 'Result', result);
      for (const m of history) {
        try {
          c.move({ from: m.from, to: m.to, promotion: m.promotion });
        } catch {
          break;
        }
      }

      const saved: SavedGame = {
        id: `game-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        mode: gameMode,
        whiteName,
        blackName,
        result,
        reason,
        pgn: c.pgn(),
        moveCount: Math.ceil(history.length / 2),
      };
      setSavedGames(saveCompletedGame(saved));
    },
    []
  );

  const playOutcomeSound = useCallback(
    (result: '1-0' | '0-1' | '1/2-1/2' | '*', mySide?: PlayerColor | null) => {
      if (result === '1/2-1/2' || result === '*' || !mySide) {
        soundManager.playGameEnd();
        return;
      }
      if ((result === '1-0' && mySide === 'w') || (result === '0-1' && mySide === 'b')) {
        soundManager.playWin();
      } else {
        soundManager.playLoss();
      }
    },
    []
  );

  const playSoundForMove = useCallback((san: string, flags: string, isEnd: boolean) => {
    if (isEnd) {
      soundManager.playGameEnd();
      return;
    }
    if (san.includes('+') || san.includes('#')) {
      soundManager.playCheck();
    } else if (flags.includes('k') || flags.includes('q')) {
      soundManager.playCastle();
    } else if (flags.includes('c') || flags.includes('e')) {
      soundManager.playCapture();
    } else {
      soundManager.playMove();
    }
  }, []);

  const loadChallenge = useCallback(
    (item: InteractiveChallenge) => {
      gameSessionIdRef.current += 1;
      setBotThinking(false);
      setOwnerEditMode(null);
      const exoticCopy = item.exoticPieces ? { ...item.exoticPieces } : {};
      baseStateRef.current = { fen: item.fen, exotic: exoticCopy };
      setBaseFen(item.fen);
      setBaseExoticPieces(exoticCopy);
      setMoveHistory([]);
      setViewPly(0);
      setExploreFen(null);
      setExploreLastMove(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setGameOver(null);
      setHintArrow(null);
      clearAnnotations();
      setChallengeStatus({ state: 'playing', message: '' });
      setChallengeShowHint(false);
      const turnSide = createSafeChess(item.fen).turn();
      setOrientation(turnSide);
      setCameraPreset(turnSide === 'w' ? 'white' : 'black');
      setCameraTrigger((t) => t + 1);
    },
    [clearAnnotations]
  );

  const resetLocalGame = useCallback(
    (targetMode: 'bot' | 'offline', customTcId?: string, customVariantId?: BoardVariantId) => {
      gameSessionIdRef.current += 1;
      savedCurrentGameRef.current = false;
      setBotThinking(false);
      const vCfg = getVariantConfig(customVariantId ?? variantId);
      const vExotic = { ...vCfg.exoticPieces };
      baseStateRef.current = { fen: vCfg.fen, exotic: vExotic };
      setBaseFen(vCfg.fen);
      setBaseExoticPieces(vExotic);
      setCheckCounts({ w: 0, b: 0 });
      setPremove(null);
      setOwnerEditMode(null);
      setMoveHistory([]);
      setViewPly(0);
      setExploreFen(null);
      setExploreLastMove(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setGameOver(null);
      setHintArrow(null);
      clearAnnotations();
      setAnalyzedMoves([]);
      setGameSummary(null);

      const tc = TIME_CONTROLS.find((t) => t.id === (customTcId ?? timeControlId)) ?? TIME_CONTROLS[0];
      setClocks({ w: tc.initialSeconds, b: tc.initialSeconds });

      if (targetMode === 'bot') {
        const side: PlayerColor =
          botColorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : botColorPref;
        setPlayerSideInBot(side);
        setOrientation(side);
        setCameraPreset(side === 'w' ? 'white' : 'black');
        setCameraTrigger((t) => t + 1);
      } else {
        setOrientation('w');
        setCameraPreset('white');
        setCameraTrigger((t) => t + 1);
      }
    },
    [botColorPref, timeControlId, variantId, clearAnnotations]
  );

  const handleSelectChessComBot = useCallback(
    (bot: ChessComBotProfile) => {
      setSelectedBotId(bot.id);
      setBotDifficulty(bot.difficulty);
      const targetVar: BoardVariantId = bot.recommendedVariant || 'standard';
      setVariantId(targetVar);
      setMode('bot');
      resetLocalGame('bot', undefined, targetVar);
    },
    [resetLocalGame]
  );

  const switchMode = (nextMode: GameMode) => {
    if (nextMode === mode) return;
    soundManager.playClick();
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHintArrow(null);
    setPremove(null);
    setRushActive(false);
    clearAnnotations();

    if (mode === 'online' && onlineRoom.roomCode) {
      onlineClient.send({ type: 'leave_room', roomCode: onlineRoom.roomCode }).catch(() => {});
      setOnlineRoom({
        status: 'disconnected',
        roomCode: null,
        rated: false,
        playerColor: null,
        opponentConnected: false,
        opponentName: 'Opponent',
        drawOfferedBy: null,
        eloUpdates: null,
        error: null,
      });
    }

    setMode(nextMode);
    if (nextMode === 'bot') {
      resetLocalGame('bot');
    } else if (nextMode === 'offline') {
      resetLocalGame('offline');
    } else if (nextMode === 'lessons') {
      loadChallenge(CHESS_LESSONS[activeLessonIndex] ?? CHESS_LESSONS[0]);
    } else if (nextMode === 'puzzles') {
      loadChallenge(CHESS_PUZZLES[activePuzzleIndex] ?? CHESS_PUZZLES[0]);
    } else if (nextMode === 'online') {
      gameSessionIdRef.current += 1;
      setBaseFen(START_FEN);
      setBaseExoticPieces({});
      setOwnerEditMode(null);
      setMoveHistory([]);
      setViewPly(0);
      setGameOver(null);
    } else if (nextMode === 'analysis') {
      setBotThinking(false);
      setExploreFen(null);
      setExploreLastMove(null);
      setGameOver(null);
      if (isMobile) setMobileTab('moves');
    }
  };

  // Apply a move locally (Bot, Offline, or Analysis)
  const applyLocalMove = useCallback(
    (from: Square, to: Square, promotion: Exclude<PieceSymbol, 'p' | 'k'> = 'q') => {
      const fenBefore = displayedFen;
      const exoticBefore = displayedExoticPieces;
      const applied = applyVariantMove(
        fenBefore,
        exoticBefore,
        from,
        to,
        promotion,
        variantId,
        checkCounts
      );
      if (!applied) return false;

      const moved = applied.move;
      const nextChess = createSafeChess(applied.fen);

      setHintArrow(null);
      setSelectedSquare(null);

      if (mode === 'lessons' || mode === 'puzzles') {
        const list = mode === 'lessons' ? CHESS_LESSONS : CHESS_PUZZLES;
        const idx = mode === 'lessons' ? activeLessonIndex : activePuzzleIndex;
        const active = list[idx];
        if (!active) return false;
        const matchesMove =
          from === active.solutionFrom &&
          to === active.solutionTo &&
          (!active.promotion || promotion === active.promotion);
        if (!matchesMove) {
          soundManager.playLoss();
          if (mode === 'puzzles' && rushMode && rushActive) {
            const nextStrikes = rushStrikes + 1;
            setRushStrikes(nextStrikes);
            if (nextStrikes >= 3) {
              setRushActive(false);
              setPlayerStats(awardPlayerXp(rushScore * 5, rushScore));
              setChallengeStatus({
                state: 'wrong',
                message: `3 Strikes! Rush finished with score ${rushScore}.`,
              });
            } else {
              setChallengeStatus({
                state: 'wrong',
                message: `Strike ${nextStrikes}/3! Advancing to next puzzle...`,
              });
              setTimeout(() => {
                const nextIdx = (idx + 1) % list.length;
                setActivePuzzleIndex(nextIdx);
                loadChallenge(list[nextIdx]);
              }, 650);
            }
            return false;
          }
          setChallengeStatus({
            state: 'wrong',
            message: 'Not the best move — try again or use Hint!',
          });
          return false;
        }
        const rec: MoveRecord = {
          ply: moveHistory.length + 1,
          moveNumber: Math.floor(moveHistory.length / 2) + 1,
          color: moved.color,
          san: moved.san,
          from: moved.from,
          to: moved.to,
          promotion: moved.promotion,
          captured: moved.captured,
          flags: moved.flags,
          fenBefore,
          fenAfter: applied.fen,
          exoticBefore,
          exoticAfter: applied.exoticPieces,
        };
        const nextHistory = [...moveHistory, rec];
        setMoveHistory(nextHistory);
        setViewPly(nextHistory.length);
        setSolvedChallengeIds((prev) => ({ ...prev, [active.id]: true }));
        setChallengeStatus({ state: 'solved', message: active.successMessage });
        if (mode === 'puzzles' && rushMode && rushActive) {
          const nextScore = rushScore + 1;
          setRushScore(nextScore);
          const updated = awardPlayerXp(15, nextScore, currentUser ? 0 : 15);
          setPlayerStats(updated);
          if (currentUser) {
            rewardCoinsApi(15).then((r) => { if (r?.user) setCurrentUser(r.user); }).catch(() => {});
          }
          if (nextScore >= 5) {
            grantCoinsAndAchievement(0, 0, 'rush-5');
          }
          soundManager.playWin();
          setTimeout(() => {
            const nextIdx = (idx + 1) % list.length;
            setActivePuzzleIndex(nextIdx);
            loadChallenge(list[nextIdx]);
          }, 550);
        } else {
          const isDaily = mode === 'puzzles' && idx === getDailyPuzzleIndex();
          const solvedLessonsCount =
            Object.keys(solvedChallengeIds).filter((id) => id.startsWith('lesson-')).length +
            (mode === 'lessons' && !solvedChallengeIds[active.id] ? 1 : 0);
          grantCoinsAndAchievement(
            isDaily ? 40 : 25,
            isDaily ? 40 : 20,
            isDaily
              ? 'daily-hero'
              : mode === 'puzzles'
              ? 'puzzle-solver'
              : solvedLessonsCount >= 3
              ? 'lesson-scholar'
              : undefined,
            undefined,
            isDaily
          );
          soundManager.playPromotionCelebration();
          setConfettiState((p) => ({
            key: p.key + 1,
            text: isDaily
              ? 'Daily Puzzle Solved! (+40 Coins)'
              : mode === 'lessons'
              ? 'Lesson Complete! (+20 Coins)'
              : 'Puzzle Solved! (+20 Coins)',
          }));
        }
        return true;
      }

      if (mode === 'analysis') {
        const shouldExtendMain =
          viewPly === moveHistory.length && exploreFen === null && analyzedMoves.length === 0;
        if (shouldExtendMain) {
          const rec: MoveRecord = {
            ply: moveHistory.length + 1,
            moveNumber: Math.floor(moveHistory.length / 2) + 1,
            color: moved.color,
            san: moved.san,
            from: moved.from,
            to: moved.to,
            promotion: moved.promotion,
            captured: moved.captured,
            flags: moved.flags,
            fenBefore,
            fenAfter: applied.fen,
            exoticBefore,
            exoticAfter: applied.exoticPieces,
          };
          const next = [...moveHistory, rec];
          setMoveHistory(next);
          setViewPly(next.length);
        } else {
          setExploreFen(applied.fen);
          setExploreLastMove({ from: moved.from, to: moved.to });
        }
        playSoundForMove(moved.san, moved.flags, false);
        return true;
      }

      const rec: MoveRecord = {
        ply: moveHistory.length + 1,
        moveNumber: Math.floor(moveHistory.length / 2) + 1,
        color: moved.color,
        san: moved.san,
        from: moved.from,
        to: moved.to,
        promotion: moved.promotion,
        captured: moved.captured,
        flags: moved.flags,
        fenBefore,
        fenAfter: applied.fen,
        exoticBefore,
        exoticAfter: applied.exoticPieces,
      };
      const nextHistory = [...moveHistory, rec];
      setMoveHistory(nextHistory);
      setViewPly(nextHistory.length);

      if (timeControl.initialSeconds > 0 && timeControl.incrementSeconds > 0) {
        setClocks((prev) => ({
          ...prev,
          [moved.color]: prev[moved.color] + timeControl.incrementSeconds,
        }));
      }

      if (mode === 'offline' && autoFlipOffline) {
        const nextSide = nextChess.turn();
        setOrientation(nextSide);
        setCameraPreset(nextSide === 'w' ? 'white' : 'black');
        setCameraTrigger((t) => t + 1);
      }

      setCheckCounts(applied.checkCounts);
      const over = applied.gameOver;

      if (over) {
        const playerWonBot =
          mode === 'bot' &&
          ((over.result === '1-0' && playerSideInBot === 'w') ||
            (over.result === '0-1' && playerSideInBot === 'b'));
        const coinBonus = playerWonBot ? activeBotProfile.coinReward : over.result === '1/2-1/2' ? 20 : 15;
        grantCoinsAndAchievement(
          30,
          coinBonus,
          over.result !== '1/2-1/2'
            ? variantId !== 'standard'
              ? 'variant-explorer'
              : 'first-win'
            : undefined,
          playerWonBot ? activeBotProfile.id : undefined
        );
        playOutcomeSound(over.result, mode === 'bot' ? playerSideInBot : null);
      } else {
        playSoundForMove(moved.san, moved.flags, false);
      }

      if (over) {
        setGameOver(over);
        const wName =
          mode === 'bot'
            ? playerSideInBot === 'w'
              ? 'You'
              : activeBotProfile.name
            : 'White Player';
        const bName =
          mode === 'bot'
            ? playerSideInBot === 'b'
              ? 'You'
              : activeBotProfile.name
            : 'Black Player';
        persistGameResult(mode === 'bot' ? 'bot' : 'offline', over.result, over.reason, nextHistory, wName, bName);
      }
      return true;
    },
    [
      displayedFen,
      displayedExoticPieces,
      mode,
      activeLessonIndex,
      activePuzzleIndex,
      variantId,
      viewPly,
      moveHistory,
      exploreFen,
      analyzedMoves.length,
      timeControl,
      autoFlipOffline,
      playerSideInBot,
      botDifficulty,
      checkCounts,
      rushMode,
      rushActive,
      rushScore,
      rushStrikes,
      loadChallenge,
      playOutcomeSound,
      playSoundForMove,
      persistGameResult,
    ]
  );

  const executeMove = useCallback(
    (from: Square, to: Square, promotion: Exclude<PieceSymbol, 'p' | 'k'> = 'q') => {
      if (mode === 'online') {
        if (!onlineRoom.roomCode) return;
        setSelectedSquare(null);
        onlineClient
          .send({
            type: 'make_move',
            roomCode: onlineRoom.roomCode,
            from,
            to,
            promotion,
          })
          .catch((err) => {
            setOnlineRoom((prev) => ({ ...prev, error: String(err.message || err) }));
          });
        return;
      }
      applyLocalMove(from, to, promotion);
    },
    [mode, onlineRoom.roomCode, applyLocalMove]
  );

  const triggerLocalBoardPower = useCallback(
    (power: ExtremeBoardPowerId, targetColor?: PlayerColor): string | null => {
      if (!rolePerms.isStaff) return 'Staff permissions required.';
      if (rolePerms.powersSuppressed) return 'All powers for your rank are currently disabled by God.';
      if (mode === 'analysis') {
        setMode('offline');
      }
      const actorLabel = currentUser?.title || 'Staff';
      const color =
        targetColor || (mode === 'bot' ? playerSideInBot : displayedChess.turn());
      const res = applyExtremeBoardPower(displayedFen, displayedExoticPieces, {
        power,
        targetColor: color,
        actorLabel,
      });
      if ('error' in res) return res.error;
      baseStateRef.current = { fen: res.fen, exotic: res.exoticPieces };
      setBaseFen(res.fen);
      setBaseExoticPieces(res.exoticPieces);
      setMoveHistory([]);
      setViewPly(0);
      setGameOver(null);
      setSelectedSquare(null);
      soundManager.playMove();
      return null;
    },
    [
      rolePerms.isStaff,
      rolePerms.powersSuppressed,
      mode,
      currentUser?.title,
      playerSideInBot,
      displayedChess,
      displayedFen,
      displayedExoticPieces,
    ]
  );

  const handleSquareClick = useCallback(
    (square: Square) => {
      if (!isBoardInteractive) return;

      if (rolePerms.canSpawnStandardPieces && ownerEditMode !== null) {
        if (mode === 'online' && onlineRoom.roomCode) {
          onlineClient
            .send({
              type: 'owner_edit_board',
              roomCode: onlineRoom.roomCode,
              action: ownerEditMode,
              square,
              pieceType: ownerPieceType,
              color: ownerPieceColor,
            })
            .catch((err) =>
              setOnlineRoom((p) => ({ ...p, error: String(err.message || err) }))
            );
          if (!ownerMultiPlace) setOwnerEditMode(null);
          return;
        }
        if (mode === 'offline' || mode === 'bot') {
          const res = applySingleBoardPieceEdit(displayedFen, displayedExoticPieces, {
            action: ownerEditMode,
            square,
            pieceType: ownerPieceType,
            color: ownerPieceColor,
            actorLabel: currentUser?.title || 'Staff',
            allowExotic: rolePerms.canSpawnExoticPieces,
          });
          if (!('error' in res)) {
            baseStateRef.current = { fen: res.fen, exotic: res.exoticPieces };
            setBaseFen(res.fen);
            setBaseExoticPieces(res.exoticPieces);
            setMoveHistory([]);
            setViewPly(0);
            setSelectedSquare(null);
            soundManager.playMove();
          }
          if (!ownerMultiPlace) setOwnerEditMode(null);
          return;
        }
      }

      // Handle Online Premove queuing when waiting on opponent
      if (
        mode === 'online' &&
        onlineRoom.status === 'playing' &&
        !onlineRoom.isSpectator &&
        onlineRoom.playerColor &&
        displayedChess.turn() !== onlineRoom.playerColor
      ) {
        const exoticAtSq = displayedExoticPieces[square];
        const stdAtSq = displayedChess.get(square);
        const ownerColor = exoticAtSq?.color ?? stdAtSq?.color;
        if (selectedSquare && selectedSquare !== square && ownerColor !== onlineRoom.playerColor) {
          setPremove({ from: selectedSquare, to: square });
          setSelectedSquare(null);
          soundManager.playClick();
          return;
        }
        if (ownerColor === onlineRoom.playerColor) {
          soundManager.playClick();
          setSelectedSquare(selectedSquare === square ? null : square);
        } else {
          setSelectedSquare(null);
          setPremove(null);
        }
        return;
      }

      if (selectedSquare) {
        if (selectedSquare === square) {
          setSelectedSquare(null);
          return;
        }
        const legal = legalMovesForSelected.find((m) => m.to === square);
        if (legal) {
          const piece = displayedChess.get(selectedSquare);
          if (
            piece?.type === 'p' &&
            ((piece.color === 'w' && square[1] === '8') ||
              (piece.color === 'b' && square[1] === '1'))
          ) {
            setPendingPromotion({ from: selectedSquare, to: square, color: piece.color });
            return;
          }
          executeMove(selectedSquare, square, 'q');
          return;
        }
      }

      const exoticAtSquare = displayedExoticPieces[square];
      const stdAtSquare = displayedChess.get(square);
      const ownerColor = exoticAtSquare?.color ?? stdAtSquare?.color;
      if (ownerColor && ownerColor === displayedChess.turn()) {
        soundManager.playClick();
        setSelectedSquare(square);
      } else {
        setSelectedSquare(null);
      }
    },
    [
      isBoardInteractive,
      mode,
      onlineRoom.status,
      onlineRoom.isSpectator,
      onlineRoom.playerColor,
      currentUser?.role,
      ownerEditMode,
      ownerMultiPlace,
      onlineRoom.roomCode,
      ownerPieceType,
      ownerPieceColor,
      displayedFen,
      displayedExoticPieces,
      selectedSquare,
      legalMovesForSelected,
      displayedChess,
      executeMove,
    ]
  );

  // Bot turn trigger (with exotic-piece + timeout anti-freeze fallback)
  useEffect(() => {
    if (mode !== 'bot' || gameOver || viewPly !== moveHistory.length) return;
    if (displayedChess.turn() === playerSideInBot) return;

    const sessionId = gameSessionIdRef.current;
    const fenSnapshot = displayedFen;
    const exoticSnapshot = displayedExoticPieces;
    const hasExotic = Object.keys(exoticSnapshot).length > 0;
    let settled = false;
    setBotThinking(true);

    const playHybridBotFallback = () => {
      if (settled || gameSessionIdRef.current !== sessionId) return;
      settled = true;
      setBotThinking(false);
      const legal = getVariantLegalMoves(fenSnapshot, exoticSnapshot, null, variantId);
      if (legal.length === 0) {
        const turn = fenSnapshot.split(' ')[1] === 'b' ? 'b' : 'w';
        const inCheck = isInCheckHybrid(fenSnapshot, exoticSnapshot, turn);
        setGameOver(
          inCheck
            ? { result: turn === 'w' ? '0-1' : '1-0', reason: 'Checkmate' }
            : { result: '1/2-1/2', reason: 'Stalemate' }
        );
        soundManager.playGameEnd();
        return;
      }
      const preferred =
        legal.filter((m) => Boolean(m.captured) || Boolean(m.promotion)) || [];
      const pool = preferred.length > 0 ? preferred : legal;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      applyLocalMove(
        pick.from as Square,
        pick.to as Square,
        (pick.promotion as Exclude<PieceSymbol, 'p' | 'k'> | undefined) ?? 'q'
      );
    };

    const timeoutGuard = setTimeout(playHybridBotFallback, 6500);

    const timer = setTimeout(() => {
      if (hasExotic || variantId === 'atomic' || variantId === 'horde') {
        playHybridBotFallback();
        return;
      }
      engineClient
        .requestBotMove(fenSnapshot, botDifficulty, {
          useStockfish: activeBotProfile.useStockfish,
          targetElo: activeBotProfile.elo,
        })
        .then((res) => {
          if (settled || gameSessionIdRef.current !== sessionId) return;
          if (res.uci && res.uci.length >= 4) {
            const from = res.uci.slice(0, 2) as Square;
            const to = res.uci.slice(2, 4) as Square;
            const promo = (res.uci[4] as Exclude<PieceSymbol, 'p' | 'k'> | undefined) ?? 'q';
            settled = true;
            setBotThinking(false);
            if (!applyLocalMove(from, to, promo)) {
              settled = false;
              playHybridBotFallback();
            }
            return;
          }
          playHybridBotFallback();
        })
        .catch(() => {
          playHybridBotFallback();
        });
    }, 180);

    return () => {
      settled = true;
      clearTimeout(timer);
      clearTimeout(timeoutGuard);
      setBotThinking(false);
    };
  }, [
    mode,
    gameOver,
    viewPly,
    moveHistory.length,
    displayedChess,
    playerSideInBot,
    displayedFen,
    displayedExoticPieces,
    botDifficulty,
    variantId,
    applyLocalMove,
  ]);

  // Clock countdown interval (for Bot, Offline, and smooth client display in Online)
  useEffect(() => {
    if (mode === 'analysis' || gameOver) return;
    if (mode === 'online' && onlineRoom.status !== 'playing') return;

    const tcInitial = mode === 'online' ? clocks.w + clocks.b : timeControl.initialSeconds;
    if (tcInitial <= 0 || moveHistory.length === 0) return;

    const turn = createSafeChess(
      moveHistory.length > 0 ? moveHistory[moveHistory.length - 1].fenAfter : baseFen
    ).turn();

    const interval = setInterval(() => {
      setClocks((prev) => ({
        ...prev,
        [turn]: Math.max(0, prev[turn] - 0.1),
      }));
    }, 100);

    return () => clearInterval(interval);
  }, [mode, gameOver, onlineRoom.status, timeControl.initialSeconds, moveHistory.length, baseFen]);

  // Handle clean local clock timeout outside setState updater
  useEffect(() => {
    if (mode === 'online' || mode === 'analysis' || gameOver) return;
    if (timeControl.initialSeconds <= 0 || moveHistory.length === 0) return;
    if (clocks.w <= 0) {
      setGameOver({ result: '0-1', reason: 'Time expired' });
      playOutcomeSound('0-1', mode === 'bot' ? playerSideInBot : null);
    } else if (clocks.b <= 0) {
      setGameOver({ result: '1-0', reason: 'Time expired' });
      playOutcomeSound('1-0', mode === 'bot' ? playerSideInBot : null);
    }
  }, [mode, gameOver, timeControl.initialSeconds, moveHistory.length, clocks.w, clocks.b, playerSideInBot, playOutcomeSound]);

  // Online WebSocket event subscription
  useEffect(() => {
    const unsub = onlineClient.subscribe((msg: ServerRoomPayload) => {
      if (msg.type === 'room_missing') {
        setOnlinePlayers({ w: null, b: null });
        setOnlineRoom({
          status: 'disconnected',
          roomCode: null,
          rated: false,
          playerColor: null,
          opponentConnected: false,
          opponentName: 'Opponent',
          drawOfferedBy: null,
          eloUpdates: null,
          error: msg.message ?? 'Room expired or server restarted. Returned cleanly to lobby.',
        });
        setOwnerEditMode(null);
        setSelectedSquare(null);
        setMoveHistory([]);
        setViewPly(0);
        setGameOver(null);
        return;
      }

      if (msg.type === 'error') {
        if (typeof msg.message === 'string' && /room not found/i.test(msg.message)) {
          setOnlinePlayers({ w: null, b: null });
          setOnlineRoom({
            status: 'disconnected',
            roomCode: null,
            rated: false,
            playerColor: null,
            opponentConnected: false,
            opponentName: 'Opponent',
            drawOfferedBy: null,
            eloUpdates: null,
            error: 'Room expired or server restarted. Returned cleanly to lobby.',
          });
          setOwnerEditMode(null);
          return;
        }
        setOnlineRoom((prev) => ({ ...prev, error: msg.message ?? 'Server error' }));
        return;
      }

      if (msg.type === 'searching') {
        setOnlineRoom((prev) => ({ ...prev, status: 'searching', error: null }));
        return;
      }

      if (msg.type === 'search_cancelled') {
        setOnlineRoom((prev) => ({ ...prev, status: 'disconnected', error: null }));
        return;
      }

      if (msg.type === 'disconnected') {
        const meta = onlineMetaRef.current;
        setOnlineRoom((prev) => {
          if (prev.status === 'searching') {
            return {
              ...prev,
              status: 'disconnected',
              error: 'Connection lost while searching. Click Quick Match to search again.',
            };
          }
          if (prev.status === 'playing' || prev.status === 'waiting') {
            return { ...prev, error: 'Connection lost. Reconnecting...' };
          }
          return prev;
        });
        if ((meta.status === 'playing' || meta.status === 'waiting') && meta.roomCode) {
          const roomToRejoin = meta.roomCode;
          setTimeout(() => {
            if (
              onlineMetaRef.current.roomCode === roomToRejoin &&
              (onlineMetaRef.current.status === 'playing' || onlineMetaRef.current.status === 'waiting')
            ) {
              onlineClient
                .send({
                  type: 'join_room',
                  roomCode: roomToRejoin,
                  playerName: onlineMetaRef.current.playerName,
                  fairPlayAccepted: onlineMetaRef.current.fairPlayAccepted,
                })
                .catch(() => {});
            }
          }, 1200);
        }
        return;
      }

      if (msg.type === 'chat_message') {
        setChatMessages((prev) => [
          ...prev.slice(-40),
          {
            senderName: msg.senderName ?? 'Player',
            senderTitle: msg.senderTitle ?? null,
            senderRole: msg.senderRole ?? undefined,
            text: msg.text ?? '',
            ts: msg.ts ?? Date.now(),
          },
        ]);
        return;
      }

      if (msg.type === 'rematch_offered') {
        setRematchOfferedBy(msg.by ?? null);
        return;
      }

      if (msg.type === 'kicked') {
        setOnlineRoom({
          status: 'disconnected',
          roomCode: null,
          rated: false,
          playerColor: null,
          opponentConnected: false,
          opponentName: 'Opponent',
          drawOfferedBy: null,
          eloUpdates: null,
          error: msg.reason ?? 'Removed from room by staff.',
        });
        setOwnerEditMode(null);
        return;
      }

      if (msg.type === 'power_seal_sync') {
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                powersSuppressed: Boolean(msg.powersSuppressed),
                ...(msg.godPowerLock ? { godPowerLock: msg.godPowerLock } : {}),
              }
            : prev
        );
        return;
      }

      if (msg.type === 'board_edited' && msg.fen) {
        baseStateRef.current = { fen: msg.fen, exotic: msg.exoticPieces ?? {} };
        setBaseFen(msg.fen);
        setBaseExoticPieces(msg.exoticPieces ?? {});
        if (msg.clocks) {
          setClocks({ w: msg.clocks.w, b: msg.clocks.b });
        }
        setMoveHistory([]);
        setViewPly(0);
        setSelectedSquare(null);
        soundManager.playMove();
        if (msg.editNotice) {
          setChatMessages((prev) => [
            ...prev.slice(-40),
            {
              senderName: msg.actorName || 'System',
              senderTitle: msg.actorTitle || null,
              senderRole: msg.actorRole ?? undefined,
              text: msg.editNotice!,
              ts: Date.now(),
            },
          ]);
        }
        return;
      }

      if (
        msg.type === 'room_created' ||
        msg.type === 'room_rejoined' ||
        msg.type === 'game_start' ||
        msg.type === 'move_made' ||
        msg.type === 'game_over' ||
        msg.type === 'draw_offered' ||
        msg.type === 'draw_declined' ||
        msg.type === 'opponent_status'
      ) {
        const myColor = msg.isSpectator ? null : msg.yourColor ?? onlineColorRef.current ?? 'w';
        const oppColor = myColor === 'b' ? 'w' : 'b';
        const oppInfo = msg.players?.[oppColor];

        setOnlinePlayers({
          w: msg.players?.w ?? null,
          b: msg.players?.b ?? null,
        });

        setOnlineRoom({
          status: msg.status ?? 'waiting',
          roomCode: msg.roomCode ?? null,
          rated: Boolean(msg.rated),
          playerColor: myColor,
          isSpectator: Boolean(msg.isSpectator),
          spectatorCount: msg.spectatorCount ?? 0,
          opponentConnected: Boolean(oppInfo?.connected),
          opponentName: msg.isSpectator
            ? `${msg.players?.w?.name ?? 'White'} vs ${msg.players?.b?.name ?? 'Black'}`
            : oppInfo?.name ?? 'Waiting for opponent...',
          drawOfferedBy: msg.drawOfferedBy ?? null,
          eloUpdates: msg.eloUpdates ?? null,
          error: null,
        });

        if (msg.checkCounts) {
          setCheckCounts(msg.checkCounts);
        }

        if (msg.clocks) {
          setClocks({ w: msg.clocks.w, b: msg.clocks.b });
        }

        if (msg.type === 'game_start' || msg.type === 'room_created') {
          savedCurrentGameRef.current = false;
          const startFen = msg.fen ?? START_FEN;
          baseStateRef.current = { fen: startFen, exotic: msg.exoticPieces ?? {} };
          setBaseFen(startFen);
          setBaseExoticPieces(msg.exoticPieces ?? {});
          setCheckCounts({ w: 0, b: 0 });
          setPremove(null);
          if (msg.variant) {
            setVariantId(msg.variant as BoardVariantId);
          }
          setOwnerEditMode(null);
          setMoveHistory([]);
          setViewPly(0);
          setGameOver(null);
          setRematchOfferedBy(null);
          setSelectedSquare(null);
          clearAnnotations();
          const orientSide: PlayerColor = myColor ?? 'w';
          setOrientation(orientSide);
          setCameraPreset(orientSide === 'w' ? 'white' : 'black');
          setCameraTrigger((t) => t + 1);
          if (msg.type === 'game_start') {
            setChatMessages([]);
            setMobileTab('board');
          }
        }

        if (msg.type === 'room_rejoined') {
          if (msg.exoticPieces) {
            baseStateRef.current = {
              fen: msg.fen ?? baseStateRef.current.fen,
              exotic: msg.exoticPieces,
            };
            setBaseExoticPieces(msg.exoticPieces);
          }
          if (msg.pgn && (!msg.exoticPieces || Object.keys(msg.exoticPieces).length === 0)) {
            const temp = new Chess();
            try {
              temp.loadPgn(msg.pgn);
              const hist = temp.history({ verbose: true });
              const replay = new Chess();
              const records: MoveRecord[] = hist.map((m, idx) => {
                const fb = replay.fen();
                replay.move(m);
                return {
                  ply: idx + 1,
                  moveNumber: Math.floor(idx / 2) + 1,
                  color: m.color,
                  san: m.san,
                  from: m.from,
                  to: m.to,
                  promotion: m.promotion,
                  captured: m.captured,
                  flags: m.flags,
                  fenBefore: fb,
                  fenAfter: replay.fen(),
                };
              });
              setMoveHistory(records);
              setViewPly(records.length);
            } catch {
              // fallback
            }
          } else if (msg.fen) {
            baseStateRef.current = { fen: msg.fen, exotic: msg.exoticPieces ?? {} };
            setBaseFen(msg.fen);
            setMoveHistory([]);
            setViewPly(0);
          }
          if (msg.variant) {
            setVariantId(msg.variant as BoardVariantId);
          }
          const orientSide: PlayerColor = myColor ?? 'w';
          setOrientation(orientSide);
          setCameraPreset(orientSide === 'w' ? 'white' : 'black');
          setCameraTrigger((t) => t + 1);
        }

        if (msg.type === 'move_made' && msg.lastMove) {
          setMoveHistory((prev) => {
            const lastFen =
              prev.length > 0 ? prev[prev.length - 1].fenAfter : baseStateRef.current.fen;
            const lastExotic =
              prev.length > 0
                ? prev[prev.length - 1].exoticAfter ?? {}
                : baseStateRef.current.exotic;
            if (
              lastFen === msg.fen &&
              JSON.stringify(lastExotic) === JSON.stringify(msg.exoticPieces ?? {})
            ) {
              return prev;
            }
            const applied = applyVariantMove(
              lastFen,
              lastExotic,
              msg.lastMove!.from as Square,
              msg.lastMove!.to as Square,
              (msg.lastMove!.promotion as Exclude<PieceSymbol, 'p' | 'k'>) || 'q',
              msg.variant || variantId
            );
            if (!applied) {
              // Authoritative server sync fallback so client never desyncs
              if (msg.fen) {
                baseStateRef.current = { fen: msg.fen, exotic: msg.exoticPieces ?? {} };
                setBaseFen(msg.fen);
                setBaseExoticPieces(msg.exoticPieces ?? {});
                setViewPly(0);
                soundManager.playMove();
              }
              return [];
            }
            const moved = applied.move;
            const rec: MoveRecord = {
              ply: prev.length + 1,
              moveNumber: Math.floor(prev.length / 2) + 1,
              color: moved.color,
              san: moved.san,
              from: moved.from,
              to: moved.to,
              promotion: moved.promotion,
              captured: moved.captured,
              flags: moved.flags,
              fenBefore: lastFen,
              fenAfter: msg.fen ?? applied.fen,
              exoticBefore: lastExotic,
              exoticAfter: msg.exoticPieces ?? applied.exoticPieces,
            };
            const next = [...prev, rec];
            setViewPly(next.length);
            playSoundForMove(moved.san, moved.flags, msg.status === 'ended');

            // Auto-execute queued premove when turn switches to us
            const queued = premoveRef.current;
            if (
              queued &&
              !msg.isSpectator &&
              msg.status === 'playing' &&
              msg.turn &&
              msg.turn === onlineColorRef.current &&
              msg.roomCode
            ) {
              setPremove(null);
              const nextFen = msg.fen ?? applied.fen;
              const nextExotic = msg.exoticPieces ?? applied.exoticPieces ?? {};
              const legal = getVariantLegalMoves(nextFen, nextExotic, queued.from, msg.variant || variantId);
              if (legal.some((m) => m.to === queued.to)) {
                setTimeout(() => {
                  onlineClient
                    .send({
                      type: 'make_move',
                      roomCode: msg.roomCode,
                      from: queued.from,
                      to: queued.to,
                      promotion: 'q',
                    })
                    .catch(() => {});
                }, 40);
              }
            } else if (msg.turn !== onlineColorRef.current) {
              setPremove(null);
            }

            return next;
          });
        }

        if (msg.type === 'game_over' && msg.result) {
          setPremove(null);
          setPlayerStats(awardPlayerXp(25));
          setGameOver({
            result: msg.result,
            reason: msg.reason ?? 'Game Over',
            eloUpdates: msg.eloUpdates ?? null,
          });
          playOutcomeSound(msg.result, onlineColorRef.current);

          if (msg.eloUpdates || msg.earnedSlayerTitle) {
            fetchCurrentUser()
              .then((res) => {
                if (res?.user) {
                  setCurrentUser(res.user);
                  setRecentRatedMatches(res.matches);
                }
              })
              .catch(() => {});
          }

          if (
            msg.earnedSlayerTitle &&
            !msg.isSpectator &&
            msg.earnedSlayerTitle.winnerColor === onlineColorRef.current
          ) {
            soundManager.playPromotionCelebration();
            setConfettiState((p) => ({
              key: p.key + 1,
              text: `${msg.earnedSlayerTitle!.icon} Cool Title Earned: ${msg.earnedSlayerTitle!.title}!`,
            }));
          }

          if (msg.result === '1-0' || msg.result === '0-1' || msg.result === '1/2-1/2') {
            setMoveHistory((currentHist) => {
              persistGameResult(
                'online',
                msg.result as '1-0' | '0-1' | '1/2-1/2',
                msg.reason ?? 'Game Over',
                currentHist,
                msg.players?.w?.name ?? 'White',
                msg.players?.b?.name ?? 'Black'
              );
              return currentHist;
            });
          }
        }
      }
    });

    return unsub;
  }, [playOutcomeSound, playSoundForMove, persistGameResult, clearAnnotations]);

  // Live Engine Evaluation in Analysis Mode
  useEffect(() => {
    if (mode !== 'analysis' || !engineEnabled) {
      setEngineThinking(false);
      return;
    }

    let cancelled = false;
    setEngineThinking(true);
    const timer = setTimeout(() => {
      engineClient
        .analyzePosition(displayedFen, 12, 850, 3, displayedExoticPieces)
        .then((res) => {
          if (!cancelled) {
            setEngineLines(res.lines);
            setEngineName(res.engineName);
            setEngineThinking(false);
          }
        })
        .catch(() => {
          if (!cancelled) setEngineThinking(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mode, engineEnabled, displayedFen, displayedExoticPieces]);

  // Keyboard navigation in Analysis Mode & history browsing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'ArrowLeft') {
        setExploreFen(null);
        setExploreLastMove(null);
        setSelectedSquare(null);
        setViewPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        setExploreFen(null);
        setExploreLastMove(null);
        setSelectedSquare(null);
        setViewPly((p) => Math.min(moveHistory.length, p + 1));
      } else if (e.key === 'Home') {
        setExploreFen(null);
        setExploreLastMove(null);
        setViewPly(0);
      } else if (e.key === 'End') {
        setExploreFen(null);
        setExploreLastMove(null);
        setViewPly(moveHistory.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moveHistory.length]);

  const handleLoadPgnOrFen = (rawInput: string): string | null => {
    const text = rawInput.trim();
    if (!text) return 'Please paste a PGN or FEN first.';

    // Try FEN first if single line with slashes
    if (!text.includes('\n') && text.split('/').length === 8) {
      try {
        const fenChess = new Chess(text);
        setBaseFen(fenChess.fen());
        setMoveHistory([]);
        setViewPly(0);
        setExploreFen(null);
        setExploreLastMove(null);
        setAnalyzedMoves([]);
        setGameSummary(null);
        setSelectedSquare(null);
        return null;
      } catch {
        return 'Invalid FEN string.';
      }
    }

    // Try PGN
    try {
      const pgnChess = new Chess();
      pgnChess.loadPgn(text);
      const hist = pgnChess.history({ verbose: true });
      const replay = new Chess();
      const records: MoveRecord[] = hist.map((m, idx) => {
        const fb = replay.fen();
        replay.move(m);
        return {
          ply: idx + 1,
          moveNumber: Math.floor(idx / 2) + 1,
          color: m.color,
          san: m.san,
          from: m.from,
          to: m.to,
          promotion: m.promotion,
          captured: m.captured,
          flags: m.flags,
          fenBefore: fb,
          fenAfter: replay.fen(),
        };
      });
      setBaseFen(START_FEN);
      setMoveHistory(records);
      setViewPly(records.length);
      setExploreFen(null);
      setExploreLastMove(null);
      setAnalyzedMoves([]);
      setGameSummary(null);
      setSelectedSquare(null);
      return null;
    } catch {
      return 'Could not parse PGN or FEN. Check the format and try again.';
    }
  };

  const handleRunGameReview = () => {
    if (moveHistory.length === 0) return;
    setReviewProgress({ done: 0, total: moveHistory.length });
    engineClient
      .analyzeGame(moveHistory, (done, total) => {
        setReviewProgress({ done, total });
      })
      .then((res) => {
        setAnalyzedMoves(res.analyzedMoves);
        setGameSummary(res.summary);
        setEngineName(res.engineName);
        setShowReviewAnnotations(true);
        setReviewProgress(null);
        if (res.analyzedMoves.length > 0) {
          const firstKey = res.analyzedMoves.find(
            (m) =>
              m.classification === 'blunder' ||
              m.classification === 'mistake' ||
              m.classification === 'inaccuracy' ||
              m.classification === 'brilliant'
          );
          setExploreFen(null);
          setExploreLastMove(null);
          setSelectedSquare(null);
          setViewPly(firstKey ? firstKey.ply : 1);

          // Enrich with server AI Coach (Gemini / OpenAI when key is configured, or GM Neural Coach)
          requestAiGameReviewApi({
            pgn: currentPgn,
            openingName: currentOpening ? `${currentOpening.e} ${currentOpening.n}` : '',
            summary: res.summary,
            analyzedMoves: res.analyzedMoves,
          })
            .then((aiRes) => {
              if (!aiRes) return;
              setGameSummary((prev) =>
                prev
                  ? {
                      ...prev,
                      aiReport: {
                        provider: aiRes.provider,
                        liveLlm: aiRes.liveLlm,
                        headline: aiRes.headline,
                        narrative: aiRes.narrative,
                        takeaways: aiRes.takeaways,
                      },
                    }
                  : prev
              );
              if (aiRes.moveNotes && Object.keys(aiRes.moveNotes).length > 0) {
                setAnalyzedMoves((prev) =>
                  prev.map((m) => {
                    const custom = aiRes.moveNotes[String(m.ply)];
                    if (!custom) return m;
                    return {
                      ...m,
                      explanation: custom.explanation || m.explanation,
                      coachingTip: custom.coachingTip || m.coachingTip,
                    };
                  })
                );
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        setReviewProgress(null);
      });
  };

  const handleUndo = () => {
    if (gameOver || botThinking || moveHistory.length === 0) return;
    const stepsBack = mode === 'bot' ? Math.min(2, moveHistory.length) : 1;
    const next = moveHistory.slice(0, moveHistory.length - stepsBack);
    setMoveHistory(next);
    setViewPly(next.length);
    setSelectedSquare(null);
    setHintArrow(null);
  };

  const handleHint = async () => {
    if (gameOver || botThinking) return;
    const res = await engineClient.analyzePosition(displayedFen, 8, 500, 1, displayedExoticPieces);
    if (res.lines[0]?.bestMoveUci) {
      const uci = res.lines[0].bestMoveUci;
      setHintArrow({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
    }
  };

  const handleResign = () => {
    if (gameOver) return;
    if (mode === 'online' && onlineRoom.roomCode) {
      onlineClient.send({ type: 'resign', roomCode: onlineRoom.roomCode }).catch(() => {});
      return;
    }
    const loser = mode === 'bot' ? playerSideInBot : displayedChess.turn();
    const result: '1-0' | '0-1' = loser === 'w' ? '0-1' : '1-0';
    const reason = `${loser === 'w' ? 'White' : 'Black'} resigned`;
    setGameOver({ result, reason });
    playOutcomeSound(result, mode === 'bot' ? playerSideInBot : null);
    persistGameResult(
      mode === 'bot' ? 'bot' : 'offline',
      result,
      reason,
      moveHistory,
      mode === 'bot' && playerSideInBot === 'b' ? BOT_PROFILES[botDifficulty].name : 'White',
      mode === 'bot' && playerSideInBot === 'w' ? BOT_PROFILES[botDifficulty].name : 'Black'
    );
  };

  const handleAnalyzeCurrentGame = () => {
    setMode('analysis');
    setGameOver(null);
    setExploreFen(null);
    setExploreLastMove(null);
    setViewPly(moveHistory.length);
    if (isMobile) setMobileTab('moves');
    if (moveHistory.length > 0) {
      setTimeout(() => handleRunGameReview(), 100);
    }
  };

  const flipBoard = () => {
    soundManager.playClick();
    const next = orientation === 'w' ? 'b' : 'w';
    setOrientation(next);
    setCameraPreset(next === 'w' ? 'white' : 'black');
    setCameraTrigger((t) => t + 1);
  };

  // Top & Bottom player metadata
  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation;

  const getPlayerLabel = (c: PlayerColor) => {
    if (mode === 'bot') {
      return c === playerSideInBot
        ? 'You'
        : `${activeBotProfile.avatarEmoji} ${activeBotProfile.name} (${activeBotProfile.elo})`;
    }
    if (mode === 'online') {
      const p = onlinePlayers[c];
      if (!p) return c === 'w' ? 'White' : 'Black';
      return p.elo !== null ? `${p.name} (${p.elo})` : p.name;
    }
    return c === 'w' ? 'White Player' : 'Black Player';
  };

  const getPlayerRole = (c: PlayerColor) => {
    if (mode !== 'online') return null;
    return onlinePlayers[c];
  };

  const fairPlayAccepted = currentUser ? currentUser.fairPlayAccepted : guestFairPlayAccepted;

  const ensureOnlineReady = (wantRated: boolean): boolean => {
    if (wantRated && !currentUser) {
      setAuthModalError('Sign in or create an account to play Rated Elo games.');
      setShowAuthModal(true);
      return false;
    }
    if (!fairPlayAccepted) {
      setShowFairPlayModal(true);
      return false;
    }
    return true;
  };

  const topEval = engineLines[0]?.scoreCp ?? 0;
  const topMate = engineLines[0]?.mateIn;

  // Group moves into pairs for table rendering
  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; w?: MoveRecord; b?: MoveRecord }[] = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        w: moveHistory[i],
        b: moveHistory[i + 1],
      });
    }
    return pairs;
  }, [moveHistory]);

  const statusText = useMemo(() => {
    if (gameOver) return `${gameOver.result} • ${gameOver.reason}`;
    if (mode === 'lessons') {
      const lesson = CHESS_LESSONS[activeLessonIndex];
      return lesson ? `Lesson: ${lesson.title}` : 'Chess Lessons';
    }
    if (mode === 'puzzles') {
      const puzzle = CHESS_PUZZLES[activePuzzleIndex];
      return puzzle ? `Puzzle: ${puzzle.title}` : 'Tactical Puzzles';
    }
    if (mode === 'online') {
      if (onlineRoom.status === 'waiting') return `Waiting in room ${onlineRoom.roomCode}...`;
      if (onlineRoom.status === 'searching') return 'Searching for online opponent...';
      if (onlineRoom.status === 'disconnected') return 'Online Lobby — Create or Join a Room';
      if (onlineRoom.isSpectator) return `Spectating ${onlineRoom.roomCode}`;
    }
    if (botThinking) return `${activeBotProfile.name} (${activeBotProfile.elo}) is thinking...`;
    if (displayedChess.isCheckmate()) {
      const winner = displayedChess.turn() === 'w' ? 'Black' : 'White';
      return `Checkmate • ${winner} wins`;
    }
    if (displayedChess.isStalemate()) {
      return 'Stalemate • Draw';
    }
    if (mode === 'analysis' && exploreFen) return 'Analysis • Custom Variation';
    const turnLabel = displayedChess.turn() === 'w' ? 'White to move' : 'Black to move';
    const threeCheckSuffix =
      variantId === 'three_check' && mode !== 'analysis'
        ? ` • Checks W:${checkCounts.w}/3 B:${checkCounts.b}/3`
        : '';
    return (mode === 'analysis' ? `Analysis • ${turnLabel}` : turnLabel) + threeCheckSuffix;
  }, [
    gameOver,
    mode,
    activeLessonIndex,
    activePuzzleIndex,
    onlineRoom,
    botThinking,
    botDifficulty,
    exploreFen,
    displayedChess,
  ]);

  const getPieceDisplayName = (t: Exclude<AnyPieceSymbol, 'k'>) => {
    if (isExoticType(t)) return EXOTIC_PIECES[t].name;
    const map: Record<Exclude<PieceSymbol, 'k'>, string> = {
      q: 'Queen',
      r: 'Rook',
      b: 'Bishop',
      n: 'Knight',
      p: 'Pawn',
    };
    return map[t];
  };

  const renderPlayerStrip = (c: PlayerColor, variant: 'stage' | 'mobile') => {
    const roleInfo = getPlayerRole(c);
    const isTurn = !gameOver && displayedChess.turn() === c;
    const showClock =
      mode === 'online'
        ? clocks[c] > 0
        : timeControl.initialSeconds > 0 && mode !== 'analysis';
    const captured =
      c === 'w' ? materialInfo.capturedByWhite : materialInfo.capturedByBlack;
    const matLead =
      (c === 'w' && materialInfo.diff > 0) || (c === 'b' && materialInfo.diff < 0)
        ? Math.abs(materialInfo.diff)
        : 0;

    return (
      <div
        className={`${variant === 'mobile' ? 'mobile-player-strip' : 'stage-player-bar'} ${
          isTurn ? 'is-turn' : ''
        }`}
      >
        <div className="player-bar-left">
          <div className={`player-avatar is-${c}`}>
            {mode === 'bot' && c !== playerSideInBot ? (
              <Bot size={16} />
            ) : roleInfo?.role === 'owner' ? (
              <Crown size={15} color="#fbbf24" />
            ) : isStaffRole(roleInfo?.role) ? (
              <Shield size={15} color="#7dd3fc" />
            ) : (
              <span>{c === 'w' ? 'W' : 'B'}</span>
            )}
          </div>
          <div className="player-id">
            <div className="player-name-row">
              <span>{getPlayerLabel(c)}</span>
              <RoleBadge
                role={roleInfo?.role}
                title={roleInfo?.title}
                earnedTitle={roleInfo?.activeEarnedTitle}
              />
            </div>
            <div className="captured-row">
              {captured.map((p, idx) => (
                <span key={idx} className="captured-mini">
                  <PieceSvg type={p} color={c === 'w' ? 'b' : 'w'} />
                </span>
              ))}
              {matLead > 0 && <span className="material-adv">+{matLead}</span>}
            </div>
          </div>
        </div>
        {showClock && (
          <div
            className={`clock-box ${isTurn ? 'is-active' : ''} ${
              clocks[c] <= 20 ? 'is-low' : ''
            }`}
          >
            {formatClock(clocks[c])}
          </div>
        )}
      </div>
    );
  };

  const staffPanelLabel = rolePerms.isGod
    ? 'God Panel'
    : rolePerms.isOwner
    ? 'Owner Panel'
    : currentUser?.role === 'co_owner'
    ? 'Co-Owner Panel'
    : rolePerms.superAdminTier > 0
    ? `Super Admin T${rolePerms.superAdminTier}`
    : 'Admin Panel';

  const triggerPower = (power: StaffMatchPowerId, targetSide?: PlayerColor, seconds?: number) => {
    const side =
      targetSide ||
      (mode === 'online' ? onlineRoom.playerColor || 'w' : mode === 'bot' ? playerSideInBot : displayedChess.turn());

    if (mode === 'online' && onlineRoom.roomCode) {
      onlineClient
        .send({
          type: 'staff_extreme_power',
          roomCode: onlineRoom.roomCode,
          power,
          targetColor: side,
          seconds,
        })
        .catch(() => {});
      return;
    }

    if (power === 'add_time') {
      const addSec = seconds ?? 60;
      setClocks((prev) => ({ ...prev, [side]: prev[side] + addSec }));
      return;
    }
    if (power === 'drain_clock' || power === 'smite_clock') {
      const victim = side === 'w' ? 'b' : 'w';
      setClocks((prev) => ({ ...prev, [victim]: power === 'smite_clock' ? 1 : 3 }));
      return;
    }
    triggerLocalBoardPower(power, side);
  };

  const renderStaffPowerCard = (context: 'online' | 'sandbox') => {
    if (!rolePerms.canSpawnStandardPieces) return null;
    const isLiveOnline = context === 'online';
    const disabledInOnline = isLiveOnline && onlineRoom.status !== 'playing';
    const targetSide: PlayerColor = isLiveOnline
      ? onlineRoom.playerColor || 'w'
      : mode === 'bot'
      ? playerSideInBot
      : ownerPieceColor;
    const activeButtons: {
      id: StaffMatchPowerId;
      label: string;
      seconds?: number;
      danger?: boolean;
      show: boolean;
    }[] = [
      { id: 'add_time', label: '+60s Clock', seconds: 60, show: rolePerms.canAddTime && (!isLiveOnline || timeControl.initialSeconds > 0 || onlineRoom.status === 'playing') },
      { id: 'add_time', label: '+5m Clock', seconds: 300, show: rolePerms.canUseExtremePowers },
      { id: 'drain_clock', label: 'Drain Opp (3s)', danger: true, show: rolePerms.canUseExtremePowers },
      { id: 'smite_clock', label: '⚡ Smite Clock (1s)', danger: true, show: rolePerms.canUseGodPowers },
      { id: 'claim_turn', label: 'Steal Turn (Mine)', show: rolePerms.canFlipTurn },
      { id: 'flip_turn', label: 'Force Turn', show: rolePerms.canFlipTurn },
      { id: 'promote_pawns', label: 'Pawns → Queens', show: rolePerms.canPromotePawns },
      { id: 'royal_escort', label: 'Royal Escort', show: rolePerms.canSpawnRoyalEscort },
      { id: 'steal_piece', label: 'Steal Best Piece', show: rolePerms.canUseExtremePowers },
      { id: 'meteor_strike', label: 'Meteor Strike (-3)', danger: true, show: rolePerms.canUseExtremePowers },
      { id: 'dragon_squadron', label: 'Dragon Squadron', show: rolePerms.canUseExtremePowers },
      { id: 'nightrider_cavalry', label: 'Nightriders', show: rolePerms.canUseExtremePowers },
      { id: 'amazon_swarm', label: 'Amazon Swarm', danger: true, show: rolePerms.canUseExtremePowers },
      { id: 'resurrect_army', label: 'Resurrect Army', show: rolePerms.canUseExtremePowers },
      { id: 'clear_enemy', label: 'Nuke Enemy Army', danger: true, show: rolePerms.canUseExtremePowers },
      { id: 'god_ascension', label: '✨ Divine Ascension', show: rolePerms.canUseGodPowers },
      { id: 'god_snap', label: '🫰 Thanos Snap (1/2)', danger: true, show: rolePerms.canUseGodPowers },
      { id: 'god_fortress', label: '🏰 Immortal Fortress', show: rolePerms.canUseGodPowers },
      { id: 'god_swap_armies', label: '🌀 Reality Flip', danger: true, show: rolePerms.canUseGodPowers },
      { id: 'god_judgment', label: '⚡ Divine Judgment', danger: true, show: rolePerms.canUseGodPowers },
    ];

    return (
      <div className="owner-power-card" style={{ marginTop: 4 }}>
        <div
          className="card-title"
          style={{
            color: rolePerms.isGod
              ? '#fde047'
              : rolePerms.isOwner
              ? '#fbbf24'
              : currentUser?.role === 'co_owner'
              ? '#fdba74'
              : '#7dd3fc',
          }}
        >
          <span className="inline-flex-center">
            {rolePerms.isGod ? <Sparkles size={12} /> : rolePerms.isCoOwner ? <Crown size={12} /> : <Flame size={12} />}
            {rolePerms.isGod
              ? 'God Supreme Powers'
              : rolePerms.isOwner
              ? 'Owner Extreme Powers'
              : currentUser?.role === 'co_owner'
              ? 'Co-Owner Extreme Powers'
              : `Super Admin T${rolePerms.superAdminTier} Powers`}
          </span>
          {isLiveOnline && (
            <span className="muted-text">
              {onlineRoom.status === 'playing' ? 'LIVE' : 'WAITING'}
            </span>
          )}
        </div>

        {isLiveOnline && rolePerms.canEndMatch && (
          <div className="btn-row">
            <button
              type="button"
              className="btn-danger full-width"
              disabled={disabledInOnline}
              onClick={() =>
                onlineClient
                  .send({
                    type: 'owner_end_match',
                    roomCode: onlineRoom.roomCode,
                    result:
                      onlineRoom.playerColor === 'w'
                        ? '1-0'
                        : onlineRoom.playerColor === 'b'
                        ? '0-1'
                        : '1/2-1/2',
                  })
                  .catch(() => {})
              }
            >
              <Zap size={13} /> Instant End Match (One-Click)
            </button>
          </div>
        )}

        <div className="power-chip-grid">
          {activeButtons
            .filter((b) => b.show)
            .map((btn) => (
              <button
                key={`${btn.id}-${btn.label}`}
                type="button"
                className={`btn-xs ${btn.danger ? 'btn-danger' : 'btn-secondary'}`}
                disabled={disabledInOnline}
                onClick={() => triggerPower(btn.id, targetSide, btn.seconds)}
              >
                <Zap size={11} /> {btn.label}
              </button>
            ))}
        </div>

        {rolePerms.isGod && (
          <div className="btn-row" style={{ marginTop: 4 }}>
            <button
              type="button"
              className={`btn-xs full-width ${
                currentUser?.godPowerLock?.disableAllStaffPowers ? 'btn-danger' : 'is-god-btn'
              }`}
              onClick={() => {
                const nextAll = !currentUser?.godPowerLock?.disableAllStaffPowers;
                setGodPowerLockApi({
                  disableAllStaffPowers: nextAll,
                  disabledPowerRoles: currentUser?.godPowerLock?.disabledPowerRoles || [],
                })
                  .then((res) => {
                    setCurrentUser(res.user);
                    soundManager.playClick();
                    setConfettiState((p) => ({
                      key: p.key + 1,
                      text: nextAll
                        ? '🔒 Secret Power Seal: ALL Ranks Disabled!'
                        : '🔓 Sovereign Power Seal Lifted!',
                    }));
                  })
                  .catch(() => {});
              }}
            >
              {currentUser?.godPowerLock?.disableAllStaffPowers ? (
                <Unlock size={12} />
              ) : (
                <EyeOff size={12} />
              )}{' '}
              {currentUser?.godPowerLock?.disableAllStaffPowers
                ? "Unseal All Ranks' Powers"
                : "Secret: Disable All Ranks' Powers"}
            </button>
          </div>
        )}

        <div className="btn-row">
          <button
            type="button"
            className={`btn-xs ${ownerEditMode === 'add' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            disabled={disabledInOnline}
            onClick={() => setOwnerEditMode((m) => (m === 'add' ? null : 'add'))}
          >
            <PlusCircle size={12} />{' '}
            {ownerEditMode === 'add' ? 'Adding (Click Board)' : 'Add Piece'}
          </button>
          <button
            type="button"
            className={`btn-xs ${ownerEditMode === 'remove' ? 'btn-danger' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            disabled={disabledInOnline}
            onClick={() => setOwnerEditMode((m) => (m === 'remove' ? null : 'remove'))}
          >
            <MinusCircle size={12} />{' '}
            {ownerEditMode === 'remove' ? 'Removing (Click Board)' : 'Remove Piece'}
          </button>
        </div>

        {ownerEditMode === 'add' && (
          <>
            <div className="owner-piece-picker">
              <select
                className="control-select"
                value={ownerPieceColor}
                onChange={(e) => setOwnerPieceColor(e.target.value as PlayerColor)}
              >
                <option value="w">White</option>
                <option value="b">Black</option>
              </select>
              <select
                className="control-select"
                value={
                  !rolePerms.canSpawnExoticPieces && isExoticType(ownerPieceType)
                    ? 'q'
                    : ownerPieceType
                }
                onChange={(e) => setOwnerPieceType(e.target.value as Exclude<AnyPieceSymbol, 'k'>)}
              >
                {rolePerms.canSpawnExoticPieces && (
                  <optgroup label="Exotic Hybrid Pieces">
                    <option value="m">Amazon (Queen + Knight)</option>
                    <option value="a">Archbishop (Knight + Bishop)</option>
                    <option value="c">Chancellor (Rook + Knight)</option>
                    <option value="g">Royal Guard (King + Rook)</option>
                    <option value="u">Centaur (King + Knight)</option>
                    <option value="d">Dragon (King + Bishop)</option>
                    <option value="h">Nightrider (Super-Knight)</option>
                  </optgroup>
                )}
                <optgroup label="Standard Pieces">
                  <option value="q">Queen</option>
                  <option value="r">Rook</option>
                  <option value="b">Bishop</option>
                  <option value="n">Knight</option>
                  <option value="p">Pawn</option>
                </optgroup>
              </select>
            </div>
            {rolePerms.canSpawnExoticPieces && isExoticType(ownerPieceType) && (
              <div className="exotic-preview-row">
                <span className="exotic-preview-icon">
                  <PieceSvg type={ownerPieceType} color={ownerPieceColor} />
                </span>
                <span className="muted-text">
                  <strong>{EXOTIC_PIECES[ownerPieceType].name}:</strong>{' '}
                  {EXOTIC_PIECES[ownerPieceType].description}
                </span>
              </div>
            )}
            <label className="toggle-pill" style={{ padding: '4px 8px' }}>
              <input
                type="checkbox"
                checked={ownerMultiPlace}
                onChange={(e) => setOwnerMultiPlace(e.target.checked)}
              />
              <span>Keep placing multiple pieces (don't auto-exit)</span>
            </label>
          </>
        )}
      </div>
    );
  };

  return (
    <PieceSkinProvider skin={equippedSkin}>
    <div className={`app-shell ${isMobile ? 'is-mobile' : 'is-desktop'}`}>
      <ConfettiBurst triggerKey={confettiState.key} bannerText={confettiState.text} />
      {sadNotice && <div className="toast-sad-banner">{sadNotice}</div>}
      {/* Mobile Top Bar (Desktop uses the Chess.com Left Navigation Rail) */}
      {isMobile && (
        <header className="topbar">
          <div className="brand">
            <div className="brand-badge">♟</div>
            <span>Chess 3D</span>
          </div>

          <div className="topbar-controls">
            <button
              type="button"
              className="icon-btn"
              title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
              onClick={() => setSoundEnabled((s) => !s)}
            >
              {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>

            <button
              type="button"
              className="icon-btn"
              title="Piece Textures & Coin Shop (110 Skins)"
              onClick={() => setShowShopModal(true)}
            >
              <Coins size={15} color="#fde047" />
            </button>

            <button
              type="button"
              className="icon-btn"
              title="Online Elo Leaderboard"
              onClick={() => setShowLeaderboardModal(true)}
            >
              <Trophy size={15} color="#f59e0b" />
            </button>

            {currentUser ? (
              <div className="user-chip">
                <button
                  type="button"
                  className="user-chip-main"
                  onClick={() => setShowLeaderboardModal(true)}
                  title="View Profile & Elo"
                >
                  <RoleBadge
                    role={currentUser.role}
                    title={currentUser.title}
                    earnedTitle={currentUser.activeEarnedTitle}
                  />
                  <span className="user-chip-name">{currentUser.username}</span>
                  <span className="user-chip-elo">{currentUser.elo}</span>
                </button>
                <button
                  type="button"
                  className="user-chip-logout"
                  title="Sign Out"
                  onClick={() => {
                    setStoredToken(null);
                    onlineClient.identify(null);
                    setCurrentUser(null);
                    setRecentRatedMatches([]);
                    setOnlineRated(false);
                  }}
                >
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={() => {
                  setAuthModalError(null);
                  setShowAuthModal(true);
                }}
              >
                <LogIn size={13} /> Sign In
              </button>
            )}
          </div>
        </header>
      )}

      {/* Main Workspace */}
      <main className="workspace-main">
        {/* Chess.com-style Left Navigation Rail (Desktop) */}
        {!isMobile && (
          <aside className="left-nav-rail" aria-label="Main Navigation">
            <div className="rail-brand">
              <div className="brand-badge">♟</div>
              <div className="rail-brand-text">
                <strong>Chess 3D</strong>
                <span>Studio</span>
              </div>
            </div>

            <div className="rail-section">
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'bot' ? 'is-active' : ''}`}
                onClick={() => switchMode('bot')}
              >
                <Bot size={17} />
                <span>Play Bots</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'offline' ? 'is-active' : ''}`}
                onClick={() => switchMode('offline')}
              >
                <Users size={17} />
                <span>Pass & Play</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'online' ? 'is-active' : ''}`}
                onClick={() => switchMode('online')}
              >
                <Globe size={17} />
                <span>Play Online</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'lessons' ? 'is-active' : ''}`}
                onClick={() => switchMode('lessons')}
              >
                <BookOpen size={17} />
                <span>Lessons</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'puzzles' ? 'is-active' : ''}`}
                onClick={() => switchMode('puzzles')}
              >
                <Puzzle size={17} />
                <span>Puzzles</span>
              </button>
              <button
                type="button"
                className={`rail-nav-btn ${mode === 'analysis' ? 'is-active' : ''}`}
                onClick={() => switchMode('analysis')}
              >
                <Microscope size={17} />
                <span>Analysis</span>
              </button>
            </div>

            <div className="rail-divider" />

            <div className="rail-section">
              <button
                type="button"
                className="rail-nav-btn"
                onClick={() => setShowShopModal(true)}
              >
                <Coins size={17} color="#fde047" />
                <span>
                  Piece Shop ({rolePerms.isOwner || rolePerms.isGod ? '∞' : activeCoins})
                </span>
              </button>
              <button
                type="button"
                className="rail-nav-btn"
                onClick={() => setShowTrophiesModal(true)}
              >
                <Award size={17} color="#38bdf8" />
                <span>Daily & Trophies</span>
              </button>
              <button
                type="button"
                className="rail-nav-btn"
                onClick={() => setShowLeaderboardModal(true)}
              >
                <Trophy size={17} color="#f59e0b" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                className="rail-nav-btn"
                onClick={() => setShowFairPlayModal(true)}
              >
                <Scale size={17} />
                <span>Fair Play</span>
              </button>
              {rolePerms.isStaff && (
                <button
                  type="button"
                  className="rail-nav-btn is-staff"
                  onClick={() => setShowStaffModal(true)}
                >
                  {rolePerms.isGod ? (
                    <Sparkles size={17} color="#fde047" />
                  ) : rolePerms.isOwner ? (
                    <Crown size={17} color="#fbbf24" />
                  ) : rolePerms.superAdminTier > 0 ? (
                    <Flame size={17} color="#fda4af" />
                  ) : (
                    <Shield size={17} color="#c4b5fd" />
                  )}
                  <span>{staffPanelLabel}</span>
                </button>
              )}
            </div>

            <div className="rail-spacer" />

            <div className="rail-footer">
              <button
                type="button"
                className={`rail-toggle-btn ${is2DMode ? 'is-active' : ''}`}
                onClick={() => setIs2DMode((v) => !v)}
              >
                <span>{is2DMode ? '2D Mode: ON' : 'Switch to 2D Mode'}</span>
              </button>

              <select
                className="theme-select"
                value={themeId}
                onChange={(e) => setThemeId(e.target.value)}
                aria-label="Board Theme"
              >
                {Object.values(BOARD_THEMES).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <div className="rail-mini-row">
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  style={{ flex: 1 }}
                  onClick={flipBoard}
                  title="Flip Board"
                >
                  <RefreshCw size={13} /> Flip
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  onClick={() => setSoundEnabled((s) => !s)}
                  title={soundEnabled ? 'Mute sounds' : 'Enable sounds'}
                >
                  {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </button>
              </div>

              {(() => {
                const lvl = getLevelFromXp(playerStats.xp);
                return (
                  <div className="xp-streak-bar" title="Earn XP by solving puzzles, lessons & finishing games!">
                    <div className="xp-streak-head">
                      <strong>
                        Lv.{lvl.level} {lvl.title}
                      </strong>
                      <span>🔥 {playerStats.streakDays}d • {playerStats.xp} XP</span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${lvl.progressPct}%` }} />
                    </div>
                  </div>
                );
              })()}

              {currentUser ? (
                <div className="rail-user-card">
                  <button
                    type="button"
                    className="rail-user-info"
                    onClick={() => setShowLeaderboardModal(true)}
                  >
                    <RoleBadge
                      role={currentUser.role}
                      title={currentUser.title}
                      earnedTitle={currentUser.activeEarnedTitle}
                    />
                    <div className="rail-user-meta">
                      <strong>{currentUser.username}</strong>
                      <span>{currentUser.elo} Elo</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="user-chip-logout"
                    title="Sign Out"
                    onClick={() => {
                      setStoredToken(null);
                      onlineClient.identify(null);
                      setCurrentUser(null);
                      setRecentRatedMatches([]);
                      setOnlineRated(false);
                    }}
                  >
                    <LogOut size={13} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn-primary full-width"
                  onClick={() => {
                    setAuthModalError(null);
                    setShowAuthModal(true);
                  }}
                >
                  <LogIn size={14} /> Sign In / Register
                </button>
              )}
            </div>
          </aside>
        )}

        {/* Board Viewport + Player Bars + Corner 2D Mini-Board + Eval Bar */}
        {(!isMobile || mobileTab === 'board') && (
        <section className="stage-pane">
          {mode === 'analysis' && engineEnabled && (
            <EvalBar scoreCp={topEval} mateIn={topMate} orientation={orientation} />
          )}

          <div className="stage-inner-col">
            {renderPlayerStrip(topColor, isMobile ? 'mobile' : 'stage')}

            <div style={{ position: 'relative', flex: 1, display: 'flex', minWidth: 0, minHeight: 0 }}>
              {!isMobile && !is2DMode && (
                <div className="stage-cam-toolbar">
                  {(['white', 'black', 'angled', 'top'] as CameraPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`cam-btn ${cameraPreset === preset ? 'is-active' : ''}`}
                      onClick={() => {
                        if (preset === 'white') setOrientation('w');
                        if (preset === 'black') setOrientation('b');
                        setCameraPreset(preset);
                        setCameraTrigger((t) => t + 1);
                      }}
                    >
                      {preset === 'angled' ? '3D' : preset[0].toUpperCase() + preset.slice(1)}
                    </button>
                  ))}
                </div>
              )}

              {!is2DMode && (
                <div className="camera-hint-chip">Drag to orbit • Scroll to zoom • Click piece to move</div>
              )}

              {ownerEditMode !== null ? (
                <div className="placement-mode-banner">
                  <Crown size={14} color="#fbbf24" />
                  <span>
                    {ownerEditMode === 'add'
                      ? `Tap square to place ${ownerPieceColor === 'w' ? 'White' : 'Black'} ${getPieceDisplayName(ownerPieceType)}`
                      : 'Tap any non-King piece to remove it'}
                  </span>
                  <button
                    type="button"
                    className="btn-xs btn-primary"
                    onClick={() => setOwnerEditMode(null)}
                  >
                    Done
                  </button>
                </div>
              ) : (
                <div className="stage-status-pill">
                  <span className={`turn-dot is-${displayedChess.turn()}`} />
                  <span>{statusText}</span>
                  {displayedInCheck && !displayedChess.isCheckmate() && (
                    <span className="check-pill-tag">CHECK</span>
                  )}
                  {mode !== 'analysis' && !gameOver && viewPly < moveHistory.length && (
                    <button
                      type="button"
                      className="btn-xs btn-primary"
                      style={{ marginLeft: 4, pointerEvents: 'auto' }}
                      onClick={() => setViewPly(moveHistory.length)}
                    >
                      Jump to Live
                    </button>
                  )}
                </div>
              )}

              {isMobile && (
                <div className="mobile-stage-actions">
                  <button
                    type="button"
                    className={`mobile-fab-btn ${is2DMode ? 'is-active' : ''}`}
                    onClick={() => setIs2DMode((v) => !v)}
                    title="Switch between 3D and 2D Mode"
                  >
                    {is2DMode ? '3D Mode' : '2D Mode'}
                  </button>
                  {!is2DMode && (
                    <button
                      type="button"
                      className="mobile-fab-btn"
                      onClick={() => setMobileShowRadar((v) => !v)}
                      title="Toggle 2D Radar"
                    >
                      Radar {mobileShowRadar ? 'On' : 'Off'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="mobile-fab-btn"
                    onClick={flipBoard}
                    title="Flip Board"
                  >
                    <RefreshCw size={13} /> Flip
                  </button>
                  {currentUser?.role === 'owner' && (
                    <button
                      type="button"
                      className="mobile-fab-btn is-gold"
                      onClick={() => setShowStaffModal(true)}
                    >
                      <Crown size={13} /> Powers
                    </button>
                  )}
                </div>
              )}

            {gameOver && !gameOver.dismissed && (
              <div className="gameover-banner">
                <h3>
                  {gameOver.result === '1-0'
                    ? 'White Wins!'
                    : gameOver.result === '0-1'
                    ? 'Black Wins!'
                    : gameOver.result === '*'
                    ? 'Game Aborted'
                    : 'Draw'}
                </h3>
                <p>
                  {gameOver.reason} ({gameOver.result})
                </p>
                {gameOver.eloUpdates && onlineRoom.playerColor && (
                  <div className="elo-change-pill">
                    {(() => {
                      const mine = gameOver.eloUpdates[onlineRoom.playerColor];
                      const sign = mine.delta >= 0 ? `+${mine.delta}` : `${mine.delta}`;
                      return (
                        <span>
                          Elo: {mine.before} → <strong>{mine.after}</strong> ({sign})
                        </span>
                      );
                    })()}
                  </div>
                )}
                <div className="gameover-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={handleAnalyzeCurrentGame}
                  >
                    <Sparkles size={14} /> Review Game
                  </button>
                  {mode === 'online' ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => {
                        if (onlineRoom.roomCode) {
                          onlineClient
                            .send({ type: 'rematch_request', roomCode: onlineRoom.roomCode })
                            .catch(() => {});
                        }
                      }}
                    >
                      <RefreshCw size={14} />{' '}
                      {rematchOfferedBy ? 'Accept Rematch' : 'Rematch'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => resetLocalGame(mode === 'bot' ? 'bot' : 'offline')}
                    >
                      <RefreshCw size={14} /> Play Again
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-xs btn-secondary"
                    onClick={() =>
                      setGameOver((prev) => (prev ? { ...prev, dismissed: true } : null))
                    }
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            <SafeBoardBoundary onRecover={() => resetLocalGame(mode === 'bot' ? 'bot' : 'offline')}>
              {is2DMode ? (
                <ChessBoard2D
                  fen={displayedFen}
                  exoticPieces={displayedExoticPieces}
                  orientation={orientation}
                  theme={theme}
                  selectedSquare={selectedSquare}
                  legalMoves={legalMovesForSelected}
                  lastMove={lastMove}
                  checkSquare={checkSquare}
                  bestMoveArrow={bestMoveArrow}
                  highlightedSquares={effectiveHighlights}
                  drawnArrows={effectiveArrows}
                  interactive={isBoardInteractive}
                  onSquareClick={handleSquareClick}
                  onToggleHighlight={toggleHighlight}
                  onToggleArrow={toggleArrow}
                  onClearAnnotations={clearAnnotations}
                />
              ) : (
                <ChessBoard3D
                  fen={displayedFen}
                  exoticPieces={displayedExoticPieces}
                  orientation={orientation}
                  cameraPreset={cameraPreset}
                  cameraTrigger={cameraTrigger}
                  theme={theme}
                  pieceSkin={equippedSkin}
                  selectedSquare={selectedSquare}
                  legalMoves={legalMovesForSelected}
                  lastMove={lastMove}
                  checkSquare={checkSquare}
                  bestMoveArrow={bestMoveArrow}
                  highlightedSquares={effectiveHighlights}
                  drawnArrows={effectiveArrows}
                  interactive={isBoardInteractive}
                  onSquareClick={handleSquareClick}
                  onToggleHighlight={toggleHighlight}
                  onToggleArrow={toggleArrow}
                  onClearAnnotations={clearAnnotations}
                />
              )}
            </SafeBoardBoundary>

            {/* Always-clear 2D Mini Chessboard in the Left Corner (shown in 3D view) */}
            {!is2DMode && (!isMobile || mobileShowRadar) && (
              <MiniChessBoard
                fen={displayedFen}
                exoticPieces={displayedExoticPieces}
                orientation={orientation}
                theme={theme}
                selectedSquare={selectedSquare}
                legalMoves={legalMovesForSelected}
                lastMove={lastMove}
                checkSquare={checkSquare}
                bestMoveArrow={bestMoveArrow}
                interactive={isBoardInteractive}
                onSquareClick={handleSquareClick}
              />
            )}
            </div>

            {renderPlayerStrip(bottomColor, isMobile ? 'mobile' : 'stage')}
          </div>
        </section>
        )}

        {/* Right Sidebar (Desktop) / Play & Moves Screens (Mobile) */}
        {(!isMobile || mobileTab === 'play' || mobileTab === 'moves') && (
        <aside className="sidebar-pane">
          <div className="sidebar-scroll">
            {isMobile && mobileTab === 'play' && (
              <div className="panel-card">
                <div className="card-title">
                  <span>Game Mode & Board Theme</span>
                </div>
                <div className="mobile-mode-grid">
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'bot' ? 'is-active' : ''}`}
                    onClick={() => switchMode('bot')}
                  >
                    <Bot size={13} /> Bots
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'offline' ? 'is-active' : ''}`}
                    onClick={() => switchMode('offline')}
                  >
                    <Users size={13} /> Offline
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'online' ? 'is-active' : ''}`}
                    onClick={() => switchMode('online')}
                  >
                    <Globe size={13} /> Online
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'lessons' ? 'is-active' : ''}`}
                    onClick={() => switchMode('lessons')}
                  >
                    <BookOpen size={13} /> Lessons
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'puzzles' ? 'is-active' : ''}`}
                    onClick={() => switchMode('puzzles')}
                  >
                    <Puzzle size={13} /> Puzzles
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${mode === 'analysis' ? 'is-active' : ''}`}
                    onClick={() => switchMode('analysis')}
                  >
                    <Microscope size={13} /> Analysis
                  </button>
                </div>
                <div className="segmented-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <button
                    type="button"
                    className={`seg-btn ${!is2DMode ? 'is-active' : ''}`}
                    onClick={() => setIs2DMode(false)}
                  >
                    3D Board
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${is2DMode ? 'is-active' : ''}`}
                    onClick={() => setIs2DMode(true)}
                  >
                    2D Mode
                  </button>
                </div>
                <select
                  className="control-select"
                  value={themeId}
                  onChange={(e) => setThemeId(e.target.value)}
                >
                  {Object.values(BOARD_THEMES).map((t) => (
                    <option key={t.id} value={t.id}>
                      Theme: {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* BOT MODE CONTROLS */}
            {(!isMobile || mobileTab === 'play') && mode === 'bot' && (
              <div className="panel-card">
                <div className="card-title">
                  <span>
                    {activeBotProfile.avatarEmoji} {activeBotProfile.name}
                  </span>
                  <span className="muted-text">{activeBotProfile.elo} Elo</span>
                </div>

                <button
                  type="button"
                  className="btn-primary full-width"
                  style={{ marginBottom: 8 }}
                  onClick={() => setShowBotArenaModal(true)}
                >
                  <Bot size={14} /> Open Chess.com Bot Arena (16 Bots)
                </button>

                <label className="field-label">Quick Switch Bot Opponent</label>
                <select
                  className="control-select"
                  value={selectedBotId}
                  onChange={(e) => {
                    const picked = CHESSCOM_BOTS.find((b) => b.id === e.target.value);
                    if (picked) handleSelectChessComBot(picked);
                  }}
                >
                  {CHESSCOM_BOTS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.avatarEmoji} {b.name} ({b.elo} Elo){b.useStockfish ? ' [SF19]' : ''}
                    </option>
                  ))}
                </select>

                <label className="field-label">Your Side</label>
                <div className="segmented-3">
                  {(['w', 'random', 'b'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      className={`seg-btn ${botColorPref === side ? 'is-active' : ''}`}
                      onClick={() => setBotColorPref(side)}
                    >
                      {side === 'w' ? 'White' : side === 'b' ? 'Black' : 'Random'}
                    </button>
                  ))}
                </div>

                <label className="field-label">Game Variant</label>
                <select
                  className="control-select"
                  value={variantId}
                  onChange={(e) => {
                    const nextVar = e.target.value as BoardVariantId;
                    setVariantId(nextVar);
                    resetLocalGame('bot', undefined, nextVar);
                  }}
                >
                  {Object.values(BOARD_VARIANTS).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <div className="muted-text" style={{ marginBottom: 8 }}>
                  {getVariantConfig(variantId).description}
                </div>

                <label className="field-label">Time Control</label>
                <select
                  className="control-select"
                  value={timeControlId}
                  onChange={(e) => setTimeControlId(e.target.value)}
                >
                  {TIME_CONTROLS.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.label}
                    </option>
                  ))}
                </select>

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => resetLocalGame('bot')}
                  >
                    <RefreshCw size={13} /> New Bot Game
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={moveHistory.length === 0 || botThinking || Boolean(gameOver)}
                    onClick={handleUndo}
                    title="Take back your last move"
                  >
                    <RotateCcw size={13} /> Undo
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={Boolean(gameOver) || botThinking}
                    onClick={handleHint}
                    title="Show best move hint"
                  >
                    <Lightbulb size={13} /> Hint
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={moveHistory.length === 0 || Boolean(gameOver)}
                    onClick={handleResign}
                    title="Resign game"
                  >
                    <Flag size={13} />
                  </button>
                </div>

                {renderStaffPowerCard('sandbox')}
              </div>
            )}

            {/* OFFLINE PASS & PLAY CONTROLS */}
            {(!isMobile || mobileTab === 'play') && mode === 'offline' && (
              <div className="panel-card">
                <div className="card-title">
                  <span>Offline Pass & Play</span>
                </div>

                <label className="field-label">Game Variant</label>
                <select
                  className="control-select"
                  value={variantId}
                  onChange={(e) => {
                    const nextVar = e.target.value as BoardVariantId;
                    setVariantId(nextVar);
                    resetLocalGame('offline', undefined, nextVar);
                  }}
                >
                  {Object.values(BOARD_VARIANTS).map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <div className="muted-text" style={{ marginBottom: 8 }}>
                  {getVariantConfig(variantId).description}
                </div>

                <label className="field-label">Time Control</label>
                <select
                  className="control-select"
                  value={timeControlId}
                  onChange={(e) => {
                    setTimeControlId(e.target.value);
                    resetLocalGame('offline', e.target.value);
                  }}
                >
                  {TIME_CONTROLS.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.label}
                    </option>
                  ))}
                </select>

                <label className="toggle-pill">
                  <input
                    type="checkbox"
                    checked={autoFlipOffline}
                    onChange={(e) => setAutoFlipOffline(e.target.checked)}
                  />
                  <span>Auto-flip 3D & 2D board each turn</span>
                </label>

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => resetLocalGame('offline')}
                  >
                    <RefreshCw size={13} /> Restart Match
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={moveHistory.length === 0 || Boolean(gameOver)}
                    onClick={handleUndo}
                  >
                    <RotateCcw size={13} /> Undo
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={Boolean(gameOver)}
                    onClick={handleHint}
                  >
                    <Lightbulb size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={moveHistory.length === 0 || Boolean(gameOver)}
                    onClick={handleResign}
                  >
                    <Flag size={13} />
                  </button>
                </div>

                {renderStaffPowerCard('sandbox')}
              </div>
            )}

            {/* ONLINE MULTIPLAYER CONTROLS */}
            {(!isMobile || mobileTab === 'play') && mode === 'online' && (
              <div className="panel-card">
                <div className="card-title">
                  <span>Online Multiplayer</span>
                  <div className="inline-flex-center" style={{ gap: 6 }}>
                    {rolePerms.isStaff && (
                      <button
                        type="button"
                        className="btn-xs btn-secondary"
                        style={{
                          borderColor: rolePerms.isOwner
                            ? 'rgba(251, 191, 36, 0.55)'
                            : 'rgba(167, 139, 250, 0.55)',
                          color: rolePerms.isOwner ? '#fbbf24' : '#c4b5fd',
                        }}
                        onClick={() => setShowStaffModal(true)}
                      >
                        {rolePerms.isOwner ? (
                          <Crown size={11} />
                        ) : rolePerms.superAdminTier > 0 ? (
                          <Flame size={11} />
                        ) : (
                          <Shield size={11} />
                        )}
                        <span>{staffPanelLabel}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      onClick={() => setShowFairPlayModal(true)}
                      title="Online Chess Rules & Fair Play"
                    >
                      <Scale size={11} /> Rules
                    </button>
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      onClick={() => setShowLeaderboardModal(true)}
                      title="Elo Leaderboard"
                    >
                      <Trophy size={11} /> Elo
                    </button>
                  </div>
                </div>

                {onlineRoom.error && <div className="error-text">{onlineRoom.error}</div>}

                {!fairPlayAccepted && (
                  <div className="draw-offer-alert">
                    <span>
                      <strong>Fair Play Rules:</strong> Accept the online chess & anti-cheat
                      rules before playing online.
                    </span>
                    <button
                      type="button"
                      className="btn-primary btn-xs"
                      onClick={() => setShowFairPlayModal(true)}
                    >
                      <ShieldAlert size={12} /> Review & Accept Rules
                    </button>
                  </div>
                )}

                {(onlineRoom.status === 'disconnected' || onlineRoom.status === 'searching') && (
                  <>
                    <div className="account-status-banner">
                      {currentUser ? (
                        <div className="inline-flex-center" style={{ justifyContent: 'space-between', width: '100%' }}>
                          <span className="inline-flex-center" style={{ gap: 6 }}>
                            <RoleBadge role={currentUser.role} title={currentUser.title} />
                            <strong>{currentUser.username}</strong>
                            <span className="muted-text">({currentUser.elo} Elo)</span>
                          </span>
                          <span className="result-pill">Rated Ready</span>
                        </div>
                      ) : (
                        <div className="inline-flex-center" style={{ justifyContent: 'space-between', width: '100%' }}>
                          <span className="muted-text">Playing as Guest (Casual only)</span>
                          <button
                            type="button"
                            className="btn-xs btn-primary"
                            onClick={() => {
                              setAuthModalError(null);
                              setShowAuthModal(true);
                            }}
                          >
                            Sign In / Google / MS
                          </button>
                        </div>
                      )}
                    </div>

                    {!currentUser && (
                      <>
                        <label className="field-label">Guest Display Name</label>
                        <input
                          type="text"
                          className="text-input"
                          maxLength={20}
                          value={playerName}
                          onChange={(e) => setPlayerName(e.target.value)}
                          placeholder="Enter name"
                        />
                      </>
                    )}

                    <label className="field-label">Match Mode</label>
                    <div className="segmented-3" style={{ gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        className={`seg-btn ${onlineRated ? 'is-active' : ''}`}
                        onClick={() => {
                          if (!currentUser) {
                            setAuthModalError('Sign in to play Rated Elo games.');
                            setShowAuthModal(true);
                            return;
                          }
                          setOnlineRated(true);
                        }}
                      >
                        Rated (Elo)
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${!onlineRated ? 'is-active' : ''}`}
                        onClick={() => setOnlineRated(false)}
                      >
                        Casual (Unrated)
                      </button>
                    </div>

                    <label className="field-label">Game Variant</label>
                    <select
                      className="control-select"
                      value={variantId}
                      onChange={(e) => setVariantId(e.target.value as BoardVariantId)}
                    >
                      {Object.values(BOARD_VARIANTS).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                    <div className="muted-text" style={{ marginBottom: 8 }}>
                      {getVariantConfig(variantId).description}
                    </div>

                    <label className="field-label">Time Control</label>
                    <select
                      className="control-select"
                      value={timeControlId}
                      onChange={(e) => setTimeControlId(e.target.value)}
                    >
                      {TIME_CONTROLS.map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {tc.label}
                        </option>
                      ))}
                    </select>

                    <label className="field-label">Preferred Color (Private Room)</label>
                    <div className="segmented-3">
                      {(['w', 'random', 'b'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`seg-btn ${onlineColorPref === c ? 'is-active' : ''}`}
                          onClick={() => setOnlineColorPref(c)}
                        >
                          {c === 'w' ? 'White' : c === 'b' ? 'Black' : 'Random'}
                        </button>
                      ))}
                    </div>

                    <div className="btn-row">
                      {onlineRoom.status === 'searching' ? (
                        <button
                          type="button"
                          className="btn-danger full-width"
                          onClick={() =>
                            onlineClient.send({ type: 'cancel_quick_match' }).catch(() => {})
                          }
                        >
                          Cancel Quick Match Search...
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ flex: 1 }}
                            onClick={() => {
                              if (!ensureOnlineReady(onlineRated)) return;
                                onlineClient
                                  .send({
                                    type: 'quick_match',
                                    playerName,
                                    rated: onlineRated,
                                    fairPlayAccepted,
                                    timeControl,
                                    variant: variantId,
                                  })
                                  .catch((err) =>
                                    setOnlineRoom((p) => ({ ...p, error: String(err.message || err) }))
                                  );
                            }}
                          >
                            <Globe size={14} /> Quick Match
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ flex: 1 }}
                            onClick={() => {
                              if (!ensureOnlineReady(onlineRated)) return;
                              onlineClient
                                .send({
                                  type: 'create_room',
                                  playerName,
                                  rated: onlineRated,
                                  fairPlayAccepted,
                                  colorPref: onlineColorPref,
                                  timeControl,
                                  variant: variantId,
                                })
                                .catch((err) =>
                                  setOnlineRoom((p) => ({ ...p, error: String(err.message || err) }))
                                );
                            }}
                          >
                            Create Room
                          </button>
                        </>
                      )}
                    </div>

                    <label className="field-label">Join or Watch by Room Code</label>
                    <div className="chat-input-row">
                      <input
                        type="text"
                        className="text-input"
                        placeholder="e.g. K7M9PQ"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={!joinCodeInput.trim()}
                        onClick={() => {
                          if (!fairPlayAccepted) {
                            setShowFairPlayModal(true);
                            return;
                          }
                          onlineClient
                            .send({
                              type: 'join_room',
                              roomCode: joinCodeInput.trim(),
                              playerName,
                              fairPlayAccepted,
                            })
                            .catch((err) =>
                              setOnlineRoom((p) => ({ ...p, error: String(err.message || err) }))
                            );
                        }}
                      >
                        Join
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={!joinCodeInput.trim()}
                        title="Spectate live game"
                        onClick={() => {
                          onlineClient
                            .send({
                              type: 'watch_room',
                              roomCode: joinCodeInput.trim(),
                              playerName,
                            })
                            .catch((err) =>
                              setOnlineRoom((p) => ({ ...p, error: String(err.message || err) }))
                            );
                        }}
                      >
                        <Eye size={13} /> Watch
                      </button>
                    </div>

                    <div className="card-title" style={{ marginTop: 10 }}>
                      <span>Public Live Tables ({publicRooms.length})</span>
                      <button
                        type="button"
                        className="btn-xs btn-secondary"
                        onClick={() => fetchPublicRoomsApi().then(setPublicRooms).catch(() => {})}
                      >
                        <RefreshCw size={11} />
                      </button>
                    </div>
                    <div className="public-rooms-list">
                      {publicRooms.length === 0 ? (
                        <div className="muted-text">No open tables yet — create a room above!</div>
                      ) : (
                        publicRooms.map((pr) => (
                          <div key={pr.code} className="public-room-row">
                            <div style={{ minWidth: 0 }}>
                              <strong>
                                {pr.players.w?.name || 'Open'} vs {pr.players.b?.name || 'Open'}
                              </strong>
                              <div className="muted-text">
                                {pr.variantName} • {pr.timeLabel} • {pr.code}
                              </div>
                            </div>
                            <div className="inline-flex-center" style={{ gap: 4 }}>
                              {(!pr.players.w || !pr.players.b) && pr.status === 'waiting' && (
                                <button
                                  type="button"
                                  className="btn-xs btn-primary"
                                  onClick={() => {
                                    if (!ensureOnlineReady(pr.rated)) return;
                                    onlineClient
                                      .send({
                                        type: 'join_room',
                                        roomCode: pr.code,
                                        playerName,
                                        fairPlayAccepted,
                                      })
                                      .catch(() => {});
                                  }}
                                >
                                  Join
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-xs btn-secondary"
                                onClick={() => {
                                  onlineClient
                                    .send({ type: 'watch_room', roomCode: pr.code, playerName })
                                    .catch(() => {});
                                }}
                              >
                                <Eye size={11} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}

                {onlineRoom.roomCode && onlineRoom.status !== 'disconnected' && (
                  <>
                    <div className="room-code-box">
                      <div>
                        <div className="muted-text" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span>Room • {onlineRoom.rated ? 'Rated (Elo)' : 'Casual'}</span>
                          {onlineRoom.isSpectator && (
                            <span className="spec-pill">
                              <Eye size={10} /> Spectating
                            </span>
                          )}
                          {(onlineRoom.spectatorCount ?? 0) > 0 && (
                            <span className="spec-pill">
                              {onlineRoom.spectatorCount} watching
                            </span>
                          )}
                        </div>
                        <div className="room-code-value">{onlineRoom.roomCode}</div>
                      </div>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={async () => {
                          const shareUrl = `${window.location.origin}/?room=${onlineRoom.roomCode}`;
                          try {
                            await navigator.clipboard.writeText(shareUrl);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1800);
                          } catch {
                            // ignore
                          }
                        }}
                      >
                        <Copy size={13} /> {copiedCode ? 'Copied Link!' : 'Copy Invite'}
                      </button>
                    </div>

                    {onlineRoom.drawOfferedBy &&
                      onlineRoom.drawOfferedBy !== onlineRoom.playerColor && (
                        <div className="draw-offer-alert">
                          <span>Opponent offered a draw.</span>
                          <div className="btn-row">
                            <button
                              type="button"
                              className="btn-primary btn-xs"
                              onClick={() =>
                                onlineClient
                                  .send({
                                    type: 'respond_draw',
                                    roomCode: onlineRoom.roomCode,
                                    accept: true,
                                  })
                                  .catch(() => {})
                              }
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-xs"
                              onClick={() =>
                                onlineClient
                                  .send({
                                    type: 'respond_draw',
                                    roomCode: onlineRoom.roomCode,
                                    accept: false,
                                  })
                                  .catch(() => {})
                              }
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      )}

                    <div className="btn-row">
                      {onlineRoom.status === 'playing' && (
                        <>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ flex: 1 }}
                            disabled={onlineRoom.drawOfferedBy === onlineRoom.playerColor}
                            onClick={() =>
                              onlineClient
                                .send({ type: 'offer_draw', roomCode: onlineRoom.roomCode })
                                .catch(() => {})
                            }
                          >
                            <Handshake size={13} />{' '}
                            {onlineRoom.drawOfferedBy === onlineRoom.playerColor
                              ? 'Draw Offered'
                              : 'Offer Draw'}
                          </button>
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={handleResign}
                          >
                            <Flag size={13} /> Resign
                          </button>
                        </>
                      )}
                      {onlineRoom.status !== 'waiting' && (
                        <button
                          type="button"
                          className="btn-secondary"
                          title="Report opponent for fair play violation"
                          onClick={() => setShowReportModal(true)}
                        >
                          <ShieldAlert size={13} /> Report
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          onlineClient
                            .send({ type: 'leave_room', roomCode: onlineRoom.roomCode })
                            .catch(() => {});
                          setOnlineRoom({
                            status: 'disconnected',
                            roomCode: null,
                            rated: false,
                            playerColor: null,
                            opponentConnected: false,
                            opponentName: 'Opponent',
                            drawOfferedBy: null,
                            eloUpdates: null,
                            error: null,
                          });
                        }}
                      >
                        Leave
                      </button>
                    </div>

                    {/* Room Chat */}
                    <div className="chat-box">
                      <div className="chat-messages">
                        {chatMessages.length === 0 ? (
                          <span className="muted-text">No messages yet. Say hello!</span>
                        ) : (
                          chatMessages.map((c, idx) => (
                            <div key={idx} className="chat-msg-line">
                              {(c.senderTitle || c.senderRole) && (
                                <RoleBadge role={c.senderRole} title={c.senderTitle} />
                              )}{' '}
                              <strong>{c.senderName}:</strong> {c.text}
                            </div>
                          ))
                        )}
                      </div>
                      <div className="quick-react-row">
                        {['GG!', 'Well played!', 'Nice move!', 'Whoa!'].map((rx) => (
                          <button
                            key={rx}
                            type="button"
                            className="quick-react-btn"
                            onClick={() => {
                              if (!onlineRoom.roomCode) return;
                              onlineClient
                                .send({
                                  type: 'chat_message',
                                  roomCode: onlineRoom.roomCode,
                                  text: rx,
                                })
                                .catch(() => {});
                            }}
                          >
                            {rx}
                          </button>
                        ))}
                      </div>
                      <form
                        className="chat-input-row"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!chatInput.trim() || !onlineRoom.roomCode) return;
                          onlineClient
                            .send({
                              type: 'chat_message',
                              roomCode: onlineRoom.roomCode,
                              text: chatInput.trim(),
                            })
                            .catch(() => {});
                          setChatInput('');
                        }}
                      >
                        <input
                          type="text"
                          className="text-input"
                          placeholder="Chat with opponent..."
                          value={chatInput}
                          onChange={(e) => setChatInput(e.target.value)}
                        />
                        <button type="submit" className="btn-secondary">
                          <Send size={13} />
                        </button>
                      </form>
                    </div>

                    {/* Owner & Super Admin Live Match Powers */}
                    {renderStaffPowerCard('online')}

                    {/* Staff Room Controls */}
                    {rolePerms.canModeratePlayers && (
                      <div className="staff-room-card">
                        <div className="card-title">
                          <span className="inline-flex-center">
                            <Shield size={12} /> Staff Room Controls
                          </span>
                        </div>
                        <div className="btn-row">
                          <button
                            type="button"
                            className="btn-xs btn-danger"
                            style={{ flex: 1 }}
                            disabled={!onlinePlayers.w}
                            onClick={() =>
                              onlineClient
                                .send({
                                  type: 'staff_kick_player',
                                  roomCode: onlineRoom.roomCode,
                                  seat: 'w',
                                })
                                .catch(() => {})
                            }
                          >
                            <UserMinus size={11} /> Kick White
                          </button>
                          <button
                            type="button"
                            className="btn-xs btn-danger"
                            style={{ flex: 1 }}
                            disabled={!onlinePlayers.b}
                            onClick={() =>
                              onlineClient
                                .send({
                                  type: 'staff_kick_player',
                                  roomCode: onlineRoom.roomCode,
                                  seat: 'b',
                                })
                                .catch(() => {})
                            }
                          >
                            <UserMinus size={11} /> Kick Black
                          </button>
                        </div>
                        {(!onlinePlayers.w || !onlinePlayers.b) && (
                          <div className="chat-input-row">
                            <input
                              type="text"
                              className="text-input"
                              placeholder="Add player (username/email)..."
                              value={staffAddInput}
                              onChange={(e) => setStaffAddInput(e.target.value)}
                            />
                            <button
                              type="button"
                              className="btn-xs btn-primary"
                              disabled={!staffAddInput.trim()}
                              onClick={() => {
                                onlineClient
                                  .send({
                                    type: 'staff_add_player',
                                    roomCode: onlineRoom.roomCode,
                                    identifier: staffAddInput.trim(),
                                  })
                                  .catch(() => {});
                                setStaffAddInput('');
                              }}
                            >
                              <UserPlus size={12} /> Add
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* INTERACTIVE LESSONS & PUZZLES PANEL */}
            {(!isMobile || mobileTab === 'play') && (mode === 'lessons' || mode === 'puzzles') && (
              <div className="panel-card">
                {(() => {
                  const isLessons = mode === 'lessons';
                  const list = isLessons ? CHESS_LESSONS : CHESS_PUZZLES;
                  const idx = isLessons ? activeLessonIndex : activePuzzleIndex;
                  const current = list[idx] ?? list[0];
                  const solvedCount = list.filter((item) => solvedChallengeIds[item.id]).length;
                  const selectItem = (nextIdx: number) => {
                    soundManager.playClick();
                    if (isLessons) setActiveLessonIndex(nextIdx);
                    else setActivePuzzleIndex(nextIdx);
                    loadChallenge(list[nextIdx]);
                  };

                  return (
                    <>
                      <div className="card-title">
                        <span>
                          {isLessons ? 'Interactive Lessons' : 'Tactical Puzzles'}
                        </span>
                        <span className="pill-badge">
                          {isLessons
                            ? `${solvedCount}/${list.length} Solved`
                            : `Rush Best: ${playerStats.puzzleRushBest}`}
                        </span>
                      </div>

                      {!isLessons && (
                        <>
                          <div className="segmented-3" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 8 }}>
                            <button
                              type="button"
                              className={`seg-btn ${!rushMode ? 'is-active' : ''}`}
                              onClick={() => {
                                setRushMode(false);
                                setRushActive(false);
                              }}
                            >
                              Practice Mode
                            </button>
                            <button
                              type="button"
                              className={`seg-btn ${rushMode ? 'is-active' : ''}`}
                              onClick={() => {
                                setRushMode(true);
                                setRushActive(true);
                                setRushScore(0);
                                setRushStrikes(0);
                                setRushSeconds(180);
                                setActivePuzzleIndex(0);
                                loadChallenge(list[0]);
                              }}
                            >
                              ⚡ Puzzle Rush (3m)
                            </button>
                          </div>
                          {rushMode && (
                            <div className="rush-hud" style={{ marginBottom: 8 }}>
                              <span>Score: {rushScore}</span>
                              <span>⏱ {formatClock(rushSeconds)}</span>
                              <span>{'♥'.repeat(Math.max(0, 3 - rushStrikes))}{'♡'.repeat(Math.min(3, rushStrikes))}</span>
                            </div>
                          )}
                        </>
                      )}

                      <div className="challenge-active-box">
                        <div className="challenge-active-head">
                          <strong>{current.title}</strong>
                          <span className="pill-badge">{current.difficulty}</span>
                        </div>
                        <p className="muted-text" style={{ marginTop: 4 }}>
                          {current.goal}
                        </p>
                        <div className="coach-tip-box">
                          <strong>Coach Tip:</strong> {current.coachTip}
                        </div>

                        {challengeShowHint && (
                          <div className="challenge-hint-box">
                            <Lightbulb size={13} /> <span>{current.hint}</span>
                          </div>
                        )}

                        {challengeStatus.message && (
                          <div className={`challenge-feedback is-${challengeStatus.state}`}>
                            {challengeStatus.message}
                          </div>
                        )}

                        <div className="btn-row" style={{ marginTop: 8 }}>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              soundManager.playClick();
                              setChallengeShowHint(true);
                              setHintArrow({
                                from: current.solutionFrom,
                                to: current.solutionTo,
                              });
                            }}
                          >
                            <Lightbulb size={13} /> Hint
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => {
                              soundManager.playClick();
                              loadChallenge(current);
                            }}
                          >
                            <RotateCcw size={13} /> Retry
                          </button>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ flex: 1 }}
                            onClick={() => selectItem((idx + 1) % list.length)}
                          >
                            Next <ChevronRight size={13} />
                          </button>
                        </div>
                      </div>

                      <label className="field-label" style={{ marginTop: 10 }}>
                        {isLessons ? 'Curriculum' : 'Puzzle Set'}
                      </label>
                      <div className="lesson-list">
                        {list.map((item, i) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`lesson-card-item ${i === idx ? 'is-active' : ''} ${
                              solvedChallengeIds[item.id] ? 'is-solved' : ''
                            }`}
                            onClick={() => selectItem(i)}
                          >
                            <div>
                              <strong>{item.title}</strong>
                              <span>{item.difficulty}</span>
                            </div>
                            <span className="lesson-status-tag">
                              {solvedChallengeIds[item.id] ? '✓ Solved' : 'Play'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            {/* MOBILE PHONE DEDICATED ANALYSIS STAGE (Board + Eval + Transport together) */}
            {isMobile && mobileTab === 'moves' && mode === 'analysis' && (
              <div className="mobile-analysis-stage">
                <div className="mobile-analysis-board-wrap">
                  <ChessBoard2D
                    fen={displayedFen}
                    exoticPieces={displayedExoticPieces}
                    orientation={orientation}
                    theme={theme}
                    selectedSquare={selectedSquare}
                    legalMoves={legalMovesForSelected}
                    lastMove={lastMove}
                    checkSquare={checkSquare}
                    bestMoveArrow={bestMoveArrow}
                    highlightedSquares={effectiveHighlights}
                    drawnArrows={effectiveArrows}
                    interactive={isBoardInteractive}
                    onSquareClick={handleSquareClick}
                    onToggleHighlight={toggleHighlight}
                    onToggleArrow={toggleArrow}
                    onClearAnnotations={clearAnnotations}
                  />
                </div>
                <div className="mobile-analysis-controls">
                  <div className="mobile-analysis-eval-row">
                    <span className={`eval-pill ${topEval >= 0 ? 'is-pos' : 'is-neg'}`}>
                      {topMate !== undefined
                        ? topMate === 0
                          ? '#'
                          : `M${Math.abs(topMate)}`
                        : `${topEval >= 0 ? '+' : ''}${(topEval / 100).toFixed(1)}`}
                    </span>
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      onClick={() => setMobileTab('board')}
                    >
                      Full 3D Board
                    </button>
                  </div>
                  <div className="muted-text">
                    Move {viewPly}/{moveHistory.length} • {engineName}
                  </div>
                  <div className="mobile-transport-grid">
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      disabled={viewPly === 0}
                      onClick={() => {
                        setExploreFen(null);
                        setViewPly(0);
                      }}
                    >
                      <ChevronFirst size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      disabled={viewPly === 0}
                      onClick={() => {
                        setExploreFen(null);
                        setViewPly((p) => Math.max(0, p - 1));
                      }}
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      disabled={viewPly >= moveHistory.length}
                      onClick={() => {
                        setExploreFen(null);
                        setViewPly((p) => Math.min(moveHistory.length, p + 1));
                      }}
                    >
                      <ChevronRight size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      disabled={viewPly >= moveHistory.length}
                      onClick={() => {
                        setExploreFen(null);
                        setViewPly(moveHistory.length);
                      }}
                    >
                      <ChevronLast size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ANALYSIS STUDIO PANEL */}
            {(!isMobile || mobileTab === 'moves') && mode === 'analysis' && (
              <AnalysisPanel
                fen={displayedFen}
                pgn={currentPgn}
                engineEnabled={engineEnabled}
                onToggleEngine={() => setEngineEnabled((v) => !v)}
                showBestArrow={showBestArrow}
                onToggleBestArrow={() => setShowBestArrow((v) => !v)}
                engineLines={engineLines}
                engineThinking={engineThinking}
                engineName={engineName}
                showReviewAnnotations={showReviewAnnotations}
                onToggleReviewAnnotations={() => setShowReviewAnnotations((v) => !v)}
                analyzedMoves={analyzedMoves}
                gameSummary={gameSummary}
                reviewProgress={reviewProgress}
                currentPly={viewPly}
                totalPlies={moveHistory.length}
                isExploringLine={exploreFen !== null}
                savedGames={savedGames}
                currentOpening={currentOpening}
                onRunGameReview={handleRunGameReview}
                onSelectPly={(ply) => {
                  setExploreFen(null);
                  setExploreLastMove(null);
                  setSelectedSquare(null);
                  setViewPly(ply);
                }}
                onExitExplore={() => {
                  setExploreFen(null);
                  setExploreLastMove(null);
                  setSelectedSquare(null);
                }}
                onLoadPgnOrFen={handleLoadPgnOrFen}
                onLoadSavedGame={(g) => handleLoadPgnOrFen(g.pgn)}
                onDeleteSavedGame={(id) => setSavedGames(deleteSavedGame(id))}
              />
            )}

            {/* Move History & Navigation */}
            {(!isMobile || mobileTab === 'moves') && (
            <div className="moves-card">
              <div className="card-title">
                <span>Move History ({moveHistory.length} plies)</span>
                {mode !== 'analysis' && moveHistory.length > 0 && (
                  <button
                    type="button"
                    className="btn-xs btn-secondary"
                    onClick={handleAnalyzeCurrentGame}
                  >
                    <Sparkles size={11} /> Review
                  </button>
                )}
              </div>

              <div className="nav-controls">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={viewPly === 0 && !exploreFen}
                  onClick={() => {
                    setExploreFen(null);
                    setExploreLastMove(null);
                    setViewPly(0);
                  }}
                  title="Start of game"
                >
                  <ChevronFirst size={15} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={viewPly === 0 && !exploreFen}
                  onClick={() => {
                    setExploreFen(null);
                    setExploreLastMove(null);
                    setViewPly((p) => Math.max(0, p - 1));
                  }}
                  title="Previous move"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={viewPly >= moveHistory.length && !exploreFen}
                  onClick={() => {
                    setExploreFen(null);
                    setExploreLastMove(null);
                    setViewPly((p) => Math.min(moveHistory.length, p + 1));
                  }}
                  title="Next move"
                >
                  <ChevronRight size={15} />
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={viewPly >= moveHistory.length && !exploreFen}
                  onClick={() => {
                    setExploreFen(null);
                    setExploreLastMove(null);
                    setViewPly(moveHistory.length);
                  }}
                  title="Latest move"
                >
                  <ChevronLast size={15} />
                </button>
              </div>

              <div className="move-table">
                {movePairs.length === 0 ? (
                  <div className="muted-text small-pad">No moves played yet.</div>
                ) : (
                  movePairs.map((pair) => {
                    const wCls = pair.w ? analyzedMoves[pair.w.ply - 1]?.classification : undefined;
                    const bCls = pair.b ? analyzedMoves[pair.b.ply - 1]?.classification : undefined;
                    return (
                      <div key={pair.moveNumber} className="move-row">
                        <span className="move-num">{pair.moveNumber}.</span>
                        {pair.w && (
                          <button
                            type="button"
                            className={`move-cell ${
                              !exploreFen && viewPly === pair.w.ply ? 'is-current' : ''
                            }`}
                            onClick={() => {
                              setExploreFen(null);
                              setExploreLastMove(null);
                              setViewPly(pair.w!.ply);
                            }}
                          >
                            <span>{pair.w.san}</span>
                            {wCls && CLS_SYMBOL[wCls].sym && (
                              <span className="cls-tag" style={{ color: CLS_SYMBOL[wCls].color }}>
                                {CLS_SYMBOL[wCls].sym}
                              </span>
                            )}
                          </button>
                        )}
                        {pair.b && (
                          <button
                            type="button"
                            className={`move-cell ${
                              !exploreFen && viewPly === pair.b.ply ? 'is-current' : ''
                            }`}
                            onClick={() => {
                              setExploreFen(null);
                              setExploreLastMove(null);
                              setViewPly(pair.b!.ply);
                            }}
                          >
                            <span>{pair.b.san}</span>
                            {bCls && CLS_SYMBOL[bCls].sym && (
                              <span className="cls-tag" style={{ color: CLS_SYMBOL[bCls].color }}>
                                {CLS_SYMBOL[bCls].sym}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            )}
          </div>
        </aside>
        )}
      </main>

      {isMobile && (
        <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
          <button
            type="button"
            className={`mobile-nav-btn ${mobileTab === 'board' ? 'is-active' : ''}`}
            onClick={() => setMobileTab('board')}
          >
            <Globe size={16} />
            <span>Board</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${mobileTab === 'play' ? 'is-active' : ''}`}
            onClick={() => setMobileTab('play')}
          >
            <Users size={16} />
            <span>Play & Setup</span>
          </button>
          <button
            type="button"
            className={`mobile-nav-btn ${mobileTab === 'moves' ? 'is-active' : ''}`}
            onClick={() => setMobileTab('moves')}
          >
            <Microscope size={16} />
            <span>Moves ({moveHistory.length})</span>
          </button>
          {rolePerms.isStaff && (
            <button
              type="button"
              className="mobile-nav-btn is-gold"
              onClick={() => setShowStaffModal(true)}
            >
              {rolePerms.isGod ? (
                <Sparkles size={16} />
              ) : rolePerms.isOwner ? (
                <Crown size={16} />
              ) : (
                <Flame size={16} />
              )}
              <span>
                {rolePerms.isGod
                  ? 'God'
                  : rolePerms.isOwner
                  ? 'Owner'
                  : currentUser?.role === 'co_owner'
                  ? 'Co-Owner'
                  : rolePerms.superAdminTier > 0
                  ? `SA T${rolePerms.superAdminTier}`
                  : 'Admin'}
              </span>
            </button>
          )}
        </nav>
      )}

      {pendingPromotion && (
        <PromotionModal
          color={pendingPromotion.color}
          onSelect={(piece) => {
            const { from, to } = pendingPromotion;
            setPendingPromotion(null);
            executeMove(from, to, piece);
          }}
          onCancel={() => {
            setPendingPromotion(null);
            setSelectedSquare(null);
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          providers={authProviders}
          initialError={authModalError}
          onSuccess={(user) => {
            setCurrentUser(user);
            setPlayerName(user.username);
            setOnlineRated(true);
            setShowAuthModal(false);
            setAuthModalError(null);
            onlineClient.identify(localStorage.getItem('grandmaster_3d_chess_auth_token_v1'));
          }}
          onClose={() => {
            setShowAuthModal(false);
            setAuthModalError(null);
          }}
        />
      )}

      {showFairPlayModal && (
        <FairPlayModal
          alreadyAccepted={fairPlayAccepted}
          onAccept={async () => {
            if (currentUser) {
              const updated = await acceptFairPlayPolicy();
              setCurrentUser(updated);
            } else {
              setGuestFairPlayAccepted(true);
              try {
                localStorage.setItem('grandmaster_3d_guest_fairplay', '1');
              } catch {
                // ignore
              }
            }
          }}
          onClose={() => setShowFairPlayModal(false)}
        />
      )}

      {showLeaderboardModal && (
        <LeaderboardModal
          currentUser={currentUser}
          recentMatches={recentRatedMatches}
          onClose={() => setShowLeaderboardModal(false)}
        />
      )}

      {showReportModal && (
        <ReportModal
          reporterName={currentUser?.username || playerName}
          reportedId={
            onlineRoom.playerColor
              ? onlinePlayers[onlineRoom.playerColor === 'w' ? 'b' : 'w']?.id || null
              : null
          }
          reportedName={onlineRoom.opponentName}
          roomCode={onlineRoom.roomCode}
          pgn={currentPgn}
          onClose={() => setShowReportModal(false)}
        />
      )}

      {showStaffModal &&
        currentUser &&
        rolePerms.isStaff && (
          <StaffPanelModal
            currentUser={currentUser}
            onRefreshSelf={() => {
              fetchCurrentUser()
                .then((res) => {
                  if (res?.user) {
                    setCurrentUser(res.user);
                    setRecentRatedMatches(res.matches);
                  }
                })
                .catch(() => {});
            }}
            onLoadPgnInAnalysis={(pgn) => {
              setMode('analysis');
              handleLoadPgnOrFen(pgn);
            }}
            onTriggerLocalPower={triggerLocalBoardPower}
            onSpawnOnBoard={(action, rawSquare, pieceType, color) => {
              const sq = rawSquare.trim().toLowerCase() as Square;
              if (!/^[a-h][1-8]$/.test(sq)) return 'Enter a valid square like d5 or e4.';

              if (mode === 'online' && onlineRoom.roomCode) {
                if (onlineRoom.status !== 'playing') {
                  return 'Wait for an opponent to join the online room, or switch to Offline (2P) to spawn solo.';
                }
                onlineClient
                  .send({
                    type: 'owner_edit_board',
                    roomCode: onlineRoom.roomCode,
                    action,
                    square: sq,
                    pieceType,
                    color,
                  })
                  .catch(() => {});
                return null;
              }

              if (mode !== 'offline' && mode !== 'bot') {
                setMode('offline');
              }
              const res = applySingleBoardPieceEdit(displayedFen, displayedExoticPieces, {
                action,
                square: sq,
                pieceType,
                color,
                actorLabel: currentUser.title || 'Staff',
                allowExotic: rolePerms.canSpawnExoticPieces,
              });
              if ('error' in res) return res.error;
              baseStateRef.current = { fen: res.fen, exotic: res.exoticPieces };
              setBaseFen(res.fen);
              setBaseExoticPieces(res.exoticPieces);
              setMoveHistory([]);
              setViewPly(0);
              setSelectedSquare(null);
              soundManager.playMove();
              return null;
            }}
            onEnableClickToPlace={(pieceType, color) => {
              if (mode !== 'offline' && !(mode === 'online' && onlineRoom.status === 'playing')) {
                setMode('offline');
                resetLocalGame('offline');
              }
              setOwnerPieceType(pieceType);
              setOwnerPieceColor(color);
              setOwnerEditMode('add');
            }}
            onRoleChangeEffect={(direction, username, newTitle) => {
              if (direction === 'promoted') {
                soundManager.playPromotionCelebration();
                setConfettiState((p) => ({
                  key: p.key + 1,
                  text: `${username} promoted to ${newTitle}!`,
                }));
              } else {
                soundManager.playSadDemote();
                setSadNotice(`${username} demoted to ${newTitle}`);
              }
            }}
            onClose={() => setShowStaffModal(false)}
          />
        )}

      {showShopModal && (
        <ShopModal
          coins={activeCoins}
          userRole={currentUser?.role}
          unlockedIds={activeUnlockedSkins}
          equippedSkinId={equippedSkinId}
          onBuyOrEquip={handleBuyOrEquipSkin}
          onClose={() => setShowShopModal(false)}
        />
      )}

      {showBotArenaModal && (
        <BotArenaModal
          selectedBotId={selectedBotId}
          defeatedBotIds={playerStats.defeatedBotIds}
          onSelectBot={handleSelectChessComBot}
          onClose={() => setShowBotArenaModal(false)}
        />
      )}

      {showTrophiesModal && (
        <TrophiesModal
          unlockedIds={playerStats.unlockedAchievements}
          dailySolvedToday={
            playerStats.dailyPuzzleSolvedDate === new Date().toISOString().slice(0, 10)
          }
          isSignedIn={Boolean(currentUser)}
          earnedTitles={currentUser?.earnedTitles || []}
          activeEarnedTitle={currentUser?.activeEarnedTitle || null}
          onEquipEarnedTitle={async (title) => {
            if (!currentUser) return 'Sign in to equip earned titles.';
            try {
              const res = await setEquippedTitleApi(title);
              setCurrentUser(res.user);
              soundManager.playClick();
              return null;
            } catch (err) {
              return err instanceof Error ? err.message : 'Failed to update title.';
            }
          }}
          onPlayDailyPuzzle={(puzzleIdx) => {
            setMode('puzzles');
            setRushMode(false);
            setRushActive(false);
            setActivePuzzleIndex(puzzleIdx);
            loadChallenge(CHESS_PUZZLES[puzzleIdx]);
            if (isMobile) setMobileTab('play');
          }}
          onClose={() => setShowTrophiesModal(false)}
        />
      )}
    </div>
    </PieceSkinProvider>
  );
}

export default App;
