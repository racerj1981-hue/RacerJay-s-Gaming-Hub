import React, { useEffect, useMemo, useRef, useState } from 'react';
import { GameLoadingScreen } from '../components/GameLoadingScreen';
import { buildStackGameIframeUrl, parseStackGameMessage } from '../utils/stackGameBridge';

interface StackGameProps {
  bestScore: number;
  onScoreChange: (score: number) => void;
  onRunEnd: (score: number, won?: boolean) => void;
  soundEnabled?: boolean;
  isFullscreen?: boolean;
}

export const StackGame: React.FC<StackGameProps> = ({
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
      buildStackGameIframeUrl({
        soundEnabled: initialSoundRef.current,
        bestScore: initialBestRef.current,
        reloadNonce,
      }),
    [reloadNonce]
  );

  // Listen for live score, reset, and game-over events from Stack iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;
      const parsed = parseStackGameMessage(event.data);
      if (!parsed) return;

      if (parsed.type === 'ready') {
        setIsReady(true);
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

  // Sync Hub mute toggle live into Stack
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'hub:set-muted', muted: !soundEnabled }, '*');
    } catch {
      // Ignore transient iframe unload
    }
  }, [soundEnabled]);

  // Keep iframe best score synced if Hub save updates
  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win || bestScore <= 0) return;
    try {
      win.postMessage({ type: 'hub:sync-best', bestScore }, '*');
    } catch {
      // Ignore transient iframe unload
    }
  }, [bestScore]);

  useEffect(() => {
    if (!iframeLoaded || isReady) return;
    const timer = window.setTimeout(() => setIsReady(true), 2000);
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
      data-testid="stack-game-stage"
      className={`relative w-full h-full flex flex-col bg-[#14161f] overflow-hidden ${
        isFullscreen ? '' : 'rounded-xl'
      }`}
    >
      <iframe
        key={`stack-game-${reloadNonce}`}
        ref={iframeRef}
        src={iframeSrc}
        title="Stack"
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
        className="w-full h-full flex-1 border-0 bg-[#14161f]"
      />

      <GameLoadingScreen
        visible={!isReady}
        sessionKey={`stack-game-${reloadNonce}`}
        title="Stack"
        progress={iframeLoaded ? 85 : 35}
        statusText="Loading Stack…"
        onRetry={handleReload}
        allowDismissWhenStalled={iframeLoaded}
        onDismissSlowLoad={() => setIsReady(true)}
      />
    </div>
  );
};
