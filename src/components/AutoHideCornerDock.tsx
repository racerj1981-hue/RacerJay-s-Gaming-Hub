import React, { useCallback, useEffect, useRef, useState } from 'react';

interface AutoHideCornerDockProps {
  ariaLabel: string;
  children: React.ReactNode;
  /** How long the dock stays visible on first mount before fading out (ms) */
  initialDelayMs?: number;
  /** Grace delay before fading back out after pointer leaves (ms) */
  leaveDelayMs?: number;
  /** Start completely hidden until the user hovers the bottom-left corner */
  startHidden?: boolean;
}

export const AutoHideCornerDock: React.FC<AutoHideCornerDockProps> = ({
  ariaLabel,
  children,
  initialDelayMs = 3000,
  leaveDelayMs = 600,
  startHidden = false,
}) => {
  const [visible, setVisible] = useState(!startHidden);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(
    (delayMs: number) => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!hoveredRef.current && !focusedRef.current) {
          setVisible(false);
        }
      }, delayMs);
    },
    [clearHideTimer]
  );

  useEffect(() => {
    if (startHidden) {
      clearHideTimer();
      if (!hoveredRef.current && !focusedRef.current) {
        setVisible(false);
      }
      return clearHideTimer;
    }
    setVisible(true);
    scheduleHide(initialDelayMs);
    return clearHideTimer;
  }, [startHidden, initialDelayMs, scheduleHide, clearHideTimer]);

  const handleMouseEnter = () => {
    hoveredRef.current = true;
    clearHideTimer();
    setVisible(true);
  };

  const handleMouseLeave = () => {
    hoveredRef.current = false;
    if (!focusedRef.current) {
      scheduleHide(leaveDelayMs);
    }
  };

  const handleFocus = () => {
    focusedRef.current = true;
    clearHideTimer();
    setVisible(true);
  };

  const handleBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    focusedRef.current = false;
    if (!hoveredRef.current) {
      scheduleHide(leaveDelayMs);
    }
  };

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      data-corner-dock-zone="bottom-left"
      data-corner-dock-visible={visible ? 'true' : 'false'}
      className="absolute bottom-0 left-0 z-20 p-3 pt-5 pr-5"
    >
      <div
        role="group"
        aria-label={ariaLabel}
        className={`flex items-center gap-1 rounded-xl bg-[#0b0b10]/88 backdrop-blur-md border border-white/10 p-1 shadow-lg transition-all duration-300 ease-out ${
          visible
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-1 pointer-events-none'
        }`}
      >
        {children}
      </div>
    </div>
  );
};
