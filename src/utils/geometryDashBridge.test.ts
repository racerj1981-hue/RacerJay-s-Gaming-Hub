import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  GD_MAX_SLICE_BYTES,
  GdAssetManifest,
  buildGdPayloadCatalog,
  extractAllowedPayloadFilenames,
  normalizeCustomAssetBaseUrl,
  normalizePackageRelativePath,
  resolveCustomAssetUrl,
  summarizeAttachedPackage,
  validateGdSliceRange,
} from './geometryDashBridge';

const REAL_MANIFEST: GdAssetManifest = JSON.parse(
  fs.readFileSync(
    path.resolve(process.cwd(), 'public/games/geometry-dash/gd_assets.json'),
    'utf8'
  )
);

test('normalizePackageRelativePath extracts canonical payload, engine, and ref keys across folder depths', () => {
  assert.equal(
    normalizePackageRelativePath('gd-web-package/payload/loader-b59301962a07dac3d9bff399.gz'),
    'payload/loader-b59301962a07dac3d9bff399.gz'
  );
  assert.equal(
    normalizePackageRelativePath('my-folder\\sub\\engine\\feb044.wasm'),
    'engine/feb044.wasm'
  );
  assert.equal(normalizePackageRelativePath('./ref/fondo_gd.jpg?v=1'), 'ref/fondo_gd.jpg');
  assert.equal(normalizePackageRelativePath('gd/gd_assets.json'), 'gd_assets.json');
  assert.equal(
    normalizePackageRelativePath('payload/loader-b59301962a07dac3d9bff399.gz'),
    'payload/loader-b59301962a07dac3d9bff399.gz'
  );
  assert.equal(
    normalizePackageRelativePath('selected-dir/wasm-feb044f268003cc60e64825f.gz'),
    'payload/wasm-feb044f268003cc60e64825f.gz'
  );
  assert.equal(normalizePackageRelativePath('logo.png'), 'ref/logo.png');
  assert.equal(normalizePackageRelativePath('../secret/payload/evil.gz'), null);
  assert.equal(normalizePackageRelativePath('notes/readme.txt'), null);
});

test('normalizeCustomAssetBaseUrl & resolveCustomAssetUrl only accept http/https origins', () => {
  assert.equal(
    normalizeCustomAssetBaseUrl('https://assets.example.com/gd///'),
    'https://assets.example.com/gd'
  );
  assert.equal(normalizeCustomAssetBaseUrl('javascript:alert(1)'), null);
  assert.equal(normalizeCustomAssetBaseUrl('not a url'), null);

  assert.equal(
    resolveCustomAssetUrl('https://cdn.example.com/gd/', 'payload/loader-abc.gz'),
    'https://cdn.example.com/gd/payload/loader-abc.gz'
  );
  assert.equal(resolveCustomAssetUrl('ftp://cdn.example.com/gd', 'payload/loader-abc.gz'), null);
});

test('summarizeAttachedPackage verifies completeness against the real uploaded gd_assets.json manifest', () => {
  assert.equal(REAL_MANIFEST.game?.gameVersion, '2.209');
  assert.equal(REAL_MANIFEST.data.chunks.length, 77);

  // Empty folder -> not ready, reports loader, wasm, and 0/77 chunks missing
  const emptySummary = summarizeAttachedPackage([], REAL_MANIFEST);
  assert.equal(emptySummary.readyToBoot, false);
  assert.equal(emptySummary.hasLoader, false);
  assert.equal(emptySummary.hasWasm, false);
  assert.equal(emptySummary.dataChunksPresent, 0);
  assert.equal(emptySummary.dataChunksTotal, 77);
  assert.equal(emptySummary.missingCore.length, 3);

  const wasmPath = REAL_MANIFEST.wasm.nativeUrl || REAL_MANIFEST.wasm.url;

  // Partial folder (loader + wasm + 2 chunks) -> still not ready
  const partialSummary = summarizeAttachedPackage(
    [
      `gd-package/${REAL_MANIFEST.loader.url}`,
      `gd-package/${wasmPath}`,
      `gd-package/${REAL_MANIFEST.data.chunks[0].url}`,
      `gd-package/${REAL_MANIFEST.data.chunks[1].url}`,
      'gd-package/ref/logo.png',
    ],
    REAL_MANIFEST
  );
  assert.equal(partialSummary.readyToBoot, false);
  assert.equal(partialSummary.hasLoader, true);
  assert.equal(partialSummary.hasWasm, true);
  assert.equal(partialSummary.dataChunksPresent, 2);
  assert.equal(partialSummary.hasLogoArt, true);
  assert.equal(partialSummary.missingCore.length, 1);

  // Complete folder (even when user picks payload/ directly!) -> readyToBoot === true
  const completePaths = [
    REAL_MANIFEST.loader.url.replace('payload/', 'payload-only/'),
    wasmPath.replace('payload/', 'payload-only/'),
    ...REAL_MANIFEST.data.chunks.map((c) => c.url.replace('payload/', 'payload-only/')),
    'logo.png',
    'load.png',
    'fondo_gd.jpg',
  ];
  const fullSummary = summarizeAttachedPackage(completePaths, REAL_MANIFEST);
  assert.equal(fullSummary.readyToBoot, true);
  assert.equal(fullSummary.dataChunksPresent, 77);
  assert.equal(fullSummary.missingCore.length, 0);
  assert.equal(fullSummary.hasLogoArt, true);
  assert.equal(fullSummary.hasLoadArt, true);
  assert.equal(fullSummary.hasBgArt, true);
});

test('extractAllowedPayloadFilenames allowlists all 79 manifest payload files and nothing else', () => {
  const allowed = extractAllowedPayloadFilenames(REAL_MANIFEST);
  assert.equal(allowed.size, 79); // 1 loader + 1 wasm + 77 data chunks
  assert.equal(allowed.has('loader-b59301962a07dac3d9bff399.gz'), true);
  assert.equal(allowed.has('wasm-feb044f268003cc60e64825f.gz'), true);
  assert.equal(allowed.has('../etc/passwd'), false);
  assert.equal(allowed.has('unknown.gz'), false);
});

test('buildGdPayloadCatalog and validateGdSliceRange enforce 2 MB bounds across all 79 WE1 files', () => {
  const catalog = buildGdPayloadCatalog(REAL_MANIFEST);
  assert.equal(catalog.length, 79);
  assert.equal(catalog[0].filename, 'loader-b59301962a07dac3d9bff399.gz');
  assert.equal(catalog[0].compressedSize, 169753);
  assert.equal(catalog[1].filename, 'wasm-feb044f268003cc60e64825f.gz');
  assert.equal(catalog[1].compressedSize, 28988468);

  // Valid 2 MB slice on WASM file
  const okSlice = validateGdSliceRange(catalog, '1', '0', String(GD_MAX_SLICE_BYTES - 1));
  assert.equal(okSlice.ok, true);
  if (okSlice.ok) {
    assert.equal(okSlice.sliceLen, GD_MAX_SLICE_BYTES);
    assert.equal(okSlice.entry.filename, 'wasm-feb044f268003cc60e64825f.gz');
  }

  // Reject oversized (> 2 MB) slice
  const tooBig = validateGdSliceRange(catalog, '1', '0', String(GD_MAX_SLICE_BYTES));
  assert.equal(tooBig.ok, false);
  if (!tooBig.ok) assert.equal(tooBig.status, 400);

  // Reject out-of-bounds range
  const oob = validateGdSliceRange(catalog, '0', '0', '999999');
  assert.equal(oob.ok, false);
  if (!oob.ok) assert.equal(oob.status, 416);

  // Reject invalid index
  const badIdx = validateGdSliceRange(catalog, '999', '0', '100');
  assert.equal(badIdx.ok, false);
  if (!badIdx.ok) assert.equal(badIdx.status, 404);
});
