import { GameId, GameLevelProgress, HubSaveData } from '../types';
import { validateSaveData } from './storage';

const SAVE_CODE_PREFIX = 'RJ1-';
const IDB_NAME = 'racerjay_hub_saves_v1';
const IDB_STORE = 'hub_state';
const IDB_KEY = 'primary_save';

interface CompactSavePayload {
  u: string;
  x: number;
  t: HubSaveData['theme'];
  f: GameId[];
  h: Partial<Record<GameId, number>>;
  l: Partial<Record<GameId, [number, number, number, number[]?]>>;
  p: number;
  a: string[];
  b: string[];
  r: number | null;
  d?: [number, number, string | null, number];
  da?: Array<[string, number, number, number, string?]>;
  gp?: Partial<Record<GameId, number>>;
  tp?: number;
  dq?: [string, number, GameId[], number, number, string[], 0 | 1];
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(code: string): string {
  const padded = code.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((code.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/**
 * Encodes Hub XP, high scores, and per-game saved levels into a compact, copyable
 * Save Code (`RJ1-...`) so students can transfer progress between school Chromebooks
 * even without signing in.
 */
export function encodeSaveCode(save: HubSaveData): string {
  const compactLevels: CompactSavePayload['l'] = {};
  for (const [gameId, prog] of Object.entries(save.gameLevels || {})) {
    if (!prog) continue;
    compactLevels[gameId as GameId] = [
      prog.unlockedLevel,
      prog.currentLevel,
      prog.highestLevel,
      prog.completedLevels && prog.completedLevels.length > 0 ? prog.completedLevels : undefined,
    ];
  }

  const cleanHighScores: Partial<Record<GameId, number>> = {};
  for (const [gameId, score] of Object.entries(save.highScores || {})) {
    if (typeof score === 'number' && Number.isFinite(score) && score > 0) {
      cleanHighScores[gameId as GameId] = Math.round(score);
    }
  }

  const payload: CompactSavePayload = {
    u: save.username.slice(0, 24),
    x: Math.max(0, Math.floor(save.xp)),
    t: save.theme,
    f: save.favorites.slice(0, 12),
    h: cleanHighScores,
    l: compactLevels,
    p: save.totalGamesPlayed,
    a: save.unlockedAchievements.slice(0, 30),
    b: save.completedBounties.slice(0, 30),
    r: save.bestReactionMs,
    d: [
      save.dailyStreak.currentStreak,
      save.dailyStreak.bestStreak,
      save.dailyStreak.lastClaimDate,
      save.dailyStreak.totalDaysClaimed,
    ],
    da: (save.dailyActivity ?? []).slice(-14).map((e) =>
      e.topGameId
        ? [e.date, e.playSeconds, e.highScore, e.sessions, e.topGameId]
        : [e.date, e.playSeconds, e.highScore, e.sessions]
    ),
    ...(save.gamePlaySeconds && Object.keys(save.gamePlaySeconds).length > 0
      ? { gp: save.gamePlaySeconds }
      : {}),
    ...(save.totalPlaySeconds > 0 ? { tp: save.totalPlaySeconds } : {}),
    ...(save.dailyQuests
      ? {
          dq: [
            save.dailyQuests.date,
            save.dailyQuests.playSecondsToday,
            save.dailyQuests.gamesPlayedToday.slice(0, 18),
            save.dailyQuests.sessionsToday,
            save.dailyQuests.peakScoreToday,
            save.dailyQuests.claimedQuestIds.slice(0, 6),
            save.dailyQuests.sweepClaimed ? 1 : 0,
          ],
        }
      : {}),
  };

  return `${SAVE_CODE_PREFIX}${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeSaveCode(rawCode: string): HubSaveData | null {
  try {
    const trimmed = rawCode.trim();
    if (!trimmed.startsWith(SAVE_CODE_PREFIX)) return null;
    const encoded = trimmed.slice(SAVE_CODE_PREFIX.length).replace(/\s+/g, '');
    if (!encoded) return null;
    const json = fromBase64Url(encoded);
    const parsed = JSON.parse(json) as Partial<CompactSavePayload>;
    if (!parsed || typeof parsed !== 'object') return null;

    const gameLevels: Partial<Record<GameId, GameLevelProgress>> = {};
    if (parsed.l && typeof parsed.l === 'object') {
      for (const [gameId, tuple] of Object.entries(parsed.l)) {
        if (Array.isArray(tuple) && tuple.length >= 3) {
          gameLevels[gameId as GameId] = {
            unlockedLevel: Number(tuple[0]) || 1,
            currentLevel: Number(tuple[1]) || 1,
            highestLevel: Number(tuple[2]) || 1,
            completedLevels: Array.isArray(tuple[3])
              ? tuple[3].filter((n): n is number => typeof n === 'number' && n >= 1)
              : undefined,
          };
        }
      }
    }

    return validateSaveData({
      username: parsed.u,
      xp: parsed.x,
      theme: parsed.t,
      favorites: parsed.f,
      highScores: parsed.h,
      gameLevels,
      totalGamesPlayed: parsed.p,
      unlockedAchievements: parsed.a,
      completedBounties: parsed.b,
      bestReactionMs: parsed.r ?? null,
      dailyStreak: Array.isArray(parsed.d)
        ? {
            currentStreak: Number(parsed.d[0]) || 0,
            bestStreak: Number(parsed.d[1]) || 0,
            lastClaimDate: typeof parsed.d[2] === 'string' ? parsed.d[2] : null,
            totalDaysClaimed: Number(parsed.d[3]) || 0,
          }
        : undefined,
      dailyActivity: Array.isArray(parsed.da)
        ? parsed.da
            .filter((row): row is [string, number, number, number, string?] => Array.isArray(row) && row.length >= 4)
            .map((row) => ({
              date: String(row[0]),
              playSeconds: Number(row[1]) || 0,
              highScore: Number(row[2]) || 0,
              sessions: Number(row[3]) || 0,
              ...(typeof row[4] === 'string' && row[4] ? { topGameId: row[4] as GameId } : {}),
            }))
        : undefined,
      gamePlaySeconds: parsed.gp,
      totalPlaySeconds: parsed.tp,
      dailyQuests:
        Array.isArray(parsed.dq) && parsed.dq.length >= 7
          ? {
              date: String(parsed.dq[0]),
              playSecondsToday: Number(parsed.dq[1]) || 0,
              gamesPlayedToday: Array.isArray(parsed.dq[2]) ? parsed.dq[2] : [],
              sessionsToday: Number(parsed.dq[3]) || 0,
              peakScoreToday: Number(parsed.dq[4]) || 0,
              claimedQuestIds: Array.isArray(parsed.dq[5]) ? parsed.dq[5] : [],
              sweepClaimed: Boolean(parsed.dq[6]),
            }
          : undefined,
    });
  } catch {
    return null;
  }
}

function openHubIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveHubToIndexedDb(save: HubSaveData): Promise<void> {
  const db = await openHubIdb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(save, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadHubFromIndexedDb(): Promise<HubSaveData | null> {
  const db = await openHubIdb();
  if (!db) return null;
  return new Promise<HubSaveData | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(validateSaveData(req.result));
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}
