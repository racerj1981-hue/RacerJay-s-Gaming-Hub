export interface GdAssetChunk {
  url: string;
  offset: number;
  size: number;
  sha256: string;
}

export interface GdAssetManifest {
  build: string;
  format: number;
  game?: {
    gameVersion?: string;
    steamBuild?: number;
  };
  loader: {
    url: string;
    size: number;
    compressedSize?: number;
  };
  wasm: {
    url: string;
    nativeUrl?: string;
    size: number;
    compressedSize?: number;
  };
  data: {
    size: number;
    chunks: GdAssetChunk[];
  };
}

export interface PackageAttachmentSummary {
  matchedCount: number;
  hasLoader: boolean;
  hasWasm: boolean;
  dataChunksPresent: number;
  dataChunksTotal: number;
  hasLogoArt: boolean;
  hasLoadArt: boolean;
  hasBgArt: boolean;
  missingCore: string[];
  readyToBoot: boolean;
}

const KNOWN_PREFIXES = ['payload/', 'engine/', 'ref/'] as const;
const KNOWN_ROOT_FILES = new Set([
  'gd_assets.json',
  'gd_web.js',
  'gd_web.wasm',
  'gd_web.data',
]);

/**
 * Normalizes a browser File.webkitRelativePath (or relative URL path) into the
 * canonical asset key expected by gd_assets.json (e.g. "payload/loader-....gz",
 * "engine/....wasm", "ref/logo.png").
 */
export function normalizePackageRelativePath(rawPath: string): string | null {
  if (!rawPath || typeof rawPath !== 'string') return null;
  const clean = rawPath
    .replace(/\\/g, '/')
    .split('?')[0]
    .split('#')[0]
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');

  if (!clean || clean.includes('..')) return null;

  for (const prefix of KNOWN_PREFIXES) {
    if (clean.startsWith(prefix)) {
      return clean;
    }
    const nestedIdx = clean.indexOf(`/${prefix}`);
    if (nestedIdx !== -1) {
      return clean.slice(nestedIdx + 1);
    }
  }

  const segments = clean.split('/');
  const leaf = segments[segments.length - 1];
  if (/^(loader|wasm|data)-[a-f0-9]+\.gz$/i.test(leaf)) {
    return `payload/${leaf}`;
  }
  if (/^[a-f0-9]{64}\.wasm$/i.test(leaf)) {
    return `engine/${leaf}`;
  }
  if (leaf === 'logo.png' || leaf === 'load.png' || leaf === 'fondo_gd.jpg') {
    return `ref/${leaf}`;
  }
  if (KNOWN_ROOT_FILES.has(leaf)) {
    return leaf;
  }

  return null;
}

/**
 * Validates and normalizes a user-provided custom asset host base URL.
 */
export function normalizeCustomAssetBaseUrl(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/**
 * Resolves a manifest asset path against a validated custom asset base URL.
 */
export function resolveCustomAssetUrl(baseUrl: string, assetPath: string): string | null {
  const safeBase = normalizeCustomAssetBaseUrl(baseUrl);
  const safeAsset = normalizePackageRelativePath(assetPath);
  if (!safeBase || !safeAsset) return null;
  return `${safeBase}/${safeAsset}`;
}

/**
 * Inspects a list of attached relative file paths against the Geometry Dash manifest
 * to report exact readiness (loader, WASM, 77 data chunks, and ref/ artwork).
 */
export function summarizeAttachedPackage(
  rawPaths: readonly string[],
  manifest: GdAssetManifest
): PackageAttachmentSummary {
  const normalized = new Set<string>();
  for (const raw of rawPaths) {
    const key = normalizePackageRelativePath(raw);
    if (key) normalized.add(key);
  }

  const hasLoader = normalized.has(manifest.loader.url) || normalized.has('gd_web.js');
  const hasWasm =
    (manifest.wasm.nativeUrl ? normalized.has(manifest.wasm.nativeUrl) : false) ||
    normalized.has(manifest.wasm.url) ||
    normalized.has('gd_web.wasm');

  const dataChunksTotal = manifest.data.chunks.length;
  let dataChunksPresent = 0;
  for (const chunk of manifest.data.chunks) {
    if (normalized.has(chunk.url)) {
      dataChunksPresent += 1;
    }
  }
  const hasAllData =
    (dataChunksTotal > 0 && dataChunksPresent === dataChunksTotal) || normalized.has('gd_web.data');

  const hasLogoArt = normalized.has('ref/logo.png');
  const hasLoadArt = normalized.has('ref/load.png');
  const hasBgArt = normalized.has('ref/fondo_gd.jpg');

  const missingCore: string[] = [];
  if (!hasLoader) missingCore.push(manifest.loader.url);
  if (!hasWasm) missingCore.push(manifest.wasm.nativeUrl || manifest.wasm.url);
  if (!hasAllData) {
    missingCore.push(
      `payload/data-*.gz (${dataChunksPresent}/${dataChunksTotal} chunks)`
    );
  }

  return {
    matchedCount: normalized.size,
    hasLoader,
    hasWasm,
    dataChunksPresent,
    dataChunksTotal,
    hasLogoArt,
    hasLoadArt,
    hasBgArt,
    missingCore,
    readyToBoot: hasLoader && hasWasm && hasAllData,
  };
}

/**
 * Extracts the exact set of allowlisted payload filenames (e.g. "loader-...gz",
 * "wasm-...gz", "data-...gz") declared in gd_assets.json so the same-origin proxy
 * only ever serves known manifest assets.
 */
export function extractAllowedPayloadFilenames(manifest: GdAssetManifest): Set<string> {
  const allowed = new Set<string>();
  const addUrl = (url?: string) => {
    if (!url || typeof url !== 'string') return;
    if (!url.startsWith('payload/')) return;
    const filename = url.slice('payload/'.length);
    if (filename && !filename.includes('/') && !filename.includes('..')) {
      allowed.add(filename);
    }
  };

  addUrl(manifest.loader?.url);
  addUrl(manifest.wasm?.url);
  for (const chunk of manifest.data?.chunks ?? []) {
    addUrl(chunk.url);
  }
  return allowed;
}

export const GD_MAX_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB max per slice (Cloud Run & Linewize safe)

export interface GdPayloadEntry {
  index: number;
  url: string;
  filename: string;
  compressedSize: number;
}

/**
 * Builds a deterministic indexed catalog of all payload/*.gz entries declared in gd_assets.json
 * (index 0 = loader, index 1 = wasm, indices 2..N = data chunks).
 */
export function buildGdPayloadCatalog(manifest: GdAssetManifest): GdPayloadEntry[] {
  const entries: GdPayloadEntry[] = [];
  const pushEntry = (url?: string, compressedSize?: number) => {
    if (!url || typeof url !== 'string' || !url.startsWith('payload/')) return;
    const filename = url.slice('payload/'.length);
    if (!filename || filename.includes('/') || filename.includes('..')) return;
    if (typeof compressedSize !== 'number' || !Number.isFinite(compressedSize) || compressedSize <= 0) {
      return;
    }
    entries.push({
      index: entries.length,
      url,
      filename,
      compressedSize: Math.floor(compressedSize),
    });
  };

  pushEntry(manifest.loader?.url, manifest.loader?.compressedSize);
  pushEntry(manifest.wasm?.url, manifest.wasm?.compressedSize);
  for (const chunk of manifest.data?.chunks ?? []) {
    pushEntry(chunk.url, (chunk as GdAssetChunk & { compressedSize?: number }).compressedSize);
  }
  return entries;
}

export type GdSliceValidationResult =
  | {
      ok: true;
      entry: GdPayloadEntry;
      start: number;
      end: number;
      sliceLen: number;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function validateGdSliceRange(
  catalog: readonly GdPayloadEntry[],
  indexRaw: unknown,
  startRaw: unknown,
  endRaw: unknown
): GdSliceValidationResult {
  const idxStr = String(indexRaw ?? '');
  if (!/^\d+$/.test(idxStr)) {
    return { ok: false, status: 404, error: 'Unknown payload file index' };
  }
  const idx = Number(idxStr);
  const entry = catalog[idx];
  if (!entry) {
    return { ok: false, status: 404, error: 'Unknown payload file index' };
  }

  const startStr = String(startRaw ?? '');
  const endStr = String(endRaw ?? '');
  if (!/^\d+$/.test(startStr) || !/^\d+$/.test(endStr)) {
    return { ok: false, status: 400, error: 'Invalid byte range' };
  }

  const start = Number(startStr);
  const end = Number(endStr);
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    end >= entry.compressedSize
  ) {
    return { ok: false, status: 416, error: 'Byte range out of bounds' };
  }

  const sliceLen = end - start + 1;
  if (sliceLen > GD_MAX_SLICE_BYTES) {
    return { ok: false, status: 400, error: 'Requested slice exceeds 2 MB limit' };
  }

  return { ok: true, entry, start, end, sliceLen };
}
