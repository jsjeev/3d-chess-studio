import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Cpu,
  History,
  Lightbulb,
  MessageSquare,
  Play,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { CLASSIC_GAMES } from '../constants/chessConfig';
import { askAiCoachChatApi } from '../services/aiReviewClient';
import { loadOpeningsBook, OpeningEntry } from '../services/openingsService';
import {
  AnalyzedMove,
  EngineLine,
  GameSummary,
  MoveClassification,
  SavedGame,
} from '../types/chess';
import { EvalChart } from './EvalChart';

interface AnalysisPanelProps {
  fen: string;
  pgn: string;
  engineEnabled: boolean;
  onToggleEngine: () => void;
  showBestArrow: boolean;
  onToggleBestArrow: () => void;
  engineLines: EngineLine[];
  engineThinking: boolean;
  engineName?: 'Stockfish 19' | 'Hybrid AI';
  showReviewAnnotations: boolean;
  onToggleReviewAnnotations: () => void;
  analyzedMoves: AnalyzedMove[];
  gameSummary: GameSummary | null;
  reviewProgress: { done: number; total: number } | null;
  currentPly: number;
  totalPlies: number;
  isExploringLine: boolean;
  savedGames: SavedGame[];
  onRunGameReview: () => void;
  onSelectPly: (ply: number) => void;
  onExitExplore: () => void;
  onLoadPgnOrFen: (input: string) => string | null;
  onLoadSavedGame: (game: SavedGame) => void;
  onDeleteSavedGame: (id: string) => void;
  currentOpening?: OpeningEntry | null;
}

const BADGE_META: Record<MoveClassification, { label: string; symbol: string; color: string }> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#22d3ee' },
  great: { label: 'Great', symbol: '!', color: '#38bdf8' },
  best: { label: 'Best', symbol: '★', color: '#22c55e' },
  book: { label: 'Book', symbol: '📖', color: '#a78bfa' },
  good: { label: 'Good', symbol: '✓', color: '#86efac' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#eab308' },
  mistake: { label: 'Mistake', symbol: '?', color: '#f97316' },
  blunder: { label: 'Blunder', symbol: '??', color: '#ef4444' },
};

function formatEvalCp(cp: number, mateIn?: number): string {
  if (mateIn !== undefined) {
    if (mateIn === 0) return cp >= 0 ? '1-0' : '0-1';
    return mateIn > 0 ? `#${mateIn}` : `-#${Math.abs(mateIn)}`;
  }
  const pawns = cp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

function formatScore(line: EngineLine): string {
  if (line.mateIn !== undefined) {
    if (line.mateIn === 0) return line.scoreCp >= 0 ? '1-0' : '0-1';
    return line.mateIn > 0 ? `#${line.mateIn}` : `-#${Math.abs(line.mateIn)}`;
  }
  const pawns = line.scoreCp / 100;
  return `${pawns >= 0 ? '+' : ''}${pawns.toFixed(2)}`;
}

export const AnalysisPanel: React.FC<AnalysisPanelProps> = ({
  fen,
  pgn,
  engineEnabled,
  onToggleEngine,
  showBestArrow,
  onToggleBestArrow,
  engineLines,
  engineThinking,
  engineName = 'Stockfish 19',
  showReviewAnnotations,
  onToggleReviewAnnotations,
  analyzedMoves,
  gameSummary,
  reviewProgress,
  currentPly,
  totalPlies,
  isExploringLine,
  savedGames,
  onRunGameReview,
  onSelectPly,
  onExitExplore,
  onLoadPgnOrFen,
  onLoadSavedGame,
  onDeleteSavedGame,
  currentOpening,
}) => {
  const [subTab, setSubTab] = useState<'engine' | 'openings' | 'import' | 'history'>('engine');
  const [openingsBook, setOpeningsBook] = useState<OpeningEntry[]>([]);
  const [openingQuery, setOpeningQuery] = useState('');
  const [ecoFilter, setEcoFilter] = useState<'ALL' | 'A' | 'B' | 'C' | 'D' | 'E'>('ALL');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'fen' | 'pgn' | null>(null);
  const [coachQuestion, setCoachQuestion] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachReply, setCoachReply] = useState<{
    question: string;
    answer: string;
    provider: string;
    liveLlm: boolean;
  } | null>(null);

  const handleAskCoach = async (promptText: string) => {
    const q = promptText.trim();
    if (!q || coachLoading) return;
    setCoachLoading(true);
    try {
      const res = await askAiCoachChatApi({
        question: q,
        fen,
        pgn,
        currentMove: currentAnalysis,
        topLines: engineLines,
        summary: gameSummary,
      });
      setCoachReply({
        question: q,
        answer: res.answer,
        provider: res.provider,
        liveLlm: res.liveLlm,
      });
      setCoachQuestion('');
    } catch (err) {
      setCoachReply({
        question: q,
        answer: err instanceof Error ? err.message : 'Unable to reach AI Coach.',
        provider: 'neural-gm',
        liveLlm: false,
      });
    } finally {
      setCoachLoading(false);
    }
  };

  useEffect(() => {
    loadOpeningsBook().then(setOpeningsBook).catch(() => {});
  }, []);

  const filteredOpenings = useMemo(() => {
    const q = openingQuery.trim().toLowerCase();
    return openingsBook
      .filter((o) => {
        if (ecoFilter !== 'ALL' && !o.e.startsWith(ecoFilter)) return false;
        if (!q) return true;
        return (
          o.n.toLowerCase().includes(q) ||
          o.e.toLowerCase().includes(q) ||
          o.m.toLowerCase().includes(q)
        );
      })
      .slice(0, 75);
  }, [openingsBook, openingQuery, ecoFilter]);

  const currentAnalysis =
    !isExploringLine && currentPly > 0 ? analyzedMoves[currentPly - 1] : undefined;

  const findNextMistakePly = (dir: 1 | -1) => {
    if (analyzedMoves.length === 0) return;
    const isKey = (c: MoveClassification) =>
      c === 'blunder' || c === 'mistake' || c === 'inaccuracy' || c === 'brilliant' || c === 'great';
    if (dir === 1) {
      const found = analyzedMoves.find((m) => m.ply > currentPly && isKey(m.classification));
      if (found) onSelectPly(found.ply);
    } else {
      const rev = [...analyzedMoves].reverse().find((m) => m.ply < currentPly && isKey(m.classification));
      if (rev) onSelectPly(rev.ply);
    }
  };

  const handleCopy = async (kind: 'fen' | 'pgn', val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedType(kind);
      setTimeout(() => setCopiedType(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="analysis-panel">
      <div className="subtab-row">
        <button
          type="button"
          className={`subtab-btn ${subTab === 'engine' ? 'is-active' : ''}`}
          onClick={() => setSubTab('engine')}
        >
          <Cpu size={13} /> Review
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'openings' ? 'is-active' : ''}`}
          onClick={() => setSubTab('openings')}
        >
          <Compass size={13} /> Openings
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'import' ? 'is-active' : ''}`}
          onClick={() => setSubTab('import')}
        >
          <Upload size={13} /> PGN
        </button>
        <button
          type="button"
          className={`subtab-btn ${subTab === 'history' ? 'is-active' : ''}`}
          onClick={() => setSubTab('history')}
        >
          <History size={13} /> History ({savedGames.length})
        </button>
      </div>

      {currentOpening && (
        <div className="opening-detected-pill">
          <BookOpen size={13} />
          <span>
            <strong>{currentOpening.e}</strong> · {currentOpening.n}
          </span>
        </div>
      )}

      {isExploringLine && (
        <div className="explore-banner">
          <span>Exploring custom variation</span>
          <button type="button" className="btn-xs btn-primary" onClick={onExitExplore}>
            <ArrowLeft size={12} /> Back to Game
          </button>
        </div>
      )}

      {subTab === 'engine' && (
        <div className="analysis-section">
          <div className="engine-toggles">
            <label className="toggle-pill">
              <input type="checkbox" checked={engineEnabled} onChange={onToggleEngine} />
              <span>Engine Eval</span>
            </label>
            <label className="toggle-pill">
              <input type="checkbox" checked={showBestArrow} onChange={onToggleBestArrow} />
              <span>Best Move Arrow</span>
            </label>
            <label className="toggle-pill">
              <input
                type="checkbox"
                checked={showReviewAnnotations}
                onChange={onToggleReviewAnnotations}
              />
              <span>Review Arrows</span>
            </label>
          </div>

          {engineEnabled && (
            <div className="engine-lines-card">
              <div className="engine-lines-head">
                <span className="inline-flex-center">
                  <Activity size={13} /> {engineName}
                  <span className="engine-badge-sf">
                    {engineName === 'Stockfish 19' ? 'NNUE' : 'Exotic'}
                  </span>
                </span>
                <span className="muted-text">
                  {engineThinking
                    ? 'Calculating...'
                    : engineLines[0]
                    ? `Depth ${engineLines[0].depth}`
                    : 'Ready'}
                </span>
              </div>
              {engineLines.length === 0 ? (
                <div className="muted-text small-pad">No legal moves in this position.</div>
              ) : (
                <div className="engine-lines-list">
                  {engineLines.map((line) => (
                    <div key={line.multipv} className="engine-line-row">
                      <span
                        className={`eval-pill ${
                          (line.mateIn !== undefined ? line.mateIn > 0 : line.scoreCp >= 0)
                            ? 'is-pos'
                            : 'is-neg'
                        }`}
                      >
                        {formatScore(line)}
                      </span>
                      <span className="engine-pv-text">{line.pvSan.join(' ')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {currentAnalysis && (
            <div className="move-verdict-card ai-coach-card">
              <div className="verdict-top">
                <span
                  className="verdict-badge"
                  style={{
                    backgroundColor: `${BADGE_META[currentAnalysis.classification].color}22`,
                    color: BADGE_META[currentAnalysis.classification].color,
                    borderColor: `${BADGE_META[currentAnalysis.classification].color}55`,
                  }}
                >
                  {BADGE_META[currentAnalysis.classification].symbol}{' '}
                  {currentAnalysis.moveNumber}
                  {currentAnalysis.color === 'w' ? '.' : '...'} {currentAnalysis.san} is{' '}
                  {BADGE_META[currentAnalysis.classification].label}
                </span>
                <span className="muted-text">
                  {formatEvalCp(currentAnalysis.evalBeforeCp, currentAnalysis.mateBefore)} →{' '}
                  <strong>
                    {formatEvalCp(currentAnalysis.evalAfterCp, currentAnalysis.mateAfter)}
                  </strong>
                </span>
              </div>

              {currentAnalysis.explanation && (
                <div className="ai-coach-explanation">{currentAnalysis.explanation}</div>
              )}

              {currentAnalysis.tacticalMotifs && currentAnalysis.tacticalMotifs.length > 0 && (
                <div className="ai-motif-row">
                  {currentAnalysis.tacticalMotifs.map((motif) => (
                    <span key={motif} className="ai-motif-pill">
                      {motif}
                    </span>
                  ))}
                </div>
              )}

              {currentAnalysis.bestMoveSan &&
                currentAnalysis.bestMoveSan !== currentAnalysis.san && (
                  <div className="verdict-best">
                    Stockfish best move: <strong>{currentAnalysis.bestMoveSan}</strong>
                    {currentAnalysis.bestLineSan && currentAnalysis.bestLineSan.length > 1 && (
                      <span className="muted-text" style={{ marginLeft: 6 }}>
                        ({currentAnalysis.bestLineSan.slice(0, 5).join(' ')})
                      </span>
                    )}
                  </div>
                )}

              {currentAnalysis.coachingTip && (
                <div className="ai-coach-tip">
                  <Lightbulb size={13} /> <span>{currentAnalysis.coachingTip}</span>
                </div>
              )}

              {showReviewAnnotations && (
                <div className="arrow-legend">
                  <span className="legend-dot is-green">Green = Best / Strong</span>
                  <span className="legend-dot is-red">Red/Yellow = Played Error</span>
                  <span className="legend-dot is-blue">Blue = Threat / Target</span>
                </div>
              )}

              <div className="review-nav-row">
                <button
                  type="button"
                  className="btn-xs btn-secondary"
                  disabled={currentPly <= 1}
                  onClick={() => findNextMistakePly(-1)}
                  title="Previous key moment"
                >
                  <ArrowLeft size={12} /> Key
                </button>
                <button
                  type="button"
                  className="btn-xs btn-secondary"
                  disabled={currentPly <= 1}
                  onClick={() => onSelectPly(Math.max(1, currentPly - 1))}
                >
                  <ChevronLeft size={12} /> Prev
                </button>
                <button
                  type="button"
                  className="btn-xs btn-primary"
                  disabled={currentPly >= totalPlies}
                  onClick={() => onSelectPly(Math.min(totalPlies, currentPly + 1))}
                >
                  Next <ChevronRight size={12} />
                </button>
                <button
                  type="button"
                  className="btn-xs btn-secondary"
                  disabled={currentPly >= totalPlies}
                  onClick={() => findNextMistakePly(1)}
                  title="Next mistake or highlight"
                >
                  Key <ArrowRight size={12} />
                </button>
              </div>
            </div>
          )}

          {!currentAnalysis && analyzedMoves.length > 0 && currentPly === 0 && (
            <div className="move-verdict-card ai-coach-card">
              <div className="ai-coach-explanation">
                Game Review ready! Click <strong>Next Move</strong> to walk through Stockfish’s AI
                move-by-move explanations with arrows & highlights.
              </div>
              <div className="review-nav-row">
                <button
                  type="button"
                  className="btn-xs btn-primary"
                  onClick={() => onSelectPly(1)}
                >
                  Start AI Review <ChevronRight size={12} />
                </button>
                <button
                  type="button"
                  className="btn-xs btn-secondary"
                  onClick={() => findNextMistakePly(1)}
                >
                  Jump to First Key Moment <ArrowRight size={12} />
                </button>
              </div>
            </div>
          )}

          <div className="review-actions">
            <button
              type="button"
              className="btn-primary full-width"
              disabled={totalPlies === 0 || reviewProgress !== null}
              onClick={onRunGameReview}
            >
              <Sparkles size={15} />
              {reviewProgress
                ? `Stockfish Reviewing ${reviewProgress.done}/${reviewProgress.total}...`
                : 'Run Stockfish Game Review'}
            </button>
          </div>

          {reviewProgress && (
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round((reviewProgress.done / Math.max(1, reviewProgress.total)) * 100)}%`,
                }}
              />
            </div>
          )}

          {gameSummary && analyzedMoves.length > 0 && (
            <>
              <div className="accuracy-grid">
                <div className="accuracy-card is-white">
                  <span className="acc-label">White Accuracy</span>
                  <strong className="acc-value">{gameSummary.whiteAccuracy}%</strong>
                  {gameSummary.whiteEstElo && (
                    <span className="muted-text" style={{ fontSize: 11 }}>
                      ~{gameSummary.whiteEstElo} Est. Elo
                    </span>
                  )}
                </div>
                <div className="accuracy-card is-black">
                  <span className="acc-label">Black Accuracy</span>
                  <strong className="acc-value">{gameSummary.blackAccuracy}%</strong>
                  {gameSummary.blackEstElo && (
                    <span className="muted-text" style={{ fontSize: 11 }}>
                      ~{gameSummary.blackEstElo} Est. Elo
                    </span>
                  )}
                </div>
              </div>

              {gameSummary.aiReport && (
                <div className="ai-report-card">
                  <div className="staff-row-top">
                    <div className="inline-flex-center" style={{ gap: 6 }}>
                      <Sparkles size={13} color="#a78bfa" />
                      <strong style={{ fontSize: 12.5 }}>{gameSummary.aiReport.headline}</strong>
                    </div>
                    <span className="pill-badge" style={{ fontSize: 10 }}>
                      {gameSummary.aiReport.liveLlm
                        ? `Live ${gameSummary.aiReport.provider.toUpperCase()} AI`
                        : 'GM Neural Coach'}
                    </span>
                  </div>
                  <p className="ai-report-narrative">{gameSummary.aiReport.narrative}</p>
                  {gameSummary.phases && (
                    <div className="phase-grid">
                      {(['opening', 'middlegame', 'endgame'] as const).map((ph) => {
                        const wv = gameSummary.phases!.w[ph];
                        const bv = gameSummary.phases!.b[ph];
                        if (wv === null && bv === null) return null;
                        return (
                          <div key={ph} className="phase-pill">
                            <span>{ph.charAt(0).toUpperCase() + ph.slice(1)}</span>
                            <strong>
                              {wv ?? '—'}% / {bv ?? '—'}%
                            </strong>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {gameSummary.aiReport.takeaways.length > 0 && (
                    <ul className="ai-takeaways-list">
                      {gameSummary.aiReport.takeaways.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                  {gameSummary.criticalPly && (
                    <button
                      type="button"
                      className="btn-xs btn-secondary"
                      onClick={() => onSelectPly(gameSummary.criticalPly!)}
                    >
                      <ArrowRight size={11} /> Jump to Critical Turning Point
                    </button>
                  )}
                </div>
              )}

              <div className="counts-table">
                {(['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder'] as MoveClassification[]).map(
                  (cls) => (
                    <div key={cls} className="count-row">
                      <span className="count-num">{gameSummary.counts.w[cls]}</span>
                      <span
                        className="count-label"
                        style={{ color: BADGE_META[cls].color }}
                      >
                        {BADGE_META[cls].symbol} {BADGE_META[cls].label}
                      </span>
                      <span className="count-num">{gameSummary.counts.b[cls]}</span>
                    </div>
                  )
                )}
              </div>

              <EvalChart
                moves={analyzedMoves}
                currentPly={currentPly}
                onSelectPly={onSelectPly}
              />
            </>
          )}

          <div className="ai-ask-coach-box">
            <div className="staff-row-top">
              <div className="inline-flex-center" style={{ gap: 6 }}>
                <MessageSquare size={13} color="#38bdf8" />
                <strong style={{ fontSize: 12 }}>Ask AI Coach</strong>
              </div>
              <span className="muted-text" style={{ fontSize: 10.5 }}>
                Position Q&A
              </span>
            </div>
            <div className="ai-quick-prompts">
              {[
                'Explain this position',
                'Why is the best move strong?',
                'What is my best plan?',
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn-xs btn-secondary"
                  disabled={coachLoading}
                  onClick={() => handleAskCoach(q)}
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              className="chat-input-row"
              onSubmit={(e) => {
                e.preventDefault();
                handleAskCoach(coachQuestion);
              }}
            >
              <input
                type="text"
                className="text-input"
                placeholder="Ask AI Coach about any move, threat, or plan..."
                value={coachQuestion}
                onChange={(e) => setCoachQuestion(e.target.value)}
              />
              <button
                type="submit"
                className="btn-xs btn-primary"
                disabled={coachLoading || !coachQuestion.trim()}
              >
                <Send size={12} /> {coachLoading ? '...' : 'Ask'}
              </button>
            </form>
            {coachReply && (
              <div className="ai-coach-answer">
                <div className="muted-text" style={{ fontSize: 10.5, marginBottom: 3 }}>
                  Q: {coachReply.question} •{' '}
                  {coachReply.liveLlm ? coachReply.provider.toUpperCase() : 'GM Neural Coach'}
                </div>
                <div>{coachReply.answer}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'openings' && (
        <div className="analysis-section">
          <div className="openings-search-row">
            <Search size={14} />
            <input
              type="text"
              className="text-input"
              placeholder="Search 1,500 openings (e.g. Sicilian, C50, Gambit)..."
              value={openingQuery}
              onChange={(e) => setOpeningQuery(e.target.value)}
            />
          </div>

          <div className="eco-filter-row">
            {(['ALL', 'A', 'B', 'C', 'D', 'E'] as const).map((vol) => (
              <button
                key={vol}
                type="button"
                className={`seg-btn ${ecoFilter === vol ? 'is-active' : ''}`}
                onClick={() => setEcoFilter(vol)}
              >
                {vol === 'ALL' ? `All (${openingsBook.length})` : `ECO ${vol}`}
              </button>
            ))}
          </div>

          <div className="openings-list">
            {openingsBook.length === 0 ? (
              <div className="muted-text small-pad">Loading ECO openings library...</div>
            ) : filteredOpenings.length === 0 ? (
              <div className="muted-text small-pad">No matching openings found.</div>
            ) : (
              filteredOpenings.map((op, idx) => (
                <button
                  key={`${op.e}-${idx}`}
                  type="button"
                  className="opening-row-item"
                  onClick={() => {
                    onLoadPgnOrFen(op.m);
                    setSubTab('engine');
                  }}
                >
                  <div className="opening-row-top">
                    <span className="eco-code-tag">{op.e}</span>
                    <strong>{op.n}</strong>
                  </div>
                  <div className="opening-row-moves">{op.m}</div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {subTab === 'import' && (
        <div className="analysis-section">
          <div className="copy-row">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleCopy('pgn', pgn)}
            >
              {copiedType === 'pgn' ? <Check size={13} /> : <Copy size={13} />}
              {copiedType === 'pgn' ? 'Copied PGN' : 'Copy PGN'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => handleCopy('fen', fen)}
            >
              {copiedType === 'fen' ? <Check size={13} /> : <Copy size={13} />}
              {copiedType === 'fen' ? 'Copied FEN' : 'Copy FEN'}
            </button>
          </div>

          <label className="field-label">Paste PGN or FEN to Analyze</label>
          <textarea
            className="pgn-textarea"
            rows={5}
            placeholder="Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6...) or a FEN string"
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportError(null);
            }}
          />
          {importError && <div className="error-text">{importError}</div>}
          <button
            type="button"
            className="btn-primary full-width"
            onClick={() => {
              const err = onLoadPgnOrFen(importText);
              if (err) setImportError(err);
              else setSubTab('engine');
            }}
          >
            <Play size={14} /> Load Position / Game
          </button>

          <div className="classic-list-head">
            <BookOpen size={13} /> Classic Masterpieces
          </div>
          <div className="classic-list">
            {CLASSIC_GAMES.map((g) => (
              <button
                key={g.id}
                type="button"
                className="classic-item"
                onClick={() => {
                  onLoadPgnOrFen(g.pgn);
                  setSubTab('engine');
                }}
              >
                {g.title}
              </button>
            ))}
          </div>
        </div>
      )}

      {subTab === 'history' && (
        <div className="analysis-section">
          {savedGames.length === 0 ? (
            <div className="empty-state">
              No completed games saved yet. Finish a Bot, Offline, or Online game and it will appear here for analysis!
            </div>
          ) : (
            <div className="history-list">
              {savedGames.map((game) => (
                <div key={game.id} className="history-item">
                  <div
                    className="history-main"
                    onClick={() => {
                      onLoadSavedGame(game);
                      setSubTab('engine');
                    }}
                  >
                    <div className="history-players">
                      <span>{game.whiteName}</span>
                      <span className="muted-text">vs</span>
                      <span>{game.blackName}</span>
                    </div>
                    <div className="history-meta">
                      <span className="result-pill">{game.result}</span>
                      <span>{game.reason}</span>
                      <span>{game.moveCount} moves</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-danger-btn"
                    title="Delete saved game"
                    onClick={() => onDeleteSavedGame(game.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
