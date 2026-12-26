import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Globe, Maximize2, Minimize2, RefreshCw, Save, Server } from 'lucide-react';
import { GameLevelProgress } from '../types';
import { computeGeometryDashCombinedProgress } from '../utils/loadingProgress';
import { GameLoadingScreen } from '../components/GameLoadingScreen';

interface GeometryDashGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  isFullscreen?: boolean;
  isNativeFullscreen?: boolean;
  soundEnabled?: boolean;
  levelProgress?: GameLevelProgress | null;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
  onToggleFullscreen?: () => void;
  onToggleNativeFullscreen?: () => void;
}

type GdSource = 'checking' | 'proxy' | 'direct';
type GdQuality = 'high' | 'standard' | 'performance';

interface GdIframeWindow extends Window {
  __gdClearAssetCache?: () => Promise<void>;
}

interface GdLoadTelemetry {
  phase: 'checking' | 'loading' | 'booting' | 'playing' | 'error';
  wasmPct: number;
  dataPct: number;
  bootPct: number;
  wasmText: string;
  dataText: string;
  trace: string;
  errorText: string;
  unsupportedBrowser: boolean;
}

// Neutral same-origin school-safe path (zero gaming keywords in URL) with legacy fallback
const GD_NEUTRAL_PING_URL = './m/g1/ping.json';
const GD_LEGACY_PING_URL = './games/geometry-dash/ping.json';

const GD_FORWARD_CODES = new Set([
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'KeyZ',
  'KeyX',
  'KeyR',
  'KeyP',
  'Space',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Enter',
  'Backspace',
  'ShiftLeft',
  'ShiftRight',
]);

function detectDefaultQuality(): GdQuality {
  try {
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    // School Chromebooks commonly have 2-4 cores; 720p runs smoothly without audio stutter or OOM
    return cores <= 4 ? 'standard' : 'high';
  } catch {
    return 'standard';
  }
}

export const GeometryDashGame: React.FC<GeometryDashGameProps> = ({
  isPausedExternally = false,
  isFullscreen = false,
  isNativeFullscreen = false,
  soundEnabled = true,
  onToggleFullscreen,
  onToggleNativeFullscreen,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  // School-computer first: probe our neutral same-origin 2 MB .webp Hub Proxy first
  const [source, setSource] = useState<GdSource>('checking');
  const [routeBase, setRouteBase] = useState<string>('./m/g1');
  const [explicitSource, setExplicitSource] = useState(false);
  const [activeMode, setActiveMode] = useState<'proxy' | 'direct'>('proxy');
  const [quality, setQuality] = useState<GdQuality>(() => detectDefaultQuality());
  const [isPlaying, setIsPlaying] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [clearingCache, setClearingCache] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [gdLoad, setGdLoad] = useState<GdLoadTelemetry>({
    phase: 'checking',
    wasmPct: 0,
    dataPct: 0,
    bootPct: 0,
    wasmText: '0%',
    dataText: '0%',
    trace: 'Connecting to school-safe Geometry Dash server…',
    errorText: '',
    unsupportedBrowser: false,
  });

  const syncIframeMute = useCallback((muted: boolean) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'hub:set-muted', muted }, '*');
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, []);

  const syncIframeFullscreen = useCallback((active: boolean) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'hub:fullscreen', active }, '*');
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, []);

  useEffect(() => {
    syncIframeMute(!soundEnabled || isPausedExternally);
  }, [soundEnabled, isPausedExternally, syncIframeMute]);

  useEffect(() => {
    syncIframeFullscreen(isFullscreen);
    if (isFullscreen) {
      window.setTimeout(() => {
        try {
          iframeRef.current?.focus();
        } catch {
          // Ignore focus errors
        }
      }, 60);
    }
  }, [isFullscreen, syncIframeFullscreen]);

  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 2400);

    const probeUrl = (url: string) =>
      fetch(url, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller?.signal,
      }).then((res) => {
        if (!res.ok) throw new Error('GD proxy unavailable');
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) throw new Error('Non-JSON ping');
        return res.json() as Promise<{ ok?: boolean }>;
      });

    probeUrl(GD_NEUTRAL_PING_URL)
      .then((data) => {
        window.clearTimeout(timer);
        if (cancelled) return;
        const chosen = data?.ok ? 'proxy' : 'direct';
        setRouteBase('./m/g1');
        setSource(chosen);
        setActiveMode(chosen);
        setGdLoad((prev) => ({
          ...prev,
          phase: 'loading',
          trace: chosen === 'proxy' ? 'Starting school-safe chunk download…' : 'Connecting to GitHub CDN…',
        }));
      })
      .catch(() =>
        probeUrl(GD_LEGACY_PING_URL)
          .then((data) => {
            window.clearTimeout(timer);
            if (cancelled) return;
            const chosen = data?.ok ? 'proxy' : 'direct';
            setRouteBase('./games/geometry-dash');
            setSource(chosen);
            setActiveMode(chosen);
            setGdLoad((prev) => ({
              ...prev,
              phase: 'loading',
              trace: chosen === 'proxy' ? 'Starting Hub Proxy download…' : 'Connecting to GitHub CDN…',
            }));
          })
          .catch(() => {
            window.clearTimeout(timer);
            if (!cancelled) {
              setRouteBase('./games/geometry-dash');
              setSource('direct');
              setActiveMode('direct');
              setGdLoad((prev) => ({
                ...prev,
                phase: 'loading',
                trace: 'Connecting to GitHub CDN…',
              }));
            }
          })
      );

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  const focusGameCanvas = useCallback(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      iframe.focus();
      iframe.contentWindow?.postMessage({ type: 'gd:focus' }, '*');
    } catch {
      // Ignore cross-frame focus errors
    }
  }, []);

  const requestSaveNow = useCallback((showFeedback = false) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ type: 'gd:save-now' }, '*');
      if (showFeedback) {
        setSavedNotice(true);
        window.setTimeout(() => setSavedNotice(false), 2000);
      }
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, []);

  // Flush Geometry Dash IDBFS saves when leaving or backgrounding the tab
  useEffect(() => {
    const flushOnHide = () => requestSaveNow(false);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushOnHide();
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flushOnHide();
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [requestSaveNow]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.type !== 'gd:status') return;
      if (data.activeMode === 'direct' || data.activeMode === 'proxy') {
        setActiveMode(data.activeMode);
      }
      const unsupportedBrowser =
        data.jspiSupported === false ||
        data.webgl2Supported === false ||
        data.decompressionSupported === false;
      setGdLoad({
        phase:
          data.phase === 'playing' ||
          data.phase === 'booting' ||
          data.phase === 'error' ||
          data.phase === 'loading'
            ? data.phase
            : 'loading',
        wasmPct: typeof data.wasmPct === 'number' ? data.wasmPct : 0,
        dataPct: typeof data.dataPct === 'number' ? data.dataPct : 0,
        bootPct: typeof data.bootPct === 'number' ? data.bootPct : 0,
        wasmText: typeof data.wasmText === 'string' ? data.wasmText : '0%',
        dataText: typeof data.dataText === 'string' ? data.dataText : '0%',
        trace: typeof data.trace === 'string' && data.trace ? data.trace : 'Streaming Geometry Dash files…',
        errorText: typeof data.error === 'string' ? data.error : '',
        unsupportedBrowser,
      });
      setIsPlaying((prev) => {
        const nextPlaying = data.phase === 'playing';
        if (nextPlaying && !prev) {
          focusGameCanvas();
        }
        return nextPlaying;
      });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [focusGameCanvas]);

  useEffect(() => {
    if (isPausedExternally) {
      requestSaveNow(false);
      try {
        iframeRef.current?.contentWindow?.postMessage({ type: 'gd:release-all' }, '*');
      } catch {
        // Ignore cross-frame errors
      }
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      return;
    }
    if (isPlaying) {
      focusGameCanvas();
    }
  }, [isPausedExternally, isPlaying, focusGameCanvas, requestSaveNow]);

  // Forward A/D/W/S/Space/Arrow keys from the parent Hub window straight into Geometry Dash
  useEffect(() => {
    if (isPausedExternally) return;

    const forwardKey = (e: KeyboardEvent, down: boolean) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!GD_FORWARD_CODES.has(e.code)) return;
      const target = e.target;
      if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }

      const iframe = iframeRef.current;
      if (!iframe || !iframe.contentWindow) return;

      if (down && target instanceof HTMLButtonElement) {
        target.blur();
      }
      if (down && document.activeElement !== iframe) {
        iframe.focus();
      }

      e.preventDefault();
      iframe.contentWindow.postMessage(
        {
          type: 'gd:key',
          down,
          code: e.code,
          key: e.key,
          keyCode: e.keyCode,
          repeat: e.repeat,
        },
        '*'
      );
    };

    const onKeyDown = (e: KeyboardEvent) => forwardKey(e, true);
    const onKeyUp = (e: KeyboardEvent) => forwardKey(e, false);
    const onBlur = () => {
      try {
        iframeRef.current?.contentWindow?.postMessage({ type: 'gd:release-all' }, '*');
      } catch {
        // Ignore cross-frame messaging errors
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [isPausedExternally]);

  const effectiveSource = source === 'direct' ? 'direct' : 'proxy';
  const jobs = effectiveSource === 'direct' ? 6 : 3;
  const explicitParam = explicitSource ? '&explicit=1' : '';
  const effectsParam = quality === 'performance' ? 'reduced' : 'full';
  const mutedParam = initialMutedRef.current ? '&muted=1' : '';
  const iframeSrc = `${routeBase}/index.html?source=${effectiveSource}${explicitParam}&jobs=${jobs}&quality=${quality}&effects=${effectsParam}${mutedParam}&v=we1-18`;

  const resetLoadState = (nextTrace: string) => {
    setIsPlaying(false);
    setGdLoad({
      phase: 'loading',
      wasmPct: 0,
      dataPct: 0,
      bootPct: 0,
      wasmText: '0%',
      dataText: '0%',
      trace: nextTrace,
      errorText: '',
      unsupportedBrowser: false,
    });
  };

  const switchSource = (next: 'proxy' | 'direct') => {
    requestSaveNow(false);
    setSource(next);
    setExplicitSource(true);
    setActiveMode(next);
    resetLoadState(next === 'proxy' ? 'Switching to School-Safe Hub Proxy…' : 'Switching to Direct CDN…');
    setReloadNonce((n) => n + 1);
  };

  const cycleQuality = () => {
    requestSaveNow(false);
    const order: GdQuality[] = ['high', 'standard', 'performance'];
    const next = order[(order.indexOf(quality) + 1) % order.length];
    setQuality(next);
    resetLoadState(`Applying ${next === 'high' ? '1080p' : next === 'standard' ? '720p' : '540p'} resolution…`);
    setReloadNonce((n) => n + 1);
  };

  const qualityLabel = quality === 'high' ? '1080p' : quality === 'standard' ? '720p' : '540p';

  const handleClearAssetCache = async () => {
    requestSaveNow(false);
    setClearingCache(true);
    try {
      const win = iframeRef.current?.contentWindow as GdIframeWindow | null | undefined;
      if (win?.__gdClearAssetCache) {
        await win.__gdClearAssetCache();
      } else if ('caches' in window) {
        await window.caches.delete('gdwasm-assets');
      }
    } catch {
      // Ignore cache deletion errors
    } finally {
      setClearingCache(false);
      setActiveMode(effectiveSource);
      resetLoadState('Re-streaming fresh Geometry Dash assets…');
      setReloadNonce((n) => n + 1);
    }
  };

  const handleFullscreenClick = onToggleNativeFullscreen ?? onToggleFullscreen;
  const showingNativeExit = onToggleNativeFullscreen ? isNativeFullscreen : isFullscreen;

  const combinedGdProgress = computeGeometryDashCombinedProgress({
    checking: source === 'checking',
    phase: gdLoad.phase,
    wasmPct: gdLoad.wasmPct,
    dataPct: gdLoad.dataPct,
    bootPct: gdLoad.bootPct,
  });

  const showGdLoader =
    source === 'checking' || (!isPlaying && gdLoad.phase !== 'error' && !gdLoad.unsupportedBrowser);

  return (
    <div className="w-full h-full bg-[#000000] relative overflow-hidden select-none">
      {source !== 'checking' && (
        <iframe
          key={`${effectiveSource}-${quality}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Geometry Dash Native WASM"
          loading="eager"
          onLoad={() => {
            focusGameCanvas();
            syncIframeMute(!soundEnabledRef.current);
            syncIframeFullscreen(isFullscreenRef.current);
          }}
          allow="autoplay; fullscreen; gamepad"
          className="w-full h-full border-0 block bg-black"
        />
      )}

      <GameLoadingScreen
        visible={showGdLoader}
        sessionKey={`gd-${effectiveSource}-${quality}-${reloadNonce}`}
        title="Geometry Dash"
        progress={combinedGdProgress}
        statusText={
          gdLoad.phase === 'booting'
            ? 'Initializing game engine…'
            : gdLoad.trace
        }
        onRetry={() => {
          resetLoadState('Retrying Geometry Dash…');
          setReloadNonce((n) => n + 1);
        }}
        onSwitchSource={() => switchSource(activeMode === 'proxy' ? 'direct' : 'proxy')}
        switchSourceLabel={activeMode === 'proxy' ? 'Try Direct CDN' : 'Try Hub Proxy'}
      />

      {/* Clean Hub-Native Recovery Card if Browser Lacks WebAssembly JSPI/WebGL2 or Stream Errors */}
      {!showGdLoader && !isPlaying && (gdLoad.phase === 'error' || gdLoad.unsupportedBrowser) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#06060b]/95 backdrop-blur-md p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0e0d15] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-400">
                  {gdLoad.unsupportedBrowser ? 'Browser Feature Required' : 'Geometry Dash Stream Error'}
                </div>
                <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                  {gdLoad.unsupportedBrowser ? 'Update Chrome or Edge to Play' : 'Could not start Geometry Dash'}
                </h3>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              {gdLoad.errorText ||
                (gdLoad.unsupportedBrowser
                  ? 'Geometry Dash Native WASM requires WebGL2 and WebAssembly JSPI (Chrome or Edge 137+).'
                  : 'The game download was interrupted. Completed chunks stay cached — try retrying or switching servers.')}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetLoadState('Retrying Geometry Dash…');
                  setReloadNonce((n) => n + 1);
                }}
                className="px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer"
              >
                Retry Now
              </button>
              <button
                type="button"
                onClick={() => switchSource(activeMode === 'proxy' ? 'direct' : 'proxy')}
                className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Switch to {activeMode === 'proxy' ? 'Direct CDN' : 'Hub Proxy'}
              </button>
              <button
                type="button"
                onClick={() => void handleClearAssetCache()}
                disabled={clearingCache}
                className="px-3.5 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
              >
                {clearingCache ? 'Clearing…' : 'Clear Cache'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact top-right controls (hidden during loading and in fullscreen so nothing floats over the game) */}
      {!isFullscreen && !showGdLoader && (
      <div
        role="group"
        aria-label="Geometry Dash controls"
        className={`absolute top-2 right-3 z-30 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg transition-opacity duration-300 ${
          isPlaying ? 'opacity-0 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            switchSource('proxy');
          }}
          aria-pressed={activeMode === 'proxy'}
          title="Same-origin 2 MB chunked proxy (best for school networks)"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            activeMode === 'proxy'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Server className="w-3 h-3" />
          Hub Proxy
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            switchSource('direct');
          }}
          aria-pressed={activeMode === 'direct'}
          title="Direct GitHub CDN (auto-switches to Hub Proxy if blocked)"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            activeMode === 'direct'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Globe className="w-3 h-3" />
          Direct
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            cycleQuality();
          }}
          title="Switch render resolution (720p or 540p runs smoother on school Chromebooks)"
          className="px-2 py-1 rounded-lg text-[11px] font-bold text-zinc-200 hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
        >
          {qualityLabel}
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            requestSaveNow(true);
            window.setTimeout(focusGameCanvas, 40);
          }}
          title="Save Geometry Dash levels and stars right now"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/10 transition-colors cursor-pointer"
        >
          <Save className="w-3 h-3" />
          {savedNotice ? 'Saved!' : 'Save'}
        </button>
        {handleFullscreenClick && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleFullscreenClick();
              window.setTimeout(focusGameCanvas, 60);
            }}
            title={showingNativeExit ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {showingNativeExit ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {showingNativeExit ? 'Exit FS' : 'Fullscreen'}
          </button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            void handleClearAssetCache();
          }}
          disabled={clearingCache}
          title="Clear cached download chunks and reload (keeps saved game progress)"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${clearingCache ? 'animate-spin' : ''}`} />
          Cache
        </button>
        <a
          href={iframeSrc}
          target="_blank"
          rel="noopener noreferrer"
          title="Open Geometry Dash in a full browser tab"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          Tab
        </a>
      </div>
      )}
    </div>
  );
};
