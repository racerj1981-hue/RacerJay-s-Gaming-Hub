import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScritchyIframeUrl,
  buildScritchySliceManifest,
  resolveScritchyFileByIndex,
  SCRITCHY_BUILD_REV,
  SCRITCHY_DEFAULT_SLICE_BYTES,
  SCRITCHY_FILE_LIST,
  SCRITCHY_MAX_SLICE_BYTES,
  validateScritchySliceRange,
} from './scritchySlices';

test('buildScritchySliceManifest covers exact Scritchy Scratchy data and wasm totals without gaps', () => {
  const slices = buildScritchySliceManifest(SCRITCHY_DEFAULT_SLICE_BYTES);
  const dataBytes = slices.filter((s) => s.kind === 'data').reduce((sum, s) => sum + s.len, 0);
  const wasmBytes = slices.filter((s) => s.kind === 'wasm').reduce((sum, s) => sum + s.len, 0);

  assert.equal(SCRITCHY_BUILD_REV, '36');
  assert.equal(SCRITCHY_FILE_LIST[0].size, 64930365);
  assert.equal(SCRITCHY_FILE_LIST[1].size, 144322784);
  assert.equal(dataBytes, SCRITCHY_FILE_LIST[0].size);
  assert.equal(wasmBytes, SCRITCHY_FILE_LIST[1].size);
  assert.ok(slices.every((s) => s.len > 0 && s.len <= SCRITCHY_DEFAULT_SLICE_BYTES));
});

test('resolveScritchyFileByIndex maps indices 0 and 1 and rejects invalid inputs', () => {
  assert.equal(resolveScritchyFileByIndex('0')?.kind, 'data');
  assert.equal(resolveScritchyFileByIndex('1')?.kind, 'wasm');
  assert.equal(resolveScritchyFileByIndex('2'), null);
  assert.equal(resolveScritchyFileByIndex('-1'), null);
  assert.equal(resolveScritchyFileByIndex('abc'), null);
});

test('validateScritchySliceRange accepts valid ranges and rejects oversized or out-of-bounds slices', () => {
  const wasm = SCRITCHY_FILE_LIST[1];
  const valid = validateScritchySliceRange(wasm, '0', String(SCRITCHY_DEFAULT_SLICE_BYTES - 1));
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.sliceLen, SCRITCHY_DEFAULT_SLICE_BYTES);
  }

  const tooBig = validateScritchySliceRange(wasm, '0', String(SCRITCHY_MAX_SLICE_BYTES));
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.status, 400);

  const oob = validateScritchySliceRange(wasm, String(wasm.size - 10), String(wasm.size));
  assert.equal(oob.ok, false);

  const missing = validateScritchySliceRange(null, '0', '100');
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.status, 404);
});

test('buildScritchyIframeUrl constructs proxy and static direct URLs with query flags', () => {
  const proxyUrl = buildScritchyIframeUrl({ source: 'proxy' });
  assert.ok(proxyUrl.startsWith('./m/sc1/index.html?'));
  assert.ok(proxyUrl.includes('mode=proxy'));
  assert.ok(!proxyUrl.includes('muted=1'));

  const directUrl = buildScritchyIframeUrl({
    source: 'direct',
    muted: true,
    noCache: true,
    reloadNonce: 3,
  });
  assert.ok(directUrl.startsWith('./games/scritchy-scratchy/index.html?'));
  assert.ok(directUrl.includes('mode=direct'));
  assert.ok(directUrl.includes('muted=1'));
  assert.ok(directUrl.includes('nocache=1'));
  assert.ok(directUrl.includes('r=3'));
});

