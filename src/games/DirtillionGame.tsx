import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, Server } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import {
  buildDirtillionDirectIframeUrl,
  buildDirtillionIframeUrl,
  DIRTILLION_OFFICIAL_ORIGIN,
  DIRTILLION_STATUS_URL,
  isStaticGitHubPagesHost,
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

type DirtillionHostMode = 'checking' | 'proxy' | 'direct';

export const DirtillionGame: React.FC<DirtillionGameProps> = ({
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
  cornerDockAutoHide = 'normal',
}) => {
  const dockTimings = getCornerDockTimings(cornerDockAutoHide);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const isPausedRef = useRef(isPausedExternally);
  isPausedRef.current = isPausedExternally;

  const [hostMode, setHostMode] = useState<DirtillionHostMode>(() =>
    typeof window !== 'undefined' && isStaticGitHubPagesHost(window.location.hostname)
      ? 'direct'
      : 'checking'
  );
  const [manualOverride, setManualOverride] = useState<'proxy' | 'direct' | null>(null);
  const [gameReady, setGameReady] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadStatus, setLoadStatus] = useState('Connecting to Official Dirtillion…');

  // Probe Hub Proxy first (instant <5ms JSON response when Express is active);
  // immediately use Direct Live mode (./games/dirtillion/play.html -> wss://dirtillion.com/ws)
  // on GitHub Pages or whenever static hosting is detected so Dirtillion always loads live inside the Hub!
  useEffect(() => {
    if (manualOverride) {
      setHostMode(manualOverride);
      setLoadStatus(
        manualOverride === 'proxy'
          ? 'Entering live shared world via Hub Proxy…'
          : 'Entering live shared world…'
      );
      return;
    }

    if (typeof window !== 'undefined' && isStaticGitHubPagesHost(window.location.hostname)) {
      setHostMode('direct');
      setLoadStatus('Entering live shared world…');
      return;
    }

    let cancelled = false;
    setHostMode('checking');
    setGameReady(false);
    setLoadStatus('Connecting to Official Dirtillion…');

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 1800);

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
        return res.json() as Promise<{ ok?: boolean }>;
      })
      .then((data) => {
        if (cancelled) return;
        if (data?.ok) {
          setHostMode('proxy');
          setLoadStatus('Entering live shared world…');
        } else {
          setHostMode('direct');
          setLoadStatus('Entering live shared world…');
        }
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setHostMode('direct');
          setLoadStatus('Entering live shared world…');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, [manualOverride, reloadNonce]);

  // Listen for ready signal from the injected Dirtillion bridge (with fast safety reveal)
  useEffect(() => {
    if (hostMode === 'checking') return;
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const data = ev.data as { type?: string } | null;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'dirtillion:ready') {
        setGameReady(true);
      }
    };
    window.addEventListener('message', onMessage);
    const safetyTimer = window.setTimeout(() => {
      setGameReady(true);
    }, 2200);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(safetyTimer);
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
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

  const iframeSrc =
    hostMode === 'proxy'
      ? buildDirtillionIframeUrl({ muted: initialMutedRef.current, reloadNonce })
      : buildDirtillionDirectIframeUrl({ muted: initialMutedRef.current, reloadNonce });

  const handleReload = () => {
    setGameReady(false);
    setLoadStatus('Reconnecting to Official Dirtillion…');
    setReloadNonce((n) => n + 1);
  };

  const switchMode = (next: 'proxy' | 'direct') => {
    if (hostMode === next) return;
    setGameReady(false);
    setManualOverride(next);
    setReloadNonce((n) => n + 1);
  };

  const showLoadingScreen = hostMode === 'checking' || !gameReady;

  return (
    <div
      data-testid="dirtillion-stage"
      data-mode={hostMode}
      data-state={gameReady && hostMode !== 'checking' ? 'playing' : 'loading'}
      className="w-full h-full bg-[#0b0b0f] relative overflow-hidden select-none"
    >
      {hostMode !== 'checking' && (
        <iframe
          key={`dirtillion-${hostMode}-${reloadNonce}`}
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
            if (revealTimerRef.current !== null) {
              window.clearTimeout(revealTimerRef.current);
            }
            revealTimerRef.current = window.setTimeout(() => {
              setGameReady(true);
            }, 350);
          }}
          className="w-full h-full border-0 block bg-[#0b0b0f]"
        />
      )}

      <GameLoadingScreen
        visible={showLoadingScreen}
        sessionKey={`dirtillion-${hostMode}-${reloadNonce}`}
        title="Dirtillion"
        progress={null}
        statusText={loadStatus}
        detailText="Live official shared world — real multiplayer, accounts, guilds, trading, pets & 228+ items."
        onRetry={handleReload}
      />

      {!isFullscreen && !showLoadingScreen && (
        <AutoHideCornerDock
          ariaLabel="Dirtillion controls"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={() => switchMode('proxy')}
            aria-pressed={hostMode === 'proxy'}
            title="Play via school-safe Hub Proxy"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              hostMode === 'proxy'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Server className="w-3 h-3" />
            Hub Proxy
          </button>
          <button
            type="button"
            onClick={() => switchMode('direct')}
            aria-pressed={hostMode === 'direct'}
            title="Connect directly to official dirtillion.com multiplayer"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              hostMode === 'direct'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <Globe className="w-3 h-3" />
            Direct Live
          </button>
          <button
            type="button"
            onClick={handleReload}
            title="Reload Dirtillion"
            className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
          <a
            href={hostMode === 'proxy' ? iframeSrc : DIRTILLION_OFFICIAL_ORIGIN}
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
