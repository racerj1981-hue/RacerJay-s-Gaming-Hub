import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Globe, RefreshCw } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import {
  buildDirtillionIframeUrl,
  DIRTILLION_OFFICIAL_ORIGIN,
  DIRTILLION_STATUS_URL,
} from '../utils/dirtillionBridge';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { AutoHideCornerDock } from '../components/AutoHideCornerDock';

interface DirtillionGameProps {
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

type DirtillionHostMode = 'checking' | 'proxy' | 'static';

export const DirtillionGame: React.FC<DirtillionGameProps> = ({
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

  const [hostMode, setHostMode] = useState<DirtillionHostMode>('checking');
  const [gameReady, setGameReady] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadStatus, setLoadStatus] = useState('Connecting to Official Dirtillion…');
  const [loadError, setLoadError] = useState<string | null>(null);

  // Probe the Hub proxy before mounting the iframe so static hosts (e.g. GitHub Pages)
  // never render a 404 iframe and instead show a clean official Dirtillion launcher.
  useEffect(() => {
    let cancelled = false;
    setHostMode('checking');
    setGameReady(false);
    setLoadStatus('Connecting to Official Dirtillion…');

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 3500);

    fetch(DIRTILLION_STATUS_URL, {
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
        return res.json() as Promise<{ ok?: boolean; online?: boolean }>;
      })
      .then((data) => {
        if (cancelled) return;
        if (!data?.ok) {
          setHostMode('static');
          return;
        }
        setHostMode('proxy');
        if (data.online) {
          setLoadStatus('Entering live shared world…');
        }
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setHostMode('static');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [reloadNonce]);

  // Listen for ready signal from the injected Dirtillion bridge (with guaranteed safety reveal)
  useEffect(() => {
    if (hostMode !== 'proxy') return;
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const data = ev.data as { type?: string } | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'dirtillion:ready') {
        setLoadError(null);
        setGameReady(true);
      }
    };
    window.addEventListener('message', onMessage);
    const safetyTimer = window.setTimeout(() => {
      setGameReady(true);
    }, 6500);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(safetyTimer);
    };
  }, [hostMode, reloadNonce]);

  // Release pointer lock when Stealth disguise activates
  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  // Sync Hub mute & Stealth pause state to Dirtillion iframe audio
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

  const iframeSrc = buildDirtillionIframeUrl({
    muted: initialMutedRef.current,
    reloadNonce,
  });

  const handleReload = () => {
    setGameReady(false);
    setLoadError(null);
    setLoadStatus('Reconnecting to Official Dirtillion…');
    setReloadNonce((n) => n + 1);
  };

  const showLoadingScreen = hostMode !== 'static' && !gameReady && !loadError;

  return (
    <div
      data-testid="dirtillion-stage"
      data-mode={hostMode === 'static' ? 'static' : 'official'}
      data-state={
        hostMode === 'static'
          ? 'static-fallback'
          : loadError
          ? 'error'
          : gameReady
          ? 'playing'
          : 'loading'
      }
      className="w-full h-full bg-[#0b0b0f] relative overflow-hidden select-none"
    >
      {hostMode === 'proxy' && (
        <iframe
          key={`dirtillion-official-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Dirtillion — One World, One Trillion Dirt"
          allow="autoplay; fullscreen; microphone"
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

      <GameLoadingScreen
        visible={showLoadingScreen}
        sessionKey={`dirtillion-official-${reloadNonce}`}
        title="Dirtillion"
        progress={null}
        statusText={loadStatus}
        detailText="Live official shared world — real multiplayer, accounts, guilds, trading, pets & 228+ items via school-safe proxy."
        onRetry={handleReload}
      />

      {hostMode === 'static' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09090e] p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#111118] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-400">
                  Live Multiplayer World
                </div>
                <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                  Dirtillion Live Proxy Unavailable Here
                </h3>
              </div>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Dirtillion connects to the live official multiplayer server through the Hub&apos;s built-in proxy, which isn&apos;t active on static GitHub Pages hosting. Open the official world directly in a new tab or launch from the full Hub server.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={DIRTILLION_OFFICIAL_ORIGIN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff5714] hover:brightness-110 text-white text-xs font-bold transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Play Official Dirtillion
              </a>
              <button
                type="button"
                onClick={handleReload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 text-xs font-semibold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Hub Proxy
              </button>
            </div>
          </div>
        </div>
      )}

      {loadError && !gameReady && hostMode !== 'static' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#09090e]/95 backdrop-blur-md p-6">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#111118] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-400">
                  Connection Interrupted
                </div>
                <h3 className="font-display text-lg font-extrabold text-white mt-0.5">
                  Could not reach Official Dirtillion
                </h3>
              </div>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{loadError}</p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleReload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ff5714] hover:brightness-110 text-white text-xs font-bold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Connection
              </button>
              <a
                href={DIRTILLION_OFFICIAL_ORIGIN}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-100 text-xs font-semibold transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open in New Tab
              </a>
            </div>
          </div>
        </div>
      )}

      {!isFullscreen && !showLoadingScreen && hostMode === 'proxy' && (
        <AutoHideCornerDock
          ariaLabel="Dirtillion controls"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <span
            title="Connected to the official dirtillion.com live multiplayer server"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-300 bg-emerald-500/10"
          >
            <Globe className="w-3 h-3" />
            Official Live
          </span>
          <button
            type="button"
            onClick={handleReload}
            title="Reload Dirtillion"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
          <a
            href={iframeSrc}
            target="_blank"
            rel="noopener noreferrer"
            title="Open Dirtillion in a full browser tab"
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
