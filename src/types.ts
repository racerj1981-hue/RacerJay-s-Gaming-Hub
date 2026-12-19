export type GameId =
  | 'shiesty'
  | 'drive-mad'
  | 'geometry-dash'
  | 'nitro-drift'
  | 'rocket-bounce'
  | 'joker-deck'
  | 'pulse-orbit'
  | 'meteor-defense'
  | 'apex-breaker'
  | 'turbo-snake'
  | 'nitro-2048';

export type GameCategory = 'All' | 'Racing' | 'Arcade' | 'Action' | 'Strategy' | 'Puzzle';

export type HubTheme = 'amber' | 'midnight';

export type NavSection =
  | 'games'
  | 'favorites'
  | 'tools'
  | 'stealth'
  | 'profile'
  | 'settings';

export type ToolId = 'calculator' | 'notes' | 'reaction';

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  description: string;
  category: Exclude<GameCategory, 'All'>;
  controls: string;
  coverImage?: string;
  heroImage?: string;
  accentColor: string;
  featured: boolean;
  xpPerRun: number;
  dailyPick?: boolean;
  estimatedSession: string;
}

export interface CloakPreset {
  id: string;
  label: string;
  tabTitle: string;
  faviconBg: string;
  faviconSymbol: string;
  description: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
}

export interface SkillBounty {
  id: string;
  title: string;
  description: string;
  gameId?: GameId;
  targetScore?: number;
  targetMs?: number;
  xpReward: number;
  tier: 'Bronze' | 'Silver' | 'Gold';
}

export interface RecentPlayEntry {
  gameId: GameId;
  lastPlayedAt: number;
  playCount: number;
  bestScore: number;
}

export interface HubSaveData {
  version: number;
  username: string;
  xp: number;
  theme: HubTheme;
  soundEnabled: boolean;
  cloakPresetId: string;
  panicKey: string;
  favorites: GameId[];
  recentPlays: RecentPlayEntry[];
  highScores: Partial<Record<GameId, number>>;
  totalGamesPlayed: number;
  unlockedAchievements: string[];
  completedBounties: string[];
  notesText: string;
  bestReactionMs: number | null;
}
