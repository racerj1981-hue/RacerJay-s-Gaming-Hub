import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { buildBlockBlastIframeUrl, parseBlockBlastMessage } from '../utils/blockBlastBridge';

interface BlockBlastGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (score: number, won?: boolean) => void;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
}

export const BlockBlastGame: React.FC<BlockBlastGameProps> = ({
  bestScore,
  onScoreChange,
  onRunEnd,
  soundEnabled = true,
  isFullscreen = false,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialSoundRef = useRef(soundEnabled);
  const initialBestRef = useRef(bestScore);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const callbacksRef = useRef({ onScoreChange, onRunEnd });
  callbacksRef.current = { onScoreChange, onRunEnd };

  const lastReportedScoreRef = useRef<number>(0);
  const runEndedForCurrentGameRef = useRef<boolean>(false);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const iframeSrc = useMemo(
    () =>
      buildBlockBlastIframeUrl({
        soundEnabled: initialSoundRef.current,
        bestScore: initialBestRef.current,
        reloadNonce,
      }),
    [reloadNonce]
  );

  // Listen to live score, best-score, ready, reset, and game-over events from hubBridge.js
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const parsed = parseBlockBlastMessage(event.data);
      if (!parsed) return;

      if (parsed.type === 'ready') {
        setIsReady(true);
        if (parsed.bestScore > 0) {
          callbacksRef.current.onScoreChange(parsed.score);
        }
      } else if (parsed.type === 'score') {
        setIsReady(true);
        if (parsed.score !== lastReportedScoreRef.current) {
          lastReportedScoreRef.current = parsed.score;
          callbacksRef.current.onScoreChange(parsed.score);
        }
      } else if (parsed.type === 'gameover') {
        if (!runEndedForCurrentGameRef.current) {
          runEndedForCurrentGameRef.current = true;
          lastReportedScoreRef.current = parsed.score;
          callbacksRef.current.onScoreChange(parsed.score);
          callbacksRef.current.onRunEnd(parsed.score, false);
        }
      } else if (parsed.type === 'reset') {
        runEndedForCurrentGameRef.current = false;
        lastReportedScoreRef.current = 0;
        callbacksRef.current.onScoreChange(0);
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Sync Hub mute toggle live into Block Blast
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'hub:set-muted', muted: !soundEnabled }, '*');
    } catch {
      // Ignore transient iframe unload
    }
  }, [soundEnabled]);

  // Keep iframe best score in sync if Hub save updates
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || bestScore <= 0) return;
    try {
      win.postMessage({ type: 'hub:sync-best', bestScore }, '*');
    } catch {
      // Ignore transient iframe unload
    }
  }, [bestScore]);

  // Fallback dismissal if frame loaded cleanly
  useEffect(() => {
    if (!iframeLoaded || isReady) return;
    const timer = window.setTimeout(() => setIsReady(true), 2500);
    return () => window.clearTimeout(timer);
  }, [iframeLoaded, isReady]);

  const handleReload = () => {
    setIsReady(false);
    setIframeLoaded(false);
    runEndedForCurrentGameRef.current = false;
    lastReportedScoreRef.current = 0;
    initialSoundRef.current = soundEnabledRef.current;
    setReloadNonce((n) => n + 1);
  };

  return (
    <div
      data-testid="block-blast-stage"
      className={`relative w-full h-full flex flex-col bg-[#050508] overflow-hidden ${
        isFullscreen ? '' : 'rounded-xl'
      }`}
    >
      <iframe
        key={`block-blast-${reloadNonce}`}
        ref={iframeRef}
        src={iframeSrc}
        title="Block Blast"
        allow="autoplay; fullscreen"
        onLoad={() => {
          setIframeLoaded(true);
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
        className="w-full h-full flex-1 border-0 bg-[#050508]"
      />

      <GameLoadingScreen
        visible={!isReady}
        sessionKey={`block-blast-${reloadNonce}`}
        title="Block Blast"
        progress={iframeLoaded ? 85 : 35}
        statusText="Loading Block Blast…"
        onRetry={handleReload}
        allowDismissWhenStalled={iframeLoaded}
        onDismissSlowLoad={() => setIsReady(true)}
      />
    </div>
  );
};
