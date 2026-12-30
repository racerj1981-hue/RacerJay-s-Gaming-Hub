import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildDriveMadFileSlices,
  DRIVE_MAD_FILE_LIST,
  DRIVE_MAD_MAX_SLICE_BYTES,
  resolveDriveMadFileByIndex,
  validateDriveMadSliceRange,
} from './driveMadSlices';

test('DRIVE_MAD_FILE_LIST matches exact local file sizes on disk', () => {
  const baseDir = path.resolve(process.cwd(), 'public/games/drive-mad-original');
  for (const entry of DRIVE_MAD_FILE_LIST) {
    const stat = fs.statSync(path.join(baseDir, entry.name));
    assert.equal(stat.size, entry.size, `Size mismatch for ${entry.name}`);
  }
});

test('buildDriveMadFileSlices covers every byte of wasmScript and dataScript within 1.5 MB cap', () => {
  for (const file of DRIVE_MAD_FILE_LIST) {
    const slices = buildDriveMadFileSlices(file);
    assert.ok(slices.length >= 1);
    let cursor = 0;
    for (const s of slices) {
      assert.equal(s.start, cursor);
      assert.ok(s.len > 0 && s.len <= DRIVE_MAD_MAX_SLICE_BYTES);
      cursor = s.end + 1;
    }
    assert.equal(cursor, file.size);
  }
});

test('validateDriveMadSliceRange enforces bounds and rejects invalid indices or oversized slices', () => {
  const wasm = resolveDriveMadFileByIndex('0');
  assert.ok(wasm);
  assert.equal(resolveDriveMadFileByIndex('2'), null);
  assert.equal(resolveDriveMadFileByIndex('abc'), null);

  const ok = validateDriveMadSliceRange(wasm, '0', String(DRIVE_MAD_MAX_SLICE_BYTES - 1));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.sliceLen, DRIVE_MAD_MAX_SLICE_BYTES);

  const tooBig = validateDriveMadSliceRange(wasm, '0', String(DRIVE_MAD_MAX_SLICE_BYTES));
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.status, 400);

  const oob = validateDriveMadSliceRange(wasm, String(wasm.size - 10), String(wasm.size));
  assert.equal(oob.ok, false);
  if (!oob.ok) assert.equal(oob.status, 416);
});
