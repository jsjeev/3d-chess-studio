export type TexturePattern =
  | 'wood'
  | 'marble'
  | 'metallic'
  | 'crystal'
  | 'neon'
  | 'galaxy'
  | 'carbon'
  | 'flame'
  | 'damascus'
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

type RawDef = [string, string, string, string, string, string, number];

function buildGroup(
  category: SkinCategory,
  pattern: TexturePattern,
  roughness: number,
  metalness: number,
  emissiveIntensity: number,
  rows: RawDef[],
  isSecret = false
): PieceSkin[] {
  return rows.map(([id, name, whiteColor, whiteStroke, blackColor, accentColor, price]) => ({
    id,
    name,
    category,
    description: `${category} (${pattern} finish)`,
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
  }));
}

// 100 Public Piece Textures across 10 Categories + 10 Secret Mythic Skins (Co-Owner, Owner & God exclusive)
export const PUBLIC_PIECE_SKINS: PieceSkin[] = [
  ...buildGroup('Woodcraft', 'wood', 0.42, 0.06, 0, [
    ['classic-boxwood', 'Classic Staunton Boxwood', '#f6f0e2', '#2b2620', '#231f1b', '#d6c7b2', 0],
    ['walnut-carved', 'Royal Walnut Grain', '#ebd5b3', '#422814', '#4e2b14', '#cfa97e', 50],
    ['crimson-rosewood', 'Crimson Rosewood', '#f3dcd4', '#5c1816', '#5e1416', '#f2a69c', 80],
    ['bamboo-zen', 'Golden Bamboo Zen', '#f3ecc2', '#4a4319', '#4a5526', '#d8e39e', 80],
    ['driftwood-ash', 'Nordic Driftwood', '#e8e4da', '#45423b', '#524e45', '#cac3b5', 100],
    ['ebony-ivory', 'Ivory & Gabon Ebony', '#fcfaf2', '#26211d', '#141210', '#d4d0c5', 120],
    ['cherry-blossom-wood', 'Sakura Cherrywood', '#ffe9ef', '#63283c', '#5b283a', '#ffb8d1', 140],
    ['mahogany-imperial', 'Imperial Mahogany', '#f2cfb8', '#4d1e0c', '#451a0a', '#df9b74', 150],
    ['nordic-pine', 'Fjord Pine', '#f5eedc', '#3c4028', '#343b2c', '#c2caa8', 160],
    ['smoked-oak', 'Smoked Barrel Oak', '#dfd5c3', '#2e2923', '#26211d', '#a99982', 180],
  ]),
  ...buildGroup('Precious Metals', 'metallic', 0.18, 0.86, 0.05, [
    ['brushed-silver', 'Brushed Sterling Silver', '#eef2f6', '#334155', '#475569', '#cbd5e1', 150],
    ['bronze-age', 'Spartan Antique Bronze', '#f2cfa3', '#523418', '#52361b', '#e6a55c', 180],
    ['rose-gold', 'Champagne Rose Gold', '#ffe2da', '#7c2d3b', '#6b2937', '#fda4af', 220],
    ['platinum-chrome', 'Mirror Platinum Chrome', '#f8fafc', '#1e293b', '#334155', '#e2e8f0', 260],
    ['titanium-matte', 'Aerospace Titanium', '#cbd5e1', '#1f2937', '#1e2430', '#94a3b8', 280],
    ['copper-patina', 'Oxidized Copper & Teal', '#fbd0b5', '#522510', '#164e4a', '#5eead4', 300],
    ['sterling-mirror', 'Pure Mercury Silver', '#ffffff', '#0f172a', '#27303f', '#f1f5f9', 320],
    ['brass-steampunk', 'Clockwork Brass', '#fde68a', '#634309', '#452b05', '#fbbf24', 340],
    ['gunmetal-steel', 'Forged Gunmetal', '#d1d5db', '#111827', '#18181b', '#71717a', 360],
    ['gilded-sovereign', '24K Sovereign Gold', '#fef08a', '#78350f', '#3b2506', '#facc15', 450],
  ]),
  ...buildGroup('Gemstones & Crystal', 'crystal', 0.08, 0.25, 0.18, [
    ['emerald-cut', 'Faceted Emerald Gem', '#d1fae5', '#065f46', '#064e3b', '#34d399', 240],
    ['sapphire-deep', 'Royal Ceylon Sapphire', '#dbeafe', '#1e3a8a', '#172554', '#60a5fa', 260],
    ['ruby-royale', 'Pigeon Blood Ruby', '#ffe4e6', '#881337', '#580a23', '#fb7185', 280],
    ['amethyst-geode', 'Amethyst Violet Crystal', '#f3e8ff', '#581c87', '#3b0764', '#c084fc', 300],
    ['quartz-translucent', 'Frosted Clear Quartz', '#f8fafc', '#475569', '#334155', '#cbd5e1', 320],
    ['diamond-ice', 'Blue Diamond Cut', '#e0f2fe', '#0369a1', '#0c4a6e', '#7dd3fc', 380],
    ['amber-honey', 'Prehistoric Baltic Amber', '#fef3c7', '#92400e', '#78350f', '#fbbf24', 390],
    ['jade-imperial', 'Dynasty Green Jade', '#dcfce7', '#14532d', '#144428', '#86efac', 420],
    ['topaz-sunset', 'Imperial Sunset Topaz', '#ffedd5', '#9a3412', '#7c2d12', '#fb923c', 450],
    ['opal-prismatic', 'Australian Fire Opal', '#fdf4ff', '#6b21a8', '#312e81', '#e879f9', 500],
  ]),
  ...buildGroup('Neon & Cyber', 'neon', 0.2, 0.55, 0.55, [
    ['cyber-cyan', 'Cyberpunk Tron Cyan', '#cffafe', '#0e7490', '#083344', '#22d3ee', 250],
    ['synthwave-pink', 'Synthwave Hot Magenta', '#fce7f3', '#9d174d', '#4a044e', '#f472b6', 280],
    ['matrix-phosphor', 'Matrix Code Phosphor', '#dcfce7', '#15803d', '#052e16', '#4ade80', 300],
    ['arcade-voltage', 'Arcade Electric Yellow', '#fef9c3', '#a16207', '#1f2937', '#facc15', 320],
    ['hologram-grid', 'Holo-Lattice Blue', '#e0e7ff', '#3730a3', '#1e1b4b', '#818cf8', 350],
    ['plasma-indigo', 'Plasma Arc Reactor', '#ede9fe', '#5b21b6', '#2e1065', '#a78bfa', 370],
    ['laser-lime', 'Acid Laser Vector', '#ecfccb', '#3f6212', '#1a2e05', '#a3e635', 390],
    ['ultraviolet-pulse', 'UV Overdrive', '#fae8ff', '#86198f', '#3b0764', '#e879f9', 410],
    ['vaporwave-coral', 'Sunset Vapor Coral', '#ffe4e6', '#be123c', '#31102f', '#fb7185', 430],
    ['rgb-prism-core', 'Overclocked Hyper Neon', '#e0f2fe', '#0284c7', '#090d16', '#38bdf8', 520],
  ]),
  ...buildGroup('Galaxy & Cosmic', 'galaxy', 0.25, 0.4, 0.32, [
    ['stardust-nebula', 'Orion Stardust Nebula', '#e0e7ff', '#312e81', '#1e1b4b', '#818cf8', 300],
    ['solar-flare', 'Solar Corona Flare', '#fef3c7', '#9a3412', '#450a0a', '#fb923c', 330],
    ['moonstone-crater', 'Lunar Regolith Crates', '#f1f5f9', '#475569', '#1e293b', '#94a3b8', 350],
    ['saturn-rings', 'Saturn Gold Rings', '#fef08a', '#854d0e', '#292524', '#facc15', 380],
    ['supernova-violet', 'Violet Supernova', '#f5d0fe', '#701a75', '#2e1065', '#d946ef', 420],
    ['andromeda-dust', 'Andromeda Deep Starfield', '#dbeafe', '#1e40af', '#0f172a', '#60a5fa', 450],
    ['aurora-borealis', 'Northern Lights Aurora', '#d1fae5', '#047857', '#064e3b', '#34d399', 480],
    ['eclipse-shadow', 'Total Solar Eclipse', '#f8fafc', '#18181b', '#09090b', '#fbbf24', 510],
    ['comet-tail', 'Halley Comet Ice', '#cffafe', '#155e75', '#0c4a6e', '#67e8f9', 540],
    ['quantum-blue', 'Quantum Horizon Sphere', '#e0f2fe', '#1d4ed8', '#020617', '#38bdf8', 600],
  ]),
  ...buildGroup('Marble & Stone', 'marble', 0.24, 0.08, 0, [
    ['carrara-classic', 'Italian Carrara Vein', '#f8fafc', '#334155', '#1e293b', '#cbd5e1', 120],
    ['nero-marquina', 'Nero Marquina Black', '#f1f5f9', '#0f172a', '#111827', '#f8fafc', 160],
    ['jade-serpent', 'Serpentine Green Marble', '#ecfdf5', '#065f46', '#064e3b', '#6ee7b7', 200],
    ['volcanic-basalt', 'Icelandic Basalt Rock', '#e2e8f0', '#27272a', '#18181b', '#f97316', 220],
    ['sandstone-temple', 'Petra Rose Sandstone', '#fde68a', '#78350f', '#7c2d12', '#f59e0b', 240],
    ['alabaster-glow', 'Roman Alabaster', '#fffbeb', '#78716c', '#57534e', '#e7e5e4', 260],
    ['granite-speckled', 'Alpine Speckled Granite', '#f4f4f5', '#3f3f46', '#27272a', '#a1a1aa', 280],
    ['terracotta-clay', 'Roman Terracotta', '#fed7aa', '#7c2d12', '#7c2d12', '#fb923c', 290],
    ['slate-storm', 'Welsh Thunder Slate', '#e2e8f0', '#1e293b', '#0f172a', '#64748b', 310],
    ['travertine-gold', 'Byzantine Gold Marble', '#fef9c3', '#713f12', '#422006', '#eab308', 360],
  ]),
  ...buildGroup('Elemental Forces', 'flame', 0.28, 0.2, 0.35, [
    ['inferno-magma', 'Volcanic Magma Core', '#ffedd5', '#9a3412', '#450a0a', '#f97316', 280],
    ['glacier-frost', 'Arctic Glacier Frost', '#ecfeff', '#0e7490', '#164e63', '#67e8f9', 300],
    ['lightning-strike', 'Zeus Lightning Bolt', '#fef9c3', '#854d0e', '#1e1b4b', '#fde047', 340],
    ['toxic-acid', 'Venom Acid Isotope', '#ecfccb', '#3f6212', '#052e16', '#84cc16', 360],
    ['ocean-abyss', 'Mariana Deep Trench', '#dbeafe', '#1e3a8a', '#082f49', '#38bdf8', 380],
    ['wind-tempest', 'Cyclone Zephyr Mist', '#f1f5f9', '#475569', '#1e293b', '#cbd5e1', 400],
    ['desert-mirage', 'Sahara Dune Heat', '#fef3c7', '#92400e', '#451a03', '#fbbf24', 420],
    ['thunderhead', 'Stormcloud Anvil', '#e2e8f0', '#334155', '#18181b', '#a855f7', 450],
    ['frostbite-blue', 'Permafrost Crystal', '#e0f2fe', '#075985', '#0c4a6e', '#7dd3fc', 470],
    ['wildfire-ember', 'Phoenix Wildfire Ash', '#fee2e2', '#991b1b', '#27272a', '#ef4444', 520],
  ]),
  ...buildGroup('Carbon & Tech', 'carbon', 0.28, 0.65, 0.1, [
    ['carbon-fiber', 'Formula 1 Carbon Weave', '#e4e4e7', '#18181b', '#09090b', '#a1a1aa', 220],
    ['kevlar-weave', 'Ballistic Gold Kevlar', '#fef3c7', '#713f12', '#27272a', '#eab308', 260],
    ['circuitry-gold', 'Motherboard Gold Trace', '#dcfce7', '#14532d', '#064e3b', '#fbbf24', 300],
    ['brushed-alloy', 'MacBook Anodized Silver', '#f8fafc', '#334155', '#3f3f46', '#cbd5e1', 320],
    ['anodized-cobalt', 'Cobalt Machined CNC', '#dbeafe', '#1d4ed8', '#172554', '#60a5fa', 350],
    ['ceramic-porcelain', 'Space Shuttle Ceramic', '#ffffff', '#27272a', '#18181b', '#e4e4e7', 380],
    ['printed-matte', 'Stealth Polymer Matte', '#e5e7eb', '#1f2937', '#111827', '#6b7280', 400],
    ['fiberglass-mesh', 'Aero Composite Mesh', '#f1f5f9', '#334155', '#0f172a', '#38bdf8', 420],
    ['hexagon-armor', 'Exo-Suit Hex Plating', '#d1d5db', '#111827', '#1f2937', '#34d399', 460],
    ['nano-hex', 'Nanotech Stealth Grid', '#e2e8f0', '#020617', '#090d16', '#22d3ee', 540],
  ]),
  ...buildGroup('Artisan & Mosaic', 'damascus', 0.26, 0.35, 0.08, [
    ['damascus-steel', 'Folded Damascus Blade', '#f1f5f9', '#1e293b', '#1e293b', '#94a3b8', 320],
    ['tiffany-glass', 'Stained Cathedral Glass', '#fef9c3', '#1e3a8a', '#164e63', '#f472b6', 350],
    ['origami-paper', 'Washi Folded Paper', '#fff1f2', '#9f1239', '#334155', '#fda4af', 360],
    ['origami-gold', 'Kintsugi Gold Seam', '#fafaf9', '#292524', '#1c1917', '#fbbf24', 420],
    ['pop-art-halftone', 'Comic Pop Halftone', '#fef08a', '#991b1b', '#1e3a8a', '#f43f5e', 440],
    ['chalkboard-sketch', 'Slate Chalk Sketch', '#f4f4f5', '#27272a', '#18181b', '#fde047', 450],
    ['watercolor-pastel', 'Parisian Pastel Wash', '#fdf2f8', '#6b21a8', '#312e81', '#c084fc', 470],
    ['ink-wash-sumi', 'Kyoto Sumi-e Ink', '#f5f5f4', '#1c1917', '#0c0a09', '#d6d3d1', 490],
    ['art-deco-ivory', '1920s Gatsby Deco', '#fef3c7', '#1c1917', '#18181b', '#f59e0b', 550],
    ['celtic-knotwork', 'Emerald Celtic Knot', '#ecfdf5', '#065f46', '#064e3b', '#10b981', 580],
  ]),
  ...buildGroup('Tournament Legends', 'wood', 0.3, 0.14, 0, [
    ['gm-championship', 'World Championship Lacquer', '#fbf6ea', '#271e16', '#18130e', '#d6b685', 200],
    ['reykjavik-1972', 'Reykjavik 1972 Match', '#f5ebd6', '#3e2716', '#21150c', '#c9a679', 260],
    ['moscow-club', 'Soviet Grandmaster Set', '#f3ead8', '#3a2214', '#261810', '#d1b388', 300],
    ['london-classic', 'Hastings Ivory Classic', '#faf5e8', '#29221a', '#1b1815', '#c8beae', 340],
    ['zagreb-weighted', 'Zagreb Red-Knight Classic', '#f5e9d3', '#6b1818', '#241a15', '#dc2626', 380],
    ['dubrovnik-walnut', 'Fischer Dubrovnik 1950', '#eedac2', '#422814', '#382012', '#cfa47c', 450],
    ['bauhaus-minimal', '1923 Bauhaus Geometric', '#fef3c7', '#18181b', '#18181b', '#ef4444', 500],
    ['fide-world-cup', 'FIDE Olympiad Matte', '#f8fafc', '#1e293b', '#0f172a', '#eab308', 620],
    ['blitz-arena-set', 'Bullet Arena Weighted', '#f1f5f9', '#1e293b', '#1e293b', '#81b64c', 750],
    ['grandmaster-obsidian', 'Legends Midnight Crown', '#f8fafc', '#09090b', '#09090b', '#fbbf24', 1200],
  ]),
];

// 10 Secret Mythic Textures ONLY available to Co-Owner, Owner & God
export const SECRET_PIECE_SKINS: PieceSkin[] = buildGroup(
  'Secret Mythic',
  'prism',
  0.06,
  0.88,
  0.65,
  [
    ['secret-cosmic-godforge', 'Cosmic Godforge', '#fef9c3', '#92400e', '#1e1b4b', '#fbbf24', 0],
    ['secret-infinity-prism', 'Infinity Rainbow Prism', '#fdf4ff', '#701a75', '#0f172a', '#e879f9', 0],
    ['secret-celestial-singularity', 'Celestial Singularity', '#ede9fe', '#4c1d95', '#020617', '#c084fc', 0],
    ['secret-kronos-clockwork', 'Kronos Timekeeper', '#ecfdf5', '#065f46', '#1c1917', '#34d399', 0],
    ['secret-phantom-sovereign', 'Phantom Spirit Sovereign', '#ecfeff', '#0e7490', '#083344', '#67e8f9', 0],
    ['secret-solaris-crown', 'Solaris Starfire', '#fff7ed', '#9a3412', '#450a0a', '#fb923c', 0],
    ['secret-abyssal-void', 'Abyssal Voidwalker', '#f5f3ff', '#3b0764', '#09050f', '#a855f7', 0],
    ['secret-crystal-seraph', 'Seraphic Diamond Halo', '#ffffff', '#0369a1', '#0c4a6e', '#7dd3fc', 0],
    ['secret-dragonscale-mythic', 'Crimson Dragonscale', '#ffe4e6', '#881337', '#2b0912', '#f43f5e', 0],
    ['secret-omnipotent-aegis', 'Omnipotent God Aegis', '#fefce8', '#78350f', '#09090b', '#fde047', 0],
  ],
  true
);

export const ALL_PIECE_SKINS: PieceSkin[] = [...PUBLIC_PIECE_SKINS, ...SECRET_PIECE_SKINS];

export function getPieceSkinById(id?: string | null): PieceSkin {
  return ALL_PIECE_SKINS.find((s) => s.id === id) || PUBLIC_PIECE_SKINS[0];
}
