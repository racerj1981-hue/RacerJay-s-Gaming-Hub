export const TYPING_PASSAGES: readonly string[] = [
  'precision braking before the apex lets the rear tires bite as you rocket out of the hairpin under full nitro boost.',
  'clean portal placement turns vertical momentum into effortless flight across every test chamber in the research facility.',
  'drafting synergistic multipliers early in a deck run transforms modest pairs into unstoppable high score combos.',
  'stay calm when the neon track narrows at top speed and feather your steering instead of slamming wide into the rail.',
  'consistent typing rhythm builds real speed faster than frantic bursts because clean accuracy keeps your flow unbroken.',
  'upgrading a frost emitter beside a rail sniper slows armored waves right inside your longest line of fire.',
  'wall kicks and slide jumps link together into smooth speedrun lines that shave whole seconds off your personal best.',
  'watching enemy telegraphs gives you the split second needed to phase dash safely through heavy shockwaves.',
];

export interface TypingMetrics {
  correctChars: number;
  incorrectChars: number;
  totalTyped: number;
  accuracy: number; // 0..100
  grossWpm: number;
  netWpm: number;
  progressPercent: number;
  completed: boolean;
}

export function computeTypingMetrics(
  targetText: string,
  typedText: string,
  elapsedMs: number
): TypingMetrics {
  const targetLen = targetText.length;
  const clampedTyped = typedText.slice(0, targetLen);
  const totalTyped = clampedTyped.length;

  let correctChars = 0;
  let incorrectChars = 0;
  for (let i = 0; i < totalTyped; i += 1) {
    if (clampedTyped[i] === targetText[i]) {
      correctChars += 1;
    } else {
      incorrectChars += 1;
    }
  }

  const minutes = Math.max(elapsedMs / 60000, 1 / 60);
  const accuracy = totalTyped > 0 ? Math.round((correctChars / totalTyped) * 100) : 100;
  const grossWpm = Math.round(totalTyped / 5 / minutes);
  const netWpm = Math.max(0, Math.round(correctChars / 5 / minutes));
  const progressPercent = targetLen > 0 ? Math.min(100, Math.round((totalTyped / targetLen) * 100)) : 0;
  const completed = targetLen > 0 && totalTyped === targetLen;

  return {
    correctChars,
    incorrectChars,
    totalTyped,
    accuracy,
    grossWpm,
    netWpm,
    progressPercent,
    completed,
  };
}

export interface TypingTier {
  label: string;
  color: string;
}

export function getTypingTier(wpm: number): TypingTier {
  if (wpm >= 95) return { label: 'Apex Typist', color: '#facc15' };
  if (wpm >= 75) return { label: 'Nitro Keys', color: '#ff8a2b' };
  if (wpm >= 55) return { label: 'Track Pro', color: '#38bdf8' };
  if (wpm >= 35) return { label: 'Cruiser', color: '#34d399' };
  return { label: 'Warmup', color: '#a1a1aa' };
}

export function computeTypingSkillReward(wpm: number, accuracy: number): { xp: number } {
  if (accuracy < 80 || wpm < 15) return { xp: 0 };
  const baseXp = Math.min(45, Math.max(12, Math.round(wpm * 0.45)));
  const accBonus = accuracy >= 98 ? 12 : accuracy >= 94 ? 6 : 0;
  const xp = baseXp + accBonus;
  return { xp };
}

export function pickNextPassageIndex(currentIndex: number): number {
  if (TYPING_PASSAGES.length <= 1) return 0;
  return (Math.max(0, Math.floor(currentIndex)) + 1) % TYPING_PASSAGES.length;
}
