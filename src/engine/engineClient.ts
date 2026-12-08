import { AnalyzedMove, BotDifficulty, EngineLine, GameSummary, MoveRecord } from '../types/chess';
import { ExoticPieceMap } from '../../shared/fairyPieces';
import { buildAnalyzedMoveFromLines, computeGameSummary } from './analyzer';
import { stockfishService } from './stockfishService';

type PendingResolver = {
  resolve: (data: unknown) => void;
  reject: (err: unknown) => void;
  onProgress?: (done: number, total: number) => void;
};

class EngineClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingResolver>();
  private counter = 0;
  private activeReviewToken = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./engineWorker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (event) => {
        const msg = event.data;
        const entry = this.pending.get(msg.id);
        if (!entry) return;

        if (msg.type === 'analyzeGameProgress') {
          entry.onProgress?.(msg.done, msg.total);
          return;
        }

        this.pending.delete(msg.id);
        if (msg.type === 'error') {
          entry.reject(new Error(msg.error));
        } else {
          entry.resolve(msg);
        }
      };
    }
    return this.worker;
  }

  private nextId(): string {
    this.counter += 1;
    return `req-${this.counter}-${Date.now()}`;
  }

  async requestBotMove(
    fen: string,
    difficulty: BotDifficulty,
    options?: { useStockfish?: boolean; targetElo?: number }
  ): Promise<{ uci: string; san: string; lines: EngineLine[] }> {
    if (options?.useStockfish && stockfishService.isAvailable()) {
      try {
        const uci = await stockfishService.pickBotMove(fen, options.targetElo ?? 1800, 550);
        if (uci) {
          return { uci, san: uci, lines: [] };
        }
      } catch {
        // Fallback to hybrid bot worker below
      }
    }

    const worker = this.ensureWorker();
    const id = this.nextId();
    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve: (msg) => resolve((msg as { result: { uci: string; san: string; lines: EngineLine[] } }).result),
        reject,
      });
      worker.postMessage({ id, type: 'botMove', fen, difficulty });
    });
  }

  async analyzePosition(
    fen: string,
    maxDepth = 12,
    timeLimitMs = 950,
    multiPv = 3,
    exoticPieces?: ExoticPieceMap
  ): Promise<{ lines: EngineLine[]; engineName: 'Stockfish 19' | 'Hybrid AI' }> {
    const hasExotic = exoticPieces && Object.keys(exoticPieces).length > 0;
    if (!hasExotic && stockfishService.isAvailable()) {
      try {
        const lines = await stockfishService.analyzePosition(
          fen,
          Math.max(8, maxDepth),
          Math.max(400, timeLimitMs),
          multiPv
        );
        return { lines, engineName: 'Stockfish 19' };
      } catch {
        // fallback cleanly to hybrid JS worker below
      }
    }

    const worker = this.ensureWorker();
    const id = this.nextId();
    const lines = await new Promise<EngineLine[]>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (msg) => resolve((msg as { lines: EngineLine[] }).lines),
        reject,
      });
      worker.postMessage({
        id,
        type: 'analyzePosition',
        fen,
        maxDepth: Math.min(4, maxDepth),
        timeLimitMs,
        multiPv,
      });
    });
    return { lines, engineName: 'Hybrid AI' };
  }

  async analyzeGame(
    moves: MoveRecord[],
    onProgress?: (done: number, total: number) => void
  ): Promise<{ analyzedMoves: AnalyzedMove[]; summary: GameSummary; engineName: 'Stockfish 19' | 'Hybrid AI' }> {
    if (moves.length === 0) {
      return {
        analyzedMoves: [],
        summary: computeGameSummary([]),
        engineName: 'Stockfish 19',
      };
    }

    const token = ++this.activeReviewToken;
    const hasExotic = moves.some(
      (m) =>
        (m.exoticBefore && Object.keys(m.exoticBefore).length > 0) ||
        (m.exoticAfter && Object.keys(m.exoticAfter).length > 0)
    );

    if (!hasExotic && stockfishService.isAvailable()) {
      try {
        const analyzedMoves: AnalyzedMove[] = [];
        let prevLines = await stockfishService.analyzePosition(moves[0].fenBefore, 11, 220, 2);

        for (let i = 0; i < moves.length; i++) {
          if (this.activeReviewToken !== token) {
            break;
          }
          const m = moves[i];
          const afterLines = await stockfishService.analyzePosition(m.fenAfter, 11, 240, 2);
          analyzedMoves.push(buildAnalyzedMoveFromLines(m, prevLines, afterLines));
          prevLines = afterLines;
          onProgress?.(i + 1, moves.length);
        }

        return {
          analyzedMoves,
          summary: computeGameSummary(analyzedMoves),
          engineName: 'Stockfish 19',
        };
      } catch {
        // Fallback below if WASM worker fails
      }
    }

    const worker = this.ensureWorker();
    const id = this.nextId();
    const res = await new Promise<{ analyzedMoves: AnalyzedMove[]; summary: GameSummary }>(
      (resolve, reject) => {
        this.pending.set(id, {
          resolve: (msg) =>
            resolve(msg as { analyzedMoves: AnalyzedMove[]; summary: GameSummary }),
          reject,
          onProgress,
        });
        worker.postMessage({ id, type: 'analyzeGame', moves });
      }
    );
    return { ...res, engineName: 'Hybrid AI' };
  }

  resetWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const [, p] of this.pending) {
      p.reject(new Error('Engine reset'));
    }
    this.pending.clear();
  }
}

export const engineClient = new EngineClient();
