import fs from 'node:fs';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SHIESTY_UPSTREAMS = [
  'https://raw.githubusercontent.com/stripesvr/Shiesty-Open-Source/main/play/Build/',
  'https://shiestyvr.com/play/Build/',
];

const GD_WE1_PAYLOAD_UPSTREAM =
  'https://raw.githubusercontent.com/racerj1981-hue/WE1/main/payload/';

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
      '/games/geometry-dash/index.html',
      '/games/geometry-dash/gd_local_bridge.js',
      '/games/geometry-dash/gd_assets.js',
      '/games/geometry-dash/gd_assets.json',
    ],
    (_req: Request, res: Response, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.setHeader('Pragma', 'no-cache');
      next();
    }
  );

  // Health/probe endpoint for OvO 1.4.4 same-origin proxy
  app.get('/games/ovo/ping.json', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({ ok: true, version: 'ovo-1.4.4' });
  });

  // Disable third-party ad config requests in OvO cleanly (prevents 502 & speeds up boot)
  app.get('/games/ovo/adconfig.json', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.json({ enabled: false, ads: [] });
  });

  // Same-origin proxy for OvO 1.4.4 runtime & media assets (serves local index.html from public/games/ovo/)
  app.use('/games/ovo', async (req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const rel = req.path.replace(/^\/+/, '');
    if (!rel || rel === 'index.html' || rel === 'ping.json') {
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
  });

  // Health/probe endpoint for Geometry Dash 2 MB chunked proxy
  app.get('/games/geometry-dash/ping.json', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.json({
      ok: GD_PAYLOAD_CATALOG.length > 0,
      files: GD_PAYLOAD_CATALOG.length,
      version: 'we1-2026-12-19c',
    });
  });

  // Linewize & Cloud Run-safe 2 MB WebP-typed slice route for Geometry Dash WE1 payload files
  app.get('/games/geometry-dash/c/:fileIndex/:start/:end.webp', async (req: Request, res: Response) => {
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
  });

  // Stream allowlisted Geometry Dash WE1 payload chunks (same-origin Hub Proxy for school-network reliability)
  app.get('/games/geometry-dash/payload/:file', async (req: Request, res: Response) => {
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
  });

  // Never serve SPA index.html (200 text/html) for missing Geometry Dash binary/image package files
  app.use('/games/geometry-dash', (req: Request, res: Response, next) => {
    const rel = req.path.replace(/^\/+/, '');
    if (rel.startsWith('payload/') || rel.startsWith('engine/') || rel.startsWith('ref/')) {
      const publicRoot = path.resolve(__dirname, 'public', 'games', 'geometry-dash');
      const resolved = path.resolve(publicRoot, rel);
      if (!resolved.startsWith(publicRoot + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).type('text/plain').send('Missing Geometry Dash package asset');
        return;
      }
    }
    next();
  });

  // Health/probe endpoints (both relative under /games/shiesty/Build/ and /api/)
  app.get(
    ['/games/shiesty/Build/ping.json', '/api/asset-chunk/ping', '/api/shiesty-build/ping'],
    (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        ok: true,
        version: '2026-11-11h',
        maxSliceBytes: MAX_SLICE_BYTES,
      });
    }
  );

  // Direct proxy for ShiestyVR-Browser.wasm.unityweb (13.9 MB — fits well within Cloud Run's 32 MB limit)
  app.get('/games/shiesty/Build/ShiestyVR-Browser.wasm.unityweb', async (_req: Request, res: Response) => {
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
  });

  // Relative WebP-typed chunk route right alongside Shiesty's static assets (Linewize-friendly)
  app.get('/games/shiesty/Build/c/:fileIndex/:start/:end.webp', async (req: Request, res: Response) => {
    const file = resolveShiestyFileByIndex(req.params.fileIndex);
    const validation = validateSliceRange(file, req.params.start, req.params.end);
    await handleSliceRequest(res, validation, 'image/webp');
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
      if (req.path.startsWith('/api/') || req.path.startsWith('/games/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`RacerJay's Gaming Hub listening on http://0.0.0.0:${port}`);
  });
}

startServer();
