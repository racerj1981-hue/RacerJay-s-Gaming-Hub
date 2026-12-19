export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface PlayingCard {
  id: string;
  suit: Suit;
  rank: number; // 2..14 (11=J, 12=Q, 13=K, 14=A)
}

export interface JokerCard {
  id: string;
  name: string;
  description: string;
  cost: number;
  effectType: 'flat_mult' | 'red_mult' | 'face_chips' | 'pair_xmult' | 'spade_chips' | 'flush_xmult';
  value: number;
  accent: string;
}

export interface HandEvaluation {
  handName: string;
  baseChips: number;
  baseMult: number;
  cardChips: number;
  jokerChips: number;
  jokerAddMult: number;
  jokerXMult: number;
  finalChips: number;
  finalMult: number;
  totalScore: number;
}

export const JOKER_POOL: JokerCard[] = [
  {
    id: 'joker-amber',
    name: 'Amber Spark',
    description: '+4 Mult on every played hand',
    cost: 4,
    effectType: 'flat_mult',
    value: 4,
    accent: '#f59e0b',
  },
  {
    id: 'joker-crimson',
    name: 'Crimson Dealer',
    description: '+3 Mult for each Heart or Diamond played',
    cost: 5,
    effectType: 'red_mult',
    value: 3,
    accent: '#ef4444',
  },
  {
    id: 'joker-royal',
    name: 'Royal Pit Boss',
    description: '+35 Chips for each J, Q, K, or A played',
    cost: 5,
    effectType: 'face_chips',
    value: 35,
    accent: '#a855f7',
  },
  {
    id: 'joker-twin',
    name: 'Twin Turbo',
    description: 'x2 Mult when playing Pair or Two Pair',
    cost: 6,
    effectType: 'pair_xmult',
    value: 2,
    accent: '#06b6d4',
  },
  {
    id: 'joker-obsidian',
    name: 'Obsidian Spade',
    description: '+45 Chips for every Spade in the hand',
    cost: 5,
    effectType: 'spade_chips',
    value: 45,
    accent: '#64748b',
  },
  {
    id: 'joker-prismatic',
    name: 'Prism Flush',
    description: 'x2.5 Mult on Flush or Straight Flush',
    cost: 7,
    effectType: 'flush_xmult',
    value: 2.5,
    accent: '#ec4899',
  },
];

export function createStandardDeck(): PlayingCard[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: PlayingCard[] = [];
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}

export function shuffleDeck(cards: PlayingCard[], rng: () => number = Math.random): PlayingCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRankLabel(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function getCardChipValue(rank: number): number {
  if (rank === 14) return 11;
  if (rank >= 11) return 10;
  return rank;
}

export function evaluatePokerHand(cards: PlayingCard[], jokers: JokerCard[] = []): HandEvaluation {
  if (cards.length === 0) {
    return {
      handName: 'Select Cards',
      baseChips: 0,
      baseMult: 0,
      cardChips: 0,
      jokerChips: 0,
      jokerAddMult: 0,
      jokerXMult: 1,
      finalChips: 0,
      finalMult: 0,
      totalScore: 0,
    };
  }

  const rankCounts = new Map<number, number>();
  const suitCounts = new Map<Suit, number>();
  for (const c of cards) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
    suitCounts.set(c.suit, (suitCounts.get(c.suit) ?? 0) + 1);
  }

  const counts = [...rankCounts.values()].sort((a, b) => b - a);
  const uniqueRanks = [...rankCounts.keys()].sort((a, b) => a - b);

  const isFlush = cards.length === 5 && suitCounts.size === 1;
  let isStraight = false;
  if (cards.length === 5 && uniqueRanks.length === 5) {
    const normalStraight = uniqueRanks[4] - uniqueRanks[0] === 4;
    const wheelStraight =
      uniqueRanks[0] === 2 &&
      uniqueRanks[1] === 3 &&
      uniqueRanks[2] === 4 &&
      uniqueRanks[3] === 5 &&
      uniqueRanks[4] === 14;
    isStraight = normalStraight || wheelStraight;
  }

  let handName = 'High Card';
  let baseChips = 10;
  let baseMult = 1;

  if (isStraight && isFlush) {
    handName = 'Straight Flush';
    baseChips = 100;
    baseMult = 8;
  } else if (counts[0] === 4) {
    handName = 'Four of a Kind';
    baseChips = 60;
    baseMult = 7;
  } else if (counts[0] === 3 && counts[1] === 2) {
    handName = 'Full House';
    baseChips = 45;
    baseMult = 4;
  } else if (isFlush) {
    handName = 'Flush';
    baseChips = 40;
    baseMult = 4;
  } else if (isStraight) {
    handName = 'Straight';
    baseChips = 35;
    baseMult = 4;
  } else if (counts[0] === 3) {
    handName = 'Three of a Kind';
    baseChips = 30;
    baseMult = 3;
  } else if (counts[0] === 2 && counts[1] === 2) {
    handName = 'Two Pair';
    baseChips = 25;
    baseMult = 2;
  } else if (counts[0] === 2) {
    handName = 'Pair';
    baseChips = 15;
    baseMult = 2;
  }

  const cardChips = cards.reduce((sum, c) => sum + getCardChipValue(c.rank), 0);

  let jokerChips = 0;
  let jokerAddMult = 0;
  let jokerXMult = 1;

  for (const joker of jokers) {
    switch (joker.effectType) {
      case 'flat_mult':
        jokerAddMult += joker.value;
        break;
      case 'red_mult': {
        const redCount = cards.filter((c) => c.suit === 'hearts' || c.suit === 'diamonds').length;
        jokerAddMult += redCount * joker.value;
        break;
      }
      case 'face_chips': {
        const faceCount = cards.filter((c) => c.rank >= 11).length;
        jokerChips += faceCount * joker.value;
        break;
      }
      case 'pair_xmult': {
        if (handName === 'Pair' || handName === 'Two Pair') {
          jokerXMult *= joker.value;
        }
        break;
      }
      case 'spade_chips': {
        const spadeCount = cards.filter((c) => c.suit === 'spades').length;
        jokerChips += spadeCount * joker.value;
        break;
      }
      case 'flush_xmult': {
        if (handName === 'Flush' || handName === 'Straight Flush') {
          jokerXMult *= joker.value;
        }
        break;
      }
    }
  }

  const finalChips = baseChips + cardChips + jokerChips;
  const finalMult = Math.round((baseMult + jokerAddMult) * jokerXMult * 10) / 10;
  const totalScore = Math.round(finalChips * finalMult);

  return {
    handName,
    baseChips,
    baseMult,
    cardChips,
    jokerChips,
    jokerAddMult,
    jokerXMult,
    finalChips,
    finalMult,
    totalScore,
  };
}
