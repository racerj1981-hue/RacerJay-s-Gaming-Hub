import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_SHIESTY_FILES,
  DEFAULT_SLICE_BYTES,
  MAX_SLICE_BYTES,
  SHIESTY_FILE_LIST,
  buildSliceManifest,
  resolveShiestyFileByIndex,
  validateSliceRange,
} from './shiestySlices';

test('slice manifest covers exact Shiesty data and wasm byte totals without gaps', () => {
  const slices = buildSliceManifest(DEFAULT_SLICE_BYTES);
  let dataBytes = 0;
  let wasmBytes = 0;

  for (const s of slices) {
    assert.ok(s.len > 0 && s.len <= MAX_SLICE_BYTES, `slice len ${s.len} within cap`);
    assert.equal(s.end - s.start + 1, s.len);
    if (s.kind === 'data') dataBytes += s.len;
    else wasmBytes += s.len;
  }

  assert.equal(dataBytes, 307285849);
  assert.equal(wasmBytes, 13910963);
  assert.equal(dataBytes + wasmBytes, 321196812);
});

test('validateSliceRange accepts valid 2 MB slices and rejects invalid or oversized requests', () => {
  const part0 = ALLOWED_SHIESTY_FILES.get('ShiestyVR-Browser.data.part00');
  const okRes = validateSliceRange(part0, '0', String(DEFAULT_SLICE_BYTES - 1));
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.sliceLen, DEFAULT_SLICE_BYTES);
  }

  const oversized = validateSliceRange(part0, '0', String(MAX_SLICE_BYTES));
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.status, 400);

  const outOfBounds = validateSliceRange(part0, '0', '999999999');
  assert.equal(outOfBounds.ok, false);
  if (!outOfBounds.ok) assert.equal(outOfBounds.status, 400);

  const missingFile = validateSliceRange(undefined, '0', '1023');
  assert.equal(missingFile.ok, false);
  if (!missingFile.ok) assert.equal(missingFile.status, 404);
});

test('resolveShiestyFileByIndex maps numeric indices safely', () => {
  assert.equal(resolveShiestyFileByIndex('0')?.name, SHIESTY_FILE_LIST[0].name);
  assert.equal(resolveShiestyFileByIndex('7')?.name, 'ShiestyVR-Browser.wasm.unityweb');
  assert.equal(resolveShiestyFileByIndex('-1'), null);
  assert.equal(resolveShiestyFileByIndex('8'), null);
  assert.equal(resolveShiestyFileByIndex('abc'), null);
});
