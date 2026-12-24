import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, Server, Trash2 } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import {
  buildScritchyIframeUrl,
  SCRITCHY_PROXY_PING_URL,
  ScritchySourceMode,
} from '../utils/scritchySlices';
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

  const [source, setSource] = useState<ResolvedSource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [noCacheNext, setNoCacheNext] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [unityReady, setUnityReady] = useState(false);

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
        setSource(data?.ok ? 'proxy' : 'direct');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('direct');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Listen for iframe lifecycle events (ready / mode switch)
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; mode?: ScritchySourceMode } | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'scritchy:ready') {
        setUnityReady(true);
      } else if (data.type === 'scritchy:mode' && (data.mode === 'proxy' || data.mode === 'direct')) {
        setSource(data.mode);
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

  const activeMode: ScritchySourceMode = source === 'direct' ? 'direct' : 'proxy';
  const iframeSrc = buildScritchyIframeUrl({
    source: activeMode,
    muted: initialMutedRef.current,
    noCache: noCacheNext,
    reloadNonce,
  });

  const switchSource = (next: ScritchySourceMode) => {
    setSource(next);
    setNoCacheNext(false);
    setIframeLoaded(false);
    setUnityReady(false);
    setReloadNonce((n) => n + 1);
  };

  const handleReload = () => {
    setNoCacheNext(false);
    setIframeLoaded(false);
    setUnityReady(false);
    setReloadNonce((n) => n + 1);
  };

  const handleClearCacheReload = () => {
    setNoCacheNext(true);
    setIframeLoaded(false);
    setUnityReady(false);
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      data-testid="scritchy-webgl-stage"
      data-source={source}
      data-state={unityReady ? 'playing' : iframeLoaded ? 'booting' : 'loading'}
      className="w-full h-full bg-[#0b0d09] relative overflow-hidden select-none"
    >
      {source !== 'checking' && (
        <iframe
          key={`scritchy-${source}-${reloadNonce}-${noCacheNext ? 'nc' : 'c'}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Scritchy Scratchy — Full Game"
          allow="autoplay; fullscreen; gamepad; pointer-lock"
          allowFullScreen
          onLoad={() => {
            setIframeLoaded(true);
            try {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'hub:set-muted', muted: !soundEnabledRef.current || isPausedRef.current },
                '*'
              );
            } catch {
              // Ignore cross-frame messaging errors
            }
          }}
          className="w-full h-full border-0 block bg-[#0b0d09]"
        />
      )}

      <GameLoadingScreen
        visible={source === 'checking' || !iframeLoaded}
        title="Scritchy Scratchy"
        progress={null}
        statusText={
          source === 'checking' ? 'Connecting to game server…' : 'Starting Scritchy Scratchy…'
        }
      />

      {/* Auto-hiding bottom-left utility dock (reappears on hover, hidden in fullscreen) */}
      {!isFullscreen && (
        <AutoHideCornerDock
          ariaLabel="Scritchy Scratchy controls"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={() => switchSource('proxy')}
            aria-pressed={source === 'proxy'}
            title="Same-origin 2 MB chunked Hub Proxy (school-network safe)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              source === 'proxy'
                ? 'bg-[#ff5714] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/10'
            }`}
          >
            <Server className="w-3 h-3" />
            Hub Proxy
          </button>
          <button
            type="button"
            onClick={() => switchSource('direct')}
            aria-pressed={source === 'direct'}
            title="Direct static build loader (works offline/GitHub Pages)"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              source === 'direct'
                ? 'bg-[#ff5714] text-white'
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
            href={iframeSrc}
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
