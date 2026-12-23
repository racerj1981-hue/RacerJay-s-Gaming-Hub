import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SLOPE_FILE_LIST,
  SLOPE_MAX_SLICE_BYTES,
  buildSlopeFileSlices,
  resolveSlopeFileByIndex,
  validateSlopeSliceRange,
} from './slopeSlices';

test('SLOPE_FILE_LIST matches exact local file sizes on disk', () => {
  const buildDir = path.resolve(process.cwd(), 'public', 'games', 'slope', 'Build');
  for (const entry of SLOPE_FILE_LIST) {
    const stat = fs.statSync(path.join(buildDir, entry.name));
    assert.equal(stat.size, entry.size, `${entry.name} size matches disk`);
  }
});

test('buildSlopeFileSlices covers every byte of slope_data and slope_wasmcode within 2 MB cap', () => {
  for (const entry of SLOPE_FILE_LIST) {
    const slices = buildSlopeFileSlices(entry);
    let total = 0;
    let cursor = 0;
    for (const s of slices) {
      assert.equal(s.start, cursor);
      assert.ok(s.len > 0 && s.len <= SLOPE_MAX_SLICE_BYTES);
      assert.equal(s.end - s.start + 1, s.len);
      total += s.len;
      cursor = s.end + 1;
    }
    assert.equal(total, entry.size);
  }
});

test('validateSlopeSliceRange enforces bounds and rejects invalid indices or oversized requests', () => {
  const dataFile = resolveSlopeFileByIndex('0');
  assert.ok(dataFile);
  assert.equal(dataFile.name, 'slope_data.unityweb');

  const ok = validateSlopeSliceRange(dataFile, '0', String(SLOPE_MAX_SLICE_BYTES - 1));
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.sliceLen, SLOPE_MAX_SLICE_BYTES);

  const oversized = validateSlopeSliceRange(dataFile, '0', String(SLOPE_MAX_SLICE_BYTES));
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.status, 400);

  const oob = validateSlopeSliceRange(dataFile, '0', '99999999');
  assert.equal(oob.ok, false);
  if (!oob.ok) assert.equal(oob.status, 416);

  assert.equal(resolveSlopeFileByIndex('-1'), null);
  assert.equal(resolveSlopeFileByIndex('99'), null);
  assert.equal(resolveSlopeFileByIndex('../etc'), null);
});
