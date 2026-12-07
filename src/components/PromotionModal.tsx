import React from 'react';
import { Color, PieceSymbol } from 'chess.js';
import { PieceSvg } from './PieceSvg';

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: Exclude<PieceSymbol, 'p' | 'k'>) => void;
  onCancel: () => void;
}

const PROMO_OPTIONS: { piece: Exclude<PieceSymbol, 'p' | 'k'>; label: string }[] = [
  { piece: 'q', label: 'Queen' },
  { piece: 'r', label: 'Rook' },
  { piece: 'b', label: 'Bishop' },
  { piece: 'n', label: 'Knight' },
];

export const PromotionModal: React.FC<PromotionModalProps> = ({ color, onSelect, onCancel }) => {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="promo-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Promote Pawn</h3>
        <p>Choose a piece for your promoted pawn</p>
        <div className="promo-grid">
          {PROMO_OPTIONS.map((opt) => (
            <button
              key={opt.piece}
              type="button"
              className="promo-choice"
              onClick={() => onSelect(opt.piece)}
            >
              <div className="promo-piece-icon">
                <PieceSvg type={opt.piece} color={color} />
              </div>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
