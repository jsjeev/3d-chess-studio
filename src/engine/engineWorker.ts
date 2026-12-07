import { analyzePosition, pickBotMove } from './chessAI';
import { computeGameSummary, reviewFullGame } from './analyzer';
import { BotDifficulty, MoveRecord } from '../types/chess';

type WorkerRequest =
  | { id: string; type: 'botMove'; fen: string; difficulty: BotDifficulty }
  | { id: string; type: 'analyzePosition'; fen: string; maxDepth?: number; timeLimitMs?: number; multiPv?: number }
  | { id: string; type: 'analyzeGame'; moves: MoveRecord[] };

let activeReviewId: string | null = null;

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;

  if (req.type === 'botMove') {
    try {
      const result = pickBotMove(req.fen, req.difficulty);
      self.postMessage({ id: req.id, type: 'botMoveResult', result });
    } catch (err) {
      self.postMessage({ id: req.id, type: 'error', error: String(err) });
    }
    return;
  }

  if (req.type === 'analyzePosition') {
    try {
      const lines = analyzePosition(
        req.fen,
        req.maxDepth ?? 4,
        req.timeLimitMs ?? 850,
        req.multiPv ?? 3
      );
      self.postMessage({ id: req.id, type: 'analyzePositionResult', lines });
    } catch (err) {
      self.postMessage({ id: req.id, type: 'error', error: String(err) });
    }
    return;
  }

  if (req.type === 'analyzeGame') {
    activeReviewId = req.id;
    try {
      const analyzedMoves = reviewFullGame(
        req.moves,
        (done, total) => {
          self.postMessage({ id: req.id, type: 'analyzeGameProgress', done, total });
        },
        () => activeReviewId !== req.id
      );
      const summary = computeGameSummary(analyzedMoves);
      self.postMessage({ id: req.id, type: 'analyzeGameResult', analyzedMoves, summary });
    } catch (err) {
      self.postMessage({ id: req.id, type: 'error', error: String(err) });
    }
  }
};
