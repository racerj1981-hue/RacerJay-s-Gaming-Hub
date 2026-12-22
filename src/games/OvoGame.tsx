import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Server } from 'lucide-react';
import { GameLevelProgress } from '../types';

interface OvoGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (finalScore: number) => void;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  savedSnapshot?: Record<string, string> | null;
  onSaveSnapshot?: (snapshot: Record<string, string>) => void;
  onLevelProgress?: (patch: Partial<GameLevelProgress> & { completedLevel?: number }) => void;
}

type OvoSource = 'checking' | 'proxy' | 'direct';

const PROXY_PING_URL = './games/ovo/ping.json';
const PROXY_URL = './games/ovo/index.html?v=ovo-1.4.4c';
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
  savedSnapshot,
  onSaveSnapshot,
  onLevelProgress,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialMutedRef = useRef(!soundEnabled);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const [source, setSource] = useState<OvoSource>('checking');
  const [reloadNonce, setReloadNonce] = useState(0);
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
        setSource(data?.ok ? 'proxy' : 'direct');
      })
      .catch(() => {
        window.clearTimeout(timer);
        if (!cancelled) {
          setSource('direct');
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller?.abort();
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

  // Listen for live OvO level scores, level numbers, and save snapshots from the bridge
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (iframeRef.current && e.source !== iframeRef.current.contentWindow) return;
      const data = e.data as {
        type?: string;
        gameId?: string;
        score?: number;
        levelNumber?: number;
        snapshot?: Record<string, string>;
      } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'hub:game-score' && data.gameId === 'ovo' && typeof data.score === 'number') {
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
    setReloadNonce((n) => n + 1);
  };

  return (
    <div className="w-full h-full bg-[#060609] relative overflow-hidden select-none">
      {source === 'checking' ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-zinc-300 bg-[#08080b]">
          <div className="w-8 h-8 rounded-full border-2 border-[#ff5714]/30 border-t-[#ff5714] animate-spin" />
          <p className="text-sm font-medium tracking-wide text-zinc-400">
            Loading school-safe OvO Parkour (v1.4.4)…
          </p>
        </div>
      ) : (
        <iframe
          key={`${source}-${reloadNonce}`}
          ref={iframeRef}
          src={iframeSrc}
          title="OvO — Open Source Parkour Platformer"
          allow="gamepad; autoplay; fullscreen"
          onLoad={() => {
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

      {/* Subtle corner server switcher (hidden completely in fullscreen) */}
      {!isFullscreen && (
      <div
        role="group"
        aria-label="OvO server source"
        className="absolute bottom-3 left-3 z-20 flex items-center gap-1 rounded-xl bg-[#0b0b10]/85 backdrop-blur-md border border-white/10 p-1 shadow-lg opacity-45 hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
      >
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
        <button
          type="button"
          onClick={() => switchSource('direct')}
          aria-pressed={source === 'direct'}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
            source === 'direct'
              ? 'bg-[#ff5714] text-white'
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
      </div>
      )}
    </div>
  );
};
