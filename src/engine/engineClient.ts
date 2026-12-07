import { AnalyzedMove, BotDifficulty, EngineLine, GameSummary, MoveRecord } from '../types/chess';

type PendingResolver = {
  resolve: (data: unknown) => void;
  reject: (err: unknown) => void;
  onProgress?: (done: number, total: number) => void;
};

class EngineClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingResolver>();
  private counter = 0;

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

  requestBotMove(
    fen: string,
    difficulty: BotDifficulty
  ): Promise<{ uci: string; san: string; lines: EngineLine[] }> {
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

  analyzePosition(
    fen: string,
    maxDepth = 4,
    timeLimitMs = 850,
    multiPv = 3
  ): Promise<EngineLine[]> {
    const worker = this.ensureWorker();
    const id = this.nextId();
    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve: (msg) => resolve((msg as { lines: EngineLine[] }).lines),
        reject,
      });
      worker.postMessage({ id, type: 'analyzePosition', fen, maxDepth, timeLimitMs, multiPv });
    });
  }

  analyzeGame(
    moves: MoveRecord[],
    onProgress?: (done: number, total: number) => void
  ): Promise<{ analyzedMoves: AnalyzedMove[]; summary: GameSummary }> {
    const worker = this.ensureWorker();
    const id = this.nextId();
    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve: (msg) =>
          resolve(msg as { analyzedMoves: AnalyzedMove[]; summary: GameSummary }),
        reject,
        onProgress,
      });
      worker.postMessage({ id, type: 'analyzeGame', moves });
    });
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
