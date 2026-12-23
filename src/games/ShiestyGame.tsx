import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Server } from 'lucide-react';
import { GameLoadingScreen } from '../components/GameLoadingScreen';

interface ShiestyGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
}

type ShiestySource = 'checking' | 'proxy' | 'official';

const OFFICIAL_URL = 'https://shiestyvr.com/play/';
const PROXY_PING_URL = './m/s1/Build/ping.json';
const PROXY_URL = './m/s1/index.html?v=2026-12-23a';

const SHIESTY_CONTROLS = [
  { key: 'WASD', label: 'Run & Drive' },
  { key: 'Mouse', label: 'Aim & Fire' },
  { key: 'E', label: 'Enter / Exit Car' },
  { key: 'G', label: 'Equip Gun' },
  { key: 'Tab', label: 'Menu' },
];

export const ShiestyGame: React.FC<ShiestyGameProps> = ({
  isPausedExternally = false,
  soundEnabled = true,
  isFullscreen = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const [source, setSource] = useState<ShiestySource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);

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
        setSource(data?.ok ? 'proxy' : 'official');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('official');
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
    setReloadNonce((n) => n + 1);
  };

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
        visible={source === 'checking' || !iframeLoaded}
        title="Shiesty"
        subtitle="Open-world 3D crime sandbox · Stripes Open Source WebGL"
        accentColor="#ff5714"
        coverImage="./games/shiesty/shiesty-key-art.jpg"
        badgeLabel={source === 'official' ? 'Official CDN · Unity WebGL' : 'Hub Proxy · 2 MB School-Safe Slices'}
        progress={source === 'checking' ? null : 68}
        statusText={
          source === 'checking'
            ? 'Connecting to school-safe Shiesty server…'
            : 'Launching Shiesty WebGL Sandbox Launcher…'
        }
        tip="First launch caches game data in your browser so repeat sessions boot in seconds."
        controls={SHIESTY_CONTROLS}
      />

      {/* Subtle corner server switcher (hidden completely in fullscreen) */}
      {!isFullscreen && (
      <div
        role="group"
        aria-label="Shiesty server source"
        className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg opacity-55 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
      >
        <button
          type="button"
          onClick={() => switchSource('proxy')}
          aria-pressed={source === 'proxy'}
          title="Same-origin 2 MB chunked proxy (school-network safe)"
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            source === 'proxy'
              ? 'bg-[#ff5714] text-white'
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
              ? 'bg-[#ff5714] text-white'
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
      </div>
      )}
    </div>
  );
};
