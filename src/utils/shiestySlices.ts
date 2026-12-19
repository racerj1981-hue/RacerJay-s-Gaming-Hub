export interface ShiestyFileEntry {
  index: number;
  name: string;
  size: number;
  kind: 'data' | 'wasm';
}

export const SHIESTY_FILE_LIST: readonly ShiestyFileEntry[] = [
  { index: 0, name: 'ShiestyVR-Browser.data.part00', size: 47185920, kind: 'data' },
  { index: 1, name: 'ShiestyVR-Browser.data.part01', size: 47185920, kind: 'data' },
  { index: 2, name: 'ShiestyVR-Browser.data.part02', size: 47185920, kind: 'data' },
  { index: 3, name: 'ShiestyVR-Browser.data.part03', size: 47185920, kind: 'data' },
  { index: 4, name: 'ShiestyVR-Browser.data.part04', size: 47185920, kind: 'data' },
  { index: 5, name: 'ShiestyVR-Browser.data.part05', size: 47185920, kind: 'data' },
  { index: 6, name: 'ShiestyVR-Browser.data.part06', size: 24170329, kind: 'data' },
  { index: 7, name: 'ShiestyVR-Browser.wasm.unityweb', size: 13910963, kind: 'wasm' },
];

export const ALLOWED_SHIESTY_FILES = new Map<string, ShiestyFileEntry>(
  SHIESTY_FILE_LIST.map((entry) => [entry.name, entry])
);

// Keep every response small and fast for Cloud Run + school web filters (Linewize)
export const MAX_SLICE_BYTES = 4 * 1024 * 1024; // 4 MB server hard cap
export const DEFAULT_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB client slice size

export interface ValidatedSlice {
  ok: true;
  file: ShiestyFileEntry;
  start: number;
  end: number;
  sliceLen: number;
}

export interface InvalidSlice {
  ok: false;
  status: 400 | 404;
  error: string;
}

export type SliceValidationResult = ValidatedSlice | InvalidSlice;

export function resolveShiestyFileByIndex(rawIndex: unknown): ShiestyFileEntry | null {
  if (typeof rawIndex !== 'string' || !/^\d+$/.test(rawIndex)) return null;
  const idx = Number.parseInt(rawIndex, 10);
  if (idx < 0 || idx >= SHIESTY_FILE_LIST.length) return null;
  return SHIESTY_FILE_LIST[idx];
}

export function validateSliceRange(
  file: ShiestyFileEntry | undefined | null,
  startRaw: unknown,
  endRaw: unknown
): SliceValidationResult {
  if (!file) {
    return { ok: false, status: 404, error: 'File not found' };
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
        ? Math.min(file.size - 1, start + DEFAULT_SLICE_BYTES - 1)
        : Number.NaN;

  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    end < start ||
    end >= file.size ||
    end - start + 1 > MAX_SLICE_BYTES
  ) {
    return {
      ok: false,
      status: 400,
      error: `Invalid byte slice range (max ${MAX_SLICE_BYTES} bytes per request)`,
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

export interface SliceDescriptor {
  fileIndex: number;
  kind: 'data' | 'wasm';
  name: string;
  start: number;
  end: number;
  len: number;
}

export function buildSliceManifest(sliceSize = DEFAULT_SLICE_BYTES): SliceDescriptor[] {
  const slices: SliceDescriptor[] = [];
  for (const file of SHIESTY_FILE_LIST) {
    for (let start = 0; start < file.size; start += sliceSize) {
      const end = Math.min(file.size - 1, start + sliceSize - 1);
      slices.push({
        fileIndex: file.index,
        kind: file.kind,
        name: file.name,
        start,
        end,
        len: end - start + 1,
      });
    }
  }
  return slices;
}
