import { AnalyzedMove, EngineLine, GameSummary } from '../types/chess';

export interface AiGameReviewResponse {
  provider: 'gemini' | 'openai' | 'neural-gm';
  liveLlm: boolean;
  headline: string;
  narrative: string;
  takeaways: string[];
  moveNotes: Record<string, { explanation?: string; coachingTip?: string }>;
}

export async function requestAiGameReviewApi(payload: {
  pgn: string;
  openingName?: string;
  summary: GameSummary;
  analyzedMoves: AnalyzedMove[];
}): Promise<AiGameReviewResponse | null> {
  try {
    const keyMoments = [...payload.analyzedMoves]
      .filter(
        (m) =>
          m.classification === 'blunder' ||
          m.classification === 'mistake' ||
          m.classification === 'inaccuracy'
      )
      .sort((a, b) => b.cpLoss - a.cpLoss)
      .slice(0, 8)
      .map((m) => ({
        ply: m.ply,
        moveNumber: m.moveNumber,
        color: m.color,
        san: m.san,
        classification: m.classification,
        cpLoss: m.cpLoss,
        bestMoveSan: m.bestMoveSan,
        bestLine: m.bestLineSan,
        motifs: m.tacticalMotifs,
      }));

    const movesDigest = payload.analyzedMoves.map((m) => ({
      ply: m.ply,
      san: m.san,
      cls: m.classification,
      cpAfter: m.evalAfterCp,
      best: m.bestMoveSan,
      motifs: m.tacticalMotifs,
    }));

    const res = await fetch('/api/ai/review-game', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pgn: payload.pgn,
        openingName: payload.openingName || '',
        summary: payload.summary,
        keyMoments,
        movesDigest,
      }),
    });
    if (!res.ok) return null;
    return (await res.json()) as AiGameReviewResponse;
  } catch {
    return null;
  }
}

export async function askAiCoachChatApi(payload: {
  question: string;
  fen: string;
  pgn: string;
  currentMove?: AnalyzedMove;
  topLines: EngineLine[];
  summary: GameSummary | null;
}): Promise<{ provider: 'gemini' | 'openai' | 'neural-gm'; liveLlm: boolean; answer: string }> {
  const res = await fetch('/api/ai/coach-chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'AI Coach is temporarily unavailable.');
  }
  return data;
}
