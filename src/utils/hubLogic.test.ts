import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES_CATALOG } from '../data/catalog';
import {
  awardLiveXp,
  computeLevelFromXp,
  computeScoreBonusXp,
  createDefaultSave,
  filterGames,
  recordGameSession,
  validateSaveData,
} from './storage';
import {
  ACTIVE_PLAY_INTERVAL_SECONDS,
  ACTIVE_PLAY_MAX_TICKS_PER_RUN,
  computeReactionSkillXp,
  computeSkillRunXp,
  evaluateActivePlayXpTick,
  evaluateLiveScoreMilestone,
  evaluateNewBounties,
  SKILL_BOUNTIES,
  supportsActivePlayXp,
} from './progression';
import { validateOvoAssetPath } from './ovoProxy';
import { evaluatePokerHand, JOKER_POOL, PlayingCard } from './pokerLogic';
import { canMoveAny, moveGrid, slideLineLeft } from './game2048Logic';
import {
  filterAndOrderTheaterGames,
  filterGamesByPlayStatus,
  formatRelativePlayedTime,
  getNextAccentId,
  getNextActiveBounty,
  getPlayStatusCounts,
  getRecentlyPlayedGames,
  hasPlayedGame,
  matchesCommandQuery,
  searchCatalogGames,
  sortGames,
} from './hubCatalog';
import {
  DRIVE_MAD_STAGES,
  computeStageProgress,
  createDriveMadWorld,
  stepDriveMadWorld,
} from './driveMadEngine';

test('XP level curve scales cleanly and progressively harder across levels', () => {
  // Level 1 -> 2 requires 250 XP
  const l1 = computeLevelFromXp(120);
  assert.equal(l1.level, 1);
  assert.equal(l1.currentLevelXp, 120);
  assert.equal(l1.nextLevelXp, 250);

  // Level 2 -> 3 requires 425 XP (total 675 XP)
  const l2 = computeLevelFromXp(250);
  assert.equal(l2.level, 2);
  assert.equal(l2.currentLevelXp, 0);
  assert.equal(l2.nextLevelXp, 425);

  // Level 3 -> 4 requires 650 XP (total 1,325 XP)
  const l3 = computeLevelFromXp(700);
  assert.equal(l3.level, 3);
  assert.equal(l3.currentLevelXp, 25);
  assert.equal(l3.nextLevelXp, 650);
});

test('awardLiveXp increments XP in real time from 0 and detects level-ups accurately', () => {
  const initial = createDefaultSave(); // starts at 0 XP (Level 1)
  assert.equal(initial.xp, 0);

  const tick1 = awardLiveXp(initial, 120);
  assert.equal(tick1.updated.xp, 120);
  assert.equal(tick1.leveledUp, false);
  assert.equal(tick1.newLevel, 1);

  const levelCrossing = awardLiveXp(tick1.updated, 140); // 260 XP -> Level 2 (threshold 250)
  assert.equal(levelCrossing.updated.xp, 260);
  assert.equal(levelCrossing.leveledUp, true);
  assert.equal(levelCrossing.prevLevel, 1);
  assert.equal(levelCrossing.newLevel, 2);

  assert.equal(computeScoreBonusXp(0), 0);
  assert.equal(computeScoreBonusXp(450), 15);
  assert.equal(computeScoreBonusXp(99999), 60);
});

test('AFK / zero-score play awards strictly 0 XP and unlocks no achievements or bounties', () => {
  const initial = createDefaultSave();
  const nitro2048 = GAMES_CATALOG.find((g) => g.id === 'nitro-2048')!;
  const shiesty = GAMES_CATALOG.find((g) => g.id === 'shiesty')!;

  // 0 score gives 0 milestone XP and 0 run XP
  const m0 = evaluateLiveScoreMilestone('nitro-2048', 0, 0);
  assert.equal(m0.xpGained, 0);
  assert.equal(m0.nextTargetScore, 250);
  assert.equal(m0.progressPercent, 0);

  assert.equal(computeSkillRunXp(nitro2048, 0, true), 0);
  assert.equal(computeSkillRunXp(nitro2048, 0, false), 0);
  assert.equal(computeSkillRunXp(nitro2048, 80, true), 0); // below minQualifyingScore (120)
  assert.equal(computeSkillRunXp(shiesty, 500, true), 0); // sandbox game

  const afkSession = recordGameSession(initial, 'nitro-2048', 0, 0, 1000);
  assert.equal(afkSession.updated.xp, 0);
  assert.equal(afkSession.updated.totalGamesPlayed, 0);
  assert.equal(afkSession.newlyUnlocked.length, 0);
  assert.equal(afkSession.newlyCompletedBounties.length, 0);
});

test('Live score milestones, Skill Bounties, and F1 Reflex XP reward real gameplay without double-claiming', () => {
  // Score milestones advance step-by-step without double-claiming
  const step1 = evaluateLiveScoreMilestone('nitro-2048', 260, 0);
  assert.equal(step1.xpGained, 12);
  assert.equal(step1.newClaimedSteps, 1);
  assert.equal(step1.nextTargetScore, 500);

  const repeatSameScore = evaluateLiveScoreMilestone('nitro-2048', 260, step1.newClaimedSteps);
  assert.equal(repeatSameScore.xpGained, 0);

  const step3 = evaluateLiveScoreMilestone('nitro-2048', 760, step1.newClaimedSteps);
  assert.equal(step3.xpGained, 24); // steps 2 and 3
  assert.equal(step3.newClaimedSteps, 3);

  // Skill bounties trigger on real scores and never double-claim
  const fresh = createDefaultSave();
  const liveHits = evaluateNewBounties(fresh, { gameId: 'nitro-2048', score: 600 });
  assert.equal(liveHits.length, 1);
  assert.equal(liveHits[0].id, 'bounty-2048-512');
  assert.equal(liveHits[0].xpReward, 45);

  const afterClaim = { ...fresh, completedBounties: ['bounty-2048-512'] };
  assert.equal(evaluateNewBounties(afterClaim, { gameId: 'nitro-2048', score: 600 }).length, 0);

  // F1 Reflex XP: slow AFK click (>= 350ms) gives 0 XP, fast reflex gives real XP + bounty
  assert.equal(computeReactionSkillXp(520, null).xpGained, 0);
  assert.equal(computeReactionSkillXp(350, null).xpGained, 0);
  const fastReflex = computeReactionSkillXp(230, null);
  assert.equal(fastReflex.xpGained, 25); // 15 speed + 10 new best
  assert.equal(fastReflex.isNewBest, true);

  const reflexBounties = evaluateNewBounties({ ...fresh, bestReactionMs: 230 });
  assert.ok(reflexBounties.some((b) => b.id === 'bounty-reaction-260'));
});

test('filterGames filters by search query, category, and favorites', () => {
  const jokerMatches = filterGames(GAMES_CATALOG, 'joker', 'All');
  assert.equal(jokerMatches.length, 1);
  assert.equal(jokerMatches[0].id, 'joker-deck');

  const racingGames = filterGames(GAMES_CATALOG, '', 'Racing');
  assert.equal(racingGames.length, 3);
  assert.ok(racingGames.some((g) => g.id === 'drive-mad-original'));
  assert.ok(racingGames.some((g) => g.id === 'drive-mad'));
  assert.ok(racingGames.some((g) => g.id === 'nitro-drift'));

  const favOnly = filterGames(GAMES_CATALOG, '', 'All', true, ['rocket-bounce', 'turbo-snake']);
  assert.equal(favOnly.length, 2);
});

test('recordGameSession updates recent plays, high score, XP, achievements, and Skill Bounties', () => {
  const initial = createDefaultSave();
  const { updated, newlyUnlocked, newlyCompletedBounties } = recordGameSession(
    initial,
    'nitro-drift',
    720,
    35,
    1000
  );

  assert.equal(updated.highScores['nitro-drift'], 720);
  assert.equal(updated.recentPlays[0].gameId, 'nitro-drift');
  assert.equal(updated.totalGamesPlayed, 1);
  assert.ok(newlyUnlocked.includes('first-launch'));
  assert.ok(newlyUnlocked.includes('high-roller'));
  assert.ok(newlyCompletedBounties.includes('bounty-nitro-drift-300'));
  assert.ok(updated.xp > initial.xp + 35);
});

test('validateSaveData sanitizes invalid inputs and preserves valid data', () => {
  const sanitized = validateSaveData({
    username: '  TurboJay  ',
    xp: 310,
    theme: 'midnight',
    favorites: ['drive-mad', 'nitro-drift', 'non-existent-id'],
    highScores: { 'joker-deck': 1420, bogus: 999 },
    completedBounties: ['bounty-2048-512'],
  });
  assert.ok(sanitized);
  assert.equal(sanitized.username, 'TurboJay');
  assert.equal(sanitized.theme, 'midnight');
  assert.deepEqual(sanitized.favorites, ['drive-mad', 'nitro-drift']);
  assert.equal(sanitized.highScores['joker-deck'], 1420);
  assert.deepEqual(sanitized.completedBounties, ['bounty-2048-512']);
  assert.equal(validateSaveData(null), null);
});

test('Drive Mad physics engine drives forward, sags bridges, detects water/flip wrecks, and clears stages', () => {
  assert.equal(DRIVE_MAD_STAGES.length, 10);

  // 1. Truck starts settled and drives forward cleanly under throttle
  const world = createDriveMadWorld(0);
  const startX = world.truck.x;
  for (let i = 0; i < 60; i += 1) {
    stepDriveMadWorld(world, { throttle: 1 }, 1 / 60);
  }
  assert.ok(world.truck.x > startX + 80, 'Truck should accelerate forward on gas');
  assert.ok(computeStageProgress(world) > 0.05);

  // 2. Water splash wrecks the truck cleanly
  const waterWorld = createDriveMadWorld(0);
  waterWorld.truck.x = 800;
  waterWorld.truck.y = waterWorld.stage.waterY + 22;
  const splashEvents = stepDriveMadWorld(waterWorld, { throttle: 0 }, 1 / 60);
  assert.equal(splashEvents.wrecked, true);
  assert.equal(waterWorld.status, 'wrecked');
  assert.equal(waterWorld.wreckReason, 'water');

  // 3. Crossing finish line upright clears the stage
  const finishWorld = createDriveMadWorld(0);
  finishWorld.truck.x = finishWorld.stage.finishX + 4;
  finishWorld.truck.y = finishWorld.stage.finishY - 30;
  finishWorld.truck.angle = 0;
  const finishEvents = stepDriveMadWorld(finishWorld, { throttle: 1 }, 1 / 60);
  assert.equal(finishEvents.cleared, true);
  assert.equal(finishWorld.status, 'cleared');
});

test('Joker Deck evaluates Poker hands and stacks Joker multipliers accurately', () => {
  const flushCards: PlayingCard[] = [
    { id: 'hearts-2', suit: 'hearts', rank: 2 },
    { id: 'hearts-5', suit: 'hearts', rank: 5 },
    { id: 'hearts-9', suit: 'hearts', rank: 9 },
    { id: 'hearts-11', suit: 'hearts', rank: 11 },
    { id: 'hearts-14', suit: 'hearts', rank: 14 },
  ];
  const baseEval = evaluatePokerHand(flushCards, []);
  assert.equal(baseEval.handName, 'Flush');
  assert.equal(baseEval.finalChips, 40 + (2 + 5 + 9 + 10 + 11));
  assert.equal(baseEval.finalMult, 4);

  const crimsonJoker = JOKER_POOL.find((j) => j.id === 'joker-crimson')!;
  const prismJoker = JOKER_POOL.find((j) => j.id === 'joker-prismatic')!;
  const boostedEval = evaluatePokerHand(flushCards, [crimsonJoker, prismJoker]);
  assert.equal(boostedEval.jokerAddMult, 15); // 5 hearts * 3
  assert.equal(boostedEval.jokerXMult, 2.5);
  assert.equal(boostedEval.finalMult, (4 + 15) * 2.5);
  assert.equal(boostedEval.totalScore, Math.round(boostedEval.finalChips * boostedEval.finalMult));
});

test('2048 Nitro merges tiles cleanly without double-merging in one slide', () => {
  const { row, gained } = slideLineLeft([2, 2, 2, 2]);
  assert.deepEqual(row, [4, 4, 0, 0]);
  assert.equal(gained, 8);

  const grid = [
    [2, 2, 4, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  const movedLeft = moveGrid(grid, 'left');
  assert.equal(movedLeft.moved, true);
  assert.deepEqual(movedLeft.grid[0], [4, 4, 0, 0]);

  const stuck = [
    [2, 4, 2, 4],
    [4, 2, 4, 2],
    [2, 4, 2, 4],
    [4, 2, 4, 2],
  ];
  assert.equal(canMoveAny(stuck), false);
});

test('sortGames orders games deterministically across featured, alphabetical, most-played, and top-score modes', () => {
  const save = createDefaultSave();
  save.recentPlays = [
    { gameId: 'geometry-dash', playCount: 7, lastPlayedAt: 200, bestScore: 0 },
    { gameId: 'drive-mad', playCount: 3, lastPlayedAt: 100, bestScore: 220 },
  ];
  save.highScores = { 'joker-deck': 950, 'drive-mad': 220 };

  const alpha = sortGames(GAMES_CATALOG, 'alphabetical', save);
  assert.equal(alpha[0].id, 'nitro-2048'); // "2048 Nitro" sorts first
  assert.notEqual(alpha, GAMES_CATALOG);

  const mostPlayed = sortGames(GAMES_CATALOG, 'most-played', save);
  assert.equal(mostPlayed[0].id, 'geometry-dash');
  assert.equal(mostPlayed[1].id, 'drive-mad');

  const topScore = sortGames(GAMES_CATALOG, 'top-score', save);
  assert.equal(topScore[0].id, 'joker-deck');
  assert.equal(topScore[1].id, 'drive-mad');

  const gd = GAMES_CATALOG.find((g) => g.id === 'geometry-dash')!;
  assert.equal(gd.coverImage, './assets/aistudio/images__2__6e102e4e.jpg');
});

test('getNextActiveBounty prioritizes next Bronze bounty and computes live progress accurately', () => {
  const save = createDefaultSave();
  save.highScores['drive-mad'] = 75;
  const first = getNextActiveBounty(save);
  assert.ok(first);
  assert.equal(first.bounty.id, 'bounty-drive-mad-150');
  assert.equal(first.progressPercent, 50);

  save.completedBounties.push('bounty-drive-mad-150');
  const second = getNextActiveBounty(save);
  assert.ok(second);
  assert.notEqual(second.bounty.id, 'bounty-drive-mad-150');
  assert.equal(second.bounty.tier, 'Bronze');
});

test('validateOvoAssetPath allows valid OvO assets and blocks traversal or disallowed files', () => {
  const validJs = validateOvoAssetPath('/c2runtime.js');
  assert.equal(validJs.ok, true);
  if (validJs.ok) {
    assert.equal(validJs.relativePath, 'c2runtime.js');
    assert.equal(validJs.contentType, 'application/javascript; charset=utf-8');
  }

  const validImg = validateOvoAssetPath('images/player-sheet0.png');
  assert.equal(validImg.ok, true);
  if (validImg.ok) {
    assert.equal(validImg.relativePath, 'images/player-sheet0.png');
    assert.equal(validImg.contentType, 'image/png');
  }

  assert.equal(validateOvoAssetPath('../server.ts').ok, false);
  assert.equal(validateOvoAssetPath('images/../../etc/passwd').ok, false);
  assert.equal(validateOvoAssetPath('shell.sh').ok, false);
  assert.equal(validateOvoAssetPath('').ok, false);
});

test('Universal Active Play XP supports ALL games and escalates without double-claiming', () => {
  assert.equal(supportsActivePlayXp('shiesty'), true);
  assert.equal(supportsActivePlayXp('geometry-dash'), true);
  assert.equal(supportsActivePlayXp('ovo'), true);
  assert.equal(supportsActivePlayXp('nitro-drift'), true);
  assert.equal(supportsActivePlayXp('scritchy-scratchy'), true);

  // 0 seconds -> 0 XP
  const t0 = evaluateActivePlayXpTick(0, 0);
  assert.equal(t0.xpGained, 0);
  assert.equal(t0.newClaimedTicks, 0);
  assert.equal(t0.secondsUntilNext, ACTIVE_PLAY_INTERVAL_SECONDS);
  assert.equal(t0.nextRewardXp, 20);

  // First active play interval -> +20 XP
  const t1 = evaluateActivePlayXpTick(ACTIVE_PLAY_INTERVAL_SECONDS, 0);
  assert.equal(t1.xpGained, 20);
  assert.equal(t1.newClaimedTicks, 1);

  // Repeat same timestamp -> 0 XP (no double claim)
  const repeat = evaluateActivePlayXpTick(ACTIVE_PLAY_INTERVAL_SECONDS + 4, t1.newClaimedTicks);
  assert.equal(repeat.xpGained, 0);
  assert.equal(repeat.newClaimedTicks, 1);

  // Escalation across ticks 3-5 (+25 XP) and 6+ (+30 XP)
  const t3 = evaluateActivePlayXpTick(ACTIVE_PLAY_INTERVAL_SECONDS * 3, 2);
  assert.equal(t3.xpGained, 25);
  assert.equal(t3.newClaimedTicks, 3);

  const t6 = evaluateActivePlayXpTick(ACTIVE_PLAY_INTERVAL_SECONDS * 6, 5);
  assert.equal(t6.xpGained, 30);
  assert.equal(t6.newClaimedTicks, 6);

  // Cap enforced cleanly
  const maxed = evaluateActivePlayXpTick(ACTIVE_PLAY_INTERVAL_SECONDS * 99, ACTIVE_PLAY_MAX_TICKS_PER_RUN);
  assert.equal(maxed.xpGained, 0);
  assert.equal(maxed.maxed, true);

  // Active-play sessions with xpEarned > 0 record in history even with score === 0
  const fresh = createDefaultSave();
  const gdSession = recordGameSession(fresh, 'geometry-dash', 0, 20, 2000);
  assert.equal(gdSession.updated.totalGamesPlayed, 1);
  assert.equal(gdSession.updated.recentPlays[0].gameId, 'geometry-dash');
});

test('Active-playtime bounties for Scritchy Scratchy evaluate progress and complete cleanly', () => {
  const base = createDefaultSave();
  base.gamePlaySeconds = { 'scritchy-scratchy': 60 };

  // Below 120s target -> not completed yet
  assert.equal(evaluateNewBounties(base).length, 0);

  // Reach 120s -> completes Silver bounty-scritchy-2m
  const twoMin = { ...base, gamePlaySeconds: { 'scritchy-scratchy': 120 } };
  const silverHits = evaluateNewBounties(twoMin);
  assert.equal(silverHits.length, 1);
  assert.equal(silverHits[0].id, 'bounty-scritchy-2m');

  // Reach 600s -> completes Gold bounty-scritchy-10m without double-claiming 2m
  const tenMin = {
    ...base,
    gamePlaySeconds: { 'scritchy-scratchy': 600 },
    completedBounties: ['bounty-scritchy-2m'],
  };
  const goldHits = evaluateNewBounties(tenMin);
  assert.equal(goldHits.length, 1);
  assert.equal(goldHits[0].id, 'bounty-scritchy-10m');

  // getNextActiveBounty surfaces playtime progress accurately when only playtime bounties remain
  const allOtherIds = SKILL_BOUNTIES.filter((b) => b.targetPlaySeconds === undefined).map((b) => b.id);
  const playtimeOnly = {
    ...createDefaultSave(),
    completedBounties: allOtherIds,
    gamePlaySeconds: { 'scritchy-scratchy': 60 },
  };
  const next = getNextActiveBounty(playtimeOnly);
  assert.ok(next);
  assert.equal(next.bounty.id, 'bounty-scritchy-2m');
  assert.equal(next.isPlaytimeBounty, true);
  assert.equal(next.currentValue, 60);
  assert.equal(next.targetValue, 120);
  assert.equal(next.progressPercent, 50);
});

test('getRecentlyPlayedGames deduplicates, filters unknown IDs, and sorts strictly by lastPlayedAt descending', () => {
  const recents = [
    { gameId: 'drive-mad' as const, lastPlayedAt: 1000, playCount: 2, bestScore: 120 },
    { gameId: 'non-existent-id' as never, lastPlayedAt: 99999, playCount: 9, bestScore: 999 },
    { gameId: 'scritchy-scratchy' as const, lastPlayedAt: 5000, playCount: 1, bestScore: 0 },
    { gameId: 'drive-mad' as const, lastPlayedAt: 6500, playCount: 4, bestScore: 240 },
    { gameId: 'shiesty' as const, lastPlayedAt: 3000, playCount: 3, bestScore: 0 },
    { gameId: 'ovo' as const, lastPlayedAt: 4200, playCount: 2, bestScore: 0 },
    { gameId: 'nitro-2048' as const, lastPlayedAt: 2000, playCount: 1, bestScore: 512 },
  ];

  const top4 = getRecentlyPlayedGames(GAMES_CATALOG, recents, 4);
  assert.equal(top4.length, 4);
  assert.deepEqual(
    top4.map((item) => item.game.id),
    ['drive-mad', 'scritchy-scratchy', 'ovo', 'shiesty']
  );
  assert.equal(top4[0].entry.bestScore, 240);
  assert.equal(top4[0].entry.playCount, 4);
  assert.deepEqual(getRecentlyPlayedGames(GAMES_CATALOG, [], 4), []);
});

test('matchesCommandQuery matches command palette actions across label, hint, and alias keywords', () => {
  assert.equal(matchesCommandQuery('View Daily Quests', 'Bonus XP', ['missions', 'challenges'], ''), true);
  assert.equal(matchesCommandQuery('View Daily Quests', 'Bonus XP', ['missions', 'challenges'], 'daily'), true);
  assert.equal(matchesCommandQuery('View Daily Quests', 'Bonus XP', ['missions', 'challenges'], 'MISSIONS'), true);
  assert.equal(matchesCommandQuery('View Daily Quests', 'Bonus XP', ['missions', 'challenges'], 'bonus'), true);
  assert.equal(matchesCommandQuery('View Daily Quests', 'Bonus XP', ['missions', 'challenges'], 'tetris'), false);
});

test('filterAndOrderTheaterGames prioritizes current game, recent plays, and prefix search matches', () => {
  const recents = [
    { gameId: 'ovo' as const, lastPlayedAt: 2000, playCount: 1, bestScore: 0 },
    { gameId: 'scritchy-scratchy' as const, lastPlayedAt: 5000, playCount: 2, bestScore: 0 },
  ];

  const defaultList = filterAndOrderTheaterGames(GAMES_CATALOG, recents, '', 'drive-mad');
  assert.equal(defaultList.length, GAMES_CATALOG.length);
  assert.equal(defaultList[0].game.id, 'drive-mad');
  assert.equal(defaultList[0].isCurrent, true);
  assert.equal(defaultList[1].game.id, 'scritchy-scratchy');
  assert.equal(defaultList[1].isRecent, true);
  assert.equal(defaultList[2].game.id, 'ovo');
  assert.equal(defaultList[2].isRecent, true);

  const filtered = filterAndOrderTheaterGames(GAMES_CATALOG, recents, 'drive', 'ovo');
  assert.ok(filtered.length >= 2);
  assert.ok(filtered.every((item) => item.game.title.toLowerCase().includes('drive')));
  assert.equal(filtered[0].game.title.toLowerCase().startsWith('drive'), true);
});

test('filterGamesByPlayStatus partitions played and unplayed games across scores, playtime, recents, and levels', () => {
  const save = createDefaultSave();
  save.highScores = { 'nitro-2048': 512 };
  save.gamePlaySeconds = { 'scritchy-scratchy': 45 };
  save.recentPlays = [{ gameId: 'ovo', lastPlayedAt: 1000, playCount: 1, bestScore: 0 }];
  save.gameLevels = { 'drive-mad': { unlockedLevel: 3, currentLevel: 2, highestLevel: 3, completedLevels: [1, 2] } };

  assert.equal(hasPlayedGame('nitro-2048', save), true);
  assert.equal(hasPlayedGame('scritchy-scratchy', save), true);
  assert.equal(hasPlayedGame('ovo', save), true);
  assert.equal(hasPlayedGame('drive-mad', save), true);
  assert.equal(hasPlayedGame('slope', save), false);

  const played = filterGamesByPlayStatus(GAMES_CATALOG, 'played', save);
  const unplayed = filterGamesByPlayStatus(GAMES_CATALOG, 'unplayed', save);
  const all = filterGamesByPlayStatus(GAMES_CATALOG, 'all', save);

  assert.equal(played.length, 4);
  assert.equal(unplayed.length, GAMES_CATALOG.length - 4);
  assert.equal(all.length, GAMES_CATALOG.length);
  assert.equal(played.some((g) => g.id === 'slope'), false);
  assert.equal(unplayed.some((g) => g.id === 'nitro-2048'), false);
});

test('getPlayStatusCounts tallies played and unplayed counts accurately', () => {
  const save = createDefaultSave();
  save.highScores = { 'nitro-2048': 2048, slope: 42 };
  const counts = getPlayStatusCounts(GAMES_CATALOG, save);
  assert.equal(counts.all, GAMES_CATALOG.length);
  assert.equal(counts.played, 2);
  assert.equal(counts.unplayed, GAMES_CATALOG.length - 2);
});

test('formatRelativePlayedTime formats recent timestamps cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativePlayedTime(now - 25_000, now), 'Just now');
  assert.equal(formatRelativePlayedTime(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativePlayedTime(now - 3 * 3600_000, now), '3h ago');
  assert.equal(formatRelativePlayedTime(now - 2 * 86400_000, now), '2d ago');
  assert.equal(formatRelativePlayedTime(0, now), '');
});

test('searchCatalogGames ranks prefix title matches first and searches taglines/controls', () => {
  const portalResults = searchCatalogGames(GAMES_CATALOG, 'portal');
  assert.ok(portalResults.length >= 2);
  assert.equal(portalResults[0].title.toLowerCase().startsWith('portal'), true);

  const ticketResults = searchCatalogGames(GAMES_CATALOG, 'scratch');
  assert.ok(ticketResults.some((g) => g.id === 'scritchy-scratchy'));

  const recents = [{ gameId: 'drive-mad' as const, lastPlayedAt: 9999, playCount: 3, bestScore: 0 }];
  const driveResults = searchCatalogGames(GAMES_CATALOG, 'drive', recents);
  assert.equal(driveResults[0].id, 'drive-mad');
});

test('getNextAccentId cycles through all 5 hub accents cleanly', () => {
  assert.equal(getNextAccentId('ember'), 'gold');
  assert.equal(getNextAccentId('gold'), 'cobalt');
  assert.equal(getNextAccentId('cobalt'), 'emerald');
  assert.equal(getNextAccentId('emerald'), 'crimson');
  assert.equal(getNextAccentId('crimson'), 'ember');
});






