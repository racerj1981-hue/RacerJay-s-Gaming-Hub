import { GameCollection, GameId } from '../types';

export const MAX_COLLECTIONS = 8;
export const MAX_COLLECTION_NAME_LEN = 28;
export const MAX_GAMES_PER_COLLECTION = 20;

export function sanitizeCollectionName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_COLLECTION_NAME_LEN);
}

export function createCollection(
  existing: GameCollection[],
  rawName: string,
  initialGames: GameId[] = [],
  now: number = Date.now()
): { collections: GameCollection[]; created: GameCollection | null; error?: string } {
  const name = sanitizeCollectionName(rawName);
  if (!name) {
    return { collections: existing, created: null, error: 'Enter a playlist name first.' };
  }
  if (existing.length >= MAX_COLLECTIONS) {
    return {
      collections: existing,
      created: null,
      error: `Maximum of ${MAX_COLLECTIONS} custom playlists reached.`,
    };
  }
  const duplicate = existing.some((c) => c.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    return {
      collections: existing,
      created: null,
      error: `A playlist named "${name}" already exists.`,
    };
  }

  const uniqueGames = Array.from(new Set(initialGames)).slice(0, MAX_GAMES_PER_COLLECTION);
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  const created: GameCollection = {
    id: `pl-${slug || 'list'}-${now.toString(36)}`,
    name,
    gameIds: uniqueGames,
    createdAt: now,
  };

  return {
    collections: [...existing, created],
    created,
  };
}

export function toggleGameInCollection(
  collections: GameCollection[],
  collectionId: string,
  gameId: GameId
): GameCollection[] {
  return collections.map((col) => {
    if (col.id !== collectionId) return col;
    const exists = col.gameIds.includes(gameId);
    const nextGameIds = exists
      ? col.gameIds.filter((id) => id !== gameId)
      : [...col.gameIds, gameId].slice(0, MAX_GAMES_PER_COLLECTION);
    return {
      ...col,
      gameIds: nextGameIds,
    };
  });
}

export function deleteCollection(
  collections: GameCollection[],
  collectionId: string
): GameCollection[] {
  return collections.filter((col) => col.id !== collectionId);
}

export function renameCollection(
  collections: GameCollection[],
  collectionId: string,
  rawName: string
): { collections: GameCollection[]; error?: string } {
  const name = sanitizeCollectionName(rawName);
  if (!name) {
    return { collections, error: 'Playlist name cannot be empty.' };
  }
  const duplicate = collections.some(
    (c) => c.id !== collectionId && c.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    return { collections, error: `A playlist named "${name}" already exists.` };
  }
  return {
    collections: collections.map((c) => (c.id === collectionId ? { ...c, name } : c)),
  };
}

export function validateCollections(
  raw: unknown,
  validGameIds: Set<string>
): GameCollection[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const result: GameCollection[] = [];

  for (const item of raw) {
    if (result.length >= MAX_COLLECTIONS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim().slice(0, 48) : '';
    const name = typeof rec.name === 'string' ? sanitizeCollectionName(rec.name) : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const gameIds = Array.isArray(rec.gameIds)
      ? Array.from(
          new Set(
            rec.gameIds.filter(
              (gid): gid is GameId => typeof gid === 'string' && validGameIds.has(gid)
            )
          )
        ).slice(0, MAX_GAMES_PER_COLLECTION)
      : [];

    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) && rec.createdAt > 0
        ? Math.floor(rec.createdAt)
        : Date.now();

    result.push({ id, name, gameIds, createdAt });
  }

  return result;
}

export function mergeCollections(
  primary: GameCollection[] = [],
  secondary: GameCollection[] = []
): GameCollection[] {
  const byId = new Map<string, GameCollection>();
  for (const col of primary) {
    byId.set(col.id, { ...col, gameIds: [...col.gameIds] });
  }
  for (const col of secondary) {
    const existing = byId.get(col.id);
    if (!existing) {
      if (byId.size < MAX_COLLECTIONS) {
        byId.set(col.id, { ...col, gameIds: [...col.gameIds] });
      }
    } else {
      existing.gameIds = Array.from(new Set([...existing.gameIds, ...col.gameIds])).slice(
        0,
        MAX_GAMES_PER_COLLECTION
      );
    }
  }
  return Array.from(byId.values()).slice(0, MAX_COLLECTIONS);
}
