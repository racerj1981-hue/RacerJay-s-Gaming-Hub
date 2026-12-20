import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Maximize2, Minimize2, RefreshCw, Server } from 'lucide-react';

interface GeometryDashGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  isFullscreen?: boolean;
  isNativeFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onToggleNativeFullscreen?: () => void;
}

type GdSource = 'direct' | 'proxy';

interface GdIframeWindow extends Window {
  __gdClearAssetCache?: () => Promise<void>;
}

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

export const GeometryDashGame: React.FC<GeometryDashGameProps> = ({
  isPausedExternally = false,
  isFullscreen = false,
  isNativeFullscreen = false,
  onToggleFullscreen,
  onToggleNativeFullscreen,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  // Default to Direct CDN (10 parallel streams for fastest loads & GitHub Pages support)
  // with automatic failover to Hub Proxy (2 MB .webp slices) if blocked on school networks.
  const [source, setSource] = useState<GdSource>('direct');
  const [explicitSource, setExplicitSource] = useState(false);
  const [activeMode, setActiveMode] = useState<GdSource>('direct');
  const [isPlaying, setIsPlaying] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [clearingCache, setClearingCache] = useState(false);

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

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.type !== 'gd:status') return;
      if (data.activeMode === 'direct' || data.activeMode === 'proxy') {
        setActiveMode(data.activeMode);
      }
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
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
      return;
    }
    if (isPlaying) {
      focusGameCanvas();
    }
  }, [isPausedExternally, isPlaying, focusGameCanvas]);

  // Forward A/D/W/S/Space/Arrow keys from the parent Hub window straight into Geometry Dash
  // so controls work immediately even when focus was on the top Hub GUI bar.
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

  const jobs = source === 'direct' ? 6 : 3;
  const explicitParam = explicitSource ? '&explicit=1' : '';
  // Always launch Geometry Dash immediately in full 1080p HD resolution with full area tint visual effects
  const iframeSrc = `./games/geometry-dash/index.html?source=${source}${explicitParam}&jobs=${jobs}&quality=high&effects=full&v=we1-13`;

  const switchSource = (next: GdSource) => {
    setSource(next);
    setExplicitSource(true);
    setActiveMode(next);
    setIsPlaying(false);
    setReloadNonce((n) => n + 1);
  };

  const handleClearAssetCache = async () => {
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
      setActiveMode(source);
      setIsPlaying(false);
      setReloadNonce((n) => n + 1);
    }
  };

  const handleFullscreenClick = onToggleNativeFullscreen ?? onToggleFullscreen;
  const showingNativeExit = onToggleNativeFullscreen ? isNativeFullscreen : isFullscreen;

  return (
    <div className="w-full h-full bg-[#000000] relative overflow-hidden select-none">
      <iframe
        key={`${source}-${reloadNonce}`}
        ref={iframeRef}
        src={iframeSrc}
        title="Geometry Dash Native WASM"
        loading="eager"
        onLoad={focusGameCanvas}
        allow="autoplay; fullscreen; gamepad"
        className="w-full h-full border-0 block bg-black"
      />

      {/* Compact top-right controls (visible during loading; auto-hides while playing so the game is 100% unobstructed) */}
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
            switchSource('direct');
          }}
          aria-pressed={activeMode === 'direct'}
          title="Fastest — stream directly from GitHub CDN (auto-switches to Hub Proxy if blocked)"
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
            switchSource('proxy');
          }}
          aria-pressed={activeMode === 'proxy'}
          title="Same-origin 2 MB chunked proxy (best for school filters)"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            activeMode === 'proxy'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Server className="w-3 h-3" />
          Hub Proxy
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
          Clear Cache
        </button>
        <a
          href={iframeSrc}
          target="_blank"
          rel="noopener noreferrer"
          title="Open Geometry Dash in a full browser tab"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          New Tab
        </a>
      </div>
    </div>
  );
};
