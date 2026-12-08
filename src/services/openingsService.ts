import { Chess } from 'chess.js';

export interface OpeningEntry {
  e: string; // ECO code e.g. C50
  n: string; // Name e.g. Italian Game
  m: string; // Moves PGN e.g. 1. e4 e5 2. Nf3 Nc6 3. Bc4
  p: string; // Piece placement FEN portion
}

let cachedList: OpeningEntry[] | null = null;
let cachedMap: Map<string, OpeningEntry> | null = null;
let loadPromise: Promise<OpeningEntry[]> | null = null;

export async function loadOpeningsBook(): Promise<OpeningEntry[]> {
  if (cachedList) return cachedList;
  if (loadPromise) return loadPromise;

  loadPromise = fetch('/openings.json')
    .then((res) => {
      if (!res.ok) throw new Error('Failed to load openings');
      return res.json() as Promise<OpeningEntry[]>;
    })
    .then((list) => {
      cachedList = list;
      const map = new Map<string, OpeningEntry>();
      for (const item of list) {
        if (!map.has(item.p)) {
          map.set(item.p, item);
        }
      }
      cachedMap = map;
      return list;
    })
    .catch(() => {
      cachedList = [];
      cachedMap = new Map();
      return [];
    });

  return loadPromise;
}

export function findOpeningForFen(fen: string): OpeningEntry | null {
  if (!cachedMap || !fen) return null;
  const placement = fen.split(' ')[0];
  return cachedMap.get(placement) ?? null;
}

export function findLatestOpeningInHistory(
  historyFens: string[]
): OpeningEntry | null {
  if (!cachedMap || historyFens.length === 0) return null;
  for (let i = historyFens.length - 1; i >= 0; i--) {
    const found = findOpeningForFen(historyFens[i]);
    if (found) return found;
  }
  return null;
}

export function isOpeningBookFen(fen: string): boolean {
  return Boolean(findOpeningForFen(fen));
}

export function parseOpeningToMoves(pgnMoves: string) {
  const c = new Chess();
  c.loadPgn(pgnMoves);
  const hist = c.history({ verbose: true });
  const replay = new Chess();
  return hist.map((m, idx) => {
    const fenBefore = replay.fen();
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
      fenBefore,
      fenAfter: replay.fen(),
    };
  });
}
