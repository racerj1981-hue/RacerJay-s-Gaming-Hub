import path from 'node:path';

export const OVO_ALLOWED_EXTENSIONS = new Set<string>([
  '.js',
  '.json',
  '.css',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.ico',
  '.ogg',
  '.m4a',
  '.mp3',
  '.wav',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.txt',
  '.xml',
  '.scml',
  '.scon',
  '.html',
]);

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
  '.otf': 'font/otf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.scml': 'application/xml; charset=utf-8',
  '.scon': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

/**
 * Validates and normalizes a relative OvO 1.4.4 asset path to prevent path traversal
 * or arbitrary URL proxying.
 */
export function validateOvoAssetPath(
  rawPath: string
): { ok: true; relativePath: string; contentType: string } | { ok: false; status: number; error: string } {
  if (typeof rawPath !== 'string') {
    return { ok: false, status: 400, error: 'Missing asset path' };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { ok: false, status: 400, error: 'Invalid URI encoding' };
  }

  if (decoded.includes('\0') || decoded.includes('\\')) {
    return { ok: false, status: 400, error: 'Invalid characters in path' };
  }

  const trimmed = decoded.replace(/^\/+/, '');
  if (!trimmed || trimmed.length > 200) {
    return { ok: false, status: 400, error: 'Invalid path length' };
  }

  const normalized = path.posix.normalize(trimmed);
  if (
    normalized === '.' ||
    normalized === '..' ||
    normalized.startsWith('../') ||
    normalized.startsWith('/') ||
    normalized.includes('/../')
  ) {
    return { ok: false, status: 400, error: 'Path traversal blocked' };
  }

  // Only allow safe filename characters (alphanumeric, dots, underscores, hyphens, spaces, slashes)
  if (!/^[a-zA-Z0-9._\-\/ ]+$/.test(normalized)) {
    return { ok: false, status: 400, error: 'Disallowed characters in asset path' };
  }

  const ext = path.posix.extname(normalized).toLowerCase();
  if (!OVO_ALLOWED_EXTENSIONS.has(ext)) {
    return { ok: false, status: 403, error: `Disallowed asset extension: ${ext || 'none'}` };
  }

  return {
    ok: true,
    relativePath: normalized,
    contentType: CONTENT_TYPES[ext] || 'application/octet-stream',
  };
}
