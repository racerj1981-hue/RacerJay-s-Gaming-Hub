import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';
import { soundFx } from '../utils/sound';
import { formatPanicKeyBadge } from '../utils/timerUtils';

interface KeyboardShortcutsModalProps {
  open: boolean;
  panicKey: string;
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  label: string;
  detail: string;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  panicKey,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundFx.uiClose();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const panicBadge = formatPanicKeyBadge(panicKey);

  const hubShortcuts: ShortcutRow[] = [
    {
      keys: ['⌘', 'K'],
      label: 'Quick Command Launcher',
      detail: 'Jump to recent plays, search games, or switch accents',
    },
    {
      keys: ['/'],
      label: 'Filter Game Library',
      detail: 'Focus the library search bar instantly',
    },
    {
      keys: ['←', '→'],
      label: 'Cycle Spotlight Carousel',
      detail: 'Browse featured games on the Console home screen',
    },
    {
      keys: ['Shift', 'R'],
      label: 'Toggle Offline Synth Radio',
      detail: 'Start or pause background beats instantly from the hub',
    },
    {
      keys: ['Right-Click'],
      label: 'Game Quick Menu',
      detail: 'Right-click any game to pin, queue, set goals, edit playlists, or open its Dossier',
    },
    {
      keys: ['?'],
      label: 'Keyboard Shortcuts',
      detail: 'Open or close this quick reference sheet',
    },
    {
      keys: [panicBadge],
      label: 'Instant Stealth Disguise',
      detail: 'Toggle the working Study Calculator cover immediately',
    },
  ];

  const theaterShortcuts: ShortcutRow[] = [
    {
      keys: ['?'],
      label: 'Pit-Stop Telemetry & Controls',
      detail: 'Open Up Next switcher, Cinema Dim, Synth Radio, Notes & Quests',
    },
    {
      keys: ['Esc'],
      label: 'Close Overlay / Exit Fullscreen',
      detail: 'Dismiss Pit-Stop, Game Switcher, or native fullscreen',
    },
    {
      keys: [panicBadge],
      label: 'Mid-Game Stealth Switch',
      detail: 'Auto-pauses gameplay and switches to Study Calculator',
    },
  ];

  const toolsShortcuts: ShortcutRow[] = [
    {
      keys: ['Space'],
      label: 'F1 Start Lights Reflex Launch',
      detail: 'Start sequence or launch the instant all 5 red lights cut out',
    },
    {
      keys: ['Shift', 'R'],
      label: 'Instant Synth Radio Toggle',
      detail: 'Play or pause offline background beats from anywhere on the hub',
    },
  ];

  const handleClose = () => {
    soundFx.uiClose();
    onClose();
  };

  const renderGroup = (title: string, rows: ShortcutRow[]) => (
    <div className="space-y-2">
      <div className="text-[11px] font-display font-bold uppercase tracking-[0.14em] text-[var(--hub-accent-bright)]">
        {title}
      </div>
      <div className="rounded-2xl bg-white/[0.025] border border-white/[0.07] divide-y divide-white/[0.06]">
        {rows.map((row) => (
          <div
            key={`${title}-${row.label}`}
            className="flex items-center justify-between gap-4 px-3.5 py-2.5"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white leading-tight">{row.label}</div>
              <div className="text-xs text-zinc-400 mt-0.5">{row.detail}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {row.keys.map((keyLabel, idx) => (
                <kbd
                  key={`${row.label}-${idx}`}
                  className="hub-keycap min-w-[28px] h-7 px-2 rounded-lg font-mono-num text-[11px] font-bold text-white inline-flex items-center justify-center"
                >
                  {keyLabel}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard Shortcuts"
    >
      <div
        className="w-full max-w-lg rounded-3xl hub-cabinet overflow-hidden hub-pop-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: 'linear-gradient(90deg, var(--hub-red), var(--hub-accent), transparent)',
          }}
        />

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08] hub-carbon-strip">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl hub-crimson-cta text-white flex items-center justify-center shrink-0">
              <Keyboard className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white leading-tight">
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-zinc-400">
                Fast console controls across the hub and Game Theater
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Keyboard Shortcuts"
            className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {renderGroup('Hub Navigation', hubShortcuts)}
          {renderGroup('Inside Game Theater', theaterShortcuts)}
          {renderGroup('Console Tools', toolsShortcuts)}
        </div>

        <div className="px-5 py-3 border-t border-white/[0.07] bg-black/40 flex items-center justify-between text-[11px] text-zinc-500">
          <span>Tip: Bind any custom Panic Key in Stealth or Settings.</span>
          <span className="font-mono-num">ESC Close</span>
        </div>
      </div>
    </div>
  );
};
