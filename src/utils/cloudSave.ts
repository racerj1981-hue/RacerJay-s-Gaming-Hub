import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DailyActivityEntry, DailyLoginStreak, GameId, GameLevelProgress, HubSaveData } from '../types';
import { validateDailyActivity } from './activityStats';
import { validateDailyStreak } from './dailyStreak';
import { validateSaveData } from './storage';

const HUB_SAVES_COLLECTION = 'hubSaves';

export interface FirestoreHubSaveDoc {
  ownerId: string;
  username: string;
  xp: number;
  theme: 'amber' | 'midnight';
  soundEnabled: boolean;
  cloakPresetId: string;
  panicKey: string;
  favorites: string[];
  highScores: Record<string, number>;
  gameLevels: Record<string, GameLevelProgress>;
  totalGamesPlayed: number;
  unlockedAchievements: string[];
  completedBounties: string[];
  notesText: string;
  bestReactionMs: number | null;
  saved2048: { score: number; cells: number[] } | null;
  ovoSaveSnapshot: Record<string, string> | null;
  dailyStreak: DailyLoginStreak;
  dailyActivity: DailyActivityEntry[];
  createdAt: unknown;
  updatedAt: unknown;
}

/**
 * Pure helper that converts HubSaveData into a strictly bounded Firestore document payload
 * complying with every invariant in firestore.rules and firebase-blueprint.json.
 */
export function buildFirestoreHubSavePayload(
  uid: string,
  save: HubSaveData,
  options: { createdAt: unknown; updatedAt: unknown }
): FirestoreHubSaveDoc {
  const highScores: Record<string, number> = {};
  for (const [k, v] of Object.entries(save.highScores).slice(0, 24)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      highScores[k] = Math.min(100000000, Math.round(v));
    }
  }

  const gameLevels: Record<string, GameLevelProgress> = {};
  for (const [k, v] of Object.entries(save.gameLevels || {}).slice(0, 24)) {
    if (!v) continue;
    gameLevels[k] = {
      unlockedLevel: Math.max(1, Math.min(999, Math.floor(v.unlockedLevel))),
      currentLevel: Math.max(1, Math.min(999, Math.floor(v.currentLevel))),
      highestLevel: Math.max(1, Math.min(999, Math.floor(v.highestLevel))),
      ...(v.completedLevels && v.completedLevels.length > 0
        ? { completedLevels: v.completedLevels.slice(0, 60).map((n) => Math.floor(n)) }
        : {}),
      ...(v.label ? { label: v.label.slice(0, 20) } : {}),
    };
  }

  let saved2048: { score: number; cells: number[] } | null = null;
  if (save.saved2048 && Array.isArray(save.saved2048.grid) && save.saved2048.grid.length === 4) {
    const flat = save.saved2048.grid.flat().map((n) => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0));
    if (flat.length === 16) {
      saved2048 = {
        score: Math.max(0, Math.min(10000000, Math.floor(save.saved2048.score))),
        cells: flat,
      };
    }
  }

  let ovoSaveSnapshot: Record<string, string> | null = null;
  if (save.ovoSaveSnapshot && typeof save.ovoSaveSnapshot === 'object') {
    const entries = Object.entries(save.ovoSaveSnapshot).slice(0, 40);
    const cleaned: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of entries) {
      if (k && k.length <= 96 && typeof v === 'string' && v.length <= 2400) {
        cleaned[k] = v;
        count += 1;
      }
    }
    if (count > 0) {
      ovoSaveSnapshot = cleaned;
    }
  }

  const bestReactionMs =
    typeof save.bestReactionMs === 'number' &&
    Number.isFinite(save.bestReactionMs) &&
    save.bestReactionMs >= 10 &&
    save.bestReactionMs <= 60000
      ? Math.round(save.bestReactionMs)
      : null;

  return {
    ownerId: uid,
    username: (save.username.trim() || 'RacerJay').slice(0, 32),
    xp: Math.max(0, Math.min(100000000, Math.floor(save.xp))),
    theme: save.theme === 'midnight' ? 'midnight' : 'amber',
    soundEnabled: Boolean(save.soundEnabled),
    cloakPresetId: (save.cloakPresetId || 'none').slice(0, 32),
    panicKey: (save.panicKey || '`').slice(0, 16),
    favorites: save.favorites.slice(0, 20),
    highScores,
    gameLevels,
    totalGamesPlayed: Math.max(0, Math.min(1000000, Math.floor(save.totalGamesPlayed))),
    unlockedAchievements: save.unlockedAchievements.slice(0, 40),
    completedBounties: save.completedBounties.slice(0, 40),
    notesText: (save.notesText || '').slice(0, 4000),
    bestReactionMs,
    saved2048,
    ovoSaveSnapshot,
    dailyStreak: validateDailyStreak(save.dailyStreak),
    dailyActivity: validateDailyActivity(save.dailyActivity).map((entry) => ({
      date: entry.date,
      playSeconds: entry.playSeconds,
      highScore: entry.highScore,
      sessions: entry.sessions,
    })),
    createdAt: options.createdAt,
    updatedAt: options.updatedAt,
  };
}

export function parseFirestoreHubSaveDoc(raw: unknown): HubSaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const recentPlays: HubSaveData['recentPlays'] = [];

  if (obj.highScores && typeof obj.highScores === 'object') {
    for (const [gameId, bestScore] of Object.entries(obj.highScores as Record<string, unknown>)) {
      if (typeof bestScore === 'number' && bestScore > 0) {
        recentPlays.push({
          gameId: gameId as GameId,
          lastPlayedAt: Date.now(),
          playCount: 1,
          bestScore: Math.round(bestScore),
        });
      }
    }
  }

  return validateSaveData({
    ...obj,
    recentPlays,
  });
}

/**
 * Pure fingerprint string used to avoid redundant Firestore writes when nothing persisted changed.
 */
export function computeCloudSaveFingerprint(save: HubSaveData): string {
  return JSON.stringify({
    u: save.username,
    x: save.xp,
    t: save.theme,
    s: save.soundEnabled,
    c: save.cloakPresetId,
    p: save.panicKey,
    f: save.favorites,
    h: save.highScores,
    l: save.gameLevels,
    g: save.totalGamesPlayed,
    a: save.unlockedAchievements,
    b: save.completedBounties,
    n: save.notesText,
    r: save.bestReactionMs,
    k: save.saved2048 ?? null,
    o: save.ovoSaveSnapshot ?? null,
    d: save.dailyStreak ?? null,
    da: save.dailyActivity ?? [],
  });
}

export interface LoadedCloudSave {
  exists: boolean;
  save: HubSaveData | null;
  createdAt: unknown | null;
}

export async function loadCloudHubSave(uid: string): Promise<LoadedCloudSave> {
  const path = `${HUB_SAVES_COLLECTION}/${uid}`;
  try {
    const snap = await getDoc(doc(db, HUB_SAVES_COLLECTION, uid));
    if (!snap.exists()) {
      return { exists: false, save: null, createdAt: null };
    }
    const data = snap.data();
    return {
      exists: true,
      save: parseFirestoreHubSaveDoc(data),
      createdAt: data.createdAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function writeCloudHubSave(
  uid: string,
  save: HubSaveData,
  existingCreatedAt: unknown | null
): Promise<unknown> {
  const path = `${HUB_SAVES_COLLECTION}/${uid}`;
  const ref = doc(db, HUB_SAVES_COLLECTION, uid);

  if (!existingCreatedAt) {
    const payload = buildFirestoreHubSavePayload(uid, save, {
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    try {
      await setDoc(ref, payload);
      // Fetch server createdAt once so subsequent syncs use immutable createdAt on update
      const createdSnap = await getDoc(ref);
      return createdSnap.data()?.createdAt ?? existingCreatedAt;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    const payload = buildFirestoreHubSavePayload(uid, save, {
      createdAt: existingCreatedAt,
      updatedAt: serverTimestamp(),
    });
    const { ownerId: _o, createdAt: _c, ...updateFields } = payload;
    try {
      await updateDoc(ref, updateFields);
      return existingCreatedAt;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}
