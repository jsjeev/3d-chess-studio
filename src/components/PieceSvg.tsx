import React, { useContext, useId } from 'react';
import { Color } from 'chess.js';
import { AnyPieceSymbol } from '../../shared/fairyPieces';
import { PieceSkin, TexturePattern } from '../constants/pieceSkins';

const PieceSkinContext = React.createContext<PieceSkin | null>(null);

export const PieceSkinProvider: React.FC<{ skin: PieceSkin | null; children: React.ReactNode }> = ({
  skin,
  children,
}) => <PieceSkinContext.Provider value={skin}>{children}</PieceSkinContext.Provider>;

interface PieceSvgProps {
  type: AnyPieceSymbol;
  color: Color;
  className?: string;
  skinOverride?: PieceSkin | null;
}

function renderSkinPattern(
  patId: string,
  baseColor: string,
  accentColor: string,
  strokeColor: string,
  pattern: TexturePattern
) {
  switch (pattern) {
    case 'wood':
    case 'burl':
      return (
        <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill={baseColor} />
          <path
            d="M0 3 Q6 1 12 3 T18 3 M0 9 Q5 12 10 8 T18 9 M0 15 Q7 13 13 16 T18 15"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.2"
            strokeOpacity="0.65"
          />
          {pattern === 'burl' && (
            <ellipse
              cx="9"
              cy="9"
              rx="4"
              ry="2.2"
              fill="none"
              stroke={strokeColor}
              strokeWidth="0.9"
              strokeOpacity="0.5"
            />
          )}
        </pattern>
      );
    case 'carbon':
    case 'hex_armor':
      return pattern === 'carbon' ? (
        <pattern id={patId} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill={baseColor} />
          <rect x="0" y="0" width="4" height="4" fill={accentColor} fillOpacity="0.38" />
          <rect x="4" y="4" width="4" height="4" fill={strokeColor} fillOpacity="0.32" />
          <line x1="0" y1="4" x2="8" y2="4" stroke={accentColor} strokeWidth="0.6" strokeOpacity="0.5" />
        </pattern>
      ) : (
        <pattern id={patId} width="12" height="10" patternUnits="userSpaceOnUse">
          <rect width="12" height="10" fill={baseColor} />
          <polygon
            points="6,0 12,3 12,7 6,10 0,7 0,3"
            fill="none"
            stroke={accentColor}
            strokeWidth="1"
            strokeOpacity="0.7"
          />
        </pattern>
      );
    case 'marble':
    case 'damascus':
      return (
        <pattern id={patId} width="20" height="20" patternUnits="userSpaceOnUse">
          <rect width="20" height="20" fill={baseColor} />
          <path
            d="M0 2 C6 8, 12 4, 20 12 M2 20 C8 12, 14 17, 20 5 M0 14 Q9 9 18 18"
            fill="none"
            stroke={accentColor}
            strokeWidth={pattern === 'damascus' ? '1.3' : '1.1'}
            strokeOpacity="0.62"
          />
          <path
            d="M4 0 Q10 10 6 20"
            fill="none"
            stroke={strokeColor}
            strokeWidth="0.7"
            strokeOpacity="0.4"
          />
        </pattern>
      );
    case 'crystal':
    case 'stained_glass':
    case 'frost':
      return (
        <pattern id={patId} width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill={baseColor} />
          <polygon points="0,0 8,0 4,8" fill={accentColor} fillOpacity="0.36" />
          <polygon points="8,0 16,0 12,8" fill="#ffffff" fillOpacity="0.28" />
          <polygon points="4,8 12,8 8,16" fill={strokeColor} fillOpacity="0.26" />
          <path
            d="M0 0 L8 16 L16 0 M0 8 L16 8"
            stroke="#ffffff"
            strokeWidth="0.7"
            strokeOpacity="0.55"
            fill="none"
          />
        </pattern>
      );
    case 'neon':
    case 'matrix':
    case 'lightning':
      return (
        <pattern id={patId} width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill={baseColor} />
          {pattern === 'matrix' ? (
            <>
              <rect x="2" y="1" width="2" height="5" fill={accentColor} fillOpacity="0.85" />
              <rect x="7" y="6" width="2" height="6" fill={accentColor} fillOpacity="0.75" />
              <rect x="11" y="2" width="2" height="4" fill="#ffffff" fillOpacity="0.6" />
            </>
          ) : (
            <>
              <path
                d="M0 7 L5 7 L8 2 L14 2 M7 14 L7 9 L12 9"
                fill="none"
                stroke={accentColor}
                strokeWidth="1.2"
                strokeOpacity="0.85"
              />
              <circle cx="8" cy="2" r="1.3" fill="#ffffff" />
            </>
          )}
        </pattern>
      );
    case 'galaxy':
      return (
        <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill={baseColor} />
          <circle cx="9" cy="9" r="7" fill={accentColor} fillOpacity="0.26" />
          <circle cx="4" cy="5" r="1" fill="#ffffff" />
          <circle cx="14" cy="4" r="0.8" fill={accentColor} />
          <circle cx="12" cy="13" r="1.2" fill="#ffffff" />
          <circle cx="5" cy="14" r="0.7" fill={accentColor} />
        </pattern>
      );
    case 'flame':
      return (
        <linearGradient id={patId} x1="0" y1="1" x2="0.2" y2="0">
          <stop offset="0%" stopColor={accentColor} />
          <stop offset="55%" stopColor={baseColor} />
          <stop offset="100%" stopColor={strokeColor} />
        </linearGradient>
      );
    case 'dragonscale':
    case 'art_deco':
    case 'celtic':
      return (
        <pattern id={patId} width="12" height="10" patternUnits="userSpaceOnUse">
          <rect width="12" height="10" fill={baseColor} />
          <path
            d="M0 10 A6 6 0 0 1 12 10 M-6 5 A6 6 0 0 1 6 5 M6 5 A6 6 0 0 1 18 5"
            fill="none"
            stroke={accentColor}
            strokeWidth="1.15"
            strokeOpacity="0.78"
          />
        </pattern>
      );
    case 'halftone':
      return (
        <pattern id={patId} width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="8" fill={baseColor} />
          <circle cx="2" cy="2" r="1.3" fill={accentColor} fillOpacity="0.65" />
          <circle cx="6" cy="6" r="1.3" fill={accentColor} fillOpacity="0.65" />
        </pattern>
      );
    case 'metallic':
      return (
        <linearGradient id={patId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={baseColor} />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="55%" stopColor={accentColor} />
          <stop offset="100%" stopColor={baseColor} />
        </linearGradient>
      );
    default:
      // prism & godforge iridescent mythic filigree
      return (
        <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill={baseColor} />
          <path d="M0 18 L18 0" stroke="#38bdf8" strokeWidth="2.5" strokeOpacity="0.45" />
          <path d="M-6 12 L12 -6" stroke="#f472b6" strokeWidth="2.5" strokeOpacity="0.4" />
          <path d="M6 24 L24 6" stroke={accentColor} strokeWidth="2.8" strokeOpacity="0.6" />
          <circle cx="9" cy="9" r="3" fill="none" stroke="#ffffff" strokeWidth="0.9" strokeOpacity="0.8" />
        </pattern>
      );
  }
}

export const PieceSvg: React.FC<PieceSvgProps> = ({
  type,
  color,
  className = '',
  skinOverride,
}) => {
  const ctxSkin = useContext(PieceSkinContext);
  const skin = skinOverride !== undefined ? skinOverride : ctxSkin;
  const uid = useId().replace(/:/g, '');
  const baseFill = skin
    ? color === 'w'
      ? skin.whiteColor
      : skin.blackColor
    : color === 'w'
    ? '#f8f4ec'
    : '#1e222b';
  const stroke = skin
    ? color === 'w'
      ? skin.whiteStroke
      : skin.blackStroke
    : color === 'w'
    ? '#27272a'
    : '#e2e8f0';
  const detailStroke = skin
    ? skin.accentColor
    : color === 'w'
    ? '#3f3f46'
    : '#cbd5e1';

  const patId = `pat-${uid}`;
  const fill = skin ? `url(#${patId})` : baseFill;
  const hasGlow = Boolean(skin && (skin.emissiveIntensity || 0) >= 0.3);

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      style={{
        width: '100%',
        height: '100%',
        display: 'block',
        pointerEvents: 'none',
        filter: hasGlow && skin ? `drop-shadow(0 0 2.5px ${skin.accentColor})` : undefined,
      }}
    >
      {skin && (
        <defs>
          {renderSkinPattern(patId, baseFill, skin.accentColor, stroke, skin.pattern)}
        </defs>
      )}
      {type === 'p' && (
        <path
          d="M 22.5,9 C 19.5,9 17.5,11.5 17.5,14 C 17.5,15.8 18.4,17.4 19.8,18.3 C 17.2,19.7 15.6,22.4 15.6,25.5 C 15.6,27.7 16.5,29.6 17.9,31 C 14.9,32.2 12,34.5 12,38.5 L 33,38.5 C 33,34.5 30.1,32.2 27.1,31 C 28.5,29.6 29.4,27.7 29.4,25.5 C 29.4,22.4 27.8,19.7 25.2,18.3 C 26.6,17.4 27.5,15.8 27.5,14 C 27.5,11.5 25.5,9 22.5,9 z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 9,39 L 36,39 L 36,36 L 9,36 L 9,39 z" />
          <path d="M 12,36 L 12,32 L 33,32 L 33,36 L 12,36 z" />
          <path d="M 11,14 L 11,9 L 15,9 L 15,11 L 20,11 L 20,9 L 25,9 L 25,11 L 30,11 L 30,9 L 34,9 L 34,14" />
          <path d="M 34,14 L 31,17 L 14,17 L 11,14" />
          <path d="M 31,17 L 31,29.5 L 14,29.5 L 14,17" />
          <path d="M 31,29.5 L 32.5,32 L 12.5,32 L 14,29.5" />
          <path d="M 11,14 L 34,14" />
        </g>
      )}

      {type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 22,10 C 32.5,11 38.5,18 38,39 L 15,39 C 15,30 25,32.5 23,18" />
          <path d="M 24,18 C 24.38,20.91 18.45,25.37 16,27 C 13,29 13.18,31.34 11,31 C 9.958,30.06 12.41,27.96 11,28 C 10,28 11.19,29.23 10,30 C 9,30 5.997,31 6,26 C 6,24 12,14 12,14 C 12,14 13.89,12.1 14,10.5 C 13.27,9.506 13.5,8.5 13.5,7.5 C 14.5,6.5 16.5,10 16.5,10 L 18.5,10 C 18.5,10 19.28,8.008 21,7 C 22,7 22,10 22,10" />
          <circle cx="15" cy="15.5" r="1.1" fill={detailStroke} stroke="none" />
          <path d="M 9.5,25.5 A 0.5,0.5 0 1,1 8.5,25.5" fill={detailStroke} stroke="none" />
        </g>
      )}

      {type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 9,36 C 12.39,35.03 19.11,36.43 22.5,34 C 25.89,36.43 32.61,35.03 36,36 C 36,36 37.65,36.54 39,38 C 38.32,38.97 37.35,38.99 36,38.5 C 32.61,37.53 25.89,38.96 22.5,37.5 C 19.11,38.96 12.39,37.53 9,38.5 C 7.646,38.99 6.677,38.97 6,38 C 7.354,36.06 9,36 9,36 z" />
          <path d="M 15,32 C 17.5,34.5 27.5,34.5 30,32 C 30.5,30.5 30,30 30,30 C 30,27.5 27.5,26 27.5,26 C 33,24.5 33.5,14.5 22.5,10.5 C 11.5,14.5 12,24.5 17.5,26 C 17.5,26 15,27.5 15,30 C 15,30 14.5,30.5 15,32 z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M 17.5,26 L 27.5,26 M 15,30 L 30,30 M 22.5,15.5 L 22.5,20.5 M 20,18 L 25,18" stroke={detailStroke} fill="none" />
        </g>
      )}

      {type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.2" />
          <circle cx="14" cy="9" r="2.2" />
          <circle cx="22.5" cy="8" r="2.2" />
          <circle cx="31" cy="9" r="2.2" />
          <circle cx="39" cy="12" r="2.2" />
          <path d="M 9,26 C 17.5,24.5 30,24.5 36,26 L 38.5,13.5 L 31,25 L 30.7,10.9 L 25.5,24.5 L 22.5,10 L 19.5,24.5 L 14.3,10.9 L 14,25 L 6.5,13.5 L 9,26 z" />
          <path d="M 9,26 C 9,28 10.5,28 11.5,30 C 12.5,31.5 12.5,31 12,33.5 C 10.5,34.5 10.5,36 10.5,36 C 9,37.5 11,38.5 11,38.5 C 17.5,39.5 27.5,39.5 34,38.5 C 34,38.5 35.5,37.5 34,36 C 34,36 34.5,34.5 33,33.5 C 32.5,31 32.5,31.5 33.5,30 C 34.5,28 36,28 36,26 C 27.5,24.5 17.5,24.5 9,26 z" />
          <path d="M 11.5,30 C 15,29 30,29 33.5,30" stroke={detailStroke} fill="none" />
          <path d="M 12,33.5 C 18,32.5 27,32.5 33,33.5" stroke={detailStroke} fill="none" />
        </g>
      )}

      {type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 22.5,11.63 L 22.5,6" stroke={stroke} />
          <path d="M 20,8 L 25,8" stroke={stroke} />
          <path d="M 22.5,25 C 22.5,25 27,17.5 25.5,14.5 C 25.5,14.5 24.5,12 22.5,12 C 20.5,12 19.5,14.5 19.5,14.5 C 18,17.5 22.5,25 22.5,25" />
          <path d="M 11.5,37 C 17,40.5 27,40.5 32.5,37 L 32.5,30 C 32.5,30 41.5,25.5 38.5,19.5 C 34.5,13 25,16 22.5,23.5 L 22.5,27 L 22.5,23.5 C 19,16 9.5,13 6.5,19.5 C 3.5,25.5 11.5,29.5 11.5,29.5 L 11.5,37 z" />
          <path d="M 11.5,30 C 17,27 27,27 32.5,30" stroke={detailStroke} fill="none" />
          <path d="M 11.5,33.5 C 17,30.5 27,30.5 32.5,33.5" stroke={detailStroke} fill="none" />
          <path d="M 11.5,37 C 17,34 27,34 32.5,37" stroke={detailStroke} fill="none" />
        </g>
      )}

      {/* Exotic Hybrid Pieces */}
      {type === 'a' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Archbishop: Knight + Bishop (Horse head + mitre cross) */}
          <path d="M 22,12 C 32,13 38,20 37,39 L 13,39 C 13,31 23,32 22,20" />
          <path d="M 23,20 C 23,23 18,26 15,28 C 12,30 11,31 10,27 C 9,23 14,15 17,12 L 22.5,5 L 28,12" />
          <circle cx="22.5" cy="4.5" r="2.2" fill="#38bdf8" stroke={stroke} />
          <path d="M 20.5,10.5 L 24.5,10.5 M 22.5,8.5 L 22.5,12.5" stroke={detailStroke} fill="none" />
        </g>
      )}

      {type === 'c' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Chancellor: Rook + Knight (Battlement base + horse crest) */}
          <path d="M 10,39 L 35,39 L 35,35 L 32,32 L 32,23 L 13,23 L 13,32 L 10,35 Z" />
          <path d="M 12,23 L 12,18 L 16,18 L 16,20 L 21,20 L 21,18 L 26,18 L 26,20 L 33,20 L 33,23" />
          <path d="M 17,20 C 17,14 21,8 26,7 L 28,10 L 32,12 C 32,15 28,17 26,18 L 26,20" fill="#fbbf24" fillOpacity="0.25" />
          <path d="M 17,20 C 17,14 21,8 26,7 L 28,10 L 32,12 C 32,15 28,17 26,18" />
        </g>
      )}

      {type === 'm' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Amazon: Queen + Knight (Royal crown + horse crest) */}
          <circle cx="8" cy="14" r="2" fill="#22d3ee" />
          <circle cx="37" cy="14" r="2" fill="#22d3ee" />
          <circle cx="22.5" cy="5.5" r="2.3" fill="#fbbf24" />
          <path d="M 10,38 L 35,38 L 33,29 L 36,16 L 28,24 L 22.5,8 L 17,24 L 9,16 L 12,29 Z" />
          <path d="M 18,24 C 19,17 23,12 27,13 C 29,15 27,19 24,22" stroke={detailStroke} />
        </g>
      )}

      {type === 'g' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Royal Guard: King + Rook (Castle tower + cross) */}
          <path d="M 22.5,5 L 22.5,12 M 19.5,8 L 25.5,8" />
          <path d="M 11,39 L 34,39 L 34,35 L 31,32 L 31,18 L 14,18 L 14,32 L 11,35 Z" />
          <path d="M 12,18 L 12,12 L 17,12 L 17,14.5 L 28,14.5 L 28,12 L 33,12 L 33,18 Z" />
          <path d="M 14,26 L 31,26" stroke={detailStroke} fill="none" />
        </g>
      )}

      {type === 'u' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Centaur: King + Knight (Horse + King cross) */}
          <path d="M 22.5,4 L 22.5,10 M 20,6.5 L 25,6.5" />
          <path d="M 22,11 C 32,12 37.5,19 37,39 L 14,39 C 14,30 24,32 22,19" />
          <path d="M 23,19 C 22,23 17,26 14,28 C 11,30 10,30 9,26 C 8,22 14,13 19,11 Z" />
        </g>
      )}

      {type === 'd' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Dragon: King + Bishop (Winged mitre + cross) */}
          <path d="M 22.5,4.5 L 22.5,10 M 20,7 L 25,7" />
          <path d="M 14,24 L 6,16 L 10,29 Z" />
          <path d="M 31,24 L 39,16 L 35,29 Z" />
          <path d="M 13,38 L 32,38 L 29,30 C 31,23 28,14 22.5,11 C 17,14 14,23 16,30 Z" />
          <path d="M 19,22 L 26,22 M 22.5,18.5 L 22.5,25.5" stroke={detailStroke} fill="none" />
        </g>
      )}

      {type === 'h' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {/* Nightrider: Twin-horned Super-Knight */}
          <path d="M 23,11 C 33,12 38,19 37,39 L 14,39 C 14,30 24,32 22,19" />
          <path d="M 23,19 C 22,23 17,26 14,28 C 10,30 9,29 8,24 C 8,19 14,11 19,10 L 16,5 L 21,9 L 25,5 L 24,11" />
          <path d="M 31,20 L 36,15 L 34,25" stroke="#38bdf8" fill="none" />
        </g>
      )}
    </svg>
  );
};
