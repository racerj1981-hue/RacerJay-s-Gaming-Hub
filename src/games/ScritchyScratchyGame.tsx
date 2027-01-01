import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Globe, RefreshCw, Server, Trash2 } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import {
  buildScritchyIframeUrl,
  SCRITCHY_PROXY_PING_URL,
  ScritchySourceMode,
} from '../utils/scritchySlices';
import { clampMonotonicProgress } from '../utils/loadingProgress';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { AutoHideCornerDock } from '../components/AutoHideCornerDock';

interface ScritchyScratchyGameProps {
  bestScore?: number;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  cornerDockAutoHide?: CornerDockAutoHideMode;
  levelProgress?: GameLevelProgress;
  onScoreChange?: (score: number) => void;
  onRunEnd?: (finalScore: number) => void;
  onLevelProgress?: (progress: Partial<GameLevelProgress>) => void;
}

type ResolvedSource = 'checking' | ScritchySourceMode;

export const ScritchyScratchyGame: React.FC<ScritchyScratchyGameProps> = ({
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
  cornerDockAutoHide = 'normal',
}) => {
  const dockTimings = getCornerDockTimings(cornerDockAutoHide);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isPausedRef = useRef(isPausedExternally);
  isPausedRef.current = isPausedExternally;

  // iframeSource only changes on initial server probe or explicit user switch (never on auto-fallback messages)
  const [iframeSource, setIframeSource] = useState<ResolvedSource>('checking');
  const [activeMode, setActiveMode] = useState<ScritchySourceMode>('proxy');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [noCacheNext, setNoCacheNext] = useState(false);

  const [unityReady, setUnityReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  const [loadStatus, setLoadStatus] = useState('Connecting to game server…');
  const [loadDetail, setLoadDetail] = useState(
    'First load caches locally in your browser for instant relaunches.'
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  // Probe same-origin Hub Proxy first (school-network safe 2 MB .webp chunks);
  // automatically fall back to static/GitHub Pages direct loader when backend isn't running.
  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => {
      controller?.abort();
    }, 2200);

    fetch(SCRITCHY_PROXY_PING_URL, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller?.signal,
    })
      .then((res) => {
        window.clearTimeout(timer);
        if (!res.ok) throw new Error('Proxy unavailable');
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) throw new Error('Non-JSON ping');
        return res.json();
      })
      .then((data: { ok?: boolean }) => {
        if (cancelled) return;
        const resolved: ScritchySourceMode = data?.ok ? 'proxy' : 'direct';
        setIframeSource(resolved);
        setActiveMode(resolved);
        setLoadStatus('Preparing game packages…');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setIframeSource('direct');
          setActiveMode('direct');
          setLoadStatus('Preparing game packages…');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Listen for unified progress, ready, mode, and error events from the Scritchy Scratchy iframe
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const data = ev.data as {
        type?: string;
        mode?: ScritchySourceMode;
        pct?: number;
        status?: string;
        detail?: string;
        message?: string;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'scritchy:progress') {
        if (typeof data.pct === 'number' && Number.isFinite(data.pct)) {
          setLoadProgress((prev) => clampMonotonicProgress(prev, data.pct!));
        }
        if (typeof data.status === 'string' && data.status) {
          setLoadStatus(data.status);
        }
        if (typeof data.detail === 'string') {
          setLoadDetail(data.detail);
        }
      } else if (data.type === 'scritchy:ready') {
        setLoadProgress(100);
        setLoadStatus('Ready');
        setLoadError(null);
        setUnityReady(true);
      } else if (data.type === 'scritchy:error') {
        setLoadError(data.message || 'Could not start Scritchy Scratchy.');
      } else if (
        data.type === 'scritchy:mode' &&
        (data.mode === 'proxy' || data.mode === 'direct')
      ) {
        // Update dock indicator only — do NOT change iframeSource or remount the iframe mid-load
        setActiveMode(data.mode);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Release pointer lock when Stealth disguise activates
  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  // Synchronize audio mute state with the Unity WebGL iframe
  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'hub:set-muted', muted: !soundEnabled || isPausedExternally },
        '*'
      );
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, [soundEnabled, isPausedExternally]);

  const effectiveSource: ScritchySourceMode = iframeSource === 'direct' ? 'direct' : 'proxy';
  const baseIframeUrl = buildScritchyIframeUrl({
    source: effectiveSource,
    muted: initialMutedRef.current,
    noCache: noCacheNext,
    reloadNonce,
  });
  const iframeSrc = `${baseIframeUrl}&embedded=1`;

  const resetLoaderState = (status: string) => {
    setUnityReady(false);
    setLoadError(null);
    setLoadProgress(null);
    setLoadStatus(status);
    setLoadDetail('First load caches locally in your browser for instant relaunches.');
  };

  const switchSource = (next: ScritchySourceMode) => {
    setIframeSource(next);
    setActiveMode(next);
    setNoCacheNext(false);
    resetLoaderState(
      next === 'proxy' ? 'Switching to Hub Proxy…' : 'Switching to Direct loader…'
    );
    setReloadNonce((n) => n + 1);
  };

  const handleReload = () => {
    setNoCacheNext(false);
    resetLoaderState('Reloading Scritchy Scratchy…');
    setReloadNonce((n) => n + 1);
  };

  const handleClearCacheReload = () => {
    setNoCacheNext(true);
    resetLoaderState('Clearing cache & re-downloading…');
    setReloadNonce((n) => n + 1);
  };

  const showLoadingScreen = !unityReady && !loadError;

  return (
    <div
      data-testid="scritchy-webgl-stage"
      data-source={activeMode}
      data-state={loadError ? 'error' : unityReady ? 'playing' : 'loading'}
      className="w-full h-full bg-[#0b0b0f] relative overflow-hidden select-none"
    >
      {iframeSource !== 'checking' && (
        <iframe
          key={`scritchy-${iframeSource}-${reloadNonce}-${noCacheNext ? 'nc' : 'c'}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Scritchy Scratchy — Full Game"
          allow="autoplay; fullscreen; gamepad"
          onLoad={() => {
            try {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'hub:set-muted', muted: !soundEnabledRef.current || isPausedRef.current },
                '*'
              );
            } catch {
              // Ignore cross-frame messaging errors
            }
          }}
          className="w-full h-full border-0 block bg-[#0b0b0f]"
        />
      )}

      {/* Single unified loading screen (iframe internal overlay stays hidden when embedded) */}
      <GameLoadingScreen
        visible={showLoadingScreen}
        sessionKey={`scritchy-${iframeSource}-${reloadNonce}-${noCacheNext ? 'nc' : 'c'}`}
        title="Scritchy Scratchy"
        progress={iframeSource === 'checking' ? null : loadProgress}
        statusText={loadStatus}
        detailText={loadDetail}
        onRetry={handleReload}
        onSwitchSource={() => switchSource(activeMode === 'proxy' ? 'direct' : 'proxy')}
        switchSourceLabel={activeMode === 'proxy' ? 'Try Direct Mode' : 'Try Hub Proxy'}
      />

      {/* Clean Hub-native recovery overlay if loading fails */}
      {loadError && !unityReady && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09090e]/95 backdrop-blur-md p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#111118] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-400">
                  Load Interrupted
                </div>
                <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                  Could not start Scritchy Scratchy
                </h3>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">{loadError}</p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleReload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--hub-accent)] hover:brightness-110 text-white text-xs font-bold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => switchSource(activeMode === 'proxy' ? 'direct' : 'proxy')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 text-xs font-semibold transition cursor-pointer"
              >
                {activeMode === 'proxy' ? (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    Try Direct Mode
                  </>
                ) : (
                  <>
                    <Server className="w-3.5 h-3.5" />
                    Try Hub Proxy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleClearCacheReload}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-semibold transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Cache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto-hiding bottom-left utility dock (reappears on hover, hidden during loading and fullscreen) */}
      {!isFullscreen && !showLoadingScreen && (
        <AutoHideCornerDock
          ariaLabel="Scritchy Scratchy controls"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={() => switchSource('proxy')}
            aria-pressed={activeMode === 'proxy'}
            title="Same-origin 2 MB chunked Hub Proxy (school-network safe)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              activeMode === 'proxy'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <Server className="w-3 h-3" />
            Hub Proxy
          </button>
          <button
            type="button"
            onClick={() => switchSource('direct')}
            aria-pressed={activeMode === 'direct'}
            title="Direct static build loader (works offline/GitHub Pages)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              activeMode === 'direct'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <Globe className="w-3 h-3" />
            Direct
          </button>
          <button
            type="button"
            onClick={handleReload}
            title="Reload Scritchy Scratchy"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
          <button
            type="button"
            onClick={handleClearCacheReload}
            title="Clear cached game files and re-download"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Reset Cache
          </button>
          <a
            href={baseIframeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open Scritchy Scratchy in a full browser tab"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            New Tab
          </a>
        </AutoHideCornerDock>
      )}
    </div>
  );
};
