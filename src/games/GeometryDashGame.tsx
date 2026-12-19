import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, RefreshCw, Server } from 'lucide-react';

interface GeometryDashGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
}

type GdSource = 'proxy' | 'direct';

interface GdIframeWindow extends Window {
  __gdClearAssetCache?: () => Promise<void>;
}

export const GeometryDashGame: React.FC<GeometryDashGameProps> = ({
  isPausedExternally = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  // Default to Hub Proxy (2 MB .webp slices) with automatic bi-directional failover to Direct CDN.
  const [source, setSource] = useState<GdSource>('proxy');
  const [activeMode, setActiveMode] = useState<GdSource>('proxy');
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
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  const jobs = source === 'direct' ? 4 : 2;
  const iframeSrc = `/games/geometry-dash/index.html?source=${source}&jobs=${jobs}&v=we1-4`;

  const switchSource = (next: GdSource) => {
    setSource(next);
    setActiveMode(next);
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
      setReloadNonce((n) => n + 1);
    }
  };

  return (
    <div className="w-full h-full bg-[#000000] relative overflow-hidden select-none">
      <iframe
        key={`${source}-${reloadNonce}`}
        ref={iframeRef}
        src={iframeSrc}
        title="Geometry Dash Native WASM"
        allow="autoplay; fullscreen; gamepad"
        className="w-full h-full border-0 block bg-black"
      />

      {/* Subtle top-left server switcher + cache reset (keeps bottom WASM/DATA bars clear) */}
      <div
        role="group"
        aria-label="Geometry Dash server source"
        className="absolute top-3 left-3 z-30 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg"
      >
        <button
          type="button"
          onClick={() => switchSource('proxy')}
          aria-pressed={activeMode === 'proxy'}
          title="Same-origin 2 MB chunked proxy (best for school networks)"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            activeMode === 'proxy'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Server className="w-3 h-3" />
          Hub Proxy
        </button>
        <button
          type="button"
          onClick={() => switchSource('direct')}
          aria-pressed={activeMode === 'direct'}
          title="Stream directly from GitHub CDN"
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
