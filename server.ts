import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  ALLOWED_SHIESTY_FILES,
  MAX_SLICE_BYTES,
  resolveShiestyFileByIndex,
  validateSliceRange,
} from './src/utils/shiestySlices.ts';
import {
  buildGdPayloadCatalog,
  extractAllowedPayloadFilenames,
  validateGdSliceRange,
  type GdAssetManifest,
  type GdPayloadEntry,
} from './src/utils/geometryDashBridge.ts';
import { validateOvoAssetPath } from './src/utils/ovoProxy.ts';
import {
  SLOPE_FILE_LIST,
  SLOPE_MAX_SLICE_BYTES,
  resolveSlopeFileByIndex,
  validateSlopeSliceRange,
} from './src/utils/slopeSlices.ts';
import {
  SCRITCHY_BUILD_REV,
  SCRITCHY_FILE_LIST,
  SCRITCHY_MAX_SLICE_BYTES,
  resolveScritchyFileByIndex,
  validateScritchySliceRange,
} from './src/utils/scritchySlices.ts';
import {
  DRIVE_MAD_FILE_LIST,
  DRIVE_MAD_MAX_SLICE_BYTES,
  resolveDriveMadFileByIndex,
  validateDriveMadSliceRange,
} from './src/utils/driveMadSlices.ts';
import {
  buildDirtillionUpstreamHeaders,
  DIRTILLION_CONNECT_TIMEOUT_MS,
  DIRTILLION_LIVE_ASSET_TIMEOUT_MS,
  DIRTILLION_NEUTRAL_API_PREFIX,
  DIRTILLION_NEUTRAL_PREFIX,
  DIRTILLION_OFFICIAL_HOST,
  DIRTILLION_OFFICIAL_ORIGIN,
  DIRTILLION_STRIPPED_RESPONSE_HEADERS,
  injectDirtillionHtmlBridge,
  isDirtillionStaticPath,
  resolveDirtillionHttpTarget,
  resolveDirtillionWsTarget,
  rewriteDirtillionCss,
  rewriteDirtillionJs,
} from './src/utils/dirtillionBridge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveGameStaticDir(folder: string): string {
  const pubDir = path.resolve(__dirname, 'public', 'games', folder);
  if (fs.existsSync(pubDir)) return pubDir;
  return path.resolve(__dirname, 'dist', 'games', folder);
}

const STATIC_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.hash': 'text/plain; charset=utf-8',
  '.bin': 'application/octet-stream',
  '.bundle': 'application/octet-stream',
  '.unityweb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function sendConfinedStaticFile(
  res: Response,
  rootDir: string,
  relPath: string,
  options?: { noStore?: boolean; contentTypeOverride?: string }
): boolean {
  const cleanRel = relPath.replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('\0') || cleanRel.includes('\\')) return false;
  const resolved = path.resolve(rootDir, cleanRel);
  if (!resolved.startsWith(rootDir + path.sep)) return false;
  if (!fs.existsSync(resolved)) return false;
  const stat = fs.statSync(resolved);
  if (!stat.isFile()) return false;

  const ext = path.extname(resolved).toLowerCase();
  const contentType =
    options?.contentTypeOverride || STATIC_MIME_TYPES[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (options?.noStore || ext === '.html') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
  } else {
    res.setHeader('Cache-Control', 'public, max-age=604800');
  }
  res.sendFile(resolved);
  return true;
}

function readLocalFileSlice(filePath: string, start: number, sliceLen: number): Buffer {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.allocUnsafe(sliceLen);
    let totalRead = 0;
    while (totalRead < sliceLen) {
      const n = fs.readSync(fd, buf, totalRead, sliceLen - totalRead, start + totalRead);
      if (n <= 0) break;
      totalRead += n;
    }
    return totalRead === sliceLen ? buf : buf.subarray(0, totalRead);
  } finally {
    fs.closeSync(fd);
  }
}

const SHIESTY_UPSTREAMS = [
  'https://raw.githubusercontent.com/stripesvr/Shiesty-Open-Source/main/play/Build/',
  'https://shiestyvr.com/play/Build/',
];

const GD_WE1_PAYLOAD_UPSTREAM =
  'https://raw.githubusercontent.com/racerj1981-hue/WE1/main/payload/';

const SCRITCHY_MEDIA_UPSTREAM =
  'https://media.githubusercontent.com/media/racerj1981-hue/scritchy-scratchy-webgl/main/web/Build/';

const OVO_ASSET_UPSTREAMS = [
  'https://arjun99ab.github.io/ovo/1.4.4/',
  'https://raw.githubusercontent.com/Arjun99ab/ovo/main/1.4.4/',
];

const MAX_OVO_CACHED_FILES = 96;
const MAX_OVO_CACHE_FILE_BYTES = 2 * 1024 * 1024;
const ovoAssetCache = new Map<string, { buf: Buffer; contentType: string }>();

function setCachedOvoAsset(key: string, value: { buf: Buffer; contentType: string }): void {
  if (value.buf.byteLength > MAX_OVO_CACHE_FILE_BYTES) return;
  if (ovoAssetCache.has(key)) {
    ovoAssetCache.delete(key);
  } else if (ovoAssetCache.size >= MAX_OVO_CACHED_FILES) {
    const oldest = ovoAssetCache.keys().next().value;
    if (oldest !== undefined) ovoAssetCache.delete(oldest);
  }
  ovoAssetCache.set(key, value);
}

async function fetchOvoAsset(relativePath: string, contentType: string): Promise<Buffer> {
  const cached = ovoAssetCache.get(relativePath);
  if (cached) {
    ovoAssetCache.delete(relativePath);
    ovoAssetCache.set(relativePath, cached);
    return cached.buf;
  }

  let lastError: Error = new Error('OvO upstream fetch failed');
  const encodedPath = relativePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  for (let i = 0; i < OVO_ASSET_UPSTREAMS.length; i += 1) {
    try {
      const upstream = await fetch(`${OVO_ASSET_UPSTREAMS[i]}${encodedPath}`, {
        headers: { 'User-Agent': 'RacerJaysGamingHub/1.0' },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (!upstream.ok) {
        throw new Error(`Upstream HTTP ${upstream.status}`);
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      setCachedOvoAsset(relativePath, { buf, contentType });
      return buf;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i + 1 < OVO_ASSET_UPSTREAMS.length) {
        await sleep(180);
      }
    }
  }
  throw lastError;
}

function loadGdManifestData(): {
  allowedFiles: Set<string>;
  catalog: GdPayloadEntry[];
} {
  const candidates = [
    path.resolve(__dirname, 'public', 'games', 'geometry-dash', 'gd_assets.json'),
    path.resolve(__dirname, 'dist', 'games', 'geometry-dash', 'gd_assets.json'),
  ];
  for (const manifestPath of candidates) {
    try {
      if (fs.existsSync(manifestPath)) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as GdAssetManifest;
        return {
          allowedFiles: extractAllowedPayloadFilenames(parsed),
          catalog: buildGdPayloadCatalog(parsed),
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return { allowedFiles: new Set<string>(), catalog: [] };
}

const { allowedFiles: ALLOWED_GD_PAYLOAD_FILES, catalog: GD_PAYLOAD_CATALOG } = loadGdManifestData();

const UPSTREAM_TIMEOUT_MS = 25_000;
const MAX_CACHED_SLICES = 24; // Bounded ~48 MB RAM cache for smooth parallel chunk bursts

const sliceLruCache = new Map<string, Buffer>();
const inFlightSlices = new Map<string, Promise<Buffer>>();

function setCachedSlice(key: string, buf: Buffer): void {
  if (sliceLruCache.has(key)) {
    sliceLruCache.delete(key);
  } else if (sliceLruCache.size >= MAX_CACHED_SLICES) {
    const oldestKey = sliceLruCache.keys().next().value;
    if (oldestKey !== undefined) {
      sliceLruCache.delete(oldestKey);
    }
  }
  sliceLruCache.set(key, buf);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchUpstreamSlice(
  filename: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  let lastError: Error = new Error('Upstream fetch failed');

  const urls = [
    `${SHIESTY_UPSTREAMS[1]}${filename}`,
    `${SHIESTY_UPSTREAMS[0]}${filename}`,
    `${SHIESTY_UPSTREAMS[1]}${filename}`,
  ];

  for (let i = 0; i < urls.length; i++) {
    try {
      const upstream = await fetch(urls[i], {
        headers: {
          Range: `bytes=${start}-${end}`,
          'User-Agent': 'RacerJaysGamingHub/1.0',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (upstream.status !== 206 && upstream.status !== 200) {
        throw new Error(`Upstream returned HTTP ${upstream.status}`);
      }

      const arrayBuf = await upstream.arrayBuffer();
      const rawBuf = Buffer.from(arrayBuf);
      const buf =
        upstream.status === 206 ? rawBuf : rawBuf.subarray(start, Math.min(rawBuf.length, end + 1));

      if (buf.byteLength !== sliceLen) {
        throw new Error(`Upstream short read (${buf.byteLength}/${sliceLen} bytes)`);
      }

      return buf;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i + 1 < urls.length) {
        await sleep(250 * (i + 1));
      }
    }
  }

  throw lastError;
}

async function fetchUpstreamWhole(filename: string, expectedSize: number): Promise<Buffer> {
  let lastError: Error = new Error('Upstream fetch failed');
  const urls = [
    `${SHIESTY_UPSTREAMS[1]}${filename}`,
    `${SHIESTY_UPSTREAMS[0]}${filename}`,
  ];

  for (let i = 0; i < urls.length; i++) {
    try {
      const upstream = await fetch(urls[i], {
        headers: { 'User-Agent': 'RacerJaysGamingHub/1.0' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!upstream.ok) {
        throw new Error(`Upstream returned HTTP ${upstream.status}`);
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength !== expectedSize) {
        throw new Error(`Upstream short read (${buf.byteLength}/${expectedSize} bytes)`);
      }
      return buf;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i + 1 < urls.length) {
        await sleep(300);
      }
    }
  }
  throw lastError;
}

async function getSliceBuffer(
  filename: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  const cacheName = `${filename}_${start}_${end}`;

  // 1. Fast path: bounded in-memory LRU cache
  const cached = sliceLruCache.get(cacheName);
  if (cached && cached.byteLength === sliceLen) {
    sliceLruCache.delete(cacheName);
    sliceLruCache.set(cacheName, cached);
    return cached;
  }

  // 2. Deduplicate concurrent requests for the same slice
  const existing = inFlightSlices.get(cacheName);
  if (existing) {
    return existing;
  }

  const task = fetchUpstreamSlice(filename, start, end, sliceLen).then((buf) => {
    setCachedSlice(cacheName, buf);
    return buf;
  });

  inFlightSlices.set(cacheName, task);
  try {
    return await task;
  } finally {
    inFlightSlices.delete(cacheName);
  }
}

async function fetchGdUpstreamSlice(
  filename: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  let lastError: Error = new Error('Geometry Dash upstream slice fetch failed');
  const url = `${GD_WE1_PAYLOAD_UPSTREAM}${filename}`;

  for (let i = 0; i < 3; i += 1) {
    try {
      const upstream = await fetch(url, {
        headers: {
          Range: `bytes=${start}-${end}`,
          'User-Agent': 'RacerJaysGamingHub/1.0',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (upstream.status !== 206 && upstream.status !== 200) {
        throw new Error(`Upstream returned HTTP ${upstream.status}`);
      }

      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      const buf =
        upstream.status === 206 ? rawBuf : rawBuf.subarray(start, Math.min(rawBuf.length, end + 1));

      if (buf.byteLength !== sliceLen) {
        throw new Error(`Upstream short read (${buf.byteLength}/${sliceLen} bytes)`);
      }

      return buf;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i < 2) {
        await sleep(250 * (i + 1));
      }
    }
  }

  throw lastError;
}

async function getGdSliceBuffer(
  filename: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  const cacheName = `gd_${filename}_${start}_${end}`;
  const cached = sliceLruCache.get(cacheName);
  if (cached && cached.byteLength === sliceLen) {
    sliceLruCache.delete(cacheName);
    sliceLruCache.set(cacheName, cached);
    return cached;
  }

  const existing = inFlightSlices.get(cacheName);
  if (existing) {
    return existing;
  }

  const task = fetchGdUpstreamSlice(filename, start, end, sliceLen).then((buf) => {
    setCachedSlice(cacheName, buf);
    return buf;
  });

  inFlightSlices.set(cacheName, task);
  try {
    return await task;
  } finally {
    inFlightSlices.delete(cacheName);
  }
}

async function fetchScritchyUpstreamSlice(
  encodedName: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  let lastError: Error = new Error('Scritchy Scratchy upstream slice fetch failed');
  const url = `${SCRITCHY_MEDIA_UPSTREAM}${encodedName}`;

  for (let i = 0; i < 3; i += 1) {
    try {
      const upstream = await fetch(url, {
        headers: {
          Range: `bytes=${start}-${end}`,
          'User-Agent': 'RacerJaysGamingHub/1.0',
        },
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (upstream.status !== 206 && upstream.status !== 200) {
        throw new Error(`Upstream returned HTTP ${upstream.status}`);
      }

      const rawBuf = Buffer.from(await upstream.arrayBuffer());
      const buf =
        upstream.status === 206 ? rawBuf : rawBuf.subarray(start, Math.min(rawBuf.length, end + 1));

      if (buf.byteLength !== sliceLen) {
        throw new Error(`Upstream short read (${buf.byteLength}/${sliceLen} bytes)`);
      }

      return buf;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (i < 2) {
        await sleep(250 * (i + 1));
      }
    }
  }

  throw lastError;
}

async function getScritchySliceBuffer(
  encodedName: string,
  start: number,
  end: number,
  sliceLen: number
): Promise<Buffer> {
  const cacheName = `sc_r${SCRITCHY_BUILD_REV}_${encodedName}_${start}_${end}`;
  const cached = sliceLruCache.get(cacheName);
  if (cached && cached.byteLength === sliceLen) {
    sliceLruCache.delete(cacheName);
    sliceLruCache.set(cacheName, cached);
    return cached;
  }

  const existing = inFlightSlices.get(cacheName);
  if (existing) {
    return existing;
  }

  const task = fetchScritchyUpstreamSlice(encodedName, start, end, sliceLen).then((buf) => {
    setCachedSlice(cacheName, buf);
    return buf;
  });

  inFlightSlices.set(cacheName, task);
  try {
    return await task;
  } finally {
    inFlightSlices.delete(cacheName);
  }
}

async function handleSliceRequest(
  res: Response,
  validation: ReturnType<typeof validateSliceRange>,
  contentType = 'image/webp'
): Promise<void> {
  if (!validation.ok) {
    res.status(validation.status).json({ error: validation.error });
    return;
  }

  const { file, start, end, sliceLen } = validation;

  try {
    const buf = await getSliceBuffer(file.name, start, end, sliceLen);
    if (res.writableEnded || res.destroyed) return;
    res.status(200);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', String(buf.byteLength));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buf);
  } catch (err) {
    if (res.writableEnded || res.destroyed) return;
    const message = err instanceof Error ? err.message : 'Upstream fetch failed';
    if (!res.headersSent) {
      res.status(502).json({ error: message });
    } else {
      res.end();
    }
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Always serve embedded native game loader & bridge scripts fresh so browsers never run stale code
  app.use(
    [
      '/games/shiesty/index.html',
      '/games/ovo/index.html',
      '/games/slope/index.html',
      '/games/geometry-dash/index.html',
      '/games/geometry-dash/gd_local_bridge.js',
      '/games/geometry-dash/gd_assets.js',
      '/games/geometry-dash/gd_assets.json',
      '/games/scritchy-scratchy/index.html',
      '/m/s1/index.html',
      '/m/o1/index.html',
      '/m/p1/index.html',
      '/m/g1/index.html',
      '/m/d1/index.html',
      '/m/sc1/index.html',
      '/m/dt1/index.html',
    ],
    (_req: Request, res: Response, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      next();
    }
  );

  // Neutral school-safe Slope 2 MB WebP slicer & static module endpoints (/m/p1/ + /games/slope/)
  const slopePingHandler = (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({
      ok: true,
      mode: 'sliced-webp',
      maxSliceBytes: SLOPE_MAX_SLICE_BYTES,
      files: SLOPE_FILE_LIST.map((f) => ({ index: f.index, kind: f.kind, size: f.size })),
    });
  };
  app.get(['/games/slope/ping.json', '/m/p1/ping.json'], slopePingHandler);

  const slopeSliceHandler = (req: Request, res: Response) => {
    const file = resolveSlopeFileByIndex(req.params.fileIndex);
    const slopeBuildDir = path.resolve(resolveGameStaticDir('slope'), 'Build');
    const targetPath = file ? path.resolve(slopeBuildDir, file.name) : null;
    if (!file || !targetPath || !targetPath.startsWith(slopeBuildDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Slope package file not found' });
      return;
    }
    const stat = fs.statSync(targetPath);
    const validation = validateSlopeSliceRange(file, req.params.start, req.params.end, stat.size);
    if (!validation.ok) {
      res.status(validation.status).json({ error: validation.error });
      return;
    }
    try {
      const buf = readLocalFileSlice(targetPath, validation.start, validation.sliceLen);
      res.status(200);
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buf);
    } catch {
      res.status(500).json({ error: 'Failed to read Slope slice' });
    }
  };
  app.get(['/games/slope/b/:fileIndex/:start/:end.webp', '/m/p1/b/:fileIndex/:start/:end.webp'], slopeSliceHandler);

  // Neutral school-safe JS alias for Slope Unity loader (avoids "unityloader" URL keyword filters)
  app.get(['/games/slope/boot.js', '/m/p1/boot.js'], (_req: Request, res: Response) => {
    const rootDir = resolveGameStaticDir('slope');
    if (
      sendConfinedStaticFile(res, rootDir, 'TemplateData/unityloader41.js', {
        contentTypeOverride: 'application/javascript; charset=utf-8',
      })
    ) {
      return;
    }
    res.status(404).type('text/plain').send('Loader not found');
  });

  // Neutral /m/p1/ static handler for Slope (no "games", "slope", "unity", or ".unityweb" in URLs)
  app.use('/m/p1', (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '') || 'index.html';
    if (rel === 'ping.json' || rel === 'boot.js' || rel.startsWith('b/')) {
      next();
      return;
    }
    const rootDir = resolveGameStaticDir('slope');
    if (sendConfinedStaticFile(res, rootDir, rel, { noStore: rel === 'index.html' })) return;
    res.status(404).type('text/plain').send('Module asset not found');
  });

  // Health/probe endpoint for OvO 1.4.4 same-origin proxy (both /games/ovo/ and neutral /m/o1/)
  app.get(['/games/ovo/ping.json', '/m/o1/ping.json'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({ ok: true, version: 'ovo-1.4.4' });
  });

  // Disable third-party ad config requests in OvO cleanly (prevents 502, TypeError & speeds up boot)
  app.get(['/games/ovo/adconfig.json', '/m/o1/adconfig.json'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.json({ enabled: false, name: '', debug: false, ads: [] });
  });

  // Same-origin proxy for OvO 1.4.4 runtime & media assets (serves local index.html from public/games/ovo/)
  const ovoProxyMiddleware = async (req: Request, res: Response, next: express.NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '');
    if (!rel || rel === 'index.html') {
      const ovoRoot = resolveGameStaticDir('ovo');
      if (sendConfinedStaticFile(res, ovoRoot, 'index.html', { noStore: true })) return;
      next();
      return;
    }
    if (rel === 'ping.json' || rel === 'adconfig.json') {
      next();
      return;
    }
    const validation = validateOvoAssetPath(rel);
    if (!validation.ok) {
      res.status(validation.status).type('text/plain').send(validation.error);
      return;
    }
    try {
      const buf = await fetchOvoAsset(validation.relativePath, validation.contentType);
      if (res.writableEnded || res.destroyed) return;
      res.status(200);
      res.setHeader('Content-Type', validation.contentType);
      res.setHeader('Content-Length', String(buf.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.send(buf);
      }
    } catch (err) {
      if (res.writableEnded || res.destroyed) return;
      const message = err instanceof Error ? err.message : 'OvO asset fetch failed';
      if (!res.headersSent) {
        res.status(502).type('text/plain').send(message);
      } else {
        res.end();
      }
    }
  };
  app.use('/games/ovo', ovoProxyMiddleware);
  app.use('/m/o1', ovoProxyMiddleware);

  // Health/probe endpoint for Geometry Dash 2 MB chunked proxy (both /games/geometry-dash/ and neutral /m/g1/)
  app.get(['/games/geometry-dash/ping.json', '/m/g1/ping.json'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({
      ok: GD_PAYLOAD_CATALOG.length > 0,
      files: GD_PAYLOAD_CATALOG.length,
      version: 'we1-2026-12-23a',
    });
  });

  // Linewize & Cloud Run-safe 2 MB WebP-typed slice route for Geometry Dash WE1 payload files
  app.get(
    ['/games/geometry-dash/c/:fileIndex/:start/:end.webp', '/m/g1/c/:fileIndex/:start/:end.webp'],
    async (req: Request, res: Response) => {
      const validation = validateGdSliceRange(
        GD_PAYLOAD_CATALOG,
        req.params.fileIndex,
        req.params.start,
        req.params.end
      );
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const { entry, start, end, sliceLen } = validation;
      try {
        const buf = await getGdSliceBuffer(entry.filename, start, end, sliceLen);
        if (res.writableEnded || res.destroyed) return;
        res.status(200);
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
      } catch (err) {
        if (res.writableEnded || res.destroyed) return;
        const message = err instanceof Error ? err.message : 'Upstream slice fetch failed';
        if (!res.headersSent) {
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
    }
  );

  // Stream allowlisted Geometry Dash WE1 payload chunks (same-origin Hub Proxy for school-network reliability)
  app.get(
    ['/games/geometry-dash/payload/:file', '/m/g1/payload/:file'],
    async (req: Request, res: Response) => {
      const filename = String(req.params.file || '');
      if (!ALLOWED_GD_PAYLOAD_FILES.has(filename)) {
        res.status(404).type('text/plain').send('Unknown Geometry Dash payload file');
        return;
      }

      const controller = new AbortController();
      const abortOnClose = () => {
        if (!res.writableFinished) controller.abort();
      };
      res.once('close', abortOnClose);

      try {
        let upstream: globalThis.Response | null = null;
        let lastStatus = 502;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          try {
            const candidate = await fetch(`${GD_WE1_PAYLOAD_UPSTREAM}${filename}`, {
              headers: { 'User-Agent': 'RacerJaysGamingHub/1.0' },
              signal: controller.signal,
            });
            if (candidate.ok && candidate.body) {
              upstream = candidate;
              break;
            }
            lastStatus = candidate.status || 502;
          } catch (err) {
            if (controller.signal.aborted) throw err;
            if (attempt === 2) throw err;
          }
          await sleep(250 * (attempt + 1));
        }

        if (!upstream || !upstream.body) {
          res.off('close', abortOnClose);
          if (!res.headersSent) {
            res.status(lastStatus === 404 ? 404 : 502).type('text/plain').send('Upstream payload fetch failed');
          }
          return;
        }

        res.status(200);
        res.setHeader('Content-Type', 'application/octet-stream');
        const len = upstream.headers.get('content-length');
        if (len) res.setHeader('Content-Length', len);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.flushHeaders();

        const nodeStream = Readable.fromWeb(upstream.body as unknown as WebReadableStream);
        res.once('finish', () => res.off('close', abortOnClose));
        nodeStream.on('error', () => {
          res.off('close', abortOnClose);
          if (!res.writableEnded) res.end();
        });
        nodeStream.pipe(res);
      } catch (err) {
        res.off('close', abortOnClose);
        if (controller.signal.aborted || res.writableEnded || res.destroyed) return;
        const message = err instanceof Error ? err.message : 'Upstream payload fetch failed';
        if (!res.headersSent) {
          res.status(502).type('text/plain').send(message);
        } else {
          res.end();
        }
      }
    }
  );

  // Neutral /m/g1/ static handler for Geometry Dash
  app.use('/m/g1', (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '') || 'index.html';
    if (rel === 'ping.json' || rel.startsWith('c/') || rel.startsWith('payload/')) {
      next();
      return;
    }
    const rootDir = resolveGameStaticDir('geometry-dash');
    const noStore =
      rel === 'index.html' || rel === 'gd_local_bridge.js' || rel === 'gd_assets.js' || rel === 'gd_assets.json';
    if (sendConfinedStaticFile(res, rootDir, rel, { noStore })) return;
    res.status(404).type('text/plain').send('Missing Geometry Dash package asset');
  });

  // Never serve SPA index.html (200 text/html) for missing Geometry Dash binary/image package files
  app.use('/games/geometry-dash', (req: Request, res: Response, next) => {
    const rel = req.path.replace(/^\/+/, '');
    if (rel.startsWith('payload/') || rel.startsWith('engine/') || rel.startsWith('ref/')) {
      const publicRoot = resolveGameStaticDir('geometry-dash');
      const resolved = path.resolve(publicRoot, rel);
      if (!resolved.startsWith(publicRoot + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).type('text/plain').send('Missing Geometry Dash package asset');
        return;
      }
    }
    next();
  });

  // Health/probe endpoints for Shiesty (both /games/shiesty/Build/, neutral /m/s1/Build/, and /api/)
  app.get(
    [
      '/games/shiesty/Build/ping.json',
      '/m/s1/Build/ping.json',
      '/api/asset-chunk/ping',
      '/api/shiesty-build/ping',
    ],
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        version: '2026-12-23a',
        maxSliceBytes: MAX_SLICE_BYTES,
        slicedWasm: true,
      });
    }
  );

  // School-safe neutral JS aliases for Shiesty Unity loader & framework (avoids "ShiestyVR" and ".unityweb" blocks)
  app.get(['/games/shiesty/Build/boot.js', '/m/s1/Build/boot.js'], (_req: Request, res: Response) => {
    const shiestyRoot = resolveGameStaticDir('shiesty');
    if (
      sendConfinedStaticFile(res, shiestyRoot, 'Build/ShiestyVR-Browser.loader.js', {
        contentTypeOverride: 'application/javascript; charset=utf-8',
      })
    ) {
      return;
    }
    res.status(404).type('text/plain').send('Loader bundle not found');
  });

  app.get(['/games/shiesty/Build/runtime.js', '/m/s1/Build/runtime.js'], (_req: Request, res: Response) => {
    const shiestyRoot = resolveGameStaticDir('shiesty');
    if (
      sendConfinedStaticFile(res, shiestyRoot, 'Build/ShiestyVR-Browser.framework.js.unityweb', {
        contentTypeOverride: 'application/javascript; charset=utf-8',
      })
    ) {
      return;
    }
    res.status(404).type('text/plain').send('Framework bundle not found');
  });

  // Direct proxy for ShiestyVR-Browser.wasm.unityweb (backwards-compatible fallback; primary uses 2 MB .webp slices at fileIndex 7)
  app.get(
    ['/games/shiesty/Build/ShiestyVR-Browser.wasm.unityweb', '/m/s1/Build/ShiestyVR-Browser.wasm.unityweb'],
    async (_req: Request, res: Response) => {
      const wasmFile = ALLOWED_SHIESTY_FILES.get('ShiestyVR-Browser.wasm.unityweb');
      if (!wasmFile) {
        res.status(404).end();
        return;
      }
      try {
        const buf = await fetchUpstreamWhole(wasmFile.name, wasmFile.size);
        if (res.writableEnded || res.destroyed) return;
        res.status(200);
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
      } catch (err) {
        if (res.writableEnded || res.destroyed) return;
        const message = err instanceof Error ? err.message : 'WASM fetch failed';
        if (!res.headersSent) {
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
    }
  );

  // Relative WebP-typed chunk route right alongside Shiesty's static assets (Linewize-friendly, covers data 0..6 AND wasm 7)
  app.get(
    ['/games/shiesty/Build/c/:fileIndex/:start/:end.webp', '/m/s1/Build/c/:fileIndex/:start/:end.webp'],
    async (req: Request, res: Response) => {
      const file = resolveShiestyFileByIndex(req.params.fileIndex);
      const validation = validateSliceRange(file, req.params.start, req.params.end);
      await handleSliceRequest(res, validation, 'image/webp');
    }
  );

  // Neutral /m/s1/ static handler for Shiesty (no "games" or "shiesty" in URLs)
  app.use('/m/s1', (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '') || 'index.html';
    if (
      rel.startsWith('Build/c/') ||
      rel === 'Build/ping.json' ||
      rel === 'Build/boot.js' ||
      rel === 'Build/runtime.js'
    ) {
      next();
      return;
    }
    const rootDir = resolveGameStaticDir('shiesty');
    if (sendConfinedStaticFile(res, rootDir, rel, { noStore: rel === 'index.html' })) return;
    res.status(404).type('text/plain').send('Module asset not found');
  });

  // Neutral /m/d1/ ping + 1.5 MB WebP slicer + static handler for Drive Mad Original (zero .wasm/.data URLs)
  app.get(['/m/d1/ping.json', '/games/drive-mad-original/ping.json'], (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({
      ok: true,
      module: 'd1',
      mode: 'sliced-webp',
      maxSliceBytes: DRIVE_MAD_MAX_SLICE_BYTES,
      files: DRIVE_MAD_FILE_LIST.map((f) => ({ index: f.index, kind: f.kind, size: f.size })),
    });
  });

  app.get(
    ['/m/d1/b/:fileIndex/:start/:end.webp', '/games/drive-mad-original/b/:fileIndex/:start/:end.webp'],
    (req: Request, res: Response) => {
      const file = resolveDriveMadFileByIndex(req.params.fileIndex);
      const dmRoot = resolveGameStaticDir('drive-mad-original');
      const targetPath = file ? path.resolve(dmRoot, file.name) : null;
      if (!file || !targetPath || !targetPath.startsWith(dmRoot + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Package file not found' });
        return;
      }
      const stat = fs.statSync(targetPath);
      const validation = validateDriveMadSliceRange(file, req.params.start, req.params.end, stat.size);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }
      try {
        const buf = readLocalFileSlice(targetPath, validation.start, validation.sliceLen);
        res.status(200);
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
      } catch {
        res.status(500).json({ error: 'Failed to read package slice' });
      }
    }
  );

  app.use('/m/d1', (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '') || 'index.html';
    if (rel === 'ping.json' || rel.startsWith('b/')) {
      next();
      return;
    }
    const rootDir = resolveGameStaticDir('drive-mad-original');
    if (sendConfinedStaticFile(res, rootDir, rel, { noStore: rel === 'index.html' })) return;
    res.status(404).type('text/plain').send('Module asset not found');
  });

  // Scritchy Scratchy v1.2.98d Unity 6 WebGL 2 MB GitHub LFS slice proxy + neutral /m/sc1/ routes
  app.get(
    ['/games/scritchy-scratchy/Build/ping.json', '/m/sc1/Build/ping.json'],
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        version: '1.2.98d',
        buildRev: SCRITCHY_BUILD_REV,
        maxSliceBytes: SCRITCHY_MAX_SLICE_BYTES,
        files: SCRITCHY_FILE_LIST.map((f) => ({ index: f.index, kind: f.kind, size: f.size })),
      });
    }
  );

  app.get(
    ['/games/scritchy-scratchy/Build/loader.js', '/m/sc1/Build/loader.js'],
    (_req: Request, res: Response) => {
      const rootDir = resolveGameStaticDir('scritchy-scratchy');
      if (
        sendConfinedStaticFile(res, rootDir, 'Build/Scritchy Scratchy.loader.js', {
          contentTypeOverride: 'application/javascript; charset=utf-8',
        })
      ) {
        return;
      }
      res.status(404).type('text/plain').send('Scritchy loader not found');
    }
  );

  app.get(
    ['/games/scritchy-scratchy/Build/framework.js', '/m/sc1/Build/framework.js'],
    (_req: Request, res: Response) => {
      const rootDir = resolveGameStaticDir('scritchy-scratchy');
      if (
        sendConfinedStaticFile(res, rootDir, 'Build/Scritchy Scratchy.framework.js', {
          contentTypeOverride: 'application/javascript; charset=utf-8',
        })
      ) {
        return;
      }
      res.status(404).type('text/plain').send('Scritchy framework not found');
    }
  );

  app.get(
    [
      '/games/scritchy-scratchy/Build/c/:fileIndex/:start/:end.webp',
      '/m/sc1/Build/c/:fileIndex/:start/:end.webp',
    ],
    async (req: Request, res: Response) => {
      const file = resolveScritchyFileByIndex(req.params.fileIndex);
      const validation = validateScritchySliceRange(file, req.params.start, req.params.end);
      if (!validation.ok) {
        res.status(validation.status).json({ error: validation.error });
        return;
      }

      const { file: validFile, start, end, sliceLen } = validation;
      try {
        const buf = await getScritchySliceBuffer(validFile.encodedName, start, end, sliceLen);
        if (res.writableEnded || res.destroyed) return;
        res.status(200);
        res.setHeader('Content-Type', 'image/webp');
        res.setHeader('Content-Length', String(buf.byteLength));
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(buf);
      } catch (err) {
        if (res.writableEnded || res.destroyed) return;
        const message = err instanceof Error ? err.message : 'Upstream slice fetch failed';
        if (!res.headersSent) {
          res.status(502).json({ error: message });
        } else {
          res.end();
        }
      }
    }
  );

  app.use('/m/sc1', (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      // Fall back to raw path
    }
    const rel = decodedPath.replace(/^\/+/, '') || 'index.html';
    if (
      rel === 'Build/ping.json' ||
      rel === 'Build/loader.js' ||
      rel === 'Build/framework.js' ||
      rel.startsWith('Build/c/')
    ) {
      next();
      return;
    }
    const relLower = rel.toLowerCase();
    const isCatalogFile =
      relLower === 'streamingassets/aa/catalog.bin' ||
      relLower === 'streamingassets/aa/catalog.hash' ||
      relLower === 'streamingassets/aa/settings.json';
    const rootDir = resolveGameStaticDir('scritchy-scratchy');
    if (
      sendConfinedStaticFile(res, rootDir, rel, {
        noStore: rel === 'index.html' || isCatalogFile,
      })
    ) {
      return;
    }
    res.status(404).type('text/plain').send('Module asset not found');
  });

  // Neutral numeric chunk endpoint (?f=0..7&s=start&e=end)
  app.get('/api/asset-chunk', async (req: Request, res: Response) => {
    const file = resolveShiestyFileByIndex(req.query.f);
    const validation = validateSliceRange(file, req.query.s, req.query.e);
    await handleSliceRequest(res, validation, 'image/webp');
  });

  // Named slice endpoint (backwards-compatible)
  app.get('/api/shiesty-build/:file', async (req: Request, res: Response) => {
    const file = ALLOWED_SHIESTY_FILES.get(req.params.file);
    const validation = validateSliceRange(file, req.query.start, req.query.end);
    await handleSliceRequest(res, validation, 'application/octet-stream');
  });

  // =========================================================================
  // DIRTILLION — School-Safe Neutral /m/dt1/ Live-First Proxy + TLS WebSocket
  // =========================================================================
  async function fetchDirtillionLiveText(upstreamPath: string): Promise<string | null> {
    try {
      const upstream = await fetch(`${DIRTILLION_OFFICIAL_ORIGIN}${upstreamPath}`, {
        headers: {
          'User-Agent': 'RacerJaysGamingHub/1.0',
          Origin: DIRTILLION_OFFICIAL_ORIGIN,
          Referer: `${DIRTILLION_OFFICIAL_ORIGIN}/`,
        },
        signal: AbortSignal.timeout(DIRTILLION_LIVE_ASSET_TIMEOUT_MS),
      });
      if (!upstream.ok) return null;
      return await upstream.text();
    } catch {
      return null;
    }
  }

  app.get([`${DIRTILLION_NEUTRAL_PREFIX}/ping.json`, '/api/dirtillion/status'], async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const upstream = await fetch(`${DIRTILLION_OFFICIAL_ORIGIN}/room`, {
        headers: {
          'User-Agent': 'RacerJaysGamingHub/1.0',
          Origin: DIRTILLION_OFFICIAL_ORIGIN,
          Referer: `${DIRTILLION_OFFICIAL_ORIGIN}/`,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) {
        res.json({ ok: true, online: false, status: upstream.status });
        return;
      }
      const room = (await upstream.json()) as Record<string, unknown>;
      res.json({ ok: true, online: true, room });
    } catch {
      res.json({ ok: true, online: false });
    }
  });

  const serveDirtillionPage = async (_req: Request, res: Response) => {
    const rootDir = resolveGameStaticDir('dirtillion');
    const htmlPath = path.join(rootDir, 'index.html');
    try {
      let rawHtml = await fetchDirtillionLiveText('/');
      if (!rawHtml) {
        if (!fs.existsSync(htmlPath)) {
          res.status(404).type('text/plain').send('Module files not found');
          return;
        }
        rawHtml = fs.readFileSync(htmlPath, 'utf8');
      }
      const bridged = injectDirtillionHtmlBridge(
        rawHtml,
        DIRTILLION_NEUTRAL_PREFIX,
        DIRTILLION_NEUTRAL_API_PREFIX
      );
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(bridged);
    } catch {
      res.status(500).type('text/plain').send('Failed to prepare page');
    }
  };

  app.get(
    [
      DIRTILLION_NEUTRAL_PREFIX,
      `${DIRTILLION_NEUTRAL_PREFIX}/`,
      `${DIRTILLION_NEUTRAL_PREFIX}/index.html`,
      '/games/dirtillion',
      '/games/dirtillion/',
      '/games/dirtillion/index.html',
    ],
    serveDirtillionPage
  );

  app.all(
    [
      `${DIRTILLION_NEUTRAL_API_PREFIX}/room`,
      `${DIRTILLION_NEUTRAL_API_PREFIX}/ping`,
      `${DIRTILLION_NEUTRAL_API_PREFIX}/api/*`,
      `${DIRTILLION_NEUTRAL_API_PREFIX}/replay/*`,
      '/api/dirtillion/room',
      '/api/dirtillion/ping',
      '/api/dirtillion/api/*',
      '/api/dirtillion/replay/*',
    ],
    (req: Request, res: Response) => {
      const resolved = resolveDirtillionHttpTarget(req.originalUrl);
      if (!resolved.ok) {
        res.status(resolved.status).type('text/plain').send(resolved.error);
        return;
      }

      const headers = buildDirtillionUpstreamHeaders(req.headers);
      const upstreamReq = https.request(
        {
          hostname: DIRTILLION_OFFICIAL_HOST,
          port: 443,
          servername: DIRTILLION_OFFICIAL_HOST,
          method: req.method,
          path: resolved.upstreamPath,
          headers,
        },
        (upstreamRes) => {
          res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
          upstreamRes.pipe(res);
          upstreamRes.on('error', () => {
            if (!res.destroyed) res.destroy();
          });
        }
      );

      upstreamReq.setTimeout(DIRTILLION_CONNECT_TIMEOUT_MS, () => {
        upstreamReq.destroy(new Error('Dirtillion upstream timeout'));
      });

      upstreamReq.on('error', (error) => {
        if (res.destroyed) return;
        console.error(`[dirtillion-proxy] ${req.method} ${resolved.upstreamPath}: ${error.message}`);
        if (res.headersSent) {
          res.destroy();
        } else {
          res.status(502).type('text/plain').send('The live server is not reachable.');
        }
      });

      res.on('close', () => {
        if (!res.writableEnded) upstreamReq.destroy();
      });
      req.on('aborted', () => upstreamReq.destroy());
      req.pipe(upstreamReq);
    }
  );

  // Neutral /m/dt1/ static asset handler: live-first from official dirtillion.com with local mirror fallback
  app.use(DIRTILLION_NEUTRAL_PREFIX, async (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.status(400).type('text/plain').send('Bad request');
      return;
    }
    const rel = decodedPath.replace(/^\/+/, '');
    if (!rel || rel === 'index.html' || rel === 'ping.json' || rel.startsWith('x/')) {
      next();
      return;
    }
    if (!isDirtillionStaticPath(rel)) {
      res.status(404).type('text/plain').send('Module asset not found');
      return;
    }

    const rootDir = resolveGameStaticDir('dirtillion');
    const qsIdx = req.originalUrl.indexOf('?');
    const search = qsIdx >= 0 ? req.originalUrl.slice(qsIdx) : '';
    const upstreamPath = `/${rel === 'about/index.html' ? 'about' : rel}${search}`;

    // Rewrite CSS/JS assets so root-relative /assets/, /flags/, /spritework.js, /voice.js stay inside /m/dt1/
    if (rel === 'style.css' || rel === 'main.js' || rel === 'spritework.js' || rel === 'voice.js') {
      const liveText = await fetchDirtillionLiveText(upstreamPath);
      let text = liveText;
      if (text === null) {
        const localFile = path.resolve(rootDir, rel);
        if (!localFile.startsWith(rootDir + path.sep) || !fs.existsSync(localFile)) {
          res.status(404).type('text/plain').send('Module asset not found');
          return;
        }
        text = fs.readFileSync(localFile, 'utf8');
      }
      const transformed =
        rel === 'style.css'
          ? rewriteDirtillionCss(text, DIRTILLION_NEUTRAL_PREFIX)
          : rewriteDirtillionJs(text, DIRTILLION_NEUTRAL_PREFIX);
      res.setHeader(
        'Content-Type',
        rel === 'style.css' ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8'
      );
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.send(transformed);
      }
      return;
    }

    // Stream binary/media/flag/manifest assets live-first with instant fallback to local mirror
    const headers = buildDirtillionUpstreamHeaders(req.headers);
    let settled = false;
    const fallbackLocal = () => {
      if (settled || res.headersSent || res.destroyed) return;
      settled = true;
      const localRel = rel === 'about' ? 'about/index.html' : rel;
      if (sendConfinedStaticFile(res, rootDir, localRel)) return;
      res.status(404).type('text/plain').send('Module asset not found');
    };

    const upstreamReq = https.request(
      {
        hostname: DIRTILLION_OFFICIAL_HOST,
        port: 443,
        servername: DIRTILLION_OFFICIAL_HOST,
        method: req.method,
        path: upstreamPath,
        headers,
      },
      (upstreamRes) => {
        if (!upstreamRes.statusCode || upstreamRes.statusCode >= 500) {
          upstreamRes.resume();
          fallbackLocal();
          return;
        }
        if (settled || res.destroyed) {
          upstreamRes.resume();
          return;
        }
        settled = true;
        const outHeaders: Record<string, string | string[]> = {};
        for (const [k, v] of Object.entries(upstreamRes.headers)) {
          if (v === undefined) continue;
          if (DIRTILLION_STRIPPED_RESPONSE_HEADERS.has(k.toLowerCase())) continue;
          outHeaders[k] = v;
        }
        outHeaders['x-content-type-options'] = 'nosniff';
        res.writeHead(upstreamRes.statusCode, outHeaders);
        if (req.method === 'HEAD') {
          upstreamRes.resume();
          res.end();
          return;
        }
        upstreamRes.pipe(res);
        upstreamRes.on('error', () => {
          if (!res.destroyed) res.destroy();
        });
      }
    );

    upstreamReq.setTimeout(DIRTILLION_LIVE_ASSET_TIMEOUT_MS, () => {
      upstreamReq.destroy(new Error('Live asset timeout'));
    });
    upstreamReq.on('error', () => {
      fallbackLocal();
    });
    res.on('close', () => {
      if (!res.writableEnded) upstreamReq.destroy();
    });
    upstreamReq.end();
  });

  app.get(['/docs', '/docs/*'], (_req: Request, res: Response) => {
    res.redirect(302, '/');
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/games/') || req.path.startsWith('/m/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);

  httpServer.on('upgrade', (req, socket, head) => {
    if (
      !req.url ||
      (!req.url.startsWith(`${DIRTILLION_NEUTRAL_API_PREFIX}/ws`) &&
        !req.url.startsWith('/api/dirtillion/ws'))
    ) {
      return;
    }

    const writeRawResponse = (status: number, statusText: string, message: string) => {
      if (socket.destroyed) return;
      const payload = Buffer.from(message, 'utf8');
      socket.end(
        `HTTP/1.1 ${status} ${statusText}\r\n` +
          'Connection: close\r\n' +
          'Content-Type: text/plain; charset=utf-8\r\n' +
          `Content-Length: ${payload.length}\r\n\r\n` +
          payload.toString('utf8')
      );
    };

    if (req.method !== 'GET') {
      writeRawResponse(405, 'Method Not Allowed', 'Method not allowed');
      return;
    }

    const resolved = resolveDirtillionWsTarget(req.url);
    if (!resolved.ok) {
      writeRawResponse(resolved.status, 'Not Found', resolved.error);
      return;
    }

    const wsKey = req.headers['sec-websocket-key'];
    if (typeof wsKey !== 'string' || !wsKey) {
      writeRawResponse(400, 'Bad Request', 'WebSocket key required');
      return;
    }

    let upstream: tls.TLSSocket;
    try {
      upstream = tls.connect({
        host: resolved.host,
        port: resolved.port,
        servername: resolved.host,
        ALPNProtocols: ['http/1.1'],
      });
    } catch (error) {
      console.error(`[dirtillion-ws] ${resolved.targetPath}:`, error);
      writeRawResponse(502, 'Bad Gateway', 'The Dirtillion server is not reachable.');
      return;
    }

    let handshakeDone = false;
    let failed = false;
    let tunneling = false;
    let handshakeBuffer: Buffer = Buffer.alloc(0);

    const failHandshake = (status: number, statusText: string, message: string) => {
      if (handshakeDone || failed) return;
      failed = true;
      handshakeDone = true;
      clearTimeout(timer);
      upstream.removeAllListeners();
      upstream.on('error', () => {});
      upstream.destroy();
      writeRawResponse(status, statusText, message);
    };

    const closeBoth = () => {
      clearTimeout(timer);
      if (!socket.destroyed) socket.destroy();
      if (!upstream.destroyed) upstream.destroy();
    };

    const clientGone = () => {
      if (failed) return;
      failed = true;
      handshakeDone = true;
      clearTimeout(timer);
      upstream.removeAllListeners();
      upstream.on('error', () => {});
      upstream.destroy();
    };

    socket.on('error', clientGone);
    socket.on('close', clientGone);

    upstream.on('error', (error) => {
      if (handshakeDone) {
        closeBoth();
      } else {
        console.error(`[dirtillion-ws] ${resolved.targetPath}: ${error.message}`);
        failHandshake(502, 'Bad Gateway', 'The Dirtillion server is not reachable.');
      }
    });

    upstream.on('close', () => {
      if (tunneling) {
        if (!socket.destroyed) socket.destroy();
      } else if (!handshakeDone) {
        failHandshake(502, 'Bad Gateway', 'The Dirtillion server closed the connection.');
      }
    });

    const timer = setTimeout(() => {
      failHandshake(504, 'Gateway Timeout', 'The Dirtillion server did not answer.');
    }, DIRTILLION_CONNECT_TIMEOUT_MS);

    upstream.once('secureConnect', () => {
      if (handshakeDone) return;
      const lines: string[] = [
        `GET ${resolved.targetPath} HTTP/1.1`,
        `Host: ${resolved.host}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${wsKey}`,
        `Sec-WebSocket-Version: ${typeof req.headers['sec-websocket-version'] === 'string' ? req.headers['sec-websocket-version'] : '13'}`,
      ];
      if (typeof req.headers['sec-websocket-extensions'] === 'string' && req.headers['sec-websocket-extensions']) {
        lines.push(`Sec-WebSocket-Extensions: ${req.headers['sec-websocket-extensions']}`);
      }
      if (typeof req.headers['sec-websocket-protocol'] === 'string' && req.headers['sec-websocket-protocol']) {
        lines.push(`Sec-WebSocket-Protocol: ${req.headers['sec-websocket-protocol']}`);
      }
      if (typeof req.headers['accept-language'] === 'string' && req.headers['accept-language']) {
        lines.push(`Accept-Language: ${req.headers['accept-language']}`);
      }
      lines.push(`Origin: ${DIRTILLION_OFFICIAL_ORIGIN}`);
      lines.push(
        `User-Agent: ${typeof req.headers['user-agent'] === 'string' && req.headers['user-agent'] ? req.headers['user-agent'] : 'RacerJaysGamingHub/1.0'}`
      );
      lines.push('', '');
      upstream.write(lines.join('\r\n'));
    });

    const onUpstreamData = (chunk: Buffer) => {
      handshakeBuffer = Buffer.concat([handshakeBuffer, chunk]);
      const headerEnd = handshakeBuffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) {
        if (handshakeBuffer.length > 65536) {
          failHandshake(502, 'Bad Gateway', 'Invalid WebSocket response from the Dirtillion server.');
        }
        return;
      }

      const responseHead = handshakeBuffer.subarray(0, headerEnd).toString('latin1');
      const statusLine = responseHead.split('\r\n')[0] || '';
      const upgraded = /^HTTP\/1\.[01] 101(?:\s|$)/.test(statusLine);

      handshakeDone = true;
      clearTimeout(timer);
      upstream.pause();
      upstream.removeListener('data', onUpstreamData);
      upstream.setNoDelay(true);
      if ('setNoDelay' in socket && typeof socket.setNoDelay === 'function') {
        socket.setNoDelay(true);
      }

      if (!upgraded) {
        socket.write(handshakeBuffer);
        upstream.pipe(socket);
        upstream.resume();
        return;
      }

      tunneling = true;
      socket.write(handshakeBuffer);
      if (head && head.length > 0) {
        upstream.write(head);
      }
      upstream.pipe(socket);
      socket.pipe(upstream);
      upstream.resume();
    };

    upstream.on('data', onUpstreamData);
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`RacerJay's Gaming Hub listening on http://0.0.0.0:${port}`);
  });
}

startServer();
