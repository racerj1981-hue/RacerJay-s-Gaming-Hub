import React, { useEffect, useState } from 'react';
import { Check, EyeOff, Keyboard, Plus, ShieldCheck, Volume2, X } from 'lucide-react';
import { CLOAK_PRESETS, GAMES_CATALOG } from '../data/catalog';
import { soundFx } from '../utils/sound';
import { formatPanicKeyBadge, validatePanicKeyCandidate } from '../utils/timerUtils';
import { BrandEmblem } from './BrandEmblem';

interface StealthCenterProps {
  activePresetId: string;
  panicKey: string;
  onSelectPreset: (presetId: string) => void;
  onChangePanicKey: (key: string) => void;
  onActivateStealth: () => void;
}

const PANIC_OPTIONS = [
  { key: '`', badge: '~ `', label: 'Backtick / Tilde', hint: 'Top-left corner of keyboard' },
  { key: 'F2', badge: 'F2', label: 'F2 Function Key', hint: 'Single top-row tap' },
  { key: '\\', badge: '\\', label: 'Backslash', hint: 'Above Enter key' },
];

export const StealthCenter: React.FC<StealthCenterProps> = ({
  activePresetId,
  panicKey,
  onSelectPreset,
  onChangePanicKey,
  onActivateStealth,
}) => {
  const activePreset = CLOAK_PRESETS.find((p) => p.id === activePresetId) ?? CLOAK_PRESETS[0];
  const [recordingCustomKey, setRecordingCustomKey] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<string | null>(null);

  const isPresetPanicKey = PANIC_OPTIONS.some((opt) => opt.key === panicKey);

  useEffect(() => {
    if (!recordingCustomKey) return;
    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        soundFx.uiClose();
        setRecordingCustomKey(false);
        setKeyFeedback(null);
        return;
      }
      const res = validatePanicKeyCandidate(e.key);
      if (!res.valid) {
        soundFx.hit();
        setKeyFeedback(res.reason ?? 'Choose another key for stealth panic.');
        return;
      }
      soundFx.uiCopy();
      onChangePanicKey(res.key);
      setRecordingCustomKey(false);
      setKeyFeedback(null);
    };
    window.addEventListener('keydown', onCaptureKey, true);
    return () => window.removeEventListener('keydown', onCaptureKey, true);
  }, [recordingCustomKey, onChangePanicKey]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-[0.18em] text-[var(--hub-accent-bright)]">
            <span>Privacy &amp; Cloak</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="text-zinc-400">Instant Disguise</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
            Stealth &amp; Privacy
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Disguise your browser tab in one click or swap the entire screen to an offline scientific calculator with your panic key.
          </p>
        </div>

        <button
          type="button"
          onClick={onActivateStealth}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer whitespace-nowrap"
        >
          <EyeOff className="w-4 h-4" />
          Activate Stealth Disguise
        </button>
      </div>

      {/* Live Browser Tab Cloak Studio */}
      <section className="relative rounded-3xl hub-card-glass overflow-hidden">
        <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 z-10 pointer-events-none" />
        {/* Realistic Browser Window Chrome Preview */}
        <div className="px-6 pt-5 pb-0 border-b border-white/[0.07] bg-[#08080d]">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div>
              <h2 className="font-display text-lg text-white">Browser Tab Cloak</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Live preview of how this tab appears in your browser strip.
              </p>
            </div>
            <span className="text-xs font-mono-num text-zinc-400">
              Active preset: <strong className="text-[var(--hub-accent-bright)]">{activePreset.label}</strong>
            </span>
          </div>

          {/* Chrome-Style Tab Bar Simulator */}
          <div
            aria-label="Live browser tab preview"
            className="flex items-end gap-1.5 pt-2 px-3 rounded-t-2xl bg-[#12121a] border-x border-t border-white/[0.08] overflow-x-auto no-scrollbar"
          >
            {/* Traffic Lights */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 pb-3 shrink-0" aria-hidden="true">
              <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
              <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
              <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
            </div>

            {/* Active Disguised Tab */}
            <div className="flex items-center gap-2.5 bg-[#1e1e29] border-x border-t border-white/12 rounded-t-xl px-4 py-2.5 min-w-[230px] max-w-[300px] shadow-md">
              {activePreset.id === 'none' ? (
                <BrandEmblem size={16} className="rounded shrink-0" />
              ) : (
                <span
                  className="w-4 h-4 rounded text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: activePreset.faviconBg }}
                >
                  {activePreset.faviconSymbol}
                </span>
              )}
              <span className="text-xs text-white truncate flex-1 font-medium">
                {activePreset.tabTitle}
              </span>
              <X className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
            </div>

            {/* Secondary Inactive Tab Placeholder */}
            <div
              aria-hidden="true"
              className="hidden sm:flex items-center gap-2 px-3.5 py-2.5 text-zinc-500 text-xs shrink-0"
            >
              <span>New Tab</span>
              <Plus className="w-3.5 h-3.5 ml-2" />
            </div>
          </div>
        </div>

        {/* Preset Cards */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {CLOAK_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                aria-pressed={active}
                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-2.5 hover:-translate-y-0.5 ${
                  active
                    ? 'border-[var(--hub-accent-border)] bg-white/[0.065] shadow-[0_16px_32px_-14px_rgba(var(--hub-accent-glow),0.55),inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'border-white/[0.08] bg-white/[0.025] hover:border-white/22 hover:bg-white/[0.055]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {preset.id === 'none' ? (
                      <BrandEmblem size={30} className="rounded-lg shrink-0" />
                    ) : (
                      <span
                        className="w-7 h-7 rounded-lg text-white font-bold text-xs flex items-center justify-center shrink-0 shadow"
                        style={{ backgroundColor: preset.faviconBg }}
                      >
                        {preset.faviconSymbol}
                      </span>
                    )}
                    <span className="font-display font-bold text-sm text-white truncate">
                      {preset.label}
                    </span>
                  </div>
                  {active && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--hub-accent-bright)] shrink-0">
                      <Check className="w-3.5 h-3.5" /> Active
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-zinc-300 truncate">{preset.tabTitle}</p>
                <p className="text-xs text-zinc-400 leading-relaxed">{preset.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Mechanical Panic Key Selector */}
      <section className="relative rounded-3xl hub-card-glass overflow-hidden p-6 space-y-4">
        <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
        <div className="flex items-center gap-2.5">
          <Keyboard className="w-5 h-5 text-[var(--hub-accent-bright)]" />
          <div>
            <h2 className="font-display text-lg text-white leading-tight">Instant Panic Key</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Press this key anywhere on the hub or mid-game to pause immediately and switch to the Desmos Calculator disguise.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
          {PANIC_OPTIONS.map((opt) => {
            const selected = !recordingCustomKey && panicKey === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  soundFx.uiClick();
                  setRecordingCustomKey(false);
                  setKeyFeedback(null);
                  onChangePanicKey(opt.key);
                }}
                aria-pressed={selected}
                className={`p-4 rounded-2xl border text-left flex items-center gap-4 transition-all cursor-pointer hover:-translate-y-0.5 ${
                  selected
                    ? 'border-[var(--hub-accent-border)] bg-white/[0.065] shadow-[0_16px_32px_-14px_rgba(var(--hub-accent-glow),0.55),inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'border-white/[0.08] bg-white/[0.025] hover:border-white/22 hover:bg-white/[0.055]'
                }`}
              >
                <span
                  className={`w-11 h-11 rounded-xl font-mono-num text-sm font-bold flex items-center justify-center shrink-0 ${
                    selected ? 'hub-crimson-cta text-white' : 'hub-keycap text-[var(--hub-accent-bright)]'
                  }`}
                >
                  {opt.badge}
                </span>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-white truncate flex items-center gap-2">
                    <span>{opt.label}</span>
                  </div>
                  <div className="text-xs text-zinc-400 truncate mt-0.5">
                    {selected ? 'Active panic trigger' : opt.hint}
                  </div>
                </div>
              </button>
            );
          })}

          {/* 4th Card: Custom Panic Key Binder */}
          <button
            type="button"
            data-custom-panic-card="true"
            data-panic-key={panicKey}
            onClick={() => {
              soundFx.uiClick();
              setKeyFeedback(null);
              setRecordingCustomKey((prev) => !prev);
            }}
            aria-pressed={recordingCustomKey || !isPresetPanicKey}
            className={`p-4 rounded-2xl border text-left flex items-center gap-4 transition-all cursor-pointer ${
              recordingCustomKey
                ? 'border-[var(--hub-accent-bright)] bg-[var(--hub-accent)]/15 shadow-[0_0_26px_-8px_rgba(var(--hub-accent-glow),0.75)]'
                : !isPresetPanicKey
                ? 'border-[var(--hub-accent-border)] bg-white/[0.06] shadow-[0_14px_30px_-14px_rgba(var(--hub-accent-glow),0.5)]'
                : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
            }`}
          >
            <span
              className={`min-w-11 h-11 px-2 rounded-xl font-mono-num text-xs font-bold flex items-center justify-center shrink-0 ${
                recordingCustomKey || !isPresetPanicKey
                  ? 'hub-crimson-cta text-white'
                  : 'hub-keycap text-[var(--hub-accent-bright)]'
              }`}
            >
              {recordingCustomKey ? '…' : !isPresetPanicKey ? formatPanicKeyBadge(panicKey) : 'Key'}
            </span>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold text-white truncate">
                {recordingCustomKey ? 'Listening…' : 'Custom Key'}
              </div>
              <div className="text-xs text-zinc-400 truncate mt-0.5">
                {recordingCustomKey
                  ? 'Press any key (Esc cancels)'
                  : !isPresetPanicKey
                  ? `Bound to ${formatPanicKeyBadge(panicKey)}`
                  : 'Bind F1–F12 or any key'}
              </div>
            </div>
          </button>
        </div>

        {keyFeedback && (
          <p role="alert" className="text-xs text-rose-300 font-medium pt-0.5">
            {keyFeedback}
          </p>
        )}
      </section>

      {/* Hairline-Divided Local Architecture Summary */}
      <section className="rounded-3xl hub-card-glass overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
        {[
          {
            icon: ShieldCheck,
            title: 'Locally Hosted Games',
            detail: `All ${GAMES_CATALOG.length} games run directly from this app with zero external game embeds or third-party iframe blocklists.`,
          },
          {
            icon: Volume2,
            title: 'Self-Contained Audio',
            detail:
              'Arcade sound effects are synthesized locally via Web Audio oscillators with no external CDN fetches.',
          },
          {
            icon: EyeOff,
            title: 'Zero-Latency Disguise',
            detail:
              'Activating Stealth immediately pauses your active session and renders a clean scientific calculator.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="p-6 space-y-2">
              <div className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-[var(--hub-accent-bright)] shrink-0" />
                <h3 className="font-display text-sm font-bold text-white">{item.title}</h3>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">{item.detail}</p>
            </div>
          );
        })}
      </section>
    </div>
  );
};
