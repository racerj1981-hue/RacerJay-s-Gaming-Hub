import { GameLevelProgress, Saved2048State } from '../types';

export interface GameComponentProps {
  bestScore: number;
  onScoreChange: (score: number, options?: { isResume?: boolean }) => void;
  onRunEnd: (finalScore: number, completed?: boolean) => void;
  autostart?: boolean;
  isPausedExternally?: boolean;
  levelProgress?: GameLevelProgress | null;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  saved2048?: Saved2048State | null;
  onSave2048?: (state: Saved2048State | null) => void;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
