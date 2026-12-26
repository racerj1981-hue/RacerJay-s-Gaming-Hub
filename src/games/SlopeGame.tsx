import React, { useEffect, useRef, useState } from 'react';
import { GameLoadingScreen } from '../components/GameLoadingScreen';

interface SlopeGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
}

const SLOPE_FORWARD_CODES = new Set([
  'ArrowLeft',
  'ArrowRight',
  'KeyA',
  'KeyD',
  'Space',
  'Enter',
]);

type SlopeSource = 'checking' | 'neutral' | 'static';

export const SlopeGame: React.FC<SlopeGameProps> = ({
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [source, setSource] = useState<SlopeSource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState<number | null>(null);
  const [loadStatus, setLoadStatus] = useState<string>('Connecting to Slope server…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState<boolean>(false);

  // Prefer neutral school-safe /m/p1/ endpoint (2 MB .webp slices, zero .unityweb URLs)
  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => controller?.abort(), 2200);

    fetch('./m/p1/ping.json', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      signal: controller?.signal,
    })
      .then((res) => {
        window.clearTimeout(timer);
        if (!res.ok) throw new Error('Neutral Slope proxy unavailable');
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) throw new Error('Non-JSON ping');
        return res.json();
      })
      .then((data: { ok?: boolean }) => {
        if (cancelled) return;
        setSource(data?.ok ? 'neutral' : 'static');
        setLoadProgress(6);
        setLoadStatus('Loading Slope…');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('static');
          setLoadProgress(6);
          setLoadStatus('Loading Slope…');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Listen for live Unity WebGL progress, ready, and error notifications
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (iframeRef.current && e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as {
        type?: string;
        gameId?: string;
        progress?: number;
        status?: string;
        message?: string;
      } | null;
      if (!data || typeof data !== 'object' || data.gameId !== 'slope') return;

      if (data.type === 'hub:load-progress') {
        if (typeof data.progress === 'number' && Number.isFinite(data.progress)) {
          setLoadProgress((prev) =>
            Math.max(prev ?? 0, Math.min(100, Math.round(data.progress!)))
          );
        }
        if (typeof data.status === 'string' && data.status) {
          setLoadStatus(data.status);
        }
      } else if (data.type === 'hub:game-ready') {
        setLoadProgress(100);
        setLoadStatus('Ready');
        setLoadError(null);
        setIsReady(true);
      } else if (data.type === 'hub:load-error') {
        setLoadError(data.message || 'Could not start Slope WebGL.');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Synchronize Hub mute toggle into the Slope Unity WebGL audio context
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'hub:set-muted', muted: !soundEnabled }, '*');
    } catch {
      // Ignore transient iframe unload
    }
  }, [soundEnabled]);

  // Forward steering/restart keys from the Hub parent window into Slope
  useEffect(() => {
    if (isPausedExternally) return;

    const forwardKey = (e: KeyboardEvent, down: boolean) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!SLOPE_FORWARD_CODES.has(e.code)) return;
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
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
          type: 'slope:key',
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
  }, [isPausedExternally]);

  const handleReload = () => {
    setIsReady(false);
    setIframeLoaded(false);
    setLoadError(null);
    setLoadProgress(6);
    setLoadStatus('Reloading Slope…');
    setReloadNonce((n) => n + 1);
  };

  const handleSwitchSource = () => {
    const next: SlopeSource = source === 'neutral' ? 'static' : 'neutral';
    setSource(next);
    setIsReady(false);
    setIframeLoaded(false);
    setLoadError(null);
    setLoadProgress(6);
    setLoadStatus(next === 'neutral' ? 'Switching to Hub Proxy…' : 'Switching to Direct Assets…');
    setReloadNonce((n) => n + 1);
  };

  const baseDir = source === 'neutral' ? './m/p1' : './games/slope';
  const iframeSrc = `${baseDir}/index.html?v=slope-5${initialMutedRef.current ? '&muted=1' : ''}`;

  return (
    <div
      className={`relative w-full h-full flex flex-col bg-[#040706] overflow-hidden ${
        isFullscreen ? '' : 'rounded-xl'
      }`}
    >
      {source !== 'checking' && (
        <iframe
          key={`${source}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Slope"
          allow="autoplay; fullscreen; gamepad"
          onLoad={() => {
            setIframeLoaded(true);
            setLoadProgress((prev) => Math.max(prev ?? 0, 16));
            try {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'hub:set-muted', muted: !soundEnabledRef.current },
                '*'
              );
              iframeRef.current?.focus();
            } catch {
              // Ignore focus error
            }
          }}
          className="w-full h-full flex-1 border-0 bg-[#040706]"
        />
      )}

      <GameLoadingScreen
        visible={!isReady || Boolean(loadError)}
        sessionKey={`slope-${source}-${reloadNonce}`}
        title="Slope"
        progress={source === 'checking' ? null : loadProgress}
        statusText={loadStatus}
        error={loadError}
        onRetry={handleReload}
        onSwitchSource={handleSwitchSource}
        switchSourceLabel={source === 'neutral' ? 'Try Direct Mode' : 'Try Hub Proxy'}
        allowDismissWhenStalled={iframeLoaded}
        onDismissSlowLoad={() => setIsReady(true)}
      />
    </div>
  );
};
