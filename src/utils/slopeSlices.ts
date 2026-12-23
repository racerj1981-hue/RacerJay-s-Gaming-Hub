export interface SlopeFileEntry {
  index: number;
  name: string;
  size: number;
  kind: 'data' | 'wasmCode' | 'wasmFramework' | 'asmMemory' | 'asmFramework';
}

// Local Slope WebGL build files under public/games/slope/Build/
export const SLOPE_FILE_LIST: readonly SlopeFileEntry[] = [
  { index: 0, name: 'slope_data.unityweb', size: 8645658, kind: 'data' },
  { index: 1, name: 'slope_wasmcode.unityweb', size: 5027568, kind: 'wasmCode' },
  { index: 2, name: 'slope_wasmframework.unityweb', size: 144705, kind: 'wasmFramework' },
  { index: 3, name: 'slope_memory.unityweb', size: 555322, kind: 'asmMemory' },
  { index: 4, name: 'slope_framework.unityweb', size: 92804, kind: 'asmFramework' },
];

export const SLOPE_MAX_SLICE_BYTES = 2 * 1024 * 1024; // 2 MB cap for school filters (Linewize/Securly)

export function resolveSlopeFileByIndex(rawIndex: unknown): SlopeFileEntry | null {
  const str = String(rawIndex ?? '');
  if (!/^\d+$/.test(str)) return null;
  const idx = Number.parseInt(str, 10);
  if (idx < 0 || idx >= SLOPE_FILE_LIST.length) return null;
  return SLOPE_FILE_LIST[idx];
}

export type SlopeSliceValidationResult =
  | {
      ok: true;
      file: SlopeFileEntry;
      start: number;
      end: number;
      sliceLen: number;
    }
  | {
      ok: false;
      status: 400 | 404 | 416;
      error: string;
    };

export function validateSlopeSliceRange(
  file: SlopeFileEntry | null | undefined,
  startRaw: unknown,
  endRaw: unknown,
  actualSizeOverride?: number
): SlopeSliceValidationResult {
  if (!file) {
    return { ok: false, status: 404, error: 'Slope package file not found' };
  }

  const fileSize =
    typeof actualSizeOverride === 'number' && Number.isInteger(actualSizeOverride) && actualSizeOverride > 0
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
  if (sliceLen > SLOPE_MAX_SLICE_BYTES) {
    return {
      ok: false,
      status: 400,
      error: `Requested slice exceeds ${SLOPE_MAX_SLICE_BYTES} byte limit`,
    };
  }

  return { ok: true, file, start, end, sliceLen };
}

export interface SlopeSliceRange {
  fileIndex: number;
  start: number;
  end: number;
  len: number;
}

export function buildSlopeFileSlices(
  file: SlopeFileEntry,
  sliceSize = SLOPE_MAX_SLICE_BYTES
): SlopeSliceRange[] {
  const safeSliceSize = Math.max(64 * 1024, Math.min(SLOPE_MAX_SLICE_BYTES, Math.floor(sliceSize)));
  const ranges: SlopeSliceRange[] = [];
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
