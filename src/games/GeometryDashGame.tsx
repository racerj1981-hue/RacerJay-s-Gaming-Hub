import React, { useEffect, useRef, useState } from 'react';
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
  const [activeMode, setActiveMode] = useState<GdSource>('direct');
  const [isPlaying, setIsPlaying] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [clearingCache, setClearingCache] = useState(false);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== 'object' || data.type !== 'gd:status') return;
      if (data.activeMode === 'direct' || data.activeMode === 'proxy') {
        setActiveMode(data.activeMode);
      }
      setIsPlaying(data.phase === 'playing');
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  const jobs = source === 'direct' ? 10 : 4;
  // Always launch Geometry Dash in full 1080p HD resolution with full area tint visual effects
  const iframeSrc = `./games/geometry-dash/index.html?source=${source}&jobs=${jobs}&quality=high&effects=full&v=we1-8`;

  const switchSource = (next: GdSource) => {
    setSource(next);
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
        allow="autoplay; fullscreen; gamepad"
        allowFullScreen
        className="w-full h-full border-0 block bg-black"
      />

      {/* Compact top-left controls (auto-fades to minimal opacity while playing for true full-screen immersion) */}
      <div
        role="group"
        aria-label="Geometry Dash controls"
        className={`absolute top-3 left-3 z-30 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg transition-opacity duration-300 ${
          isPlaying ? 'opacity-15 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={() => switchSource('direct')}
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
          onClick={() => switchSource('proxy')}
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
            onClick={handleFullscreenClick}
            title={showingNativeExit ? 'Exit Browser Fullscreen (Esc)' : 'Enter Browser Fullscreen'}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            {showingNativeExit ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
            {showingNativeExit ? 'Exit FS' : 'Fullscreen'}
          </button>
        )}
        <button
          type="button"
          onClick={handleClearAssetCache}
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
