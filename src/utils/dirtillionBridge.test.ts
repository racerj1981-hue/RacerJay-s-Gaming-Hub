import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDirtillionDirectIframeUrl,
  buildDirtillionIframeUrl,
  buildDirtillionStaticPlayCss,
  buildDirtillionStaticPlayHtml,
  buildDirtillionUpstreamHeaders,
  DIRTILLION_NEUTRAL_API_PREFIX,
  DIRTILLION_NEUTRAL_PREFIX,
  DIRTILLION_OFFICIAL_HOST,
  DIRTILLION_OFFICIAL_ORIGIN,
  DIRTILLION_STATUS_URL,
  injectDirtillionHtmlBridge,
  isDirtillionBackendPath,
  isDirtillionStaticPath,
  isStaticGitHubPagesHost,
  resolveDirtillionHttpTarget,
  resolveDirtillionWsTarget,
  rewriteDirtillionCss,
  rewriteDirtillionJs,
} from './dirtillionBridge';

function assertInlineBridgeScriptParses(html: string) {
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'Expected inline bridge <script> block');
  // Throws SyntaxError if any regex or string escape inside the template literal is malformed
  assert.doesNotThrow(() => new Function(match[1]));
}

test('buildDirtillionIframeUrl uses school-safe neutral /m/dt1 prefix with optional mute and reload nonce', () => {
  assert.equal(buildDirtillionIframeUrl(), `${DIRTILLION_NEUTRAL_PREFIX}/index.html`);
  assert.equal(
    buildDirtillionIframeUrl({ muted: true, reloadNonce: 3 }),
    `${DIRTILLION_NEUTRAL_PREFIX}/index.html?muted=1&r=3`
  );
  assert.equal(DIRTILLION_STATUS_URL, `${DIRTILLION_NEUTRAL_PREFIX}/ping.json`);
  assert.ok(!buildDirtillionIframeUrl().includes('dirtillion'));
  assert.ok(!buildDirtillionIframeUrl().includes('/games/'));
});

test('buildDirtillionDirectIframeUrl builds relative static play.html URLs and detects github.io hosts', () => {
  assert.equal(buildDirtillionDirectIframeUrl(), './games/dirtillion/play.html');
  assert.equal(
    buildDirtillionDirectIframeUrl({ muted: true, reloadNonce: 2 }),
    './games/dirtillion/play.html?muted=1&r=2'
  );
  assert.equal(isStaticGitHubPagesHost('racerj1981-hue.github.io'), true);
  assert.equal(isStaticGitHubPagesHost('localhost'), false);
  assert.equal(isStaticGitHubPagesHost('127.0.0.1'), false);
});

test('isDirtillionBackendPath allows official backend routes and blocks traversal', () => {
  assert.equal(isDirtillionBackendPath('/room'), true);
  assert.equal(isDirtillionBackendPath('/ping'), true);
  assert.equal(isDirtillionBackendPath('/api/err'), true);
  assert.equal(isDirtillionBackendPath('/api/auth/login'), true);
  assert.equal(isDirtillionBackendPath('/replay/kept/123/abc.clip'), true);

  assert.equal(isDirtillionBackendPath('/'), false);
  assert.equal(isDirtillionBackendPath('/style.css'), false);
  assert.equal(isDirtillionBackendPath('/api/../etc/passwd'), false);
  assert.equal(isDirtillionBackendPath('/replay/..\\secret'), false);
});

test('isDirtillionStaticPath allowlists static assets and blocks server/private paths', () => {
  assert.equal(isDirtillionStaticPath('index.html'), true);
  assert.equal(isDirtillionStaticPath('style.css'), true);
  assert.equal(isDirtillionStaticPath('main.js'), true);
  assert.equal(isDirtillionStaticPath('assets/fonts/Jersey15.ttf'), true);
  assert.equal(isDirtillionStaticPath('flags/us.svg'), true);
  assert.equal(isDirtillionStaticPath('about/index.html'), true);

  assert.equal(isDirtillionStaticPath('serve.mjs'), false);
  assert.equal(isDirtillionStaticPath('../server.ts'), false);
  assert.equal(isDirtillionStaticPath('assets/../../etc/passwd'), false);
});

test('resolveDirtillionHttpTarget supports both neutral /m/dt1/x and legacy /api/dirtillion prefixes', () => {
  const neutralRoom = resolveDirtillionHttpTarget(`${DIRTILLION_NEUTRAL_API_PREFIX}/room?s=1`);
  assert.deepEqual(neutralRoom, { ok: true, upstreamPath: '/room?s=1' });

  const legacyApi = resolveDirtillionHttpTarget('/api/dirtillion/api/shop/items?v=2');
  assert.deepEqual(legacyApi, { ok: true, upstreamPath: '/api/shop/items?v=2' });

  const replay = resolveDirtillionHttpTarget(`${DIRTILLION_NEUTRAL_API_PREFIX}/replay/clip123?k=abc`);
  assert.deepEqual(replay, { ok: true, upstreamPath: '/replay/clip123?k=abc' });

  const rejected = resolveDirtillionHttpTarget(`${DIRTILLION_NEUTRAL_API_PREFIX}/secret.txt`);
  assert.equal(rejected.ok, false);
  if (!rejected.ok) {
    assert.equal(rejected.status, 404);
  }
});

test('buildDirtillionUpstreamHeaders strips proxy/cookie headers and rewrites host/origin/referer', () => {
  const out = buildDirtillionUpstreamHeaders(
    {
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      referer: 'http://localhost:3000/m/dt1/index.html',
      cookie: 'session=abc',
      'x-forwarded-for': '1.2.3.4',
      'cf-connecting-ip': '1.2.3.4',
      'accept-encoding': 'gzip, br',
      'content-type': 'application/json',
      'user-agent': 'TestBrowser/1.0',
    },
    { forceUncompressed: true }
  );

  assert.equal(out.host, DIRTILLION_OFFICIAL_HOST);
  assert.equal(out.origin, DIRTILLION_OFFICIAL_ORIGIN);
  assert.equal(out.referer, `${DIRTILLION_OFFICIAL_ORIGIN}/`);
  assert.equal(out['accept-encoding'], 'identity');
  assert.equal(out['content-type'], 'application/json');
  assert.equal(out['user-agent'], 'TestBrowser/1.0');
  assert.equal('cookie' in out, false);
  assert.equal('x-forwarded-for' in out, false);
  assert.equal('cf-connecting-ip' in out, false);
});

test('resolveDirtillionWsTarget resolves both neutral /m/dt1/x/ws and legacy /api/dirtillion/ws paths', () => {
  const root = resolveDirtillionWsTarget(`${DIRTILLION_NEUTRAL_API_PREFIX}/ws?s=1`);
  assert.equal(root.ok, true);
  if (root.ok) {
    assert.equal(root.host, DIRTILLION_OFFICIAL_HOST);
    assert.equal(root.port, 443);
    assert.equal(root.useTls, true);
    assert.equal(root.targetPath, '/ws?s=1');
  }

  const regional = resolveDirtillionWsTarget('/api/dirtillion/ws/us-east?v=2');
  assert.equal(regional.ok, true);
  if (regional.ok) {
    assert.equal(regional.targetPath, '/ws/us-east?v=2');
  }

  const invalid = resolveDirtillionWsTarget(`${DIRTILLION_NEUTRAL_API_PREFIX}/ws/../../etc/passwd`);
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.equal(invalid.status, 404);
  }
});

test('rewriteDirtillionCss, buildDirtillionStaticPlayCss, and rewriteDirtillionJs rewrite asset paths cleanly', () => {
  const css = `@font-face{src:url(/assets/fonts/Jersey15.ttf) format("truetype");background:url("/flags/us.svg")}`;
  const rewrittenCss = rewriteDirtillionCss(css);
  assert.ok(rewrittenCss.includes('url(/m/dt1/assets/fonts/Jersey15.ttf)'));
  assert.ok(rewrittenCss.includes('url("/m/dt1/flags/us.svg")'));
  assert.equal(rewriteDirtillionCss(rewrittenCss), rewrittenCss);

  const staticCss = buildDirtillionStaticPlayCss(css);
  assert.ok(staticCss.includes('url(./assets/fonts/Jersey15.ttf)'));
  assert.ok(staticCss.includes(`url("${DIRTILLION_OFFICIAL_ORIGIN}/flags/us.svg")`));

  const js = `eo.src="/assets/music/theme.mp3?v=1";t.src=\`/flags/\${c}.svg\`;aB("/spritework.js?v=2");const h=\`<img src="/flags/us.svg">\`;`;
  const rewrittenJs = rewriteDirtillionJs(js);
  assert.ok(rewrittenJs.includes('"/m/dt1/assets/music/theme.mp3?v=1"'));
  assert.ok(rewrittenJs.includes('`/m/dt1/flags/${c}.svg`'));
  assert.ok(rewrittenJs.includes('"/m/dt1/spritework.js?v=2"'));
  assert.ok(rewrittenJs.includes('<img src="/m/dt1/flags/us.svg">'));
  assert.equal(rewriteDirtillionJs(rewrittenJs), rewrittenJs);
});

test('injectDirtillionHtmlBridge rewrites static assets to /m/dt1 and emits valid JS bridge', () => {
  const sample = `<!doctype html><html><head><link rel="stylesheet" href="/style.css?v=1"><link rel="icon" href="/assets/icon.png"><link rel="manifest" href="/manifest.webmanifest"></head><body><a href="/about">About</a><script type="module" src="/main.js?v=2"></script></body></html>`;
  const out = injectDirtillionHtmlBridge(sample);

  assert.ok(out.includes('href="/m/dt1/style.css?v=1"'));
  assert.ok(out.includes('href="/m/dt1/assets/icon.png"'));
  assert.ok(out.includes('href="/m/dt1/manifest.webmanifest"'));
  assert.ok(out.includes('href="/m/dt1/about/index.html"'));
  assert.ok(out.includes('src="/m/dt1/main.js?v=2"'));
  assert.ok(out.includes(`const API_PREFIX = "${DIRTILLION_NEUTRAL_API_PREFIX}"`));
  assert.ok(out.includes("p.startsWith('/api/')"));
  assert.ok(out.includes("p.startsWith('/replay/')"));
  assert.ok(out.includes('dirtillion:ready'));
  assertInlineBridgeScriptParses(out);
});

test('buildDirtillionStaticPlayHtml produces a self-contained static-host launcher with valid JS bridge', () => {
  const sample = `<!doctype html><html><head><link rel="stylesheet" href="/style.css?v=1"><link rel="icon" href="/assets/icon.png"><link rel="manifest" href="/manifest.webmanifest"></head><body><a href="/about">About</a><script type="module" src="/main.js?v=2"></script></body></html>`;
  const out = buildDirtillionStaticPlayHtml(sample);

  assert.ok(out.includes('href="./play.css?v=1"'));
  assert.ok(out.includes('href="./assets/icon.png"'));
  assert.ok(out.includes('href="./manifest.webmanifest"'));
  assert.ok(out.includes('href="./about/index.html"'));
  assert.ok(out.includes('src="./main.js?v=2"'));
  assert.ok(out.includes("const OFFICIAL_WSS = 'wss://' + \"dirtillion.com\""));
  assert.ok(out.includes('dirtillion:ready'));
  assertInlineBridgeScriptParses(out);
});
