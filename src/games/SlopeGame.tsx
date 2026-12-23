import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Zap } from 'lucide-react';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { SlopeLiteCanvas } from './SlopeLiteCanvas';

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

const SLOPE_CONTROLS = [
  { key: 'A / D', label: 'Steer Left & Right' },
  { key: '← / →', label: 'Arrow Steering' },
  { key: 'Space', label: 'Instant Restart' },
];

type SlopeMode = 'checking' | 'webgl-neutral' | 'webgl-static' | 'lite';

export const SlopeGame: React.FC<SlopeGameProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [mode, setMode] = useState<SlopeMode>('checking');
  const [loadProgress, setLoadProgress] = useState<number>(6);
  const [loadStatus, setLoadStatus] = useState<string>('Connecting to school-safe Slope module…');
  const [isReady, setIsReady] = useState<boolean>(false);

  // Prefer neutral school-safe /m/p1/ endpoint (2 MB .webp slices, zero .unityweb URLs or gaming keywords)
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
        setMode(data?.ok ? 'webgl-neutral' : 'webgl-static');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) setMode('webgl-static');
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Listen for live Unity WebGL progress, ready notifications, and automatic WebGL fallback
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (iframeRef.current && e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as {
        type?: string;
        gameId?: string;
        progress?: number;
        status?: string;
      } | null;
      if (!data || typeof data !== 'object' || data.gameId !== 'slope') return;

      if (data.type === 'hub:load-progress') {
        if (typeof data.progress === 'number') {
          setLoadProgress((prev) => Math.max(prev, Math.min(100, Math.round(data.progress!))));
        }
        if (typeof data.status === 'string' && data.status) {
          setLoadStatus(data.status);
        }
      } else if (data.type === 'hub:game-ready') {
        setLoadProgress(100);
        setLoadStatus('Neon Track Ready');
        setIsReady(true);
      } else if (data.type === 'hub:slope-fallback') {
        setMode('lite');
        setIsReady(true);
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

  // Forward steering/restart keys from the Hub parent window into Slope so controls work immediately
  useEffect(() => {
    if (isPausedExternally || mode === 'lite') return;

    const forwardKey = (e: KeyboardEvent, down: boolean) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!SLOPE_FORWARD_CODES.has(e.code)) return;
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
  }, [isPausedExternally, mode]);

  const baseDir = mode === 'webgl-neutral' ? './m/p1' : './games/slope';
  const iframeSrc = `${baseDir}/index.html?v=slope-3${initialMutedRef.current ? '&muted=1' : ''}`;

  const switchMode = (next: 'webgl-neutral' | 'lite') => {
    if (next === 'lite') {
      setMode('lite');
      setIsReady(true);
    } else {
      setIsReady(false);
      setLoadProgress(10);
      setLoadStatus('Connecting to school-safe Slope module…');
      setMode('webgl-neutral');
    }
  };

  return (
    <div
      className={`relative w-full h-full flex flex-col bg-[#040706] overflow-hidden ${
        isFullscreen ? '' : 'rounded-xl'
      }`}
    >
      {mode === 'lite' ? (
        <SlopeLiteCanvas
          bestScore={bestScore}
          onScoreChange={onScoreChange}
          onRunEnd={onRunEnd}
          isPausedExternally={isPausedExternally}
          soundEnabled={soundEnabled}
        />
      ) : mode !== 'checking' ? (
        <iframe
          key={mode}
          ref={iframeRef}
          src={iframeSrc}
          title="Slope — 3D Neon Speed Runner"
          allow="autoplay; fullscreen; gamepad"
          onLoad={() => {
            setLoadProgress((prev) => Math.max(prev, 16));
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
      ) : null}

      <GameLoadingScreen
        visible={mode !== 'lite' && !isReady}
        title="Slope"
        subtitle="High-speed 3D neon downhill ball runner · Local WebGL"
        accentColor="#10b981"
        coverImage="./src/assets/images/slope_neon_cover_1798036188623.jpg"
        badgeLabel="School-Safe · 2 MB Slices"
        progress={loadProgress}
        statusText={loadStatus}
        tip="Stay centered on narrow neon bridges and use gentle taps as speed climbs."
        controls={SLOPE_CONTROLS}
      />

      {/* Discreet corner mode switch (hidden in fullscreen) so WebGL-restricted Chromebooks always work */}
      {!isFullscreen && (
        <div
          role="group"
          aria-label="Slope rendering mode"
          className="absolute bottom-3 left-3 z-30 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg opacity-55 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
        >
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              switchMode('webgl-neutral');
            }}
            aria-pressed={mode !== 'lite'}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              mode !== 'lite'
                ? 'bg-emerald-500 text-black'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Cpu className="w-3 h-3" />
            WebGL 3D
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              switchMode('lite');
            }}
            aria-pressed={mode === 'lite'}
            title="Zero-WebGL instant mode for locked-down or slower school Chromebooks"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              mode === 'lite'
                ? 'bg-emerald-500 text-black'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Zap className="w-3 h-3" />
            School Instant
          </button>
        </div>
      )}
    </div>
  );
};
