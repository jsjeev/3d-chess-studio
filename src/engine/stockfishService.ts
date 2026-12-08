import { Chess, PieceSymbol, Square } from 'chess.js';
import { EngineLine } from '../types/chess';

interface ParsedInfoLine {
  depth: number;
  multipv: number;
  scoreCp: number;
  mateIn?: number;
  nodes: number;
  pvUci: string[];
}

function uciLineToSan(fen: string, pvUci: string[], limit = 6): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (let i = 0; i < Math.min(pvUci.length, limit); i++) {
    const uci = pvUci[i];
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: (uci[4] as Exclude<PieceSymbol, 'p' | 'k'>) || undefined,
      });
      if (!m) break;
      sans.push(m.san);
    } catch {
      break;
    }
  }
  return sans;
}

class StockfishService {
  private readyPromise: Promise<Worker> | null = null;
  private failed = false;
  private queue: Promise<unknown> = Promise.resolve();
  private listeners = new Set<(line: string) => void>();

  public isAvailable(): boolean {
    return typeof window !== 'undefined' && typeof Worker !== 'undefined' && !this.failed;
  }

  private async ensureReady(): Promise<Worker> {
    if (!this.isAvailable()) {
      throw new Error('Stockfish worker unavailable');
    }
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<Worker>((resolve, reject) => {
      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');

        const timeout = setTimeout(() => {
          this.failed = true;
          reject(new Error('Stockfish initialization timed out'));
        }, 12000);

        const handleInit = (ev: MessageEvent) => {
          const line = String(ev.data || '');
          for (const fn of this.listeners) fn(line);
          if (line === 'uciok') {
            w.postMessage('isready');
          } else if (line === 'readyok') {
            clearTimeout(timeout);
            w.onmessage = (msgEv: MessageEvent) => {
              const text = String(msgEv.data || '');
              for (const fn of this.listeners) fn(text);
            };
            resolve(w);
          }
        };

        w.onmessage = handleInit;
        w.onerror = () => {
          clearTimeout(timeout);
          this.failed = true;
          this.readyPromise = null;
          reject(new Error('Stockfish worker failed to load'));
        };

        w.postMessage('uci');
      } catch (err) {
        this.failed = true;
        this.readyPromise = null;
        reject(err);
      }
    });

    return this.readyPromise;
  }

  public analyzePosition(
    fen: string,
    depth = 12,
    timeLimitMs = 950,
    multiPv = 3
  ): Promise<EngineLine[]> {
    const runTask = async (): Promise<EngineLine[]> => {
      const chess = new Chess(fen);
      const turn = chess.turn();
      if (chess.isGameOver()) {
        if (chess.isCheckmate()) {
          return [
            {
              multipv: 1,
              scoreCp: turn === 'w' ? -30000 : 30000,
              mateIn: 0,
              pvUci: [],
              pvSan: [],
              bestMoveUci: '',
              bestMoveSan: '',
              depth: 1,
              nodes: 1,
            },
          ];
        }
        return [];
      }

      const w = await this.ensureReady();
      const legalCount = chess.moves().length;
      const effectiveMultiPv = Math.max(1, Math.min(multiPv, legalCount));

      return new Promise<EngineLine[]>((resolve, reject) => {
        const pvMap = new Map<number, ParsedInfoLine>();
        let finished = false;

        const cleanup = () => {
          this.listeners.delete(onLine);
          clearTimeout(hardTimer);
        };

        const finalize = () => {
          if (finished) return;
          finished = true;
          cleanup();

          const sorted = Array.from(pvMap.values())
            .sort((a, b) => a.multipv - b.multipv)
            .slice(0, effectiveMultiPv);

          const lines: EngineLine[] = sorted.map((info) => {
            const pvSan = uciLineToSan(fen, info.pvUci, 6);
            return {
              multipv: info.multipv,
              scoreCp: info.scoreCp,
              mateIn: info.mateIn,
              pvUci: info.pvUci,
              pvSan,
              bestMoveUci: info.pvUci[0] || '',
              bestMoveSan: pvSan[0] || info.pvUci[0] || '',
              depth: info.depth,
              nodes: info.nodes,
            };
          });
          resolve(lines);
        };

        const hardTimer = setTimeout(() => {
          try {
            w.postMessage('stop');
          } catch {
            // ignore
          }
          setTimeout(finalize, 60);
        }, Math.max(250, timeLimitMs));

        const onLine = (text: string) => {
          if (text.startsWith('info ') && text.includes(' pv ')) {
            const depthMatch = text.match(/\bdepth (\d+)/);
            const mpvMatch = text.match(/\bmultipv (\d+)/);
            const nodesMatch = text.match(/\bnodes (\d+)/);
            const scoreMatch = text.match(/\bscore (cp|mate) (-?\d+)/);
            const pvMatch = text.match(/\bpv (.+)$/);
            if (!scoreMatch || !pvMatch) return;

            const d = depthMatch ? parseInt(depthMatch[1], 10) : 1;
            const mpv = mpvMatch ? parseInt(mpvMatch[1], 10) : 1;
            const nodes = nodesMatch ? parseInt(nodesMatch[1], 10) : 0;
            const kind = scoreMatch[1];
            const rawVal = parseInt(scoreMatch[2], 10);
            const pvUci = pvMatch[1].trim().split(/\s+/);

            // Convert Stockfish side-to-move perspective -> White's perspective
            const sign = turn === 'w' ? 1 : -1;
            let scoreCp = 0;
            let mateIn: number | undefined;
            if (kind === 'mate') {
              mateIn = rawVal * sign;
              const signedMate = rawVal * sign;
              scoreCp = signedMate > 0 ? 29000 - Math.abs(rawVal) * 10 : -29000 + Math.abs(rawVal) * 10;
            } else {
              scoreCp = rawVal * sign;
            }

            const prev = pvMap.get(mpv);
            if (!prev || d >= prev.depth) {
              pvMap.set(mpv, { depth: d, multipv: mpv, scoreCp, mateIn, nodes, pvUci });
            }
          } else if (text.startsWith('bestmove ')) {
            finalize();
          }
        };

        this.listeners.add(onLine);
        try {
          w.postMessage('stop');
          w.postMessage(`setoption name MultiPV value ${effectiveMultiPv}`);
          w.postMessage(`position fen ${fen}`);
          w.postMessage(`go depth ${depth} movetime ${timeLimitMs}`);
        } catch (err) {
          cleanup();
          reject(err);
        }
      });
    };

    const next = this.queue.then(runTask, runTask);
    this.queue = next.catch(() => {});
    return next;
  }

  public async pickBotMove(fen: string, targetElo = 1500, timeLimitMs = 550): Promise<string | null> {
    if (!this.isAvailable()) return null;
    const clampedElo = Math.max(400, Math.min(3190, Math.round(targetElo)));
    const depth = clampedElo >= 2400 ? 12 : clampedElo >= 1900 ? 8 : clampedElo >= 1400 ? 5 : 2;
    const runTask = async (): Promise<string | null> => {
      const w = await this.ensureReady();
      return new Promise<string | null>((resolve) => {
        let settled = false;
        let bestMove: string | null = null;
        const done = (mv: string | null) => {
          if (settled) return;
          settled = true;
          this.listeners.delete(onLine);
          clearTimeout(timer);
          resolve(mv);
        };
        const timer = setTimeout(() => {
          try {
            w.postMessage('stop');
          } catch {
            // ignore
          }
          setTimeout(() => done(bestMove), 50);
        }, Math.max(250, timeLimitMs));
        const onLine = (text: string) => {
          if (text.startsWith('bestmove ')) {
            const mv = text.split(/\s+/)[1];
            done(mv && mv !== '(none)' ? mv : null);
          } else if (text.includes(' pv ')) {
            const m = text.match(/\bpv (\S+)/);
            if (m) bestMove = m[1];
          }
        };
        this.listeners.add(onLine);
        try {
          w.postMessage('stop');
          w.postMessage('setoption name MultiPV value 1');
          if (clampedElo >= 1320 && clampedElo <= 2850) {
            w.postMessage('setoption name UCI_LimitStrength value true');
            w.postMessage(`setoption name UCI_Elo value ${clampedElo}`);
          } else {
            w.postMessage('setoption name UCI_LimitStrength value false');
          }
          w.postMessage(`position fen ${fen}`);
          w.postMessage(`go depth ${depth} movetime ${timeLimitMs}`);
        } catch {
          done(null);
        }
      });
    };
    const next = this.queue.then(runTask, runTask);
    this.queue = next.catch(() => {});
    return next;
  }
}

export const stockfishService = new StockfishService();
