export interface ScritchyFileEntry {
  index: number;
  name: string;
  encodedName: string;
  size: number;
  kind: 'data' | 'wasm';
}

export const SCRITCHY_BUILD_REV = '45';

export const SCRITCHY_FILE_LIST: readonly ScritchyFileEntry[] = [
  {
    index: 0,
    name: 'Scritchy Scratchy.data',
    encodedName: 'Scritchy%20Scratchy.data',
    size: 64916758,
    kind: 'data',
  },
  {
    index: 1,
    name: 'Scritchy Scratchy.wasm',
    encodedName: 'Scritchy%20Scratchy.wasm',
    size: 144122935,
    kind: 'wasm',
  },
];

export const SCRITCHY_MAX_SLICE_BYTES = 4 * 1024 * 1024; // 4 MB server hard cap
export const SCRITCHY_DEFAULT_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB client slice size

export type ScritchySourceMode = 'proxy' | 'direct';

export const SCRITCHY_PROXY_PING_URL = './m/sc1/Build/ping.json';
export const SCRITCHY_PROXY_IFRAME_BASE = `./m/sc1/index.html?v=2026-12-29-r${SCRITCHY_BUILD_REV}`;
export const SCRITCHY_STATIC_IFRAME_BASE = `./games/scritchy-scratchy/index.html?v=2026-12-29-r${SCRITCHY_BUILD_REV}`;
export const SCRITCHY_UPSTREAM_MEDIA_BASE =
  'https://media.githubusercontent.com/media/racerj1981-hue/scritchy-scratchy-webgl/main/web/Build/';

export function buildScritchyIframeUrl(options: {
  source: ScritchySourceMode;
  muted?: boolean;
  noCache?: boolean;
  reloadNonce?: number;
}): string {
  const base =
    options.source === 'direct' ? SCRITCHY_STATIC_IFRAME_BASE : SCRITCHY_PROXY_IFRAME_BASE;
  const params: string[] = [`mode=${options.source}`];
  if (options.muted) params.push('muted=1');
  if (options.noCache) params.push('nocache=1');
  if (options.reloadNonce && options.reloadNonce > 0) {
    params.push(`r=${Math.floor(options.reloadNonce)}`);
  }
  return `${base}&${params.join('&')}`;
}

export interface ValidatedScritchySlice {
  ok: true;
  file: ScritchyFileEntry;
  start: number;
  end: number;
  sliceLen: number;
}

export interface InvalidScritchySlice {
  ok: false;
  status: 400 | 404;
  error: string;
}

export type ScritchySliceValidationResult = ValidatedScritchySlice | InvalidScritchySlice;

export function resolveScritchyFileByIndex(rawIndex: unknown): ScritchyFileEntry | null {
  if (typeof rawIndex !== 'string' || !/^\d+$/.test(rawIndex)) return null;
  const idx = Number.parseInt(rawIndex, 10);
  if (idx < 0 || idx >= SCRITCHY_FILE_LIST.length) return null;
  return SCRITCHY_FILE_LIST[idx];
}

export function validateScritchySliceRange(
  file: ScritchyFileEntry | undefined | null,
  startRaw: unknown,
  endRaw: unknown
): ScritchySliceValidationResult {
  if (!file) {
    return { ok: false, status: 404, error: 'Scritchy Scratchy package file not found' };
  }

  const start =
    typeof startRaw === 'string' && /^\d+$/.test(startRaw)
      ? Number.parseInt(startRaw, 10)
      : startRaw === undefined
        ? 0
        : Number.NaN;

  const end =
    typeof endRaw === 'string' && /^\d+$/.test(endRaw)
      ? Number.parseInt(endRaw, 10)
      : endRaw === undefined
        ? Math.min(file.size - 1, start + SCRITCHY_DEFAULT_SLICE_BYTES - 1)
        : Number.NaN;

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    end >= file.size ||
    end - start + 1 > SCRITCHY_MAX_SLICE_BYTES
  ) {
    return {
      ok: false,
      status: 400,
      error: `Invalid byte slice range (max ${SCRITCHY_MAX_SLICE_BYTES} bytes per request)`,
    };
  }

  return {
    ok: true,
    file,
    start,
    end,
    sliceLen: end - start + 1,
  };
}

export interface ScritchySliceDescriptor {
  fileIndex: number;
  kind: 'data' | 'wasm';
  start: number;
  end: number;
  len: number;
}

export function buildScritchySliceManifest(
  sliceSize = SCRITCHY_DEFAULT_SLICE_BYTES
): ScritchySliceDescriptor[] {
  const slices: ScritchySliceDescriptor[] = [];
  for (const file of SCRITCHY_FILE_LIST) {
    for (let start = 0; start < file.size; start += sliceSize) {
      const end = Math.min(file.size - 1, start + sliceSize - 1);
      slices.push({
        fileIndex: file.index,
        kind: file.kind,
        start,
        end,
        len: end - start + 1,
      });
    }
  }
  return slices;
}
