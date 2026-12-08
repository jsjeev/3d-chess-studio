import { BoardTheme, BotDifficulty, BotProfile, TimeControl } from '../types/chess';

export const BOT_PROFILES: Record<BotDifficulty, BotProfile> = {
  novice: {
    id: 'novice',
    name: 'Patzer Bot',
    rating: 650,
    description: 'Makes occasional blunders. Great for beginners.',
    maxDepth: 1,
    timeLimitMs: 250,
    randomness: 95,
  },
  casual: {
    id: 'casual',
    name: 'Club Novice',
    rating: 1050,
    description: 'Spots basic captures and simple threats.',
    maxDepth: 2,
    timeLimitMs: 450,
    randomness: 38,
  },
  club: {
    id: 'club',
    name: 'Tactician',
    rating: 1450,
    description: 'Solid tactical awareness and positional play.',
    maxDepth: 3,
    timeLimitMs: 800,
    randomness: 10,
  },
  master: {
    id: 'master',
    name: 'Master AI',
    rating: 1850,
    description: 'Calculates deep combinations and endgames.',
    maxDepth: 4,
    timeLimitMs: 1300,
    randomness: 0,
  },
  grandmaster: {
    id: 'grandmaster',
    name: 'Grandmaster AI',
    rating: 2200,
    description: 'Maximum search depth with full tactical quiescence.',
    maxDepth: 5,
    timeLimitMs: 2000,
    randomness: 0,
  },
};

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'unlimited', label: 'Unlimited', initialSeconds: 0, incrementSeconds: 0 },
  { id: 'bullet-1', label: '1 + 0 Bullet', initialSeconds: 60, incrementSeconds: 0 },
  { id: 'blitz-3-2', label: '3 + 2 Blitz', initialSeconds: 180, incrementSeconds: 2 },
  { id: 'blitz-5', label: '5 + 0 Blitz', initialSeconds: 300, incrementSeconds: 0 },
  { id: 'rapid-10', label: '10 + 0 Rapid', initialSeconds: 600, incrementSeconds: 0 },
  { id: 'rapid-15-10', label: '15 + 10 Rapid', initialSeconds: 900, incrementSeconds: 10 },
];

export const BOARD_THEMES: Record<string, BoardTheme> = {
  classic: {
    id: 'classic',
    name: 'Chess.com Green',
    lightSquare: '#eeeed2',
    darkSquare: '#769656',
    frameColor: '#262522',
    coordColor: '#d6d3cd',
  },
  walnut: {
    id: 'walnut',
    name: 'Royal Walnut',
    lightSquare: '#ebd5b3',
    darkSquare: '#7c4c2b',
    frameColor: '#2d1a0f',
    coordColor: '#d9b98b',
  },
  emerald: {
    id: 'emerald',
    name: 'Tournament Emerald',
    lightSquare: '#eeeed2',
    darkSquare: '#4a7c59',
    frameColor: '#1d2d23',
    coordColor: '#b7d3bf',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Midnight Slate',
    lightSquare: '#cbd5e1',
    darkSquare: '#334155',
    frameColor: '#0f172a',
    coordColor: '#94a3b8',
  },
  marble: {
    id: 'marble',
    name: 'Carrara Marble',
    lightSquare: '#f1f5f9',
    darkSquare: '#475569',
    frameColor: '#1e293b',
    coordColor: '#cbd5e1',
  },
  neon: {
    id: 'neon',
    name: 'Cyber Neon',
    lightSquare: '#1e293b',
    darkSquare: '#0f172a',
    frameColor: '#020617',
    coordColor: '#38bdf8',
  },
  gold: {
    id: 'gold',
    name: 'Royal Gold',
    lightSquare: '#fef3c7',
    darkSquare: '#92400e',
    frameColor: '#451a03',
    coordColor: '#fbbf24',
  },
  lava: {
    id: 'lava',
    name: 'Lava & Ice',
    lightSquare: '#e0f2fe',
    darkSquare: '#991b1b',
    frameColor: '#1c1917',
    coordColor: '#fda4af',
  },
};

export const CLASSIC_GAMES = [
  {
    id: 'opera-game',
    title: 'The Opera Game (Morphy vs Allies, 1858)',
    pgn: `[Event "Paris Opera"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'immortal-game',
    title: 'The Immortal Game (Anderssen vs Kieseritzky, 1851)',
    pgn: `[Event "London"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`,
  },
  {
    id: 'game-of-century',
    title: 'Game of the Century (Byrne vs Fischer, 1956)',
    pgn: `[Event "Rosenwald Memorial"]
[White "Donald Byrne"]
[Black "Robert James Fischer"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
  },
];
