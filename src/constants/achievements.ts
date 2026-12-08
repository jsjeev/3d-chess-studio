export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  coinReward: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-win',
    title: 'First Victory',
    description: 'Win your first game in Bot, Offline, or Online mode.',
    icon: '🏆',
    coinReward: 75,
  },
  {
    id: 'puzzle-solver',
    title: 'Tactician',
    description: 'Solve your first tactical puzzle cleanly.',
    icon: '🧩',
    coinReward: 50,
  },
  {
    id: 'lesson-scholar',
    title: 'Academy Graduate',
    description: 'Complete at least 3 interactive chess lessons.',
    icon: '🎓',
    coinReward: 80,
  },
  {
    id: 'rush-5',
    title: 'Speed Demon',
    description: 'Score 5 or more in a single Puzzle Rush (3m) run.',
    icon: '⚡',
    coinReward: 100,
  },
  {
    id: 'daily-hero',
    title: 'Daily Challenger',
    description: 'Solve a Global Daily Puzzle challenge.',
    icon: '📅',
    coinReward: 60,
  },
  {
    id: 'bot-slayer',
    title: 'Bot Destroyer',
    description: 'Defeat 3 different Bots in the Play Bots Arena.',
    icon: '🤖',
    coinReward: 120,
  },
  {
    id: 'variant-explorer',
    title: 'Variant Pioneer',
    description: 'Finish a match in a special variant (Atomic, Horde, 3-Check, Exotic, or 960).',
    icon: '🌌',
    coinReward: 70,
  },
  {
    id: 'skin-collector',
    title: 'Texture Collector',
    description: 'Unlock or equip a custom piece texture from the Coin Shop.',
    icon: '🎨',
    coinReward: 50,
  },
];
