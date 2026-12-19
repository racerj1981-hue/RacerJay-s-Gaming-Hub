/* Self-contained asset delivery, Linewize-safe 2 MB .webp slice streaming,
 * bi-directional Hub Proxy <-> Direct CDN auto-failover, timeout-safe CacheStorage,
 * and built-in live loading & error HUD for Geometry Dash Native WASM (racerj1981-hue/WE1). */
(function () {
  'use strict';

  var WE1_RAW_BASE = 'https://raw.githubusercontent.com/racerj1981-hue/WE1/main';
  var CACHE_NAME = 'gdwasm-assets';
  var CACHE_GEN_KEY = 'gd_we1_cache_gen';
  var CACHE_GEN_VALUE = 'we1-v4-inline';
  var SLICE_BYTES = 2 * 1024 * 1024;
  var SLICE_TIMEOUT_MS = 16000;
  var SLICE_RETRIES = 2;
  var DIRECT_HEADER_TIMEOUT_MS = 7000;
  var CACHE_OPEN_TIMEOUT_MS = 1500;
  var CACHE_MATCH_TIMEOUT_MS = 1200;

  var nativeFetch = window.fetch.bind(window);
  var params = new URLSearchParams(window.location.search);
  var activeMode = params.get('source') === 'direct' ? 'direct' : 'proxy';
  var switchedModeNote = '';
  var lastBridgeError = '';
  var lastTrace = 'Ready to load';
  var slicesCompleted = 0;
  var bytesTransferred = 0;
  var hudEl = null;

  var jspiSupported =
    typeof WebAssembly !== 'undefined' &&
    typeof WebAssembly.Suspending === 'function' &&
    typeof WebAssembly.promising === 'function';
  var decompressionSupported = typeof DecompressionStream === 'function';
  var webgl2Supported = (function () {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) {
      return false;
    }
  })();

  function setTrace(msg) {
    lastTrace = String(msg || '');
    updateHud();
  }

  function withTimeout(promise, ms, fallbackValue, rejectOnTimeout) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        if (rejectOnTimeout) reject(new Error('Operation timed out'));
        else resolve(fallbackValue);
      }, ms);
      Promise.resolve(promise).then(
        function (val) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(val);
        },
        function (err) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (rejectOnTimeout) reject(err);
          else resolve(fallbackValue);
        }
      );
    });
  }

  function isValidBinaryResponse(res) {
    if (!res || !res.ok) return false;
    var ct = (res.headers.get('content-type') || '').toLowerCase();
    return ct.indexOf('text/html') === -1;
  }

  function getCachesSafely() {
    try {
      if ('caches' in window && window.caches && typeof window.caches.open === 'function') {
        return window.caches;
      }
    } catch (e) {}
    return null;
  }

  var rawCaches = getCachesSafely();
  var origCachesOpen = rawCaches ? rawCaches.open.bind(rawCaches) : null;

  var cacheSanitizePromise = (async function () {
    if (!rawCaches || !origCachesOpen) return;
    try {
      var gen = '';
      try {
        gen = localStorage.getItem(CACHE_GEN_KEY) || '';
      } catch (e) {}
      if (gen !== CACHE_GEN_VALUE) {
        await withTimeout(rawCaches.delete(CACHE_NAME), CACHE_OPEN_TIMEOUT_MS, false, false);
        try {
          localStorage.setItem(CACHE_GEN_KEY, CACHE_GEN_VALUE);
        } catch (e) {}
      }
    } catch (e) {}
  })();

  function wrapCache(cache) {
    if (!cache || cache.__gdWrapped) return cache;
    var origMatch = cache.match.bind(cache);
    var origPut = cache.put.bind(cache);
    var origDelete = cache.delete.bind(cache);
    return {
      __gdWrapped: true,
      match: function (req, opts) {
        return withTimeout(
          origMatch(req, opts).then(function (hit) {
            if (!hit) return undefined;
            if (!isValidBinaryResponse(hit)) {
              try {
                origDelete(req).catch(function () {});
              } catch (e) {}
              return undefined;
            }
            return hit;
          }),
          CACHE_MATCH_TIMEOUT_MS,
          undefined,
          false
        );
      },
      put: function (req, res) {
        try {
          return withTimeout(origPut(req, res), 4000, undefined, false);
        } catch (e) {
          return Promise.resolve();
        }
      },
      delete: function (req, opts) {
        return withTimeout(origDelete(req, opts), CACHE_MATCH_TIMEOUT_MS, false, false);
      },
      keys: function () {
        return withTimeout(cache.keys(), CACHE_MATCH_TIMEOUT_MS, [], false);
      },
    };
  }

  try {
    if (rawCaches && origCachesOpen) {
      rawCaches.open = function (name) {
        if (name === CACHE_NAME) {
          return withTimeout(
            cacheSanitizePromise.then(function () {
              return origCachesOpen(name).then(wrapCache);
            }),
            CACHE_OPEN_TIMEOUT_MS,
            null,
            true
          );
        }
        return withTimeout(origCachesOpen(name), CACHE_OPEN_TIMEOUT_MS, null, true);
      };
    }
  } catch (e) {}

  function buildCatalogFromManifest(manifest) {
    var map = Object.create(null);
    var idx = 0;
    function add(entry) {
      if (!entry || !entry.url) return;
      var key = String(entry.url).replace(/^\/+/, '');
      map[key] = {
        index: idx++,
        url: key,
        compressedSize: Number(entry.compressedSize) || 0,
      };
    }
    add(manifest.loader);
    add(manifest.wasm);
    var chunks = (manifest.data && manifest.data.chunks) || [];
    for (var i = 0; i < chunks.length; i++) {
      add(chunks[i]);
    }
    return map;
  }

  var catalogPromise = null;
  function getPayloadCatalog() {
    if (catalogPromise) return catalogPromise;
    if (window.__GD_INLINE_MANIFEST) {
      catalogPromise = Promise.resolve(buildCatalogFromManifest(window.__GD_INLINE_MANIFEST));
      return catalogPromise;
    }
    catalogPromise = nativeFetch('gd_assets.json?v=' + encodeURIComponent(CACHE_GEN_VALUE), {
      credentials: 'same-origin',
      cache: 'no-cache',
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Network error: manifest HTTP ' + res.status);
        return res.json();
      })
      .then(buildCatalogFromManifest)
      .catch(function (err) {
        catalogPromise = null;
        throw err;
      });
    return catalogPromise;
  }

  function extractRelativePath(input) {
    var raw =
      typeof input === 'string'
        ? input
        : input && typeof input.url === 'string'
        ? input.url
        : '';
    if (!raw) return null;
    try {
      var u = new URL(raw, window.location.href);
      if (u.origin !== window.location.origin) return null;
      var basePath = window.location.pathname.replace(/[^/]*$/, '');
      return u.pathname.indexOf(basePath) === 0
        ? u.pathname.slice(basePath.length)
        : u.pathname.replace(/^\/+/, '');
    } catch (e) {
      return null;
    }
  }

  async function fetchDirectOnce(payloadKey, outerSignal, cacheMode) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timedOut = false;
    var onOuterAbort = function () {
      if (ctrl) ctrl.abort();
    };
    if (outerSignal && ctrl) {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
    var timer = setTimeout(function () {
      timedOut = true;
      if (ctrl) ctrl.abort();
    }, DIRECT_HEADER_TIMEOUT_MS);

    try {
      var res = await nativeFetch(WE1_RAW_BASE + '/' + payloadKey, {
        mode: 'cors',
        credentials: 'omit',
        cache: cacheMode || 'force-cache',
        signal: ctrl ? ctrl.signal : outerSignal,
      });
      clearTimeout(timer);
      if (outerSignal && ctrl) outerSignal.removeEventListener('abort', onOuterAbort);
      if (!isValidBinaryResponse(res)) {
        throw new Error('Direct CDN HTTP ' + res.status);
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (outerSignal && ctrl) outerSignal.removeEventListener('abort', onOuterAbort);
      if (timedOut) {
        throw new Error('Direct CDN timed out after ' + Math.round(DIRECT_HEADER_TIMEOUT_MS / 1000) + 's');
      }
      throw err;
    }
  }

  async function fetchSingleWebpSlice(fileIndex, start, end, outerSignal) {
    var expectedLength = end - start + 1;
    var sliceUrl = 'c/' + fileIndex + '/' + start + '/' + end + '.webp';
    var lastErr = null;

    for (var attempt = 0; attempt < SLICE_RETRIES; attempt++) {
      if (outerSignal && outerSignal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timedOut = false;
      var onOuterAbort = function () {
        if (ctrl) ctrl.abort();
      };
      if (outerSignal && ctrl) {
        outerSignal.addEventListener('abort', onOuterAbort, { once: true });
      }
      var timer = setTimeout(function () {
        timedOut = true;
        if (ctrl) ctrl.abort();
      }, SLICE_TIMEOUT_MS);

      try {
        var res = await nativeFetch(sliceUrl, {
          credentials: 'same-origin',
          cache: 'force-cache',
          signal: ctrl ? ctrl.signal : outerSignal,
        });
        if (!isValidBinaryResponse(res)) {
          var ct = (res.headers && res.headers.get('content-type')) || 'unknown';
          throw new Error('Hub Proxy ' + sliceUrl + ' -> HTTP ' + res.status + ' (' + ct + ')');
        }
        var buf = await res.arrayBuffer();
        if (buf.byteLength !== expectedLength) {
          throw new Error(
            'Hub Proxy ' + sliceUrl + ' size mismatch (' + buf.byteLength + '/' + expectedLength + ')'
          );
        }
        slicesCompleted++;
        bytesTransferred += buf.byteLength;
        setTrace(
          'Streaming 2 MB chunks (' +
            slicesCompleted +
            ' received · ' +
            (bytesTransferred / 1048576).toFixed(1) +
            ' MB)'
        );
        return new Uint8Array(buf);
      } catch (err) {
        lastErr = timedOut
          ? new Error('Hub Proxy ' + sliceUrl + ' timed out')
          : err;
        if (outerSignal && outerSignal.aborted && !timedOut) throw err;
        if (attempt + 1 < SLICE_RETRIES) {
          setTrace('Retrying chunk ' + fileIndex + '… (' + (lastErr.message || 'network') + ')');
          await new Promise(function (r) {
            setTimeout(r, 350 * (attempt + 1));
          });
        }
      } finally {
        clearTimeout(timer);
        if (outerSignal && ctrl) {
          outerSignal.removeEventListener('abort', onOuterAbort);
        }
      }
    }
    throw new Error('Network error: ' + ((lastErr && lastErr.message) || 'Chunk download failed'));
  }

  async function fetchViaWebpSlices(payloadKey, outerSignal, allowDirectFallback) {
    var catalog = await getPayloadCatalog();
    var entry = catalog[payloadKey];
    if (!entry || !entry.compressedSize) {
      throw new Error('Network error: unknown Geometry Dash asset ' + payloadKey);
    }

    var totalBytes = entry.compressedSize;
    var sliceRanges = [];
    for (var start = 0; start < totalBytes; start += SLICE_BYTES) {
      var end = Math.min(start + SLICE_BYTES - 1, totalBytes - 1);
      sliceRanges.push([start, end]);
    }

    if (entry.index === 0) {
      setTrace('Fetching Geometry Dash loader via Hub Proxy…');
    }

    // Fetch slice 0 eagerly so if Hub Proxy is blocked/failing we can cleanly fail over to Direct CDN
    var firstSlice;
    try {
      firstSlice = await fetchSingleWebpSlice(
        entry.index,
        sliceRanges[0][0],
        sliceRanges[0][1],
        outerSignal
      );
    } catch (proxyErr) {
      if (outerSignal && outerSignal.aborted) throw proxyErr;
      if (allowDirectFallback) {
        setTrace('Hub Proxy failed (' + (proxyErr.message || 'error') + ') — switching to Direct CDN…');
        try {
          var directRes = await fetchDirectOnce(payloadKey, outerSignal, 'force-cache');
          activeMode = 'direct';
          switchedModeNote = 'Auto-switched to Direct CDN';
          setTrace('Streaming directly from GitHub CDN…');
          postStatus();
          return directRes;
        } catch (directErr) {
          var combined = new Error(
            'Network error: Hub Proxy (' +
              (proxyErr.message || 'failed') +
              ') & Direct CDN (' +
              (directErr.message || 'failed') +
              ')'
          );
          lastBridgeError = combined.message;
          updateHud();
          postStatus();
          throw combined;
        }
      }
      lastBridgeError = proxyErr.message || String(proxyErr);
      updateHud();
      postStatus();
      throw proxyErr;
    }

    if (sliceRanges.length === 1) {
      return new Response(firstSlice, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(firstSlice.byteLength),
        },
      });
    }

    var nextIndex = 1;
    var firstDelivered = false;
    var prefetched = null;
    var cancelled = false;
    var streamCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var onOuterAbort = function () {
      cancelled = true;
      if (streamCtrl) streamCtrl.abort();
    };
    if (outerSignal) {
      if (outerSignal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }

    function startSlice(i) {
      var range = sliceRanges[i];
      var p = fetchSingleWebpSlice(
        entry.index,
        range[0],
        range[1],
        streamCtrl ? streamCtrl.signal : outerSignal
      );
      p.catch(function () {});
      return p;
    }

    var stream = new ReadableStream({
      start: function () {
        if (sliceRanges.length > 1) {
          prefetched = startSlice(1);
        }
      },
      pull: async function (controller) {
        if (cancelled) return;
        if (!firstDelivered) {
          firstDelivered = true;
          controller.enqueue(firstSlice);
          return;
        }
        if (nextIndex >= sliceRanges.length) {
          if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
          controller.close();
          return;
        }
        var currentPromise = prefetched || startSlice(nextIndex);
        nextIndex++;
        prefetched = nextIndex < sliceRanges.length ? startSlice(nextIndex) : null;
        try {
          var chunkBytes = await currentPromise;
          if (cancelled) return;
          controller.enqueue(chunkBytes);
          if (nextIndex >= sliceRanges.length) {
            if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
            controller.close();
          }
        } catch (err) {
          if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
          lastBridgeError = (err && err.message) || String(err);
          updateHud();
          postStatus();
          controller.error(err);
        }
      },
      cancel: function () {
        cancelled = true;
        if (streamCtrl) streamCtrl.abort();
        if (outerSignal) outerSignal.removeEventListener('abort', onOuterAbort);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(totalBytes),
      },
    });
  }

  async function fetchDirectWithFailover(payloadKey, init) {
    var outerSignal = init && init.signal;
    if (payloadKey.indexOf('loader-') !== -1) {
      setTrace('Fetching Geometry Dash loader from GitHub CDN…');
    }
    try {
      var res = await fetchDirectOnce(payloadKey, outerSignal, init && init.cache);
      setTrace('Streaming game files from GitHub CDN…');
      return res;
    } catch (directErr) {
      if (outerSignal && outerSignal.aborted) throw directErr;
      activeMode = 'proxy';
      switchedModeNote = 'Auto-switched to Hub Proxy';
      setTrace('Direct CDN blocked/slow — switching to 2 MB Hub Proxy…');
      postStatus();
      return fetchViaWebpSlices(payloadKey, outerSignal, false);
    }
  }

  window.fetch = function (input, init) {
    var rel = extractRelativePath(input);
    if (rel && rel.indexOf('gd_assets.json') === 0 && window.__GD_INLINE_MANIFEST) {
      setTrace('Asset manifest loaded (79 chunks)');
      return Promise.resolve(
        new Response(JSON.stringify(window.__GD_INLINE_MANIFEST), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    }
    if (!rel || rel.indexOf('payload/') !== 0) {
      return nativeFetch(input, init);
    }
    if (activeMode === 'proxy') {
      return fetchViaWebpSlices(rel, init && init.signal, true);
    }
    return fetchDirectWithFailover(rel, init);
  };

  window.__gdClearAssetCache = async function () {
    try {
      var c = getCachesSafely();
      if (c) {
        await withTimeout(c.delete(CACHE_NAME), 2000, false, false);
      }
      try {
        localStorage.removeItem(CACHE_GEN_KEY);
      } catch (e) {}
    } catch (e) {}
  };

  function parsePercent(text) {
    var m = /(\d+(?:\.\d+)?)%/.exec(String(text || ''));
    return m ? Math.max(0, Math.min(100, Math.round(parseFloat(m[1])))) : 0;
  }

  function getSnapshot() {
    var errEl = document.getElementById('errOverlay');
    var errText =
      errEl && errEl.classList.contains('on')
        ? String(errEl.textContent || '').trim()
        : '';
    if (!errText && lastBridgeError && !window.__gdGotFrame) {
      errText = lastBridgeError;
    }

    var wasmPctEl = document.getElementById('wasmPct');
    var dataPctEl = document.getElementById('dataPct');
    var bootPctEl = document.getElementById('bootPct');
    var fpsEl = document.getElementById('fpsval');

    var wasmText = wasmPctEl ? String(wasmPctEl.textContent || '').trim() : '0%';
    var dataText = dataPctEl ? String(dataPctEl.textContent || '').trim() : '0%';
    var bootText = bootPctEl ? String(bootPctEl.textContent || '').trim() : '0%';
    var fpsText = fpsEl ? String(fpsEl.textContent || '').trim() : '-- fps';

    var wasmPct = parsePercent(wasmText);
    var dataPct = parsePercent(dataText);
    var bootPct = parsePercent(bootText);

    var phase = 'idle';
    if (errText) {
      phase = 'error';
    } else if (window.__gdGotFrame) {
      phase = 'playing';
    } else if (
      window.__gdRuntimeReady ||
      (wasmPct >= 100 && dataPct >= 100 && window.__gdLoadStarted)
    ) {
      phase = 'booting';
    } else if (window.__gdLoadStarted) {
      phase = 'loading';
    }

    return {
      phase: phase,
      activeMode: activeMode,
      switchedModeNote: switchedModeNote,
      wasmPct: wasmPct,
      wasmText: wasmText,
      dataPct: dataPct,
      dataText: dataText,
      bootPct: bootPct,
      fpsText: fpsText,
      slicesCompleted: slicesCompleted,
      bytesTransferred: bytesTransferred,
      trace: lastTrace,
      error: errText,
      jspiSupported: jspiSupported,
      webgl2Supported: webgl2Supported,
      decompressionSupported: decompressionSupported,
    };
  }

  function ensureHud() {
    if (hudEl || !document.body) return hudEl;
    var style = document.createElement('style');
    style.textContent =
      '#gdHudOverlay{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;padding:16px;pointer-events:none;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}' +
      '#gdHudOverlay.on{display:flex;}' +
      '#gdHudCard{pointer-events:auto;width:min(440px,92vw);border-radius:16px;background:rgba(12,13,19,0.94);border:1px solid rgba(255,255,255,0.13);padding:18px 20px;box-shadow:0 24px 60px rgba(0,0,0,0.85);color:#f4f4f5;}' +
      '#gdHudCard.err{background:rgba(24,10,14,0.96);border-color:rgba(239,68,68,0.45);}' +
      '.gdHudTop{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;}' +
      '.gdHudEyebrow{font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#ff7338;margin:0 0 3px;}' +
      '#gdHudCard.err .gdHudEyebrow{color:#f87171;}' +
      '.gdHudTitle{font-size:15px;font-weight:700;color:#fff;margin:0;}' +
      '.gdHudBadge{flex:0 0 auto;border-radius:8px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);padding:4px 9px;font-size:11px;font-weight:600;color:#d4d4d8;}' +
      '.gdHudBarRow{margin-bottom:10px;}' +
      '.gdHudBarMeta{display:flex;justify-content:space-between;font-size:11px;color:#a1a1aa;margin-bottom:4px;}' +
      '.gdHudBarMeta span:last-child{font-family:monospace;color:#e4e4e7;}' +
      '.gdHudTrack{height:7px;width:100%;border-radius:99px;background:rgba(255,255,255,0.08);overflow:hidden;}' +
      '.gdHudFill{height:100%;width:0%;border-radius:99px;transition:width 0.18s ease;}' +
      '#gdHudWasmFill{background:linear-gradient(90deg,#ff5714,#ff8b3d);}' +
      '#gdHudDataFill{background:linear-gradient(90deg,#0ea5e9,#22d3ee);}' +
      '#gdHudErrText{display:none;font-size:12px;line-height:1.45;color:#fecaca;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.28);border-radius:10px;padding:10px 12px;margin-bottom:12px;word-break:break-word;user-select:text;}' +
      '#gdHudTrace{font-size:11px;font-family:monospace;color:#a1a1aa;margin:10px 0 0;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);word-break:break-word;}' +
      '.gdHudActions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;}' +
      '.gdHudBtn{border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:#fff;font-size:12px;font-weight:600;border-radius:8px;padding:6px 12px;cursor:pointer;}' +
      '.gdHudBtn.primary{background:#ff5714;border-color:#ff5714;}';
    document.head.appendChild(style);

    hudEl = document.createElement('div');
    hudEl.id = 'gdHudOverlay';
    hudEl.innerHTML =
      '<div id="gdHudCard">' +
        '<div class="gdHudTop">' +
          '<div>' +
            '<p class="gdHudEyebrow" id="gdHudEyebrow">Loading Geometry Dash</p>' +
            '<h3 class="gdHudTitle" id="gdHudTitle">Starting download…</h3>' +
          '</div>' +
          '<span class="gdHudBadge" id="gdHudBadge">Hub Proxy · 2 MB</span>' +
        '</div>' +
        '<div id="gdHudErrText"></div>' +
        '<div id="gdHudBars">' +
          '<div class="gdHudBarRow">' +
            '<div class="gdHudBarMeta"><span>WASM Runtime</span><span id="gdHudWasmVal">0%</span></div>' +
            '<div class="gdHudTrack"><div class="gdHudFill" id="gdHudWasmFill"></div></div>' +
          '</div>' +
          '<div class="gdHudBarRow">' +
            '<div class="gdHudBarMeta"><span>Game Assets</span><span id="gdHudDataVal">0%</span></div>' +
            '<div class="gdHudTrack"><div class="gdHudFill" id="gdHudDataFill"></div></div>' +
          '</div>' +
        '</div>' +
        '<div id="gdHudTrace">Ready</div>' +
        '<div class="gdHudActions" id="gdHudActions" style="display:none">' +
          '<button type="button" class="gdHudBtn primary" id="gdHudSwitchBtn">Switch Server</button>' +
          '<button type="button" class="gdHudBtn" id="gdHudRetryBtn">Retry</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(hudEl);

    var switchBtn = document.getElementById('gdHudSwitchBtn');
    if (switchBtn) {
      switchBtn.addEventListener('click', function () {
        var next = activeMode === 'proxy' ? 'direct' : 'proxy';
        var u = new URL(window.location.href);
        u.searchParams.set('source', next);
        u.searchParams.set('jobs', next === 'direct' ? '4' : '2');
        window.location.replace(u.toString());
      });
    }
    var retryBtn = document.getElementById('gdHudRetryBtn');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        window.location.reload();
      });
    }
    return hudEl;
  }

  function updateHud() {
    var snap = getSnapshot();
    var el = ensureHud();
    if (!el) return;

    var missingFeatureMsg = !snap.jspiSupported
      ? 'This browser does not support WebAssembly JSPI yet. Geometry Dash Native WASM requires Chrome or Edge 137+ (or chrome://flags/#enable-experimental-webassembly-jspi).'
      : !snap.webgl2Supported
      ? 'WebGL2 is disabled in this browser. Turn on Hardware Acceleration in Chrome settings and reload.'
      : !snap.decompressionSupported
      ? 'This browser does not support DecompressionStream. Please update Chrome or Edge.'
      : '';

    var showErr = snap.phase === 'error' || (snap.phase !== 'playing' && !!missingFeatureMsg);
    var showLoad = !showErr && (snap.phase === 'loading' || snap.phase === 'booting');

    if (!showErr && !showLoad) {
      el.classList.remove('on');
      return;
    }

    el.classList.add('on');
    var card = document.getElementById('gdHudCard');
    var eyebrow = document.getElementById('gdHudEyebrow');
    var title = document.getElementById('gdHudTitle');
    var badge = document.getElementById('gdHudBadge');
    var errBox = document.getElementById('gdHudErrText');
    var barsBox = document.getElementById('gdHudBars');
    var wasmVal = document.getElementById('gdHudWasmVal');
    var dataVal = document.getElementById('gdHudDataVal');
    var wasmFill = document.getElementById('gdHudWasmFill');
    var dataFill = document.getElementById('gdHudDataFill');
    var traceEl = document.getElementById('gdHudTrace');
    var actionsEl = document.getElementById('gdHudActions');
    var switchBtn = document.getElementById('gdHudSwitchBtn');

    if (card) card.classList.toggle('err', showErr);
    if (badge) badge.textContent = snap.activeMode === 'proxy' ? 'Hub Proxy · 2 MB' : 'Direct CDN';

    if (showErr) {
      if (eyebrow) eyebrow.textContent = missingFeatureMsg ? 'Browser Update Required' : 'Load Error';
      if (title) title.textContent = missingFeatureMsg ? 'Unsupported Browser Version' : 'Could not load Geometry Dash';
      if (errBox) {
        errBox.style.display = 'block';
        errBox.textContent = missingFeatureMsg || snap.error || 'Unknown load error';
      }
      if (barsBox) barsBox.style.display = 'none';
      if (actionsEl) actionsEl.style.display = 'flex';
      if (switchBtn) {
        switchBtn.textContent = snap.activeMode === 'proxy' ? 'Try Direct CDN' : 'Try Hub Proxy (2 MB)';
      }
    } else {
      var combined = Math.round(
        snap.phase === 'booting' ? Math.max(88, snap.bootPct) : snap.wasmPct * 0.3 + snap.dataPct * 0.7
      );
      if (eyebrow) {
        eyebrow.textContent = snap.phase === 'booting' ? 'Starting Engine' : 'Loading Geometry Dash';
      }
      if (title) {
        title.textContent =
          snap.phase === 'booting'
            ? 'Initializing game runtime (' + snap.bootPct + '%)…'
            : 'Downloading game files (' + combined + '%)';
      }
      if (errBox) errBox.style.display = 'none';
      if (barsBox) barsBox.style.display = 'block';
      if (actionsEl) actionsEl.style.display = 'none';
      if (wasmVal) wasmVal.textContent = snap.wasmText;
      if (dataVal) dataVal.textContent = snap.dataText;
      if (wasmFill) wasmFill.style.width = Math.max(snap.wasmPct, 3) + '%';
      if (dataFill) dataFill.style.width = Math.max(snap.dataPct, snap.phase === 'booting' ? 100 : 2) + '%';
    }

    if (traceEl) {
      traceEl.textContent =
        (snap.switchedModeNote ? snap.switchedModeNote + ' · ' : '') +
        (snap.trace || 'Working…');
    }
  }

  function postStatus() {
    updateHud();
    if (!window.parent || window.parent === window) return;
    try {
      var snap = getSnapshot();
      snap.type = 'gd:status';
      window.parent.postMessage(snap, '*');
    } catch (e) {}
  }

  window.addEventListener('error', function (e) {
    if (e && e.message && !window.__gdGotFrame) {
      lastBridgeError = String(e.message);
      postStatus();
    }
  });

  window.addEventListener('unhandledrejection', function (e) {
    if (!window.__gdGotFrame && e && e.reason) {
      var msg = (e.reason && e.reason.message) || String(e.reason);
      if (msg) {
        lastBridgeError = msg;
        postStatus();
      }
    }
  });

  function bindUi() {
    ensureHud();
    postStatus();
    var loadBtn = document.getElementById('loadFly');
    if (loadBtn) {
      loadBtn.addEventListener('click', function () {
        lastBridgeError = '';
        setTrace(
          activeMode === 'proxy'
            ? 'Starting 2 MB Hub Proxy download…'
            : 'Connecting to GitHub CDN…'
        );
        setTimeout(postStatus, 30);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindUi);
  } else {
    bindUi();
  }

  setInterval(postStatus, 300);
})();
