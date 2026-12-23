import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Maximize2, Minimize2, RefreshCw, Save, Server, Zap } from 'lucide-react';
import { GameLevelProgress } from '../types';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { GeometryDashLiteCanvas } from './GeometryDashLiteCanvas';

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
type GdEngineMode = 'native' | 'instant';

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
  unsupportedBrowser: boolean;
}

// Neutral same-origin school-safe path (zero gaming keywords in URL) with legacy fallback
const GD_NEUTRAL_PING_URL = './m/g1/ping.json';
const GD_LEGACY_PING_URL = './games/geometry-dash/ping.json';

function detectNativeGdSupport(): { supported: boolean; reason: string } {
  try {
    const wa = typeof WebAssembly !== 'undefined' ? (WebAssembly as unknown as Record<string, unknown>) : null;
    const hasJspi = Boolean(wa && typeof wa.Suspending === 'function' && typeof wa.promising === 'function');
    if (!hasJspi) {
      return { supported: false, reason: 'ChromeOS LTS / No JSPI detected' };
    }
    if (typeof DecompressionStream !== 'function') {
      return { supported: false, reason: 'No DecompressionStream API' };
    }
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) {
      return { supported: false, reason: 'WebGL2 disabled on device' };
    }
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return { supported: true, reason: '' };
  } catch {
    return { supported: false, reason: 'Restricted browser runtime' };
  }
}

const GD_CONTROLS = [
  { key: 'Space / Click', label: 'Jump & Fly' },
  { key: 'A / D', label: 'Platformer Move' },
  { key: 'R', label: 'Restart Level' },
  { key: 'Esc', label: 'Pause' },
];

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
  bestScore,
  onScoreChange,
  onRunEnd,
  isPausedExternally = false,
  isFullscreen = false,
  isNativeFullscreen = false,
  soundEnabled = true,
  levelProgress,
  onLevelProgress,
  onToggleFullscreen,
  onToggleNativeFullscreen,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  // Auto-detect school Chromebooks lacking JSPI (Chrome < 137) or WebGL2 and boot School Instant Mode immediately
  const [nativeSupport] = useState(() => detectNativeGdSupport());
  const [engineMode, setEngineMode] = useState<GdEngineMode>(() =>
    nativeSupport.supported ? 'native' : 'instant'
  );
  const [autoFallbackReason, setAutoFallbackReason] = useState<string>(
    nativeSupport.supported ? '' : nativeSupport.reason
  );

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
    syncIframeMute(!soundEnabled);
  }, [soundEnabled, syncIframeMute]);

  useEffect(() => {
    syncIframeFullscreen(isFullscreen);
    if (isFullscreen && engineMode === 'native') {
      window.setTimeout(() => {
        try {
          iframeRef.current?.focus();
        } catch {
          // Ignore focus errors
        }
      }, 60);
    }
  }, [isFullscreen, engineMode, syncIframeFullscreen]);

  useEffect(() => {
    if (engineMode !== 'native') return;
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
  }, [engineMode]);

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
    if (engineMode !== 'native') return;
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
  }, [engineMode, requestSaveNow]);

  useEffect(() => {
    if (engineMode !== 'native') return;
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
      if (unsupportedBrowser) {
        setAutoFallbackReason('Browser lacks WASM JSPI / WebGL2');
        setEngineMode('instant');
        return;
      }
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
  }, [engineMode, focusGameCanvas]);

  useEffect(() => {
    if (engineMode !== 'native') return;
    if (isPausedExternally) {
      requestSaveNow(false);
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      return;
    }
    if (isPlaying) {
      focusGameCanvas();
    }
  }, [engineMode, isPausedExternally, isPlaying, focusGameCanvas, requestSaveNow]);

  // Forward A/D/W/S/Space/Arrow keys from the parent Hub window straight into Geometry Dash
  useEffect(() => {
    if (engineMode !== 'native' || isPausedExternally) return;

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
  }, [engineMode, isPausedExternally]);

  const effectiveSource = source === 'direct' ? 'direct' : 'proxy';
  const jobs = effectiveSource === 'direct' ? 6 : 3;
  const explicitParam = explicitSource ? '&explicit=1' : '';
  const effectsParam = quality === 'performance' ? 'reduced' : 'full';
  const mutedParam = initialMutedRef.current ? '&muted=1' : '';
  const iframeSrc = `${routeBase}/index.html?source=${effectiveSource}${explicitParam}&jobs=${jobs}&quality=${quality}&effects=${effectsParam}${mutedParam}&v=we1-17`;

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

  const combinedGdProgress =
    source === 'checking'
      ? null
      : gdLoad.phase === 'booting'
      ? Math.max(88, Math.min(99, gdLoad.bootPct))
      : Math.round(gdLoad.wasmPct * 0.3 + gdLoad.dataPct * 0.7);

  const showGdLoader =
    engineMode === 'native' &&
    (source === 'checking' || (!isPlaying && gdLoad.phase !== 'error' && !gdLoad.unsupportedBrowser));

  if (engineMode === 'instant') {
    const rightControls = (
      <div className="flex items-center gap-1 rounded-xl bg-[#090c14]/88 backdrop-blur-md border border-white/10 p-1 shadow-lg">
        {nativeSupport.supported && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setEngineMode('native');
              setSource('checking');
              resetLoadState('Switching to Geometry Dash 2.209 WASM…');
            }}
            title="Switch back to Native Geometry Dash 2.209 WASM"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-zinc-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Server className="w-3 h-3 text-amber-400" />
            Native 2.209
          </button>
        )}
        {handleFullscreenClick && (
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              handleFullscreenClick();
            }}
            title={showingNativeExit ? 'Exit Fullscreen (Esc)' : 'Enter Fullscreen'}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {showingNativeExit ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {showingNativeExit ? 'Exit FS' : 'FS'}
          </button>
        )}
      </div>
    );

    return (
      <div className="w-full h-full bg-[#060914] relative overflow-hidden select-none">
        <GeometryDashLiteCanvas
          bestScore={bestScore}
          onScoreChange={onScoreChange}
          onRunEnd={onRunEnd}
          isPausedExternally={isPausedExternally}
          isFullscreen={isFullscreen}
          soundEnabled={soundEnabled}
          levelProgress={levelProgress}
          onLevelProgress={onLevelProgress}
          autoActivatedReason={autoFallbackReason}
          extraRightControls={rightControls}
        />
      </div>
    );
  }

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
        title="Geometry Dash"
        subtitle="Native WASM Web Port · GD 2.209 · Persistent IDBFS Saves"
        accentColor="#f5b800"
        coverImage="./assets/aistudio/images__2__6e102e4e.jpg"
        badgeLabel={activeMode === 'proxy' ? `Hub Proxy · 2 MB Slices · ${qualityLabel}` : `Direct CDN · ${qualityLabel}`}
        progress={combinedGdProgress}
        statusText={
          gdLoad.phase === 'booting'
            ? `Initializing Cocos2d & WebGL2 Runtime (${gdLoad.bootPct}%)…`
            : gdLoad.trace
        }
        subMetrics={
          source === 'checking'
            ? undefined
            : [
                { label: 'WASM Runtime', value: gdLoad.wasmText, pct: gdLoad.wasmPct },
                {
                  label: 'Game Assets',
                  value: gdLoad.dataText,
                  pct: gdLoad.phase === 'booting' ? 100 : gdLoad.dataPct,
                },
              ]
        }
        tip="Slow school Wi-Fi or blocked download? Click School Instant in the top-right bar to play 4 full levels immediately with zero download."
        controls={GD_CONTROLS}
      />

      {/* Instant fallback prompt if Native WASM fails on a restricted school network */}
      {gdLoad.phase === 'error' && !isPlaying && (
        <div className="absolute inset-0 z-25 flex items-center justify-center bg-black/80 backdrop-blur-md p-6">
          <div className="hub-game-modal max-w-md w-full rounded-2xl p-6 text-center">
            <h3 className="font-display text-xl font-black text-white">
              Native Download Blocked by Network
            </h3>
            <p className="mt-2 text-sm text-zinc-400">
              Your school filter interrupted the Geometry Dash 2.209 stream. Launch School Instant Mode instead — it runs 100% locally with zero download!
            </p>
            <div className="mt-5 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setAutoFallbackReason('Network fallback');
                  setEngineMode('instant');
                }}
                className="hub-crimson-cta flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer"
              >
                <Zap className="w-4 h-4" />
                Play School Instant Mode
              </button>
              <button
                type="button"
                onClick={() => switchSource(activeMode === 'proxy' ? 'direct' : 'proxy')}
                className="hub-glass-btn px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
              >
                Retry Stream
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact top-right controls (completely hidden in fullscreen so nothing floats over the game) */}
      {!isFullscreen && (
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
            requestSaveNow(false);
            setAutoFallbackReason('');
            setEngineMode('instant');
          }}
          title="Play zero-download HTML5 Canvas Geometry Dash (works on every school Chromebook)"
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-400/15 text-amber-300 hover:bg-amber-400/25 border border-amber-400/30 transition-colors cursor-pointer"
        >
          <Zap className="w-3 h-3" />
          School Instant
        </button>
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
