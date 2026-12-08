import { Chess } from 'chess.js';

function extractJsonBlock(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callExternalLlm({ systemPrompt, userPrompt, expectJson = false }) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 1400,
          ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      }),
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) throw new Error(`Gemini error ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { provider: 'gemini', text };
  }

  if (openAiKey) {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        max_tokens: 1200,
        ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(18000),
    });
    if (!res.ok) throw new Error(`OpenAI error ${res.status}`);
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || '';
    return { provider: 'openai', text };
  }

  return null;
}

function buildFallbackGameReview({ openingName, summary, keyMoments = [] }) {
  const wAcc = Number(summary?.whiteAccuracy ?? 0);
  const bAcc = Number(summary?.blackAccuracy ?? 0);
  const diff = Math.abs(wAcc - bAcc);
  const leader = wAcc >= bAcc ? 'White' : 'Black';

  const wErr = (summary?.counts?.w?.blunder || 0) + (summary?.counts?.w?.mistake || 0);
  const bErr = (summary?.counts?.b?.blunder || 0) + (summary?.counts?.b?.mistake || 0);
  const wBril = (summary?.counts?.w?.brilliant || 0) + (summary?.counts?.w?.great || 0);
  const bBril = (summary?.counts?.b?.brilliant || 0) + (summary?.counts?.b?.great || 0);

  let headline = 'Balanced Tactical Battle';
  if (wAcc >= 90 && bAcc >= 90) headline = 'Grandmaster-Level Clash';
  else if (wBril + bBril >= 2) headline = 'Sparkling Tactical Masterclass';
  else if (diff >= 12) headline = `${leader} Took Control with Superior Precision`;
  else if (wErr + bErr >= 4) headline = 'Wild & Sharp Tactical Rollercoaster';

  const critical = keyMoments[0];
  const openingSentence = openingName ? `The game opened in the ${openingName}. ` : '';
  const perfSentence =
    diff < 4
      ? `Both sides played at a closely matched level (${wAcc}% vs ${bAcc}% accuracy). `
      : `${leader} set the pace with ${Math.max(wAcc, bAcc)}% accuracy versus ${Math.min(wAcc, bAcc)}%. `;
  const swingText =
    critical && critical.cpLoss >= 1400
      ? 'decisive mate swing'
      : critical
      ? `${(Math.min(1500, critical.cpLoss) / 100).toFixed(1)} pawn swing`
      : '';
  const prefText =
    critical?.bestMoveSan && critical.bestMoveSan !== critical.san
      ? `; Stockfish preferred ${critical.bestMoveSan}`
      : '';
  const swingSentence = critical
    ? `The decisive turning point arrived on move ${critical.moveNumber}${
        critical.color === 'w' ? '.' : '...'
      } (${critical.san}, ${swingText}${prefText}).`
    : 'No massive tactical collapse occurred; small positional edges decided the flow.';

  const takeaways = [];
  if (wErr + bErr > 0) {
    takeaways.push(
      `Tactical Discipline: ${wErr + bErr} major error${wErr + bErr === 1 ? '' : 's'} decided key swings — run a 2-second undefended-piece & check scan before moving.`
    );
  } else {
    takeaways.push('Zero major blunders! Strong tactical awareness kept the board under control.');
  }

  const phases = summary?.phases;
  if (phases) {
    const weakestW = [
      ['Opening', phases.w.opening],
      ['Middlegame', phases.w.middlegame],
      ['Endgame', phases.w.endgame],
    ]
      .filter((x) => typeof x[1] === 'number')
      .sort((a, b) => a[1] - b[1])[0];
    if (weakestW) {
      takeaways.push(
        `Phase Focus (White): ${weakestW[0]} had the lowest accuracy (${weakestW[1]}%) — review critical moves in that phase first.`
      );
    }
  }

  if (keyMoments.length > 0 && keyMoments[0]?.bestMoveSan) {
    takeaways.push(
      `Missed Opportunity: Check move ${keyMoments[0].moveNumber}${
        keyMoments[0].color === 'w' ? '.' : '...'
      } where ${keyMoments[0].bestMoveSan} preserved the strongest initiative.`
    );
  } else {
    takeaways.push('Use "Jump to Key" arrows to study candidate moves and defensive resources.');
  }

  return {
    provider: 'neural-gm',
    liveLlm: false,
    headline,
    narrative: `${openingSentence}${perfSentence}${swingSentence}`,
    takeaways,
    moveNotes: {},
  };
}

function answerPositionQuestionFallback({ question, fen, currentMove, topLines = [] }) {
  const q = String(question || '').toLowerCase();
  const top = topLines[0];
  const second = topLines[1];
  const scoreStr =
    top?.mateIn !== undefined
      ? `Mate in ${Math.abs(top.mateIn)}`
      : top
      ? `${top.scoreCp >= 0 ? '+' : ''}${(top.scoreCp / 100).toFixed(2)}`
      : '0.00';

  let legalNote = '';
  let sideName = 'Current side';
  try {
    const c = new Chess(fen);
    sideName = c.turn() === 'w' ? 'White' : 'Black';
    const checks = c.moves({ verbose: true }).filter((m) => m.san.includes('+'));
    const captures = c.moves({ verbose: true }).filter((m) => m.captured);
    if (c.inCheck()) {
      legalNote = `${sideName}'s King is currently in check (${c.moves().length} legal evasions). `;
    } else if (checks.length > 0 || captures.length > 0) {
      legalNote = `${sideName} has ${checks.length} forcing check(s) and ${captures.length} available capture(s). `;
    }
  } catch {
    // ignore exotic/non-standard FEN
  }

  if (
    currentMove &&
    (q.includes('better') || q.includes('why') || q.includes('mistake') || q.includes('explain'))
  ) {
    const best = currentMove.bestMoveSan || top?.bestMoveSan;
    const altLine = top?.pvSan?.slice(0, 5).join(' ');
    return `${currentMove.explanation || ''} ${
      best && best !== currentMove.san
        ? `Instead of ${currentMove.san}, ${best} keeps an evaluation around ${scoreStr}${
            altLine ? ` with the key continuation ${altLine}` : ''
          }.`
        : currentMove.coachingTip || ''
    }`.trim();
  }

  if (top) {
    const pv = top.pvSan?.slice(0, 6).join(' ') || top.bestMoveSan;
    const alt = second ? ` Another practical option is ${second.bestMoveSan}.` : '';
    return `${legalNote}Stockfish rates this position at ${scoreStr} (${sideName} to move). The strongest plan starts with ${top.bestMoveSan} along the line: ${pv}.${alt}`;
  }

  return `${legalNote}${sideName} to move. Enable Engine Eval or Run Stockfish Review to compute concrete candidate variations for this position.`;
}

export function registerAiReviewRoutes(app) {
  app.get('/api/ai/status', (_req, res) => {
    const provider = process.env.GEMINI_API_KEY
      ? 'gemini'
      : process.env.OPENAI_API_KEY
      ? 'openai'
      : 'neural-gm';
    res.json({
      liveLlm: provider !== 'neural-gm',
      provider,
    });
  });

  app.post('/api/ai/review-game', async (req, res) => {
    const { pgn = '', openingName = '', summary = null, keyMoments = [], movesDigest = [] } =
      req.body || {};

    try {
      const hasExternal = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
      if (hasExternal) {
        const systemPrompt =
          'You are a world-class Chess Grandmaster Coach. Analyze the game accurately, concretely, and encourage improvement without inventing illegal moves. Respond ONLY with strict JSON.';
        const userPrompt = JSON.stringify({
          task: 'Generate a concise, insightful GM game review and specific explanations for the critical plies.',
          openingName,
          summary,
          keyMoments: (Array.isArray(keyMoments) ? keyMoments : []).slice(0, 10),
          movesDigest: (Array.isArray(movesDigest) ? movesDigest : []).slice(0, 80),
          pgn: String(pgn).slice(0, 3500),
          schema: {
            headline: '3-7 word exciting game summary title',
            narrative: '2-3 clear sentences explaining opening battle, critical turning point, and endgame/outcome',
            takeaways: ['3 concise, actionable improvement tips based on actual errors in this game'],
            moveNotes: {
              '<ply_number_string>': {
                explanation: '1-2 concrete plain-English sentences referencing the exact move, threat, or tactic',
                coachingTip: '1 short actionable coaching rule for this position',
              },
            },
          },
        });

        const llmOut = await callExternalLlm({ systemPrompt, userPrompt, expectJson: true });
        const parsed = extractJsonBlock(llmOut?.text);
        if (parsed && typeof parsed.narrative === 'string') {
          return res.json({
            provider: llmOut.provider,
            liveLlm: true,
            headline: String(parsed.headline || 'Grandmaster AI Review'),
            narrative: String(parsed.narrative),
            takeaways: Array.isArray(parsed.takeaways)
              ? parsed.takeaways.map(String).slice(0, 4)
              : [],
            moveNotes:
              parsed.moveNotes && typeof parsed.moveNotes === 'object' ? parsed.moveNotes : {},
          });
        }
      }
    } catch (err) {
      console.warn('External AI review fallback used:', err?.message || err);
    }

    return res.json(buildFallbackGameReview({ openingName, summary, keyMoments }));
  });

  app.post('/api/ai/coach-chat', async (req, res) => {
    const { question = '', fen = '', pgn = '', currentMove = null, topLines = [], summary = null } =
      req.body || {};

    if (!String(question).trim()) {
      return res.status(400).json({ error: 'Question cannot be empty.' });
    }

    try {
      const hasExternal = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
      if (hasExternal) {
        const systemPrompt =
          'You are a friendly Chess Grandmaster Coach. Answer the player question concisely (2-4 clear sentences) using the exact FEN, Stockfish evaluations, and PV lines provided. Never invent moves.';
        const userPrompt = JSON.stringify({
          question: String(question).slice(0, 500),
          fen,
          pgn: String(pgn).slice(-1500),
          currentMove,
          topStockfishLines: (Array.isArray(topLines) ? topLines : []).slice(0, 3),
          gameSummary: summary,
        });
        const llmOut = await callExternalLlm({ systemPrompt, userPrompt, expectJson: false });
        if (llmOut?.text?.trim()) {
          return res.json({
            provider: llmOut.provider,
            liveLlm: true,
            answer: llmOut.text.trim(),
          });
        }
      }
    } catch (err) {
      console.warn('External AI coach chat fallback used:', err?.message || err);
    }

    return res.json({
      provider: 'neural-gm',
      liveLlm: false,
      answer: answerPositionQuestionFallback({ question, fen, currentMove, topLines }),
    });
  });
}
