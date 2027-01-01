import { GameId, GameMeta, HubSaveData } from '../types';

export type GameDifficultyLabel = 'Chill' | 'Balanced' | 'Intense' | 'Master';

export interface UniqueGameProfile {
  /** Short evocative style/vibe label unique to this game */
  vibe: string;
  /** Challenge level */
  difficulty: GameDifficultyLabel;
  /** Signature mechanics or standout features (unboxed concise phrases) */
  highlights: [string, string, string];
  /** Handcrafted strategy tips tailored specifically to this game */
  proTips: [string, string, string];
  /** Suggested milestone score target for players setting a personal goal */
  suggestedGoalScore: number;
  /** Related game IDs for seamless 1-click similar-game discovery */
  similarIds: [GameId, GameId, GameId];
}

export const GAME_PROFILES: Record<GameId, UniqueGameProfile> = {
  dirtillion: {
    vibe: 'Shared MMO Sandbox',
    difficulty: 'Chill',
    highlights: ['1 trillion shared blocks', 'Guilds & live trading', '228+ collectible items'],
    proTips: [
      'Match full tool and outfit sets early to unlock passive set-bonus dig speed.',
      'Open pack bundles in batches so duplicate drops can be traded with guildmates.',
      'Use M to scout dense rare-vein tunnels other players already carved down to.',
    ],
    suggestedGoalScore: 500,
    similarIds: ['scritchy-scratchy', 'shiesty', 'nitro-2048'],
  },
  'scritchy-scratchy': {
    vibe: 'Tactile Jackpot Sim',
    difficulty: 'Chill',
    highlights: ['Real Unity WebGL v1.2.98d', 'Multiplier upgrade shop', 'Auto-saved progress'],
    proTips: [
      'Reinvest early ticket payouts into multiplier upgrades before buying top-tier cards.',
      'Sweep wide diagonal strokes across silver foil to reveal symbols faster with fewer passes.',
      'Save a bankroll buffer so a cold streak never stalls your highest-yield ticket tier.',
    ],
    suggestedGoalScore: 1000,
    similarIds: ['joker-deck', 'dirtillion', 'nitro-2048'],
  },
  shiesty: {
    vibe: '3D Urban Sandbox',
    difficulty: 'Intense',
    highlights: ['Open-city free roam', 'Drivable getaway cars', 'Police chase escapes'],
    proTips: [
      'Park a fast getaway car facing the main road right outside before hitting a shop.',
      'Break line-of-sight around tight city blocks instead of driving in straight lines.',
      'Tap Tab to check upgrades and stash gear between chases when heat drops.',
    ],
    suggestedGoalScore: 800,
    similarIds: ['dirtillion', 'drive-mad-original', 'meteor-defense'],
  },
  'drive-mad-original': {
    vibe: '100+ Physics Stunts',
    difficulty: 'Balanced',
    highlights: ['Official Fancade WASM', 'Collapsing bridges', '100+ wild vehicles'],
    proTips: [
      'Feather gas and reverse in mid-air to level your tires right before touchdown.',
      'Pause a split-second before loose bridge planks so your front axle does not catch.',
      'Tap R or Space immediately on bad flips to keep muscle memory sharp for tough gaps.',
    ],
    suggestedGoalScore: 300,
    similarIds: ['drive-mad', 'nitro-drift', 'rocket-bounce'],
  },
  'drive-mad': {
    vibe: 'Voxel Suspension Stunts',
    difficulty: 'Balanced',
    highlights: ['10 handcrafted stages', 'Bouncy spring physics', 'Tilting seesaw jumps'],
    proTips: [
      'Ease off the throttle at the crest of steep ramps to prevent uncontrolled backflips.',
      'On seesaws, brake right past the pivot point so the far edge rises smoothly.',
      'Land slightly rear-wheels-first on big drops to let the suspension absorb impact.',
    ],
    suggestedGoalScore: 300,
    similarIds: ['drive-mad-original', 'nitro-drift', 'rocket-bounce'],
  },
  'geometry-dash': {
    vibe: 'Precision Rhythm Runner',
    difficulty: 'Master',
    highlights: ['Full GD 2.209 WASM', 'Crisp jump buffering', 'Local progress saves'],
    proTips: [
      'Hold jump slightly before hitting yellow/pink pads to buffer tight chain inputs.',
      'Listen to the beat rather than watching only spikes—most hazards align to the music.',
      'Use Practice checkpoints to drill the last 25% of a level before going for a full clear.',
    ],
    suggestedGoalScore: 500,
    similarIds: ['pulse-orbit', 'ovo', 'slope'],
  },
  slope: {
    vibe: 'Hyper-Speed 3D Runner',
    difficulty: 'Intense',
    highlights: ['Endless neon speedrun', 'Hair-trigger steering', 'Dynamic slope physics'],
    proTips: [
      'Use short feather taps instead of holding A/D so momentum never whips you off the edge.',
      'Keep your eyes two ramps ahead to line up landing lanes before you leave the lip.',
      'Stay near the center lane on narrow tunnels so you have equal escape room left or right.',
    ],
    suggestedGoalScore: 40,
    similarIds: ['ovo', 'geometry-dash', 'nitro-drift'],
  },
  ovo: {
    vibe: 'Parkour Speedrun Lab',
    difficulty: 'Intense',
    highlights: ['Slide-jump momentum', 'Dive & wall-kick tech', 'Built for speedrunning'],
    proTips: [
      'Chain Down (slide) right into Jump for a huge horizontal burst across wide spike pits.',
      'Tap Down in mid-air to smash through fragile glass floors and bounce higher off ground slams.',
      'Wall-slide briefly to reset jump timing on vertical shafts before kicking off the opposite wall.',
    ],
    suggestedGoalScore: 300,
    similarIds: ['geometry-dash', 'slope', 'portal-2'],
  },
  'portal-2': {
    vibe: 'Spatial Portal Puzzles',
    difficulty: 'Balanced',
    highlights: ['8 Aperture chambers', 'Momentum flinging', 'HTTPortal live cube lab'],
    proTips: [
      'Remember momentum conservation: speedy thing goes into floor portal, speedy thing comes out wall portal.',
      'Drop Weighted Cubes onto buttons first so doors stay open while you reposition portals.',
      'In HTTPortal Lab, stack HTML tag cubes cleanly in order to test live rendered webpages.',
    ],
    suggestedGoalScore: 400,
    similarIds: ['portal-2-source', 'ovo', 'nitro-2048'],
  },
  'portal-2-source': {
    vibe: 'First-Person 3D Chambers',
    difficulty: 'Balanced',
    highlights: ['3D Source-style chambers', 'Faith Plates & Fizzlers', 'Live .vmf map viewer'],
    proTips: [
      'Always clear Fizzlers before carrying cubes across—Fizzlers vaporize portals and test cubes.',
      'Use Aerial Faith Plates to build flight arcs, then place your exit portal at the peak of your jump.',
      'Tap Tab anytime to inspect the real .vmf blueprint geometry behind the current chamber.',
    ],
    suggestedGoalScore: 450,
    similarIds: ['portal-2', 'shiesty', 'slope'],
  },
  'nitro-drift': {
    vibe: 'Midnight Highway Racer',
    difficulty: 'Balanced',
    highlights: ['Launch ramp combos', 'Nitro boost chains', 'Near-miss scoring'],
    proTips: [
      'Trigger Nitro right before hitting a launch ramp to multiply airborne distance points.',
      'Thread clean near-misses between traffic lanes to keep your drift multiplier climbing.',
      'Save a burst of boost for straightaways rather than tight chicane corners.',
    ],
    suggestedGoalScore: 450,
    similarIds: ['drive-mad', 'drive-mad-original', 'slope'],
  },
  'rocket-bounce': {
    vibe: 'Stratosphere Launch Arcade',
    difficulty: 'Balanced',
    highlights: ['Timing power gauge', 'Mid-air slam dives', 'Golden ring chains'],
    proTips: [
      'Hit Space right at the peak of the launch needle for maximum initial canyon velocity.',
      'Slam-dive straight onto spring pads and jet boosters to convert height into forward speed.',
      'Aim through golden sky rings on the descent to refill boost momentum into orbit.',
    ],
    suggestedGoalScore: 350,
    similarIds: ['drive-mad', 'pulse-orbit', 'apex-breaker'],
  },
  'joker-deck': {
    vibe: 'Poker Roguelike Builder',
    difficulty: 'Balanced',
    highlights: ['Stacking Joker combos', 'Escalating Ante blinds', 'Between-round shop'],
    proTips: [
      'Pair at least one Chips Joker with a Mult Joker so your score scales multiplicatively.',
      'Use discards aggressively to hunt Flushes or Full Houses on Boss Blinds.',
      'Keep a small gold reserve between shops so you never miss a rare synergy Joker.',
    ],
    suggestedGoalScore: 600,
    similarIds: ['scritchy-scratchy', 'nitro-2048', 'portal-2'],
  },
  'pulse-orbit': {
    vibe: 'Cosmic Rhythm Timing',
    difficulty: 'Intense',
    highlights: ['Twin fire & ice planets', 'Accelerating cosmic tracks', '1-button precision'],
    proTips: [
      'Focus on the next corner tile ahead of your moving planet rather than the center pivot.',
      'Sharp 90-degree turns need quicker double-taps than straight 180-degree tiles.',
      'Lock into the audio pulse—closing your eyes to visual flare makes high BPM sections easier.',
    ],
    suggestedGoalScore: 250,
    similarIds: ['geometry-dash', 'rocket-bounce', 'turbo-snake'],
  },
  'meteor-defense': {
    vibe: 'Vector Starfighter Arena',
    difficulty: 'Intense',
    highlights: ['3 distinct enemy classes', 'Thruster dash dodge', 'Escalating wave bossing'],
    proTips: [
      'Save Space thruster dash strictly to cross telegraphed beam-charger firing lanes.',
      'Clear fast swarm chasers first while circling wide around slower orbiters.',
      'Lead your shots slightly ahead of flanking enemies to maintain continuous damage.',
    ],
    suggestedGoalScore: 500,
    similarIds: ['shiesty', 'apex-breaker', 'turbo-snake'],
  },
  'apex-breaker': {
    vibe: 'Plasma Brick Fortress',
    difficulty: 'Balanced',
    highlights: ['Multi-ball chaos drops', 'Angled paddle physics', 'Layered crystal forts'],
    proTips: [
      'Catch balls near the outer edges of the paddle to carve sharp angles behind top-row bricks.',
      'Always prioritize catching Multi-Ball over Wide Paddle to shred armored crystal layers.',
      'Tunnel up one side column early so the plasma ball bounces rapidly above the fortress.',
    ],
    suggestedGoalScore: 400,
    similarIds: ['turbo-snake', 'meteor-defense', 'rocket-bounce'],
  },
  'turbo-snake': {
    vibe: 'Neon Nitro Serpent',
    difficulty: 'Balanced',
    highlights: ['Hold-to-boost nitro', 'Expiring golden orbs', 'Combo trail chains'],
    proTips: [
      'Tap Turbo Boost in short controlled bursts to snatch expiring golden orbs safely.',
      'Coil cleanly along outer walls once your trail gets long so you never box yourself in.',
      'Leave an escape lane of at least 2 grid widths before turning back toward the center.',
    ],
    suggestedGoalScore: 300,
    similarIds: ['apex-breaker', 'pulse-orbit', 'slope'],
  },
  'nitro-2048': {
    vibe: 'Molten Tile Strategy',
    difficulty: 'Chill',
    highlights: ['Instant Z-key Undo', 'Endless post-2048 mode', 'Auto-saved board state'],
    proTips: [
      'Anchor your highest tile in one corner and never swipe away from that anchor edge.',
      'Keep your top row strictly ordered from largest to smallest so chain merges cascade cleanly.',
      'Use Z Undo immediately if a random 2-tile spawns underneath your corner anchor.',
    ],
    suggestedGoalScore: 2048,
    similarIds: ['joker-deck', 'portal-2', 'scritchy-scratchy'],
  },
  'apex-survivor': {
    vibe: 'Bullet-Heaven Arena',
    difficulty: 'Intense',
    highlights: ['Mid-run 3-choice drafts', 'Magnetic XP vacuums', 'Phase Dash boss dodges'],
    proTips: [
      'Stack Magnet Radius early so XP crystals fly in safely while you kite boss swarms.',
      'Hold Phase Dash (Space) to slip cleanly out of corner traps rather than dashing into crowds.',
      'Pair Orbiting Blades with Rapid Fire to shred fast swarmers while focusing heavy bosses.',
    ],
    suggestedGoalScore: 1000,
    similarIds: ['meteor-defense', 'bastion-td', 'shiesty'],
  },
  'stack-rush': {
    vibe: 'Neon Speed Stacker',
    difficulty: 'Balanced',
    highlights: ['7-Bag SRS wall kicks', 'Hold & 3-piece queue', 'B2B Quad Blast combos'],
    proTips: [
      'Keep a clean 1-column well along the right edge and stash an I-piece in Hold for instant Quad Blasts.',
      'Use quick Hard Drops (Space) once lined up with the Ghost outline to maximize drop bonus points.',
      'Stay calm at Level 6+—you still get a brief lock-delay slide window to spin pieces into tight slots.',
    ],
    suggestedGoalScore: 2500,
    similarIds: ['nitro-2048', 'portal-2', 'pulse-orbit'],
  },
  'bastion-td': {
    vibe: 'Neon Tactical Defense',
    difficulty: 'Balanced',
    highlights: ['4 specialized turrets', 'Lv 1–3 upgrades & sell', '15 waves + Dreadnoughts'],
    proTips: [
      'Place a Cryo Emitter at inner track bends so nearby Rail Snipers and Pulse Cannons get double firing time.',
      'Upgrading a well-placed center turret to Lv 2 often out-damages two scattered Lv 1 turrets.',
      'Build at least one Rail Sniper before Wave 5 to melt the Dreadnought Boss from across the map.',
    ],
    suggestedGoalScore: 1800,
    similarIds: ['joker-deck', 'apex-survivor', 'meteor-defense'],
  },
  'block-blast': {
    vibe: 'Classic 8×8 Block Puzzle',
    difficulty: 'Chill',
    highlights: ['Classic 8×8 jewel grid', 'Multi-line combo multipliers', 'Tactile drag & shatter effects'],
    proTips: [
      'Chain clears within 3 moves to keep your combo multiplier climbing fast.',
      'Clearing multiple rows and columns at once triggers huge multi-line bonus points.',
      'Keep an open 3×3 pocket whenever possible so big square and L-shaped blocks never trap your hand.',
    ],
    suggestedGoalScore: 1500,
    similarIds: ['stack-rush', 'nitro-2048', 'portal-2'],
  },
  'stack-game': {
    vibe: 'Precision Timing Stacker',
    difficulty: 'Balanced',
    highlights: ['Perfect-snap alignment streaks', 'Sliced overhang debris physics', 'Smooth full-tower zoom-out'],
    proTips: [
      'Watch the left and right edges of your top block rather than the center—matching either edge locks in a Perfect snap.',
      'Chain Perfect snaps early so your platform stays wide when block speed ramps up past Level 16.',
      'Use Space or Enter for zero-drift rhythm timing when the blocks speed up.',
    ],
    suggestedGoalScore: 25,
    similarIds: ['stack-rush', 'pulse-orbit', 'block-blast'],
  },
};

export interface GameMasteryInfo {
  tier: 'Unranked' | 'Challenger' | 'Contender' | 'Specialist' | 'Master' | 'Apex Legend';
  points: number;
  nextTier: string | null;
  progressPercent: number;
  color: string;
}

const MASTERY_THRESHOLDS: Array<{
  tier: GameMasteryInfo['tier'];
  minPoints: number;
  color: string;
}> = [
  { tier: 'Unranked', minPoints: 0, color: '#a1a1aa' },
  { tier: 'Challenger', minPoints: 15, color: '#38bdf8' },
  { tier: 'Contender', minPoints: 45, color: '#34d399' },
  { tier: 'Specialist', minPoints: 90, color: '#facc15' },
  { tier: 'Master', minPoints: 160, color: '#fb923c' },
  { tier: 'Apex Legend', minPoints: 260, color: '#f43f5e' },
];

/**
 * Pure per-game Mastery calculation from real player telemetry (runs, playtime, score, bounties).
 */
export function computeGameMastery(
  gameId: GameId,
  save: HubSaveData,
  clearedBountyCountForGame = 0
): GameMasteryInfo {
  const bestScore = save.highScores[gameId] ?? 0;
  const playSeconds = save.gamePlaySeconds?.[gameId] ?? 0;
  const recent = save.recentPlays.find((r) => r.gameId === gameId);
  const runs = recent?.playCount ?? 0;
  const profile = GAME_PROFILES[gameId];

  const runPoints = Math.min(80, runs * 12);
  const timePoints = Math.min(90, Math.floor(playSeconds / 30) * 5);
  const scoreRatio = profile.suggestedGoalScore > 0 ? bestScore / profile.suggestedGoalScore : 0;
  const scorePoints = Math.min(80, Math.round(scoreRatio * 60));
  const bountyPoints = clearedBountyCountForGame * 35;

  const points = runPoints + timePoints + scorePoints + bountyPoints;

  let idx = 0;
  for (let i = 0; i < MASTERY_THRESHOLDS.length; i++) {
    if (points >= MASTERY_THRESHOLDS[i].minPoints) {
      idx = i;
    }
  }

  const current = MASTERY_THRESHOLDS[idx];
  const next = MASTERY_THRESHOLDS[idx + 1] ?? null;

  if (!next) {
    return {
      tier: current.tier,
      points,
      nextTier: null,
      progressPercent: 100,
      color: current.color,
    };
  }

  const span = Math.max(1, next.minPoints - current.minPoints);
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round(((points - current.minPoints) / span) * 100))
  );

  return {
    tier: current.tier,
    points,
    nextTier: next.tier,
    progressPercent,
    color: current.color,
  };
}

export function getUniqueGameProfile(gameId: GameId): UniqueGameProfile {
  return GAME_PROFILES[gameId];
}

export function getRelatedGames(game: GameMeta, catalog: GameMeta[]): GameMeta[] {
  const byId = new Map(catalog.map((g) => [g.id, g]));
  const profile = GAME_PROFILES[game.id];
  const picks: GameMeta[] = [];
  for (const id of profile.similarIds) {
    const found = byId.get(id);
    if (found && found.id !== game.id && !picks.some((p) => p.id === found.id)) {
      picks.push(found);
    }
  }
  if (picks.length < 3) {
    for (const candidate of catalog) {
      if (
        candidate.id !== game.id &&
        candidate.category === game.category &&
        !picks.some((p) => p.id === candidate.id)
      ) {
        picks.push(candidate);
        if (picks.length >= 3) break;
      }
    }
  }
  return picks.slice(0, 3);
}
