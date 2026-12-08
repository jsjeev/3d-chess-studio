import React, { useMemo, useState } from 'react';
import { Bot, CheckCircle2, Coins, Cpu, Play, Trophy, X } from 'lucide-react';
import { BotGroup, CHESSCOM_BOTS, ChessComBotProfile } from '../constants/botsCatalog';

interface BotArenaModalProps {
  selectedBotId: string;
  defeatedBotIds: string[];
  onSelectBot: (bot: ChessComBotProfile) => void;
  onClose: () => void;
}

const GROUPS: ('All' | BotGroup)[] = [
  'All',
  'Adaptive & Beginners',
  'Club Challengers',
  'Masters & Coaches',
  'Stockfish 19 Bosses',
  'Variant Specialists',
];

export const BotArenaModal: React.FC<BotArenaModalProps> = ({
  selectedBotId,
  defeatedBotIds,
  onSelectBot,
  onClose,
}) => {
  const [group, setGroup] = useState<'All' | BotGroup>('All');

  const visibleBots = useMemo(
    () => CHESSCOM_BOTS.filter((b) => group === 'All' || b.group === group),
    [group]
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="dialog-modal wide-modal"
        style={{ width: 'min(760px, 96vw)', maxHeight: '88vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-header">
          <div className="inline-flex-center">
            <Bot size={18} color="#81b64c" />
            <h3 style={{ margin: 0 }}>Play Bots Arena</h3>
            <span className="pill-badge">
              <Trophy size={11} /> {defeatedBotIds.length}/{CHESSCOM_BOTS.length} Beaten
            </span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div className="shop-category-pills">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              className={`seg-btn ${group === g ? 'is-active' : ''}`}
              onClick={() => setGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="bot-arena-grid">
          {visibleBots.map((bot) => {
            const defeated = defeatedBotIds.includes(bot.id);
            const active = selectedBotId === bot.id;
            return (
              <div
                key={bot.id}
                className={`bot-profile-card ${active ? 'is-selected' : ''} ${
                  defeated ? 'is-defeated' : ''
                }`}
              >
                <div className="bot-card-top">
                  <div className="bot-avatar-badge">{bot.avatarEmoji}</div>
                  <div className="bot-card-meta">
                    <div className="bot-name-row">
                      <strong>
                        {bot.flag} {bot.name}
                      </strong>
                      {defeated && (
                        <span className="bot-beaten-pill">
                          <CheckCircle2 size={11} /> Beaten
                        </span>
                      )}
                    </div>
                    <div className="bot-elo-line">
                      <span>{bot.elo} Elo</span>
                      {bot.useStockfish && (
                        <span className="engine-badge-sf">
                          <Cpu size={9} /> SF19
                        </span>
                      )}
                      {bot.recommendedVariant && (
                        <span className="eco-code-tag">{bot.recommendedVariant.replace(/_/g, ' ')}</span>
                      )}
                    </div>
                  </div>
                </div>

                <p className="muted-text" style={{ margin: 0 }}>
                  {bot.tagline}
                </p>
                <div className="bot-quote">{bot.quote}</div>

                <button
                  type="button"
                  className={`btn-xs full-width ${active ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    onSelectBot(bot);
                    onClose();
                  }}
                >
                  <Play size={12} /> Challenge (+<Coins size={11} /> {bot.coinReward})
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
