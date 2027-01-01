import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Server } from 'lucide-react';
import { CornerDockAutoHideMode } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { AutoHideCornerDock } from '../components/AutoHideCornerDock';

interface ShiestyGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  cornerDockAutoHide?: CornerDockAutoHideMode;
}

type ShiestySource = 'checking' | 'proxy' | 'official';

const OFFICIAL_URL = 'https://shiestyvr.com/play/';
const PROXY_PING_URL = './m/s1/Build/ping.json';
const PROXY_URL = './m/s1/index.html?v=2026-12-25a&embedded=1';

export const ShiestyGame: React.FC<ShiestyGameProps> = ({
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

  const [source, setSource] = useState<ShiestySource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  const [loadStatus, setLoadStatus] = useState('Connecting to server…');
  const [loadDetail, setLoadDetail] = useState(
    'First load caches locally in your browser for faster relaunches.'
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  // School-computer first: probe our same-origin chunked Hub Proxy FIRST (2 MB .webp slices,
  // zero third-party domains blocked by Linewize/GoGuardian/Securly). Only fall back to
  // Official CDN if running as a static build without the Hub backend.
  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => {
      controller?.abort();
    }, 2400);

    fetch(PROXY_PING_URL, {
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
        const chosen: ShiestySource = data?.ok ? 'proxy' : 'official';
        setSource(chosen);
        setLoadStatus(
          chosen === 'proxy' ? 'Connecting to Shiesty proxy…' : 'Loading Official Shiesty…'
        );
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('official');
          setLoadStatus('Loading Official Shiesty…');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Listen for live progress, ready, and error messages from the same-origin Shiesty loader
  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (iframeRef.current && ev.source !== iframeRef.current.contentWindow) return;
      const data = ev.data as {
        type?: string;
        status?: string;
        progress?: number;
        detail?: string;
        message?: string;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'shiesty:progress') {
        if (typeof data.progress === 'number' && Number.isFinite(data.progress)) {
          const nextPct = Math.max(0, Math.min(100, Math.round(data.progress)));
          setLoadProgress((prev) => (prev === nextPct ? prev : nextPct));
        }
        if (typeof data.status === 'string' && data.status) {
          const nextStatus = data.status;
          setLoadStatus((prev) => (prev === nextStatus ? prev : nextStatus));
        }
        if (typeof data.detail === 'string') {
          const nextDetail = data.detail;
          setLoadDetail((prev) => (prev === nextDetail ? prev : nextDetail));
        }
      } else if (data.type === 'shiesty:status') {
        if (data.status === 'ready' || data.status === 'playing') {
          setLoadProgress(100);
          setLoadStatus('Ready');
          setLoadDetail('');
          setLoadError(null);
          setIsReady(true);
        } else if (data.status === 'error') {
          setLoadError(data.message || 'Could not start Shiesty.');
        }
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

  // Keep embedded iframe audio synchronized with Hub mute button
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
  const iframeSrc = source === 'official' ? OFFICIAL_URL : proxyUrlWithMute;

  const switchSource = (next: 'proxy' | 'official') => {
    setSource(next);
    setIframeLoaded(false);
    setIsReady(false);
    setLoadError(null);
    setLoadProgress(null);
    setLoadStatus(next === 'proxy' ? 'Switching to Hub Proxy…' : 'Switching to Official CDN…');
    setLoadDetail('First load caches locally in your browser for faster relaunches.');
    setReloadNonce((n) => n + 1);
  };

  const handleReload = () => {
    setIframeLoaded(false);
    setIsReady(false);
    setLoadError(null);
    setLoadProgress(null);
    setLoadStatus('Reloading Shiesty…');
    setLoadDetail('First load caches locally in your browser for faster relaunches.');
    setReloadNonce((n) => n + 1);
  };

  // Official third-party server cannot postMessage progress, so reveal once iframe loads.
  // Same-origin Hub Proxy streams live progress and hides the screen cleanly on shiesty:status ready.
  const showLoadingScreen =
    source === 'checking' ||
    Boolean(loadError) ||
    (source === 'official' ? !iframeLoaded : !isReady);

  return (
    <div className="w-full h-full bg-[#060609] relative overflow-hidden select-none">
      {source !== 'checking' && (
        <iframe
          key={`${source}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Shiesty Open Source"
          allow="xr-spatial-tracking; gamepad; autoplay; fullscreen"
          onLoad={() => {
            setIframeLoaded(true);
            try {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'hub:set-muted', muted: !soundEnabledRef.current },
                '*'
              );
            } catch {
              // Ignore cross-frame messaging errors
            }
          }}
          className="w-full h-full border-0 block bg-[#060609]"
        />
      )}

      <GameLoadingScreen
        visible={showLoadingScreen}
        sessionKey={`shiesty-${source === 'checking' ? 'proxy' : source}-${reloadNonce}`}
        title="Shiesty"
        progress={source === 'proxy' ? loadProgress : null}
        statusText={loadStatus}
        detailText={source === 'proxy' && loadDetail ? loadDetail : undefined}
        error={loadError}
        onRetry={handleReload}
        onSwitchSource={() => switchSource(source === 'proxy' ? 'official' : 'proxy')}
        switchSourceLabel={source === 'proxy' ? 'Try Official CDN' : 'Try Hub Proxy'}
      />

      {/* Auto-hiding bottom-left server switcher (reappears on hover, hidden during loading and fullscreen) */}
      {!isFullscreen && !showLoadingScreen && (
        <AutoHideCornerDock
          ariaLabel="Shiesty server source"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={() => switchSource('proxy')}
            aria-pressed={source === 'proxy'}
            title="Same-origin 2 MB chunked proxy (school-network safe)"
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
            onClick={() => switchSource('official')}
            aria-pressed={source === 'official'}
            title="Direct official CDN"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              source === 'official'
                ? 'bg-[var(--hub-accent)] text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Globe className="w-3 h-3" />
            Official
          </button>
          <a
            href={iframeSrc}
            target="_blank"
            rel="noopener noreferrer"
            title="Open Shiesty in a full browser tab"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            New Tab
          </a>
        </AutoHideCornerDock>
      )}
    </div>
  );
};
