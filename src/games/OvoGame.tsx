import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Server } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { AutoHideCornerDock } from '../components/AutoHideCornerDock';

interface OvoGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  cornerDockAutoHide?: CornerDockAutoHideMode;
  savedSnapshot?: Record<string, string> | null;
  onSaveSnapshot?: (snapshot: Record<string, string>) => void;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
}

type OvoSource = 'checking' | 'proxy' | 'direct';

const PROXY_PING_URL = './m/o1/ping.json';
const PROXY_URL = './m/o1/index.html?v=ovo-1.4.4e';
const DIRECT_URL = 'https://arjun99ab.github.io/ovo/1.4.4/';

const OVO_FORWARD_CODES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Space',
  'KeyR',
  'Enter',
]);

export const OvoGame: React.FC<OvoGameProps> = ({
  onScoreChange,
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
  cornerDockAutoHide = 'normal',
  savedSnapshot,
  onSaveSnapshot,
  onLevelProgress,
}) => {
  const dockTimings = getCornerDockTimings(cornerDockAutoHide);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const [source, setSource] = useState<OvoSource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  const [loadStatus, setLoadStatus] = useState<string>('Connecting to school-safe OvO server…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [iframeLoaded, setIframeLoaded] = useState<boolean>(false);
  const [isReady, setIsReady] = useState<boolean>(false);
  const readyFallbackRef = useRef<number | null>(null);
  const onScoreChangeRef = useRef(onScoreChange);
  onScoreChangeRef.current = onScoreChange;
  const onSaveSnapshotRef = useRef(onSaveSnapshot);
  onSaveSnapshotRef.current = onSaveSnapshot;
  const onLevelProgressRef = useRef(onLevelProgress);
  onLevelProgressRef.current = onLevelProgress;
  const savedSnapshotRef = useRef(savedSnapshot);
  savedSnapshotRef.current = savedSnapshot;

  // Prefer the Hub's same-origin proxy (ad/tracker-free, unblocked on school Chromebooks,
  // live level XP bridge, and cross-device save sync).
  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 2400);

    fetch(PROXY_PING_URL, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller?.signal,
    })
      .then((res) => {
        window.clearTimeout(timer);
        if (!res.ok) throw new Error('Proxy ping failed');
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) throw new Error('Non-JSON ping');
        return res.json();
      })
      .then((data: { ok?: boolean }) => {
        if (cancelled) return;
        const chosen = data?.ok ? 'proxy' : 'direct';
        setSource(chosen);
        setLoadProgress(28);
        setLoadStatus(chosen === 'proxy' ? 'Loading OvO v1.4.4 via Hub Proxy…' : 'Loading OvO via Direct CDN…');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('direct');
          setLoadProgress(28);
          setLoadStatus('Loading OvO via Direct CDN…');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (readyFallbackRef.current) window.clearTimeout(readyFallbackRef.current);
    };
  }, []);

  // Hydrate OvO's localStorage keys BEFORE the iframe boots when same-origin snapshot exists
  useEffect(() => {
    const snap = savedSnapshotRef.current;
    if (!snap || source !== 'proxy') return;
    try {
      for (const [k, v] of Object.entries(snap)) {
        if (!window.localStorage.getItem(k) && typeof v === 'string') {
          window.localStorage.setItem(k, v);
        }
      }
    } catch {
      // Ignore storage restrictions on locked-down guest Chromebooks
    }
  }, [source]);

  // Listen for live OvO level scores, level numbers, save snapshots, and ready events from the bridge
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (iframeRef.current && e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as {
        type?: string;
        gameId?: string;
        score?: number;
        levelNumber?: number;
        progress?: number;
        status?: string;
        message?: string;
        snapshot?: Record<string, string>;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'hub:load-progress' && data.gameId === 'ovo') {
        if (typeof data.progress === 'number') {
          setLoadProgress(Math.max(0, Math.min(100, Math.round(data.progress))));
        }
        if (typeof data.status === 'string' && data.status) {
          setLoadStatus(data.status);
        }
      } else if (data.type === 'hub:load-error' && data.gameId === 'ovo') {
        if (readyFallbackRef.current) {
          window.clearTimeout(readyFallbackRef.current);
          readyFallbackRef.current = null;
        }
        setLoadError(data.message || 'Could not start OvO.');
      } else if (data.type === 'hub:game-ready' && data.gameId === 'ovo') {
        if (readyFallbackRef.current) {
          window.clearTimeout(readyFallbackRef.current);
          readyFallbackRef.current = null;
        }
        setLoadProgress(100);
        setLoadError(null);
        setIsReady(true);
      } else if (data.type === 'hub:game-score' && data.gameId === 'ovo' && typeof data.score === 'number') {
        onScoreChangeRef.current(Math.max(0, Math.round(data.score)));
        if (typeof data.levelNumber === 'number' && data.levelNumber >= 1) {
          onLevelProgressRef.current?.({
            unlockedLevel: data.levelNumber,
            currentLevel: data.levelNumber,
            highestLevel: data.levelNumber,
            completedLevel: data.levelNumber > 1 ? data.levelNumber - 1 : undefined,
            label: 'Level',
          });
        }
      } else if (data.type === 'hub:ovo-save-sync' && data.snapshot && typeof data.snapshot === 'object') {
        onSaveSnapshotRef.current?.(data.snapshot);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Forward keyboard input from parent Hub window into OvO iframe so Chromebook controls respond immediately
  useEffect(() => {
    if (isPausedExternally || source !== 'proxy') return;

    const forwardKey = (e: KeyboardEvent, down: boolean) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!OVO_FORWARD_CODES.has(e.code)) return;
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
          type: 'ovo:key',
          down,
          code: e.code,
          key: e.key,
          keyCode: e.keyCode,
        },
        '*'
      );
    };

    const onDown = (e: KeyboardEvent) => forwardKey(e, true);
    const onUp = (e: KeyboardEvent) => forwardKey(e, false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [isPausedExternally, source]);

  useEffect(() => {
    if (isPausedExternally) {
      iframeRef.current?.blur();
    }
  }, [isPausedExternally]);

  // Keep embedded OvO audio synchronized with Hub mute button
  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'hub:set-muted', muted: !soundEnabled },
        '*'
      );
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, [soundEnabled]);

  const proxyUrlWithMute = initialMutedRef.current ? `${PROXY_URL}&muted=1` : PROXY_URL;
  const iframeSrc = source === 'proxy' ? proxyUrlWithMute : DIRECT_URL;

  const switchSource = (next: 'proxy' | 'direct') => {
    setSource(next);
    setIsReady(false);
    setIframeLoaded(false);
    setLoadError(null);
    setLoadProgress(22);
    setLoadStatus(next === 'proxy' ? 'Switching to School-Safe Hub Proxy…' : 'Switching to Direct CDN…');
    setReloadNonce((n) => n + 1);
  };

  const handleReload = () => {
    setIsReady(false);
    setIframeLoaded(false);
    setLoadError(null);
    setLoadProgress(18);
    setLoadStatus('Reloading OvO…');
    setReloadNonce((n) => n + 1);
  };

  return (
    <div className="w-full h-full bg-[#060609] relative overflow-hidden select-none">
      {source !== 'checking' && (
        <iframe
          key={`${source}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="OvO — Open Source Parkour Platformer"
          allow="gamepad; autoplay; fullscreen"
          onLoad={() => {
            setIframeLoaded(true);
            setLoadProgress((prev) => Math.max(prev ?? 0, 82));
            setLoadStatus('Initializing Parkour Levels & Saves…');
            if (readyFallbackRef.current) window.clearTimeout(readyFallbackRef.current);
            readyFallbackRef.current = window.setTimeout(() => {
              setLoadProgress(100);
              setIsReady(true);
            }, source === 'proxy' ? 1200 : 700);
            try {
              iframeRef.current?.focus();
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'hub:set-muted', muted: !soundEnabledRef.current },
                '*'
              );
              if (savedSnapshotRef.current) {
                iframeRef.current?.contentWindow?.postMessage(
                  { type: 'hub:ovo-restore-save', snapshot: savedSnapshotRef.current },
                  '*'
                );
              }
            } catch {
              // Ignore cross-origin focus error
            }
          }}
          className="w-full h-full border-0 block bg-[#060609]"
        />
      )}

      <GameLoadingScreen
        visible={!isReady || Boolean(loadError)}
        sessionKey={`ovo-${source}-${reloadNonce}`}
        title="OvO"
        progress={source === 'checking' ? null : loadProgress}
        statusText={loadStatus}
        error={loadError}
        onRetry={handleReload}
        onSwitchSource={() => switchSource(source === 'proxy' ? 'direct' : 'proxy')}
        switchSourceLabel={source === 'proxy' ? 'Try Direct CDN' : 'Try Hub Proxy'}
        allowDismissWhenStalled={iframeLoaded}
        onDismissSlowLoad={() => setIsReady(true)}
      />

      {/* Auto-hiding bottom-left server switcher (reappears on hover, hidden during loading and fullscreen) */}
      {!isFullscreen && isReady && !loadError && (
        <AutoHideCornerDock
          ariaLabel="OvO server source"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={() => switchSource('proxy')}
            aria-pressed={source === 'proxy'}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              source === 'proxy'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Server className="w-3 h-3" />
            Hub Proxy
          </button>
          <button
            type="button"
            onClick={() => switchSource('direct')}
            aria-pressed={source === 'direct'}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              source === 'direct'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Globe className="w-3 h-3" />
            Direct
          </button>
          <a
            href="https://github.com/skymen/ovo"
            target="_blank"
            rel="noopener noreferrer"
            title="OvO Open Source Repository (skymen/ovo)"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            Source
          </a>
        </AutoHideCornerDock>
      )}
    </div>
  );
};
