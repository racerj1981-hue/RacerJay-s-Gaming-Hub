import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCollection,
  deleteCollection,
  mergeCollections,
  renameCollection,
  toggleGameInCollection,
  validateCollections,
} from './collections';

test('createCollection validates names, prevents duplicates, and stores unique games', () => {
  const emptyRes = createCollection([], '   ');
  assert.equal(emptyRes.created, null);
  assert.ok(emptyRes.error);

  const first = createCollection([], '  Quick   Breaks  ', ['drive-mad', 'drive-mad', 'slope'], 1000);
  assert.ok(first.created);
  assert.equal(first.created?.name, 'Quick Breaks');
  assert.deepEqual(first.created?.gameIds, ['drive-mad', 'slope']);

  const dup = createCollection(first.collections, 'quick breaks', [], 2000);
  assert.equal(dup.created, null);
  assert.ok(dup.error?.includes('already exists'));
});

test('toggleGameInCollection, renameCollection, and deleteCollection update immutably', () => {
  const { collections, created } = createCollection([], 'Speedruns', ['ovo'], 1000);
  assert.ok(created);

  const added = toggleGameInCollection(collections, created.id, 'geometry-dash');
  assert.deepEqual(added[0].gameIds, ['ovo', 'geometry-dash']);

  const removed = toggleGameInCollection(added, created.id, 'ovo');
  assert.deepEqual(removed[0].gameIds, ['geometry-dash']);

  const renamed = renameCollection(removed, created.id, 'Platformers');
  assert.equal(renamed.error, undefined);
  assert.equal(renamed.collections[0].name, 'Platformers');

  const afterDelete = deleteCollection(renamed.collections, created.id);
  assert.equal(afterDelete.length, 0);
});

test('validateCollections strips unknown games and mergeCollections unions cleanly', () => {
  const validIds = new Set(['drive-mad', 'slope', 'ovo']);
  const cleaned = validateCollections(
    [
      { id: 'pl-1', name: 'Favorites+', gameIds: ['drive-mad', 'fake-game', 'drive-mad'], createdAt: 500 },
      { id: 'pl-1', name: 'Duplicate ID', gameIds: ['slope'], createdAt: 600 },
      { id: 'pl-bad', name: '   ', gameIds: ['ovo'], createdAt: 700 },
    ],
    validIds
  );
  assert.equal(cleaned.length, 1);
  assert.deepEqual(cleaned[0].gameIds, ['drive-mad']);

  const merged = mergeCollections(cleaned, [
    { id: 'pl-1', name: 'Favorites+', gameIds: ['slope'], createdAt: 500 },
    { id: 'pl-2', name: 'Late Night', gameIds: ['ovo'], createdAt: 900 },
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0].gameIds, ['drive-mad', 'slope']);
  assert.deepEqual(merged[1].gameIds, ['ovo']);
});
