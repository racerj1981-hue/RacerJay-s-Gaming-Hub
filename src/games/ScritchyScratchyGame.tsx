import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { CornerDockAutoHideMode, GameLevelProgress } from '../types';
import { getCornerDockTimings } from '../utils/preferences';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { AutoHideCornerDock } from '../components/AutoHideCornerDock';

interface ScritchyScratchyGameProps {
  bestScore?: number;
  isPausedExternally?: boolean;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
  cornerDockAutoHide?: CornerDockAutoHideMode;
  levelProgress?: GameLevelProgress;
  onScoreChange?: (score: number) => void;
  onRunEnd?: (finalScore: number) => void;
  onLevelProgress?: (progress: Partial<GameLevelProgress>) => void;
}

const SCRITCHY_IFRAME_BASE = './m/sc1/index.html?v=2026-12-24a';

export const ScritchyScratchyGame: React.FC<ScritchyScratchyGameProps> = ({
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

  const [reloadNonce, setReloadNonce] = useState(0);
  const [noCacheNext, setNoCacheNext] = useState(false);
  const [iframeLoaded, setIframeLoaded] = useState(false);

  // Release pointer lock when Stealth disguise activates
  useEffect(() => {
    if (isPausedExternally && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [isPausedExternally]);

  // Synchronize audio mute state with the Unity WebGL iframe
  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'hub:set-muted', muted: !soundEnabled || isPausedExternally },
        '*'
      );
    } catch {
      // Ignore cross-frame messaging errors
    }
  }, [soundEnabled, isPausedExternally]);

  const queryParts: string[] = [];
  if (initialMutedRef.current) queryParts.push('muted=1');
  if (noCacheNext) queryParts.push('nocache=1');
  if (reloadNonce > 0) queryParts.push(`r=${reloadNonce}`);
  const iframeSrc =
    queryParts.length > 0 ? `${SCRITCHY_IFRAME_BASE}&${queryParts.join('&')}` : SCRITCHY_IFRAME_BASE;

  const handleReload = () => {
    setNoCacheNext(false);
    setIframeLoaded(false);
    setReloadNonce((n) => n + 1);
  };

  const handleClearCacheReload = () => {
    setNoCacheNext(true);
    setIframeLoaded(false);
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      data-testid="scritchy-webgl-stage"
      data-state={iframeLoaded ? 'playing' : 'loading'}
      className="w-full h-full bg-[#0b0b0f] relative overflow-hidden select-none"
    >
      <iframe
        key={`scritchy-${reloadNonce}-${noCacheNext ? 'nc' : 'c'}`}
        ref={iframeRef}
        src={iframeSrc}
        title="Scritchy Scratchy — Full Game"
        allow="autoplay; fullscreen; gamepad; pointer-lock"
        allowFullScreen
        onLoad={() => {
          setIframeLoaded(true);
          try {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'hub:set-muted', muted: !soundEnabledRef.current || isPausedExternally },
              '*'
            );
          } catch {
            // Ignore cross-frame messaging errors
          }
        }}
        className="w-full h-full border-0 block bg-[#0b0b0f]"
      />

      <GameLoadingScreen
        visible={!iframeLoaded}
        title="Scritchy Scratchy"
        progress={null}
        statusText="Starting Scritchy Scratchy…"
      />

      {/* Auto-hiding bottom-left utility dock (reappears on hover, hidden in fullscreen) */}
      {!isFullscreen && (
        <AutoHideCornerDock
          ariaLabel="Scritchy Scratchy controls"
          initialDelayMs={dockTimings.initialDelayMs}
          leaveDelayMs={dockTimings.leaveDelayMs}
          startHidden={dockTimings.startHidden}
        >
          <button
            type="button"
            onClick={handleReload}
            title="Reload Scritchy Scratchy"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
          <button
            type="button"
            onClick={handleClearCacheReload}
            title="Clear cached game files and re-download"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            Reset Cache
          </button>
          <a
            href={iframeSrc}
            target="_blank"
            rel="noopener noreferrer"
            title="Open Scritchy Scratchy in a full browser tab"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            New Tab
          </a>
        </AutoHideCornerDock>
      )}
    </div>
  );
};
