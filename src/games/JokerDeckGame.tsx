import React, { useEffect, useMemo, useState } from 'react';
import { GameComponentProps, GamePhase } from './gameProps';
import {
  createStandardDeck,
  evaluatePokerHand,
  getRankLabel,
  JOKER_POOL,
  JokerCard,
  PlayingCard,
  shuffleDeck,
} from '../utils/pokerLogic';
import { soundFx } from '../utils/sound';

const SUIT_SYMBOL: Record<PlayingCard['suit'], string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const SUIT_ORDER: Record<PlayingCard['suit'], number> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
};

function sortHandCards(cards: PlayingCard[], mode: 'rank' | 'suit'): PlayingCard[] {
  return [...cards].sort((a, b) => {
    if (mode === 'suit') {
      const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
      if (suitDiff !== 0) return suitDiff;
    }
    return b.rank - a.rank;
  });
}

const BLIND_TARGETS = [260, 520, 900, 1450, 2200, 3400];

function getBlindTarget(blindIdx: number): number {
  return BLIND_TARGETS[Math.min(blindIdx, BLIND_TARGETS.length - 1)] + Math.max(0, blindIdx - 5) * 1400;
}

export const JokerDeckGame: React.FC<GameComponentProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  levelProgress,
  onLevelProgress,
  autostart = false,
  isPausedExternally = false,
}) => {
  const savedBestBlind = Math.max(1, levelProgress?.highestLevel ?? 1);
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [blindIndex, setBlindIndex] = useState(0);
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [hand, setHand] = useState<PlayingCard[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [jokers, setJokers] = useState<JokerCard[]>([JOKER_POOL[0]]);
  const [handsLeft, setHandsLeft] = useState(4);
  const [discardsLeft, setDiscardsLeft] = useState(3);
  const [blindScore, setBlindScore] = useState(0);
  const [totalRunScore, setTotalRunScore] = useState(0);
  const [coins, setCoins] = useState(6);
  const [shopOpen, setShopOpen] = useState(false);
  const [sortMode, setSortMode] = useState<'rank' | 'suit'>('rank');
  const [lastPlayText, setLastPlayText] = useState('Select up to 5 cards to build a poker hand.');

  const targetScore = getBlindTarget(blindIndex);

  const dealBlind = (nextBlindIdx: number, activeSort: 'rank' | 'suit' = sortMode) => {
    const fresh = shuffleDeck(createStandardDeck());
    setHand(sortHandCards(fresh.slice(0, 8), activeSort));
    setDeck(fresh.slice(8));
    setSelectedIds([]);
    setBlindIndex(nextBlindIdx);
    setHandsLeft(4);
    setDiscardsLeft(3);
    setBlindScore(0);
    setShopOpen(false);
    setLastPlayText(`Blind ${nextBlindIdx + 1}: Reach ${getBlindTarget(nextBlindIdx)} pts!`);
  };

  const startNewRun = () => {
    setJokers([JOKER_POOL[0]]);
    setTotalRunScore(0);
    setCoins(6);
    onScoreChange(0);
    dealBlind(0);
    setPhase('playing');
    if (typeof document !== 'undefined') document.body.dataset.state = 'playing';
  };

  useEffect(() => {
    if (typeof document !== 'undefined') document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    if (autostart) startNewRun();
  }, [autostart]);

  const selectedCards = useMemo(
    () => hand.filter((c) => selectedIds.includes(c.id)),
    [hand, selectedIds]
  );

  const preview = useMemo(() => evaluatePokerHand(selectedCards, jokers), [selectedCards, jokers]);

  const toggleCard = (id: string) => {
    if (shopOpen || isPausedExternally) return;
    soundFx.click();
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const drawReplacement = (remainingHand: PlayingCard[], countNeeded: number) => {
    let sourceDeck = deck;
    if (sourceDeck.length < countNeeded) {
      const heldIds = new Set(remainingHand.map((c) => c.id));
      const existingDeckIds = new Set(sourceDeck.map((c) => c.id));
      const reshuffled = shuffleDeck(
        createStandardDeck().filter((c) => !heldIds.has(c.id) && !existingDeckIds.has(c.id))
      );
      sourceDeck = [...sourceDeck, ...reshuffled];
    }
    const draw = sourceDeck.slice(0, countNeeded);
    setDeck(sourceDeck.slice(countNeeded));
    setHand(sortHandCards([...remainingHand, ...draw], sortMode));
  };

  const toggleSortMode = () => {
    soundFx.click();
    setSortMode((prev) => {
      const next = prev === 'rank' ? 'suit' : 'rank';
      setHand((curr) => sortHandCards(curr, next));
      return next;
    });
  };

  const playSelectedHand = () => {
    if (selectedCards.length === 0 || handsLeft <= 0 || shopOpen || isPausedExternally) return;
    const result = evaluatePokerHand(selectedCards, jokers);
    const nextBlindScore = blindScore + result.totalScore;
    const nextRunScore = totalRunScore + result.totalScore;
    const nextHandsLeft = handsLeft - 1;

    setBlindScore(nextBlindScore);
    setTotalRunScore(nextRunScore);
    setHandsLeft(nextHandsLeft);
    onScoreChange(nextRunScore);
    setLastPlayText(
      `${result.handName}: ${result.finalChips} Chips × ${result.finalMult} Mult = +${result.totalScore}`
    );

    const kept = hand.filter((c) => !selectedIds.includes(c.id));
    setSelectedIds([]);
    drawReplacement(kept, selectedCards.length);

    if (nextBlindScore >= targetScore) {
      soundFx.victory();
      setCoins((c) => c + 5 + nextHandsLeft);
      setShopOpen(true);
      onLevelProgress?.({
        unlockedLevel: blindIndex + 2,
        currentLevel: blindIndex + 2,
        highestLevel: blindIndex + 2,
        completedLevel: blindIndex + 1,
        label: 'Blind',
      });
    } else if (nextHandsLeft <= 0) {
      soundFx.gameOver();
      setPhase('gameover');
      onRunEnd(nextRunScore, false);
    } else {
      soundFx.score();
    }
  };

  const discardSelected = () => {
    if (selectedCards.length === 0 || discardsLeft <= 0 || shopOpen || isPausedExternally) return;
    soundFx.click();
    const kept = hand.filter((c) => !selectedIds.includes(c.id));
    setSelectedIds([]);
    setDiscardsLeft((d) => d - 1);
    drawReplacement(kept, selectedCards.length);
  };

  const buyJoker = (joker: JokerCard) => {
    if (coins < joker.cost || jokers.some((j) => j.id === joker.id) || jokers.length >= 4) return;
    soundFx.score();
    setCoins((c) => c - joker.cost);
    setJokers((prev) => [...prev, joker]);
  };

  const availableShopJokers = JOKER_POOL.filter((j) => !jokers.some((owned) => owned.id === j.id)).slice(0, 3);

  const blindPct = Math.min(100, Math.round((blindScore / Math.max(1, targetScore)) * 100));

  return (
    <div className="relative w-full h-full min-h-[540px] bg-gradient-to-b from-[#16070c] via-[#09060a] to-[#040406] text-zinc-100 flex flex-col justify-between p-4 sm:p-6 select-none overflow-y-auto">
      {phase === 'title' && (
        <div className="m-auto max-w-md text-center space-y-5 py-10">
          <h2 className="font-display text-5xl sm:text-6xl font-extrabold text-white">
            Joker{' '}
            <span className="bg-gradient-to-r from-[#ff2e3a] to-[#ff7a1a] bg-clip-text text-transparent">
              Deck
            </span>
          </h2>
          <p className="text-sm text-zinc-300">
            Play poker hands from an 8-card draw, trigger stacking Joker multipliers, and beat escalating Blind scores.
          </p>
          {savedBestBlind > 1 && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/12 text-xs font-mono-num text-amber-300 font-bold">
              Saved Milestone: Blind {savedBestBlind} Reached
            </div>
          )}
          <button
            type="button"
            data-start="true"
            onClick={startNewRun}
            className="px-9 py-3.5 rounded-full hub-crimson-cta font-display font-bold text-base cursor-pointer"
          >
            Deal Cards
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <>
          {/* Top Blind & Active Jokers Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.09] pb-3.5">
            <div className="flex items-center gap-4">
              <div className="min-w-[160px]">
                <div className="text-[11px] text-[var(--hub-accent-bright)] font-bold uppercase tracking-wider">Blind {blindIndex + 1} Target</div>
                <div className="font-mono-num text-2xl font-bold text-white leading-tight">
                  {blindScore.toLocaleString()}{' '}
                  <span className="text-sm text-zinc-400">/ {targetScore.toLocaleString()}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/80 overflow-hidden ring-1 ring-white/10 mt-1.5">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${blindPct}%`, background: 'var(--hub-cta-grad)' }}
                  />
                </div>
              </div>
              <div className="h-10 w-px bg-white/10" />
              <div className="text-xs space-y-1 font-mono-num">
                <div className="text-[var(--hub-accent-bright)] font-bold">Run Total: {totalRunScore.toLocaleString()}</div>
                <div className="text-zinc-300">
                  Hands: {handsLeft} · Discards: {discardsLeft} · Coins: ${coins}
                </div>
              </div>
            </div>

            {/* Active Jokers */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] font-mono-num font-bold uppercase tracking-wider text-zinc-400 mr-0.5">
                Jokers {jokers.length}/4
              </span>
              {jokers.map((j) => (
                <div
                  key={j.id}
                  title={j.description}
                  className="hub-card-glass rounded-xl px-3 py-1.5 text-left"
                  style={{ borderColor: j.accent }}
                >
                  <div className="text-xs font-bold text-white leading-tight">{j.name}</div>
                  <div className="text-[11px] text-zinc-400 leading-tight">{j.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Center Score Preview / Shop */}
          {shopOpen ? (
            <div className="my-4 hub-game-modal hub-pop-enter rounded-2xl overflow-hidden">
              <div aria-hidden="true" className="h-[3px] w-full" style={{ background: 'var(--hub-cta-grad)' }} />
              <div className="p-5 space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-display text-2xl text-[var(--hub-accent-bright)]">Blind Cleared — Joker Shop</h3>
                    <p className="text-xs text-zinc-400">
                      Coins: ${coins} · Active Jokers: {jokers.length}/4 · Next up: Blind {blindIndex + 2}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => dealBlind(blindIndex + 1)}
                    className="px-5 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer whitespace-nowrap"
                  >
                    Next Blind →
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {availableShopJokers.map((joker) => {
                    const slotsFull = jokers.length >= 4;
                    const canAfford = coins >= joker.cost && !slotsFull;
                    return (
                      <div
                        key={joker.id}
                        className="hub-card-glass rounded-xl p-3.5 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-white text-sm">{joker.name}</div>
                          <p className="text-xs text-zinc-400 mt-1">{joker.description}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => buyJoker(joker)}
                          className={`w-full py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            canAfford
                              ? 'hub-crimson-cta'
                              : 'bg-zinc-900 text-zinc-500 border border-white/5 cursor-not-allowed'
                          }`}
                        >
                          {slotsFull
                            ? 'Slots Full (4/4)'
                            : coins < joker.cost
                            ? `Need $${joker.cost}`
                            : `Buy for $${joker.cost}`}
                        </button>
                      </div>
                    );
                  })}
                  {availableShopJokers.length === 0 && (
                    <p className="text-sm text-zinc-400 col-span-3">All Jokers collected! Advance to the next Blind.</p>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="my-3 flex flex-col items-center justify-center gap-2 text-center">
              <div className="text-xs text-zinc-300 font-medium">{lastPlayText}</div>
              <div className="flex items-center gap-3 hub-card-glass border-[var(--hub-accent-border)] rounded-2xl px-5 py-3">
                <div className="font-display text-lg text-white min-w-[130px]">
                  {preview.handName}
                </div>
                <div className="px-3 py-1 rounded-lg bg-[rgba(var(--hub-accent-glow),0.18)] border border-[var(--hub-accent-border)] font-mono-num text-base font-bold text-[var(--hub-accent-bright)]">
                  {preview.finalChips}
                </div>
                <span className="text-zinc-400 font-bold">×</span>
                <div className="px-3 py-1 rounded-lg bg-rose-500/20 border border-rose-500/50 font-mono-num text-base font-bold text-rose-300">
                  {preview.finalMult}
                </div>
                <span className="text-zinc-400 font-bold">=</span>
                <div className="font-mono-num text-xl font-extrabold text-white min-w-[64px]">
                  {preview.totalScore}
                </div>
              </div>
            </div>
          )}

          {/* Player Hand & Actions */}
          <div className="space-y-4">
            <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-2.5">
              {hand.map((card) => {
                const isSelected = selectedIds.includes(card.id);
                const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={shopOpen}
                    onClick={() => toggleCard(card.id)}
                    className="group relative w-[70px] sm:w-[80px] h-[104px] sm:h-[116px] cursor-pointer disabled:opacity-50 focus-visible:outline-none"
                  >
                    <span
                      className={`w-full h-full rounded-xl bg-gradient-to-b from-white to-zinc-100 border-2 flex flex-col justify-between p-2 transition-all duration-150 ${
                        isSelected
                          ? '-translate-y-3.5 border-[var(--hub-accent)] shadow-[0_14px_28px_-6px_rgba(var(--hub-accent-glow),0.6)] ring-2 ring-[var(--hub-accent)]/40'
                          : 'border-zinc-300 group-hover:-translate-y-1.5 group-hover:shadow-lg'
                      }`}
                    >
                      <span className={`text-left font-bold leading-none text-base ${isRed ? 'text-red-600' : 'text-zinc-900'}`}>
                        {getRankLabel(card.rank)}
                        <span className="block text-sm">{SUIT_SYMBOL[card.suit]}</span>
                      </span>
                      <span className={`text-center text-2xl leading-none ${isRed ? 'text-red-600' : 'text-zinc-900'}`}>
                        {SUIT_SYMBOL[card.suit]}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={selectedCards.length === 0 || handsLeft <= 0 || shopOpen}
                onClick={playSelectedHand}
                className="px-6 py-2.5 rounded-xl hub-crimson-cta disabled:opacity-40 font-bold text-sm cursor-pointer"
              >
                Play Hand ({selectedCards.length}/5)
              </button>
              <button
                type="button"
                disabled={selectedCards.length === 0 || discardsLeft <= 0 || shopOpen}
                onClick={discardSelected}
                className="px-5 py-2.5 rounded-xl border border-red-500/65 bg-red-950/50 hover:bg-red-600 text-red-200 hover:text-white disabled:opacity-40 font-bold text-sm cursor-pointer transition-colors"
              >
                Discard ({discardsLeft})
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0 || shopOpen}
                onClick={() => setSelectedIds([])}
                className="px-4 py-2.5 rounded-xl hub-wire-btn disabled:opacity-40 text-sm font-bold cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={shopOpen}
                onClick={toggleSortMode}
                className="px-4 py-2.5 rounded-xl hub-wire-btn disabled:opacity-40 text-sm font-bold cursor-pointer"
              >
                Sort: {sortMode === 'rank' ? 'Rank' : 'Suit'}
              </button>
            </div>
          </div>
        </>
      )}

      {phase === 'gameover' && (
        <div className="m-auto hub-game-modal hub-pop-enter rounded-2xl overflow-hidden w-full max-w-sm text-center">
          <div aria-hidden="true" className="h-[3px] w-full" style={{ background: 'var(--hub-cta-grad)' }} />
          <div className="p-6 space-y-5">
            <div>
              <h3 className="font-display text-3xl text-white">Out of Hands</h3>
              <p className="text-xs text-zinc-400 mt-1">Reached Blind {blindIndex + 1}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-black/65 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-zinc-400">Run Score</div>
                <div className="font-mono-num text-xl font-bold text-[var(--hub-accent-bright)]">{totalRunScore.toLocaleString()}</div>
              </div>
              <div className="bg-black/65 rounded-xl p-3 border border-white/10">
                <div className="text-xs text-zinc-400">Best Score</div>
                <div className="font-mono-num text-xl font-bold text-white">{Math.max(bestScore, totalRunScore).toLocaleString()}</div>
              </div>
            </div>
            <button
              type="button"
              data-start="true"
              onClick={startNewRun}
              className="w-full py-3 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
            >
              Play Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
