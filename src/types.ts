export type GameId =
  | 'shiesty'
  | 'drive-mad-original'
  | 'drive-mad'
  | 'geometry-dash'
  | 'slope'
  | 'ovo'
  | 'portal-2'
  | 'portal-2-source'
  | 'scritchy-scratchy'
  | 'dirtillion'
  | 'nitro-drift'
  | 'rocket-bounce'
  | 'joker-deck'
  | 'pulse-orbit'
  | 'meteor-defense'
  | 'apex-breaker'
  | 'turbo-snake'
  | 'nitro-2048'
  | 'apex-survivor'
  | 'stack-rush'
  | 'bastion-td'
  | 'block-blast'
  | 'stack-game';

export type GameCategory = 'All' | 'Racing' | 'Arcade' | 'Action' | 'Strategy' | 'Puzzle';

export type HubTheme = 'amber' | 'midnight';

export type HubAccentId =
  | 'ember'
  | 'gold'
  | 'cobalt'
  | 'emerald'
  | 'crimson'
  | 'neon-violet'
  | 'arctic-cyan'
  | 'toxic-lime'
  | 'obsidian-rose';

export type GridDensity = 'comfortable' | 'large' | 'compact';

export type CornerDockAutoHideMode = 'fast' | 'normal' | 'relaxed' | 'hover-only';

export type GameSortPreference = 'featured' | 'most-played' | 'top-score' | 'alphabetical';

export interface HubPreferences {
  accent: HubAccentId;
  gridDensity: GridDensity;
  showSpotlight: boolean;
  autoCycleSpotlight: boolean;
  cardTiltEnabled: boolean;
  ambientEffects: boolean;
  reducedMotion: boolean;
  uiVolume: number;
  hoverSounds: boolean;
  cornerDockAutoHide: CornerDockAutoHideMode;
  defaultSortMode: GameSortPreference;
}

export type NavSection =
  | 'games'
  | 'favorites'
  | 'tools'
  | 'stealth'
  | 'profile'
  | 'settings';

export type ToolId = 'calculator' | 'notes' | 'reaction' | 'radio' | 'typing';

export interface GameCollection {
  id: string;
  name: string;
  gameIds: GameId[];
  createdAt: number;
}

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
  targetPlaySeconds?: number;
  targetMs?: number;
  targetWpm?: number;
  xpReward: number;
  tier: 'Bronze' | 'Silver' | 'Gold';
}

export interface RecentPlayEntry {
  gameId: GameId;
  lastPlayedAt: number;
  playCount: number;
  bestScore: number;
}

export interface GameLevelProgress {
  /** Highest unlocked level/stage/wave/blind (1-indexed). */
  unlockedLevel: number;
  /** Currently active or last-selected level/stage (1-indexed). */
  currentLevel: number;
  /** Highest cleared/reached level/stage/wave/blind (1-indexed). */
  highestLevel: number;
  /** Optional list of cleared stage numbers (e.g., Drive Mad 1..10). */
  completedLevels?: number[];
  /** Optional human-readable label (e.g. "Stage", "Wave", "Blind", "Level"). */
  label?: string;
}

export interface Saved2048State {
  score: number;
  grid: number[][];
}

export interface DailyLoginStreak {
  currentStreak: number;
  bestStreak: number;
  lastClaimDate: string | null;
  totalDaysClaimed: number;
}

export interface DailyActivityEntry {
  /** Local calendar date key in YYYY-MM-DD format */
  date: string;
  /** Total active gameplay seconds recorded on this day */
  playSeconds: number;
  /** Highest score achieved across any game on this day */
  highScore: number;
  /** Number of scored game sessions recorded on this day */
  sessions: number;
  /** Game that achieved the peak high score on this day (optional) */
  topGameId?: GameId;
}

export interface DailyQuestProgressState {
  /** Local calendar date key in YYYY-MM-DD format */
  date: string;
  /** Active gameplay seconds recorded today */
  playSecondsToday: number;
  /** Distinct game IDs launched or played today */
  gamesPlayedToday: GameId[];
  /** Number of scored runs completed today */
  sessionsToday: number;
  /** Peak score achieved across any game today */
  peakScoreToday: number;
  /** Quest IDs whose rewards have been claimed today */
  claimedQuestIds: string[];
  /** Whether the All-3 Daily Sweep Chest has been claimed today */
  sweepClaimed: boolean;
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
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
  gamePlaySeconds: Partial<Record<GameId, number>>;
  totalPlaySeconds: number;
  totalGamesPlayed: number;
  unlockedAchievements: string[];
  completedBounties: string[];
  notesText: string;
  bestReactionMs: number | null;
  bestCps?: number | null;
  bestAimScore?: number | null;
  bestWpm?: number | null;
  collections?: GameCollection[];
  gameNotes?: Partial<Record<GameId, string>>;
  pinnedGames?: GameId[];
  playQueue?: GameId[];
  gameGoals?: Partial<Record<GameId, number>>;
  saved2048?: Saved2048State | null;
  ovoSaveSnapshot?: Record<string, string> | null;
  dailyStreak: DailyLoginStreak;
  dailyActivity: DailyActivityEntry[];
  dailyQuests: DailyQuestProgressState;
  lastSavedAt: number | null;
  quietLeveling: boolean;
  preferences: HubPreferences;
}
