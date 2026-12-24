import { HubSaveData } from '../types';

export const AUTOSAVE_CHANNEL_NAME = 'racerjay_hub_autosave_v1';

export interface PersistentStorageStatus {
  supported: boolean;
  persisted: boolean;
}

export interface ComputerBackupFileHandle {
  name: string;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<ComputerBackupFileHandle>;
}

const TAB_INSTANCE_ID = `tab-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Pure fingerprint covering all locally auto-saved fields so redundant cross-tab
 * updates and unnecessary file writes are skipped cleanly.
 */
export function computeLocalSaveFingerprint(save: HubSaveData): string {
  return JSON.stringify({
    u: save.username,
    x: save.xp,
    t: save.theme,
    s: save.soundEnabled,
    c: save.cloakPresetId,
    p: save.panicKey,
    f: save.favorites,
    rp: save.recentPlays,
    h: save.highScores,
    l: save.gameLevels,
    gp: save.gamePlaySeconds,
    tp: save.totalPlaySeconds,
    g: save.totalGamesPlayed,
    a: save.unlockedAchievements,
    b: save.completedBounties,
    n: save.notesText,
    r: save.bestReactionMs,
    k: save.saved2048 ?? null,
    o: save.ovoSaveSnapshot ?? null,
    d: save.dailyStreak,
    da: save.dailyActivity,
    ql: save.quietLeveling,
    pr: save.preferences,
  });
}

/**
 * Human-readable label for the latest automatic save timestamp.
 */
export function formatLastSavedLabel(lastSavedAt: number | null, now = Date.now()): string {
  if (!lastSavedAt || !Number.isFinite(lastSavedAt)) {
    return 'Auto-save ready';
  }
  const diffSec = Math.max(0, Math.floor((now - lastSavedAt) / 1000));
  if (diffSec < 15) return 'Auto-saved just now';
  if (diffSec < 60) return `Auto-saved ${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Auto-saved ${diffMin}m ago`;
  const timeStr = new Date(lastSavedAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `Auto-saved at ${timeStr}`;
}

/**
 * Asks the desktop browser to grant persistent storage so localStorage & IndexedDB
 * are protected from automatic eviction on the user's computer.
 */
export async function requestPersistentComputerStorage(): Promise<PersistentStorageStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return { supported: false, persisted: false };
  }
  try {
    const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    if (already) {
      return { supported: true, persisted: true };
    }
    const granted = await navigator.storage.persist();
    return { supported: true, persisted: Boolean(granted) };
  } catch {
    return { supported: false, persisted: false };
  }
}

/**
 * Broadcasts a local save update to other open tabs on the same computer.
 */
export function broadcastSaveUpdate(save: HubSaveData): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(AUTOSAVE_CHANNEL_NAME);
    channel.postMessage({ source: TAB_INSTANCE_ID, save });
    channel.close();
  } catch {
    // Ignore restricted environments where BroadcastChannel is disabled
  }
}

/**
 * Listens for save updates from other tabs via BroadcastChannel and localStorage events.
 */
export function subscribeToCrossTabSaves(
  storageKey: string,
  onIncoming: (rawSave: unknown) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(AUTOSAVE_CHANNEL_NAME);
      channel.onmessage = (event: MessageEvent<{ source?: string; save?: unknown }>) => {
        if (!event.data || event.data.source === TAB_INSTANCE_ID) return;
        if (event.data.save) {
          onIncoming(event.data.save);
        }
      };
    } catch {
      channel = null;
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== storageKey || !event.newValue) return;
    try {
      onIncoming(JSON.parse(event.newValue));
    } catch {
      // Ignore malformed cross-tab values
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    window.removeEventListener('storage', onStorage);
    try {
      channel?.close();
    } catch {
      // Ignore close errors
    }
  };
}

export function isComputerFileBackupSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as SavePickerWindow).showSaveFilePicker === 'function';
}

export async function pickComputerBackupFile(username: string): Promise<ComputerBackupFileHandle | null> {
  if (!isComputerFileBackupSupported()) return null;
  const slug = username.toLowerCase().replace(/[^a-z0-9]/g, '') || 'player';
  try {
    const picker = (window as SavePickerWindow).showSaveFilePicker!;
    return await picker({
      suggestedName: `racerjay-hub-autosave-${slug}.json`,
      types: [
        {
          description: 'RacerJay Hub Auto-Save (.json)',
          accept: { 'application/json': ['.json'] },
        },
      ],
    });
  } catch {
    return null;
  }
}

export async function writeComputerBackupFile(
  handle: ComputerBackupFileHandle,
  save: HubSaveData
): Promise<boolean> {
  try {
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(save, null, 2));
    await writable.close();
    return true;
  } catch {
    return false;
  }
}
