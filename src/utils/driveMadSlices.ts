export interface DriveMadFileEntry {
  index: number;
  name: string;
  size: number;
  kind: 'wasmScript' | 'dataScript';
}

// Local Drive Mad Original packaged scripts under public/games/drive-mad-original/
export const DRIVE_MAD_FILE_LIST: readonly DriveMadFileEntry[] = [
  { index: 0, name: 'index.wasm.js', size: 2520115, kind: 'wasmScript' },
  { index: 1, name: 'index.data.js', size: 956479, kind: 'dataScript' },
];

export const DRIVE_MAD_MAX_SLICE_BYTES = 1536 * 1024; // 1.5 MB cap for strict school filters

export function resolveDriveMadFileByIndex(rawIndex: unknown): DriveMadFileEntry | null {
  const str = String(rawIndex ?? '');
  if (!/^\d+$/.test(str)) return null;
  const idx = Number.parseInt(str, 10);
  if (idx < 0 || idx >= DRIVE_MAD_FILE_LIST.length) return null;
  return DRIVE_MAD_FILE_LIST[idx];
}

export type DriveMadSliceValidationResult =
  | {
      ok: true;
      file: DriveMadFileEntry;
      start: number;
      end: number;
      sliceLen: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 416;
      error: string;
    };

export function validateDriveMadSliceRange(
  file: DriveMadFileEntry | null | undefined,
  startRaw: unknown,
  endRaw: unknown,
  actualSizeOverride?: number
): DriveMadSliceValidationResult {
  if (!file) {
    return { ok: false, status: 404, error: 'Package file not found' };
  }

  const fileSize =
    typeof actualSizeOverride === 'number' &&
    Number.isInteger(actualSizeOverride) &&
    actualSizeOverride > 0
      ? actualSizeOverride
      : file.size;

  const startStr = String(startRaw ?? '');
  const endStr = String(endRaw ?? '');
  if (!/^\d+$/.test(startStr) || !/^\d+$/.test(endStr)) {
    return { ok: false, status: 400, error: 'Invalid slice byte range' };
  }

  const start = Number.parseInt(startStr, 10);
  const end = Number.parseInt(endStr, 10);

  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    end < start ||
    end >= fileSize
  ) {
    return { ok: false, status: 416, error: 'Slice byte range out of bounds' };
  }

  const sliceLen = end - start + 1;
  if (sliceLen > DRIVE_MAD_MAX_SLICE_BYTES) {
    return {
      ok: false,
      status: 400,
      error: `Requested slice exceeds ${DRIVE_MAD_MAX_SLICE_BYTES} byte limit`,
    };
  }

  return { ok: true, file, start, end, sliceLen };
}

export interface DriveMadSliceRange {
  fileIndex: number;
  start: number;
  end: number;
  len: number;
}

export function buildDriveMadFileSlices(
  file: DriveMadFileEntry,
  sliceSize = DRIVE_MAD_MAX_SLICE_BYTES
): DriveMadSliceRange[] {
  const safeSliceSize = Math.max(
    64 * 1024,
    Math.min(DRIVE_MAD_MAX_SLICE_BYTES, Math.floor(sliceSize))
  );
  const ranges: DriveMadSliceRange[] = [];
  for (let start = 0; start < file.size; start += safeSliceSize) {
    const end = Math.min(file.size - 1, start + safeSliceSize - 1);
    ranges.push({
      fileIndex: file.index,
      start,
      end,
      len: end - start + 1,
    });
  }
  return ranges;
}
