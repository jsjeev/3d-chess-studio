export const BOARD_VARIANTS = {
  standard: {
    id: 'standard',
    name: 'Classic Chess',
    description: 'Traditional 8x8 chess starting position.',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
  exotic_clash: {
    id: 'exotic_clash',
    name: 'Exotic Hybrid Clash',
    description: 'Armies armed with Amazons, Archbishops, Chancellors, Dragons, Royal Guards & Nightriders!',
    fen: '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    exoticPieces: {
      a1: { type: 'h', color: 'w' },
      b1: { type: 'a', color: 'w' },
      c1: { type: 'g', color: 'w' },
      d1: { type: 'm', color: 'w' },
      f1: { type: 'd', color: 'w' },
      g1: { type: 'c', color: 'w' },
      h1: { type: 'h', color: 'w' },
      a8: { type: 'h', color: 'b' },
      b8: { type: 'a', color: 'b' },
      c8: { type: 'g', color: 'b' },
      d8: { type: 'm', color: 'b' },
      f8: { type: 'd', color: 'b' },
      g8: { type: 'c', color: 'b' },
      h8: { type: 'h', color: 'b' },
    },
  },
  amazon_boss: {
    id: 'amazon_boss',
    name: 'Amazon Boss Battle',
    description: 'White commands 2 Amazons + 2 Royal Guards against Black’s full classical army!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/4K3 w kq - 0 1',
    exoticPieces: {
      c1: { type: 'g', color: 'w' },
      d1: { type: 'm', color: 'w' },
      f1: { type: 'm', color: 'w' },
      g1: { type: 'g', color: 'w' },
    },
  },
  king_of_the_hill: {
    id: 'king_of_the_hill',
    name: 'King of the Hill',
    description: 'Win by Checkmate OR by marching your King to the center (d4, e4, d5, e5)!',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    exoticPieces: {},
  },
};

export const HILL_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);

export function getVariantConfig(variantId) {
  return BOARD_VARIANTS[variantId] || BOARD_VARIANTS.standard;
}
