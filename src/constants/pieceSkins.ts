export type TexturePattern =
  | 'wood'
  | 'burl'
  | 'marble'
  | 'metallic'
  | 'crystal'
  | 'neon'
  | 'matrix'
  | 'galaxy'
  | 'carbon'
  | 'hex_armor'
  | 'flame'
  | 'frost'
  | 'lightning'
  | 'damascus'
  | 'stained_glass'
  | 'art_deco'
  | 'celtic'
  | 'halftone'
  | 'dragonscale'
  | 'godforge'
  | 'prism';

export type SkinCategory =
  | 'Woodcraft'
  | 'Precious Metals'
  | 'Gemstones & Crystal'
  | 'Neon & Cyber'
  | 'Galaxy & Cosmic'
  | 'Marble & Stone'
  | 'Elemental Forces'
  | 'Carbon & Tech'
  | 'Artisan & Mosaic'
  | 'Tournament Legends'
  | 'Secret Mythic';

export interface PieceSkin {
  id: string;
  name: string;
  category: SkinCategory;
  description: string;
  price: number;
  isSecret?: boolean;
  whiteColor: string;
  whiteStroke: string;
  blackColor: string;
  blackStroke: string;
  accentColor: string;
  pattern: TexturePattern;
  roughness: number;
  metalness: number;
  emissiveIntensity?: number;
}

type RawDef = [
  id: string,
  name: string,
  whiteColor: string,
  whiteStroke: string,
  blackColor: string,
  accentColor: string,
  price: number,
  patternOverride?: TexturePattern
];

function buildGroup(
  category: SkinCategory,
  defaultPattern: TexturePattern,
  roughness: number,
  metalness: number,
  emissiveIntensity: number,
  rows: RawDef[],
  isSecret = false
): PieceSkin[] {
  return rows.map(([id, name, whiteColor, whiteStroke, blackColor, accentColor, price, pat]) => {
    const pattern = pat || defaultPattern;
    return {
      id,
      name,
      category,
      description: `${category} • ${pattern.replace('_', ' ')} finish`,
      price,
      isSecret,
      whiteColor,
      whiteStroke,
      blackColor,
      blackStroke: accentColor,
      accentColor,
      pattern,
      roughness,
      metalness,
      emissiveIntensity,
    };
  });
}

// 100 Public Piece Textures across 10 Categories + 10 Secret Mythic Skins (Co-Owner, Owner & God exclusive)
export const PUBLIC_PIECE_SKINS: PieceSkin[] = [
  ...buildGroup('Woodcraft', 'wood', 0.42, 0.08, 0, [
    ['classic-boxwood', 'Classic Staunton Boxwood', '#f6f0e2', '#2b2620', '#231f1b', '#c29b61', 0, 'wood'],
    ['walnut-carved', 'Royal Walnut Burl', '#ebd5b3', '#422814', '#4e2b14', '#d99b52', 50, 'burl'],
    ['crimson-rosewood', 'Crimson Rosewood', '#f3dcd4', '#5c1816', '#5e1416', '#f28b7d', 80, 'wood'],
    ['bamboo-zen', 'Golden Bamboo Zen', '#f3ecc2', '#4a4319', '#3f4a1c', '#a3c962', 80, 'art_deco'],
    ['driftwood-ash', 'Nordic Driftwood', '#e8e4da', '#45423b', '#524e45', '#b8ab96', 100, 'wood'],
    ['ebony-ivory', 'Ivory & Gabon Ebony', '#fcfaf2', '#26211d', '#141210', '#d4b475', 120, 'burl'],
    ['cherry-blossom-wood', 'Sakura Cherrywood', '#ffe9ef', '#63283c', '#5b283a', '#ff8fb8', 140, 'stained_glass'],
    ['mahogany-imperial', 'Imperial Mahogany', '#f2cfb8', '#4d1e0c', '#451a0a', '#df854e', 150, 'burl'],
    ['nordic-pine', 'Fjord Carved Pine', '#f5eedc', '#3c4028', '#343b2c', '#98b473', 160, 'celtic'],
    ['smoked-oak', 'Smoked Barrel Oak', '#dfd5c3', '#2e2923', '#26211d', '#c49a6c', 180, 'wood'],
  ]),
  ...buildGroup('Precious Metals', 'metallic', 0.16, 0.88, 0.06, [
    ['brushed-silver', 'Brushed Sterling Silver', '#eef2f6', '#334155', '#475569', '#e2e8f0', 150, 'metallic'],
    ['bronze-age', 'Spartan Hammered Bronze', '#f2cfa3', '#523418', '#52361b', '#f59e0b', 180, 'damascus'],
    ['rose-gold', 'Champagne Rose Gold', '#ffe2da', '#7c2d3b', '#6b2937', '#fb7185', 220, 'metallic'],
    ['platinum-chrome', 'Mirror Platinum Chrome', '#f8fafc', '#1e293b', '#334155', '#f8fafc', 260, 'metallic'],
    ['titanium-matte', 'Aerospace Titanium', '#cbd5e1', '#1f2937', '#1e2430', '#60a5fa', 280, 'carbon'],
    ['copper-patina', 'Oxidized Copper & Teal', '#fbd0b5', '#522510', '#134e4a', '#2dd4bf', 300, 'marble'],
    ['sterling-mirror', 'Pure Mercury Silver', '#ffffff', '#0f172a', '#27303f', '#93c5fd', 320, 'crystal'],
    ['brass-steampunk', 'Clockwork Brass', '#fde68a', '#634309', '#452b05', '#fbbf24', 340, 'art_deco'],
    ['gunmetal-steel', 'Forged Gunmetal', '#d1d5db', '#111827', '#18181b', '#f97316', 360, 'hex_armor'],
    ['gilded-sovereign', '24K Sovereign Gold', '#fef08a', '#78350f', '#3b2506', '#fde047', 450, 'damascus'],
  ]),
  ...buildGroup('Gemstones & Crystal', 'crystal', 0.08, 0.28, 0.22, [
    ['emerald-cut', 'Faceted Emerald Gem', '#d1fae5', '#065f46', '#064e3b', '#34d399', 240, 'crystal'],
    ['sapphire-deep', 'Royal Ceylon Sapphire', '#dbeafe', '#1e3a8a', '#172554', '#60a5fa', 260, 'crystal'],
    ['ruby-royale', 'Pigeon Blood Ruby', '#ffe4e6', '#881337', '#580a23', '#fb7185', 280, 'crystal'],
    ['amethyst-geode', 'Amethyst Geode Prism', '#f3e8ff', '#581c87', '#3b0764', '#c084fc', 300, 'stained_glass'],
    ['quartz-translucent', 'Frosted Clear Quartz', '#f8fafc', '#475569', '#334155', '#38bdf8', 320, 'frost'],
    ['diamond-ice', 'Blue Diamond Cut', '#e0f2fe', '#0369a1', '#0c4a6e', '#7dd3fc', 380, 'crystal'],
    ['amber-honey', 'Prehistoric Baltic Amber', '#fef3c7', '#92400e', '#78350f', '#f59e0b', 390, 'burl'],
    ['jade-imperial', 'Dynasty Green Jade', '#dcfce7', '#14532d', '#144428', '#4ade80', 420, 'marble'],
    ['topaz-sunset', 'Imperial Sunset Topaz', '#ffedd5', '#9a3412', '#7c2d12', '#fb923c', 450, 'crystal'],
    ['opal-prismatic', 'Australian Fire Opal', '#fdf4ff', '#6b21a8', '#312e81', '#e879f9', 500, 'prism'],
  ]),
  ...buildGroup('Neon & Cyber', 'neon', 0.18, 0.58, 0.58, [
    ['cyber-cyan', 'Cyberpunk Tron Cyan', '#cffafe', '#0e7490', '#083344', '#22d3ee', 250, 'neon'],
    ['synthwave-pink', 'Synthwave Hot Magenta', '#fce7f3', '#9d174d', '#4a044e', '#f472b6', 280, 'halftone'],
    ['matrix-phosphor', 'Matrix Code Phosphor', '#dcfce7', '#15803d', '#052e16', '#4ade80', 300, 'matrix'],
    ['arcade-voltage', 'Arcade Electric Yellow', '#fef9c3', '#a16207', '#1f2937', '#facc15', 320, 'lightning'],
    ['hologram-grid', 'Holo-Lattice Blue', '#e0e7ff', '#3730a3', '#1e1b4b', '#818cf8', 350, 'hex_armor'],
    ['plasma-indigo', 'Plasma Arc Reactor', '#ede9fe', '#5b21b6', '#2e1065', '#a78bfa', 370, 'neon'],
    ['laser-lime', 'Acid Laser Vector', '#ecfccb', '#3f6212', '#1a2e05', '#a3e635', 390, 'matrix'],
    ['ultraviolet-pulse', 'UV Overdrive', '#fae8ff', '#86198f', '#3b0764', '#e879f9', 410, 'lightning'],
    ['vaporwave-coral', 'Sunset Vapor Coral', '#ffe4e6', '#be123c', '#31102f', '#fb7185', 430, 'art_deco'],
    ['rgb-prism-core', 'Overclocked Hyper Neon', '#e0f2fe', '#0284c7', '#090d16', '#38bdf8', 520, 'prism'],
  ]),
  ...buildGroup('Galaxy & Cosmic', 'galaxy', 0.22, 0.44, 0.36, [
    ['stardust-nebula', 'Orion Stardust Nebula', '#e0e7ff', '#312e81', '#1e1b4b', '#818cf8', 300, 'galaxy'],
    ['solar-flare', 'Solar Corona Flare', '#fef3c7', '#9a3412', '#450a0a', '#fb923c', 330, 'flame'],
    ['moonstone-crater', 'Lunar Regolith Crates', '#f1f5f9', '#475569', '#1e293b', '#94a3b8', 350, 'halftone'],
    ['saturn-rings', 'Saturn Gold Rings', '#fef08a', '#854d0e', '#292524', '#facc15', 380, 'art_deco'],
    ['supernova-violet', 'Violet Supernova', '#f5d0fe', '#701a75', '#2e1065', '#d946ef', 420, 'galaxy'],
    ['andromeda-dust', 'Andromeda Deep Starfield', '#dbeafe', '#1e40af', '#0f172a', '#60a5fa', 450, 'galaxy'],
    ['aurora-borealis', 'Northern Lights Aurora', '#d1fae5', '#047857', '#064e3b', '#34d399', 480, 'damascus'],
    ['eclipse-shadow', 'Total Solar Eclipse', '#f8fafc', '#18181b', '#09090b', '#fbbf24', 510, 'prism'],
    ['comet-tail', 'Halley Comet Ice', '#cffafe', '#155e75', '#0c4a6e', '#67e8f9', 540, 'frost'],
    ['quantum-blue', 'Quantum Horizon Sphere', '#e0f2fe', '#1d4ed8', '#020617', '#38bdf8', 600, 'neon'],
  ]),
  ...buildGroup('Marble & Stone', 'marble', 0.24, 0.1, 0, [
    ['carrara-classic', 'Italian Carrara Vein', '#f8fafc', '#334155', '#1e293b', '#94a3b8', 120, 'marble'],
    ['nero-marquina', 'Nero Marquina Black', '#f1f5f9', '#0f172a', '#111827', '#f8fafc', 160, 'marble'],
    ['jade-serpent', 'Serpentine Green Marble', '#ecfdf5', '#065f46', '#064e3b', '#34d399', 200, 'marble'],
    ['volcanic-basalt', 'Icelandic Basalt Rock', '#e2e8f0', '#27272a', '#18181b', '#f97316', 220, 'flame'],
    ['sandstone-temple', 'Petra Rose Sandstone', '#fde68a', '#78350f', '#7c2d12', '#f59e0b', 240, 'damascus'],
    ['alabaster-glow', 'Roman Alabaster', '#fffbeb', '#78716c', '#57534e', '#d6d3d1', 260, 'burl'],
    ['granite-speckled', 'Alpine Speckled Granite', '#f4f4f5', '#3f3f46', '#27272a', '#a1a1aa', 280, 'halftone'],
    ['terracotta-clay', 'Roman Terracotta', '#fed7aa', '#7c2d12', '#7c2d12', '#ea580c', 290, 'celtic'],
    ['slate-storm', 'Welsh Thunder Slate', '#e2e8f0', '#1e293b', '#0f172a', '#64748b', 310, 'lightning'],
    ['travertine-gold', 'Byzantine Gold Marble', '#fef9c3', '#713f12', '#422006', '#eab308', 360, 'marble'],
  ]),
  ...buildGroup('Elemental Forces', 'flame', 0.25, 0.24, 0.38, [
    ['inferno-magma', 'Volcanic Magma Core', '#ffedd5', '#9a3412', '#450a0a', '#f97316', 280, 'flame'],
    ['glacier-frost', 'Arctic Glacier Frost', '#ecfeff', '#0e7490', '#164e63', '#67e8f9', 300, 'frost'],
    ['lightning-strike', 'Zeus Lightning Bolt', '#fef9c3', '#854d0e', '#1e1b4b', '#fde047', 340, 'lightning'],
    ['toxic-acid', 'Venom Acid Isotope', '#ecfccb', '#3f6212', '#052e16', '#84cc16', 360, 'dragonscale'],
    ['ocean-abyss', 'Mariana Deep Trench', '#dbeafe', '#1e3a8a', '#082f49', '#38bdf8', 380, 'damascus'],
    ['wind-tempest', 'Cyclone Zephyr Mist', '#f1f5f9', '#475569', '#1e293b', '#cbd5e1', 400, 'frost'],
    ['desert-mirage', 'Sahara Dune Heat', '#fef3c7', '#92400e', '#451a03', '#fbbf24', 420, 'flame'],
    ['thunderhead', 'Stormcloud Anvil', '#e2e8f0', '#334155', '#18181b', '#a855f7', 450, 'lightning'],
    ['frostbite-blue', 'Permafrost Crystal', '#e0f2fe', '#075985', '#0c4a6e', '#7dd3fc', 470, 'crystal'],
    ['wildfire-ember', 'Phoenix Wildfire Ash', '#fee2e2', '#991b1b', '#27272a', '#ef4444', 520, 'dragonscale'],
  ]),
  ...buildGroup('Carbon & Tech', 'carbon', 0.24, 0.68, 0.14, [
    ['carbon-fiber', 'Formula 1 Carbon Weave', '#e4e4e7', '#18181b', '#09090b', '#a1a1aa', 220, 'carbon'],
    ['kevlar-weave', 'Ballistic Gold Kevlar', '#fef3c7', '#713f12', '#27272a', '#eab308', 260, 'carbon'],
    ['circuitry-gold', 'Motherboard Gold Trace', '#dcfce7', '#14532d', '#064e3b', '#fbbf24', 300, 'neon'],
    ['brushed-alloy', 'MacBook Anodized Silver', '#f8fafc', '#334155', '#3f3f46', '#cbd5e1', 320, 'metallic'],
    ['anodized-cobalt', 'Cobalt Machined CNC', '#dbeafe', '#1d4ed8', '#172554', '#60a5fa', 350, 'metallic'],
    ['ceramic-porcelain', 'Space Shuttle Ceramic', '#ffffff', '#27272a', '#18181b', '#38bdf8', 380, 'hex_armor'],
    ['printed-matte', 'Stealth Polymer Matte', '#e5e7eb', '#1f2937', '#111827', '#9ca3af', 400, 'carbon'],
    ['fiberglass-mesh', 'Aero Composite Mesh', '#f1f5f9', '#334155', '#0f172a', '#38bdf8', 420, 'matrix'],
    ['hexagon-armor', 'Exo-Suit Hex Plating', '#d1d5db', '#111827', '#1f2937', '#34d399', 460, 'hex_armor'],
    ['nano-hex', 'Nanotech Stealth Grid', '#e2e8f0', '#020617', '#090d16', '#22d3ee', 540, 'hex_armor'],
  ]),
  ...buildGroup('Artisan & Mosaic', 'damascus', 0.26, 0.35, 0.08, [
    ['damascus-steel', 'Folded Damascus Blade', '#f1f5f9', '#1e293b', '#1e293b', '#94a3b8', 320, 'damascus'],
    ['tiffany-glass', 'Stained Cathedral Glass', '#fef9c3', '#1e3a8a', '#164e63', '#f472b6', 350, 'stained_glass'],
    ['origami-paper', 'Washi Folded Paper', '#fff1f2', '#9f1239', '#334155', '#fda4af', 360, 'crystal'],
    ['origami-gold', 'Kintsugi Gold Seam', '#fafaf9', '#292524', '#1c1917', '#fbbf24', 420, 'marble'],
    ['pop-art-halftone', 'Comic Pop Halftone', '#fef08a', '#991b1b', '#1e3a8a', '#f43f5e', 440, 'halftone'],
    ['chalkboard-sketch', 'Slate Chalk Sketch', '#f4f4f5', '#27272a', '#18181b', '#fde047', 450, 'matrix'],
    ['watercolor-pastel', 'Parisian Pastel Wash', '#fdf2f8', '#6b21a8', '#312e81', '#c084fc', 470, 'galaxy'],
    ['ink-wash-sumi', 'Kyoto Sumi-e Ink', '#f5f5f4', '#1c1917', '#0c0a09', '#d6d3d1', 490, 'damascus'],
    ['art-deco-ivory', '1920s Gatsby Deco', '#fef3c7', '#1c1917', '#18181b', '#f59e0b', 550, 'art_deco'],
    ['celtic-knotwork', 'Emerald Celtic Knot', '#ecfdf5', '#065f46', '#064e3b', '#10b981', 580, 'celtic'],
  ]),
  ...buildGroup('Tournament Legends', 'wood', 0.28, 0.16, 0, [
    ['gm-championship', 'World Championship Lacquer', '#fbf6ea', '#271e16', '#18130e', '#d6b685', 200, 'burl'],
    ['reykjavik-1972', 'Reykjavik 1972 Match', '#f5ebd6', '#3e2716', '#21150c', '#c9a679', 260, 'wood'],
    ['moscow-club', 'Soviet Grandmaster Set', '#f3ead8', '#3a2214', '#261810', '#d1b388', 300, 'wood'],
    ['london-classic', 'Hastings Ivory Classic', '#faf5e8', '#29221a', '#1b1815', '#c8beae', 340, 'marble'],
    ['zagreb-weighted', 'Zagreb Red-Knight Classic', '#f5e9d3', '#6b1818', '#241a15', '#dc2626', 380, 'celtic'],
    ['dubrovnik-walnut', 'Fischer Dubrovnik 1950', '#eedac2', '#422814', '#382012', '#cfa47c', 450, 'burl'],
    ['bauhaus-minimal', '1923 Bauhaus Geometric', '#fef3c7', '#18181b', '#18181b', '#ef4444', 500, 'halftone'],
    ['fide-world-cup', 'FIDE Olympiad Matte', '#f8fafc', '#1e293b', '#0f172a', '#eab308', 620, 'art_deco'],
    ['blitz-arena-set', 'Bullet Arena Weighted', '#f1f5f9', '#1e293b', '#1e293b', '#81b64c', 750, 'carbon'],
    ['grandmaster-obsidian', 'Legends Midnight Crown', '#f8fafc', '#09090b', '#09090b', '#fbbf24', 1200, 'damascus'],
  ]),
];

// 10 Secret Mythic Textures ONLY available to Co-Owner, Owner & God
export const SECRET_PIECE_SKINS: PieceSkin[] = buildGroup(
  'Secret Mythic',
  'prism',
  0.07,
  0.86,
  0.62,
  [
    ['secret-cosmic-godforge', 'Cosmic Godforge', '#fef9c3', '#92400e', '#1e1b4b', '#fbbf24', 0, 'godforge'],
    ['secret-infinity-prism', 'Infinity Rainbow Prism', '#fdf4ff', '#701a75', '#0f172a', '#e879f9', 0, 'prism'],
    ['secret-celestial-singularity', 'Celestial Singularity', '#ede9fe', '#4c1d95', '#020617', '#c084fc', 0, 'galaxy'],
    ['secret-kronos-clockwork', 'Kronos Timekeeper', '#ecfdf5', '#065f46', '#1c1917', '#34d399', 0, 'art_deco'],
    ['secret-phantom-sovereign', 'Phantom Spirit Sovereign', '#ecfeff', '#0e7490', '#083344', '#67e8f9', 0, 'frost'],
    ['secret-solaris-crown', 'Solaris Starfire', '#fff7ed', '#9a3412', '#450a0a', '#fb923c', 0, 'flame'],
    ['secret-abyssal-void', 'Abyssal Voidwalker', '#f5f3ff', '#3b0764', '#09050f', '#a855f7', 0, 'lightning'],
    ['secret-crystal-seraph', 'Seraphic Diamond Halo', '#ffffff', '#0369a1', '#0c4a6e', '#7dd3fc', 0, 'crystal'],
    ['secret-dragonscale-mythic', 'Crimson Dragonscale', '#ffe4e6', '#881337', '#2b0912', '#f43f5e', 0, 'dragonscale'],
    ['secret-omnipotent-aegis', 'Omnipotent God Aegis', '#fefce8', '#78350f', '#09090b', '#fde047', 0, 'godforge'],
  ],
  true
);

export const ALL_PIECE_SKINS: PieceSkin[] = [...PUBLIC_PIECE_SKINS, ...SECRET_PIECE_SKINS];

export function getPieceSkinById(id?: string | null): PieceSkin {
  return ALL_PIECE_SKINS.find((s) => s.id === id) || PUBLIC_PIECE_SKINS[0];
}
