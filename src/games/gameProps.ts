export interface GameComponentProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number, completed?: boolean) => void;
  autostart?: boolean;
  isPausedExternally?: boolean;
}

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
