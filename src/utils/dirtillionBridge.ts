export const DIRTILLION_OFFICIAL_HOST = 'dirtillion.com';
export const DIRTILLION_OFFICIAL_ORIGIN = `https://${DIRTILLION_OFFICIAL_HOST}`;
export const DIRTILLION_NEUTRAL_PREFIX = '/m/dt1';
export const DIRTILLION_NEUTRAL_API_PREFIX = '/m/dt1/x';
export const DIRTILLION_STATUS_URL = `${DIRTILLION_NEUTRAL_PREFIX}/ping.json`;
export const DIRTILLION_CONNECT_TIMEOUT_MS = 15_000;
export const DIRTILLION_LIVE_ASSET_TIMEOUT_MS = 6_000;

/**
 * Hop-by-hop, cookie, and proxy forwarding headers stripped before proxying
 * HTTP requests to the official dirtillion.com backend (matches dirtillion-local serve.mjs).
 */
export const DIRTILLION_STRIPPED_REQUEST_HEADERS = new Set<string>([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'cookie',
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-real-ip',
  'cf-connecting-ip',
  'cf-ipcountry',
  'true-client-ip',
]);

export const DIRTILLION_STRIPPED_RESPONSE_HEADERS = new Set<string>([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'alt-svc',
  'set-cookie',
  'nel',
  'report-to',
]);

export interface DirtillionIframeOptions {
  muted?: boolean;
  reloadNonce?: number;
}

export function buildDirtillionIframeUrl(opts: DirtillionIframeOptions = {}): string {
  const params = new URLSearchParams();
  if (opts.muted) params.set('muted', '1');
  if (opts.reloadNonce && opts.reloadNonce > 0) {
    params.set('r', String(opts.reloadNonce));
  }
  const qs = params.toString();
  return qs
    ? `${DIRTILLION_NEUTRAL_PREFIX}/index.html?${qs}`
    : `${DIRTILLION_NEUTRAL_PREFIX}/index.html`;
}

export function isDirtillionBackendPath(pathname: string): boolean {
  if (!pathname || pathname.includes('..') || pathname.includes('\\') || pathname.includes('\0')) {
    return false;
  }
  return (
    pathname === '/room' ||
    pathname === '/ping' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/replay/')
  );
}

const ALLOWED_ROOT_STATIC_FILES = new Set<string>([
  'index.html',
  'style.css',
  'main.js',
  'spritework.js',
  'voice.js',
  'manifest.webmanifest',
  'robots.txt',
  'about',
  'about/index.html',
]);

export function isDirtillionStaticPath(relPath: string): boolean {
  if (!relPath || relPath.includes('..') || relPath.includes('\\') || relPath.includes('\0')) {
    return false;
  }
  const normalized = relPath.replace(/^\/+/, '');
  if (!normalized) return true;
  if (ALLOWED_ROOT_STATIC_FILES.has(normalized)) return true;
  if (normalized.startsWith('assets/') || normalized.startsWith('flags/') || normalized.startsWith('about/')) {
    return !/[\r\n]/.test(normalized);
  }
  return false;
}

export type DirtillionHttpResolution =
  | { ok: true; upstreamPath: string }
  | { ok: false; status: number; error: string };

/**
 * Strips the neutral /m/dt1/x (or legacy /api/dirtillion) prefix from an Express originalUrl
 * and validates that it maps to an allowed official Dirtillion backend route.
 */
export function resolveDirtillionHttpTarget(rawOriginalUrl: string): DirtillionHttpResolution {
  let parsed: URL;
  try {
    parsed = new URL(rawOriginalUrl || '/', 'http://localhost');
  } catch {
    return { ok: false, status: 400, error: 'Malformed proxy URL' };
  }

  let prefix = '';
  if (parsed.pathname.startsWith(`${DIRTILLION_NEUTRAL_API_PREFIX}/`)) {
    prefix = DIRTILLION_NEUTRAL_API_PREFIX;
  } else if (parsed.pathname.startsWith('/api/dirtillion/')) {
    prefix = '/api/dirtillion';
  } else {
    return { ok: false, status: 404, error: 'Invalid proxy prefix' };
  }

  const upstreamPathname = parsed.pathname.slice(prefix.length) || '/';
  if (!isDirtillionBackendPath(upstreamPathname)) {
    return { ok: false, status: 404, error: 'Unsupported backend path' };
  }

  return {
    ok: true,
    upstreamPath: `${upstreamPathname}${parsed.search}`,
  };
}

/**
 * Filters incoming client headers and rewrites Host / Origin / Referer for
 * upstream HTTPS requests to dirtillion.com.
 */
export function buildDirtillionUpstreamHeaders(
  rawHeaders: Record<string, string | string[] | undefined>,
  options: { forceUncompressed?: boolean } = {}
): Record<string, string | string[]> {
  const headers: Record<string, string | string[]> = {};
  for (const [rawKey, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    const key = rawKey.toLowerCase();
    if (DIRTILLION_STRIPPED_REQUEST_HEADERS.has(key)) continue;
    if (options.forceUncompressed && key === 'accept-encoding') continue;
    headers[key] = value;
  }
  if (options.forceUncompressed) {
    headers['accept-encoding'] = 'identity';
  }
  headers.host = DIRTILLION_OFFICIAL_HOST;
  if (headers.origin) {
    headers.origin = DIRTILLION_OFFICIAL_ORIGIN;
  }
  if (headers.referer) {
    headers.referer = `${DIRTILLION_OFFICIAL_ORIGIN}/`;
  }
  return headers;
}

export type DirtillionWsResolution =
  | {
      ok: true;
      targetPath: string;
      host: string;
      port: number;
      useTls: true;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

/**
 * Validates and resolves an incoming WebSocket upgrade URL under /m/dt1/x/ws
 * (or legacy /api/dirtillion/ws) into the official wss://dirtillion.com endpoint.
 */
export function resolveDirtillionWsTarget(rawReqUrl: string): DirtillionWsResolution {
  let parsed: URL;
  try {
    parsed = new URL(rawReqUrl || '/', 'http://localhost');
  } catch {
    return { ok: false, status: 400, error: 'Malformed WebSocket URL' };
  }

  const match = parsed.pathname.match(
    /^(?:\/m\/dt1\/x|\/api\/dirtillion)(\/ws(?:\/[a-z0-9_-]{1,24})?)$/i
  );
  if (!match) {
    return { ok: false, status: 404, error: 'Invalid WebSocket endpoint' };
  }

  const targetPath = `${match[1]}${parsed.search}`;

  return {
    ok: true,
    targetPath,
    host: DIRTILLION_OFFICIAL_HOST,
    port: 443,
    useTls: true,
  };
}

/**
 * Rewrites root-relative /assets/* and /flags/* URLs inside Dirtillion's CSS
 * so custom fonts and sprites load through the neutral same-origin prefix.
 */
export function rewriteDirtillionCss(
  rawCss: string,
  staticPrefix = DIRTILLION_NEUTRAL_PREFIX
): string {
  return rawCss.replace(
    /url\(\s*(['"]?)\/(assets|flags)\//g,
    `url($1${staticPrefix}/$2/`
  );
}

/**
 * Rewrites root-relative asset and helper script literals inside Dirtillion's JS
 * so Audio, Image, <img src="/flags/..."> templates, and dynamic spritework/voice loaders
 * stay inside the neutral school-safe prefix without 404s.
 */
export function rewriteDirtillionJs(
  rawJs: string,
  staticPrefix = DIRTILLION_NEUTRAL_PREFIX
): string {
  return rawJs
    .replace(/(["'`])\/(assets|flags)\//g, `$1${staticPrefix}/$2/`)
    .replace(/(["'`])\/(spritework\.js|voice\.js)/g, `$1${staticPrefix}/$2`);
}

/**
 * Rewrites Dirtillion's index.html so all static assets load cleanly from the neutral
 * /m/dt1/* prefix while serving the official site unchanged visually, and injects a
 * transparent bridge that routes all backend HTTP (/room, /ping, /api/*, /replay/*)
 * and WebSocket (/ws*) calls through /m/dt1/x/*, intercepts dynamic root asset URLs,
 * syncs Hub mute state, reports active play input, and signals readiness.
 */
export function injectDirtillionHtmlBridge(
  rawHtml: string,
  staticPrefix = DIRTILLION_NEUTRAL_PREFIX,
  apiPrefix = DIRTILLION_NEUTRAL_API_PREFIX
): string {
  const rewritten = rawHtml
    .replace(/href="\/style\.css/g, `href="${staticPrefix}/style.css`)
    .replace(/src="\/main\.js/g, `src="${staticPrefix}/main.js`)
    .replace(/href="\/assets\//g, `href="${staticPrefix}/assets/`)
    .replace(/href="\/manifest\.webmanifest"/g, `href="${staticPrefix}/manifest.webmanifest"`)
    .replace(/href="\/about"/g, `href="${staticPrefix}/about/index.html"`);

  const bridgeBlock = `<script>
(() => {
  const API_PREFIX = ${JSON.stringify(apiPrefix)};
  const STATIC_PREFIX = ${JSON.stringify(staticPrefix)};

  function rewriteHttpUrl(raw) {
    try {
      const u = new URL(String(raw), location.href);
      if (u.origin !== location.origin) return null;
      const p = u.pathname;
      if (
        p === '/room' ||
        p === '/ping' ||
        p.startsWith('/api/') ||
        p.startsWith('/replay/')
      ) {
        if (!p.startsWith(API_PREFIX + '/')) {
          u.pathname = API_PREFIX + p;
          return u.href;
        }
        return null;
      }
      if (
        (p.startsWith('/assets/') ||
          p.startsWith('/flags/') ||
          p === '/spritework.js' ||
          p === '/voice.js') &&
        !p.startsWith(STATIC_PREFIX + '/')
      ) {
        u.pathname = STATIC_PREFIX + p;
        return u.href;
      }
    } catch {}
    return null;
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = function(input, init) {
    if (input instanceof Request) {
      const next = rewriteHttpUrl(input.url);
      if (next) return origFetch(new Request(next, input), init);
    } else if (typeof input === 'string' || input instanceof URL) {
      const next = rewriteHttpUrl(input);
      if (next) return origFetch(next, init);
    }
    return origFetch(input, init);
  };

  const origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    const next = rewriteHttpUrl(url);
    return origXhrOpen.call(this, method, next || url, ...rest);
  };

  // Rewrite dynamic root-relative asset src assignments (flags, music, spritework)
  const patchSrcProp = (proto) => {
    try {
      const desc = proto && Object.getOwnPropertyDescriptor(proto, 'src');
      if (!desc || !desc.set || !desc.get) return;
      Object.defineProperty(proto, 'src', {
        configurable: true,
        enumerable: desc.enumerable,
        get() { return desc.get.call(this); },
        set(val) {
          const next = typeof val === 'string' ? rewriteHttpUrl(val) : null;
          desc.set.call(this, next || val);
        },
      });
    } catch {}
  };
  patchSrcProp(window.HTMLImageElement && window.HTMLImageElement.prototype);
  patchSrcProp(window.HTMLMediaElement && window.HTMLMediaElement.prototype);
  patchSrcProp(window.HTMLScriptElement && window.HTMLScriptElement.prototype);

  const origSetAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(name, value) {
    if (typeof name === 'string' && name.toLowerCase() === 'src' && typeof value === 'string') {
      const next = rewriteHttpUrl(value);
      if (next) return origSetAttr.call(this, name, next);
    }
    return origSetAttr.call(this, name, value);
  };

  const OrigAudio = window.Audio;
  if (typeof OrigAudio === 'function') {
    window.Audio = function(src) {
      const next = typeof src === 'string' ? rewriteHttpUrl(src) : null;
      return next ? new OrigAudio(next) : (src === undefined ? new OrigAudio() : new OrigAudio(src));
    };
    window.Audio.prototype = OrigAudio.prototype;
  }

  const OrigWebSocket = window.WebSocket;
  function HubWebSocket(url, protocols) {
    let target = url;
    try {
      const u = new URL(String(url), location.href);
      if (
        u.host === location.host &&
        (u.protocol === 'ws:' || u.protocol === 'wss:') &&
        (u.pathname === '/ws' || u.pathname.startsWith('/ws/'))
      ) {
        u.pathname = API_PREFIX + u.pathname;
        target = u.href;
      }
    } catch {}
    return protocols === undefined ? new OrigWebSocket(target) : new OrigWebSocket(target, protocols);
  }
  HubWebSocket.prototype = OrigWebSocket.prototype;
  Object.setPrototypeOf(HubWebSocket, OrigWebSocket);
  window.WebSocket = HubWebSocket;

  // Sync Hub mute state with HTMLAudio and Web Audio inside the iframe
  let hubMuted = new URLSearchParams(location.search).get('muted') === '1';
  const trackedAudioContexts = new Set();
  const OrigAudioCtx = window.AudioContext || window.webkitAudioContext;
  if (OrigAudioCtx && OrigAudioCtx.prototype && OrigAudioCtx.prototype.createGain) {
    const origCreateGain = OrigAudioCtx.prototype.createGain;
    OrigAudioCtx.prototype.createGain = function(...args) {
      const g = origCreateGain.apply(this, args);
      if (hubMuted) {
        try { this.suspend?.(); } catch {}
      }
      trackedAudioContexts.add(this);
      return g;
    };
  }
  function applyMute(muted) {
    hubMuted = Boolean(muted);
    try {
      document.querySelectorAll('audio, video').forEach((el) => {
        el.muted = hubMuted;
      });
      trackedAudioContexts.forEach((ctx) => {
        if (hubMuted) ctx.suspend?.();
        else ctx.resume?.();
      });
    } catch {}
  }
  window.addEventListener('message', (ev) => {
    if (ev.data && ev.data.type === 'hub:set-muted') {
      applyMute(Boolean(ev.data.muted));
    }
  });

  // Report active play input to Hub Theater for automatic Active Play XP
  let lastActivePing = 0;
  function notifyHubActive() {
    const now = Date.now();
    if (now - lastActivePing < 2000) return;
    lastActivePing = now;
    try {
      window.parent?.postMessage({ type: 'hub:active-input', gameId: 'dirtillion' }, '*');
    } catch {}
  }
  window.addEventListener('pointerdown', notifyHubActive, { passive: true, capture: true });
  window.addEventListener('keydown', notifyHubActive, { passive: true, capture: true });

  // Notify parent GameTheater once Dirtillion finishes initial world sync
  let sentReady = false;
  function notifyReady() {
    if (sentReady) return;
    sentReady = true;
    try {
      window.parent?.postMessage({ type: 'dirtillion:ready' }, '*');
    } catch {}
  }
  function startReadyWatcher() {
    applyMute(hubMuted);
    const check = () => {
      const loadingEl = document.getElementById('loading');
      if (!loadingEl) {
        if (document.querySelector('canvas')) notifyReady();
        return;
      }
      const style = window.getComputedStyle(loadingEl);
      if (
        loadingEl.hidden ||
        loadingEl.classList.contains('out') ||
        loadingEl.classList.contains('off') ||
        loadingEl.classList.contains('hide') ||
        style.display === 'none' ||
        style.opacity === '0'
      ) {
        notifyReady();
      }
    };
    check();
    const poll = window.setInterval(() => {
      if (sentReady) {
        window.clearInterval(poll);
        return;
      }
      check();
    }, 150);
    window.setTimeout(() => {
      window.clearInterval(poll);
      notifyReady();
    }, 4500);
  }
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', startReadyWatcher, { once: true });
  } else {
    startReadyWatcher();
  }
})();
</script>`;

  if (rewritten.includes('</head>')) {
    return rewritten.replace('</head>', `${bridgeBlock}\n</head>`);
  }
  return `${bridgeBlock}\n${rewritten}`;
}
