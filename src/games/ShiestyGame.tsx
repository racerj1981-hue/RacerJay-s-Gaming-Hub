import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Server } from 'lucide-react';

interface ShiestyGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
}

type ShiestySource = 'checking' | 'official' | 'proxy';

const OFFICIAL_URL = 'https://shiestyvr.com/play/';
const OFFICIAL_PROBE_URL = 'https://shiestyvr.com/play/Build/ShiestyVR-Browser.loader.js';
const PROXY_URL = './games/shiesty/index.html?v=2026-11-11h';

export const ShiestyGame: React.FC<ShiestyGameProps> = ({
  isPausedExternally = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [source, setSource] = useState<ShiestySource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);

  // Auto-detect whether official shiestyvr.com is reachable on this network;
  // if reachable, embed the official GitHub Pages/Fastly CDN build directly (fastest, zero proxy overhead).
  // If blocked (e.g. school filter), fall back seamlessly to the Hub's same-origin chunked proxy.
  useEffect(() => {
    let cancelled = false;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = window.setTimeout(() => {
      controller?.abort();
    }, 2800);

    fetch(OFFICIAL_PROBE_URL, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      cache: 'no-store',
      signal: controller?.signal,
    })
      .then((res) => {
        window.clearTimeout(timer);
        if (cancelled) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && !ct.includes('text/html')) {
          setSource('official');
        } else {
          setSource('proxy');
        }
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('proxy');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
    };
  }, []);

  // Release pointer lock when Stealth disguise activates
  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  const iframeSrc = source === 'official' ? OFFICIAL_URL : PROXY_URL;

  const switchSource = (next: 'official' | 'proxy') => {
    setSource(next);
    setReloadNonce((n) => n + 1);
  };

  return (
    <div className="w-full h-full bg-[#060609] relative overflow-hidden select-none">
      {source === 'checking' ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-zinc-300 bg-[#08080b]">
          <div className="w-8 h-8 rounded-full border-2 border-[#ff5714]/30 border-t-[#ff5714] animate-spin" />
          <p className="text-sm font-medium tracking-wide text-zinc-400">
            Finding fastest Shiesty server…
          </p>
        </div>
      ) : (
        <iframe
          key={`${source}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="Shiesty Open Source"
          allow="xr-spatial-tracking; gamepad; autoplay"
          className="w-full h-full border-0 block bg-[#060609]"
        />
      )}

      {/* Subtle corner server switcher so the player can flip between Official CDN, Hub Proxy, or Standalone tab */}
      <div
        role="group"
        aria-label="Shiesty server source"
        className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg"
      >
        <button
          type="button"
          onClick={() => switchSource('official')}
          aria-pressed={source === 'official'}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            source === 'official'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Globe className="w-3 h-3" />
          Official
        </button>
        <button
          type="button"
          onClick={() => switchSource('proxy')}
          aria-pressed={source === 'proxy'}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            source === 'proxy'
              ? 'bg-[#ff5714] text-white'
              : 'text-zinc-400 hover:text-white hover:bg-white/5'
          }`}
        >
          <Server className="w-3 h-3" />
          Hub Proxy
        </button>
        <a
          href={OFFICIAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Open Shiesty in a full browser tab"
          className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
        >
          <ExternalLink className="w-3 h-3" />
          New Tab
        </a>
      </div>
    </div>
  );
};
