export interface ScritchyFileEntry {
  index: number;
  name: string;
  encodedName: string;
  size: number;
  kind: 'data' | 'wasm';
}

export const SCRITCHY_FILE_LIST: readonly ScritchyFileEntry[] = [
  {
    index: 0,
    name: 'Scritchy Scratchy.data',
    encodedName: 'Scritchy%20Scratchy.data',
    size: 64916752,
    kind: 'data',
  },
  {
    index: 1,
    name: 'Scritchy Scratchy.wasm',
    encodedName: 'Scritchy%20Scratchy.wasm',
    size: 144296333,
    kind: 'wasm',
  },
];

export const SCRITCHY_MAX_SLICE_BYTES = 4 * 1024 * 1024; // 4 MB server hard cap
export const SCRITCHY_DEFAULT_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB client slice size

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
