import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  Check,
  Copy,
  Download,
  FolderSync,
  Gamepad2,
  HardDrive,
  KeyRound,
  LayoutGrid,
  Monitor,
  Palette,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Unlink,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CLOAK_PRESETS } from '../data/catalog';
import {
  CornerDockAutoHideMode,
  GameSortPreference,
  GridDensity,
  HubAccentId,
  HubPreferences,
  HubSaveData,
  HubTheme,
} from '../types';
import { formatDurationExact } from '../utils/activityStats';
import { formatLastSavedLabel } from '../utils/localAutoSave';
import { HUB_ACCENT_PRESETS } from '../utils/preferences';
import { encodeSaveCode } from '../utils/saveCode';
import { soundFx } from '../utils/sound';
import { computeLevelFromXp } from '../utils/storage';
import { formatPanicKeyBadge, validatePanicKeyCandidate } from '../utils/timerUtils';

export type SettingsTab = 'all' | 'appearance' | 'gameplay' | 'audio' | 'data';

interface SettingsSectionProps {
  save: HubSaveData;
  initialTab?: SettingsTab;
  storagePersisted: boolean;
  linkedFileName: string | null;
  fileBackupSupported: boolean;
  onLinkComputerFile: () => void;
  onUnlinkComputerFile: () => void;
  onChangeTheme: (theme: HubTheme) => void;
  onUpdatePreferences: (patch: Partial<HubPreferences>) => void;
  onOpenStealth?: () => void;
  onResetPreferences: () => void;
  onToggleQuietLeveling: () => void;
  onToggleSound: () => void;
  onSelectCloakPreset: (presetId: string) => void;
  onChangePanicKey: (key: string) => void;
  onExportSave: () => void;
  onImportSaveFile: (file: File) => void;
  onApplySaveCode: (code: string) => { ok: boolean; message: string };
  onResetAll: () => void;
  importFeedback: string | null;
}

const PANIC_KEY_OPTIONS: Array<{ key: string; label: string }> = [
  { key: '`', label: 'Backtick (`)' },
  { key: 'F2', label: 'F2' },
  { key: '\\', label: 'Backslash (\\)' },
];

interface ToggleRowProps {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  id,
  title,
  description,
  checked,
  disabled = false,
  onChange,
}) => (
  <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
    <div className="min-w-0 space-y-0.5">
      <label
        htmlFor={id}
        className={`block text-sm font-semibold ${disabled ? 'text-zinc-500' : 'text-zinc-100'} cursor-pointer`}
      >
        {title}
      </label>
      <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        checked
          ? 'border-transparent bg-[var(--hub-accent)]'
          : 'border-white/15 bg-white/[0.08] hover:bg-white/[0.14]'
      }`}
    >
      <span className="sr-only">{title}</span>
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  save,
  initialTab = 'appearance',
  storagePersisted,
  linkedFileName,
  fileBackupSupported,
  onLinkComputerFile,
  onUnlinkComputerFile,
  onChangeTheme,
  onUpdatePreferences,
  onOpenStealth,
  onResetPreferences,
  onToggleQuietLeveling,
  onToggleSound,
  onSelectCloakPreset,
  onChangePanicKey,
  onExportSave,
  onImportSaveFile,
  onApplySaveCode,
  onResetAll,
  importFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveCodeInput, setSaveCodeInput] = useState('');
  const [codeCopied, setCodeCopied] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [recordingPanicKey, setRecordingPanicKey] = useState(false);
  const [panicKeyError, setPanicKeyError] = useState<string | null>(null);
  const copyCodeTimerRef = useRef<number | null>(null);

  const isPresetPanicKey = PANIC_KEY_OPTIONS.some((opt) => opt.key === save.panicKey);

  useEffect(() => {
    return () => {
      if (copyCodeTimerRef.current !== null) {
        window.clearTimeout(copyCodeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!recordingPanicKey) return;
    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        soundFx.uiClose();
        setRecordingPanicKey(false);
        setPanicKeyError(null);
        return;
      }
      const res = validatePanicKeyCandidate(e.key);
      if (!res.valid) {
        soundFx.hit();
        setPanicKeyError(res.reason ?? 'Choose another key for stealth panic.');
        return;
      }
      soundFx.uiCopy();
      onChangePanicKey(res.key);
      setRecordingPanicKey(false);
      setPanicKeyError(null);
    };
    window.addEventListener('keydown', onCapture, true);
    return () => window.removeEventListener('keydown', onCapture, true);
  }, [recordingPanicKey, onChangePanicKey]);

  const prefs = save.preferences;
  const lvl = computeLevelFromXp(save.xp);
  const scoredTitles = Object.values(save.highScores).filter((v) => typeof v === 'number' && v > 0).length;
  const savedLevelCount = Object.values(save.gameLevels).filter(
    (p) => p && (p.highestLevel > 1 || (p.completedLevels?.length ?? 0) > 0)
  ).length;
  const lastSavedText = formatLastSavedLabel(save.lastSavedAt);
  const totalPlayFormatted = formatDurationExact(save.totalPlaySeconds);
  const generatedCode = useMemo(() => encodeSaveCode(save), [save]);

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'appearance', label: 'Appearance' },
    { id: 'gameplay', label: 'Gameplay' },
    { id: 'audio', label: 'Audio' },
    { id: 'data', label: 'Stealth & Saves' },
    { id: 'all', label: 'View All' },
  ];

  const showAppearance = activeTab === 'all' || activeTab === 'appearance';
  const showGameplay = activeTab === 'all' || activeTab === 'gameplay';
  const showAudio = activeTab === 'all' || activeTab === 'audio';
  const showData = activeTab === 'all' || activeTab === 'data';

  const handleCopySaveCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      soundFx.uiCopy();
      setCodeCopied(true);
      if (copyCodeTimerRef.current !== null) {
        window.clearTimeout(copyCodeTimerRef.current);
      }
      copyCodeTimerRef.current = window.setTimeout(() => setCodeCopied(false), 2200);
    } catch {
      soundFx.uiClick();
      setCodeFeedback({ ok: true, message: 'Select and copy your Save Code from the box below.' });
    }
  };

  const handleRestoreSaveCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onApplySaveCode(saveCodeInput);
    setCodeFeedback(res);
    if (res.ok) {
      setSaveCodeInput('');
    }
  };

  const gridDensityOptions: Array<{ id: GridDensity; label: string; hint: string }> = [
    { id: 'large', label: 'Large', hint: '3 per row' },
    { id: 'comfortable', label: 'Balanced', hint: '4 per row' },
    { id: 'compact', label: 'Compact', hint: '5 per row' },
  ];

  const cornerDockOptions: Array<{ id: CornerDockAutoHideMode; label: string; hint: string }> = [
    { id: 'fast', label: 'Fast', hint: '1.5s' },
    { id: 'normal', label: 'Normal', hint: '3s' },
    { id: 'relaxed', label: 'Relaxed', hint: '5s' },
    { id: 'hover-only', label: 'Hover Only', hint: 'Hidden' },
  ];

  const sortOptions: Array<{ id: GameSortPreference; label: string }> = [
    { id: 'featured', label: 'Featured' },
    { id: 'most-played', label: 'Most Played' },
    { id: 'top-score', label: 'Top Score' },
    { id: 'alphabetical', label: 'A–Z' },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Section Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-[0.16em] text-[var(--hub-accent-bright)]">
            <Sliders className="w-3.5 h-3.5" />
            <span>Preferences</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
            Settings
          </h1>
          <p className="text-sm text-zinc-400">
            Tailor layout density, colors, motion, audio volume, in-game overlays, and save backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 max-w-full">
          <div
            role="tablist"
            aria-label="Filter settings categories"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl hub-recessed-well max-w-full"
          >
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (!active) {
                      soundFx.uiNav();
                      setActiveTab(tab.id);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'hub-segment-active text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetPreferences}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* APPEARANCE & DISPLAY                                              */}
      {/* ================================================================= */}
      {showAppearance && (
        <div className="space-y-4">
          {/* Console Layout Style */}
          <section className="relative rounded-3xl hub-card-glass overflow-hidden p-6 space-y-5">
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
            <div className="flex items-center gap-2.5">
              <Monitor className="w-5 h-5 text-[var(--hub-accent-bright)]" />
              <div>
                <h2 className="font-display text-lg text-white leading-tight">Console Layout</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Switch between the full-bleed Console Home gallery and the 3-column Command Deck.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                aria-pressed={save.theme === 'amber'}
                onClick={() => onChangeTheme('amber')}
                className={`text-left rounded-2xl p-5 border transition-all cursor-pointer space-y-4 hover:-translate-y-0.5 ${
                  save.theme === 'amber'
                    ? 'border-[var(--hub-accent)] bg-white/[0.05] shadow-[0_16px_36px_-16px_var(--hub-cta-shadow),inset_0_1px_0_rgba(255,255,255,0.1)]'
                    : 'border-white/[0.09] bg-black/45 hover:border-white/25'
                }`}
              >
                <div aria-hidden="true" className="h-20 rounded-xl bg-[#07070c] border border-white/10 p-2.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-3 rounded" style={{ background: 'var(--hub-cta-grad)' }} />
                      <div className="h-1.5 w-14 rounded bg-white/20" />
                    </div>
                    <div className="flex gap-1.5">
                      <div className="h-1.5 w-6 rounded bg-[var(--hub-accent)]" />
                      <div className="h-1.5 w-6 rounded bg-white/15" />
                      <div className="h-1.5 w-6 rounded bg-white/15" />
                    </div>
                  </div>
                  <div className="h-5 w-full rounded-md bg-white/[0.07] border border-white/10" />
                  <div className="grid grid-cols-4 gap-1.5 flex-1">
                    <div className="rounded bg-white/14 ring-1 ring-[#fde047]/80" />
                    <div className="rounded bg-white/10" />
                    <div className="rounded bg-white/10" />
                    <div className="rounded bg-white/10" />
                  </div>
                </div>
                <div>
                  <div className="font-display font-bold text-base text-white flex items-center justify-between">
                    <span>Console Home</span>
                    {save.theme === 'amber' && (
                      <span className="text-xs font-semibold text-[var(--hub-accent-bright)] inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    Full-bleed stage with top glass navigation, featured spotlight, and spacious game gallery.
                  </p>
                </div>
              </button>

              <button
                type="button"
                aria-pressed={save.theme === 'midnight'}
                onClick={() => onChangeTheme('midnight')}
                className={`text-left rounded-2xl p-5 border transition-all cursor-pointer space-y-4 hover:-translate-y-0.5 ${
                  save.theme === 'midnight'
                    ? 'border-[var(--hub-accent)] bg-white/[0.05] shadow-[0_16px_36px_-16px_var(--hub-cta-shadow),inset_0_1px_0_rgba(255,255,255,0.1)]'
                    : 'border-white/[0.09] bg-black/45 hover:border-white/25'
                }`}
              >
                <div aria-hidden="true" className="h-20 rounded-xl bg-[#050508] border border-white/10 p-2.5 flex gap-2">
                  <div className="w-9 rounded-lg bg-[#111018] border border-white/10 p-1.5 flex flex-col gap-1">
                    <div className="h-2 w-full rounded bg-[var(--hub-accent)]" />
                    <div className="h-1.5 w-full rounded bg-white/12" />
                    <div className="h-1.5 w-full rounded bg-white/12" />
                  </div>
                  <div className="flex-1 rounded-lg bg-[#0b0a10] border border-white/10 p-1.5 grid grid-cols-4 gap-1">
                    <div className="rounded bg-white/10" />
                    <div className="rounded bg-white/10" />
                    <div className="rounded bg-white/10" />
                    <div className="rounded bg-white/10" />
                  </div>
                  <div className="w-11 rounded-lg bg-[#111018] border border-white/10 p-1.5 flex flex-col gap-1">
                    <div className="h-3 w-full rounded bg-white/12" />
                    <div className="h-4 w-full rounded bg-white/10" />
                  </div>
                </div>
                <div>
                  <div className="font-display font-bold text-base text-white flex items-center justify-between">
                    <span>Command Deck</span>
                    {save.theme === 'midnight' && (
                      <span className="text-xs font-semibold text-[var(--hub-accent-bright)] inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    3-column workstation with pinned left navigation, quick search bar, and Today’s Pick rail.
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Accent Color & Grid Density */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-3xl hub-card-glass p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Palette className="w-5 h-5 text-[var(--hub-accent-bright)]" />
                  <div>
                    <h2 className="font-display text-lg text-white leading-tight">Accent Color</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Personalize buttons and studio glow across all 9 hub themes.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Accent color theme">
                {HUB_ACCENT_PRESETS.map((preset) => {
                  const selected = prefs.accent === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        soundFx.uiClick();
                        onUpdatePreferences({ accent: preset.id as HubAccentId });
                      }}
                      className={`group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-white/[0.085] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                          : 'border-white/[0.08] bg-black/45 text-zinc-300 hover:border-white/20 hover:bg-white/[0.04] hover:text-white'
                      }`}
                      style={
                        selected
                          ? {
                              borderColor: `${preset.swatchTo}aa`,
                              boxShadow: `inset 0 1px 0 rgba(255,255,255,0.16), 0 10px 24px -12px ${preset.swatchFrom}99`,
                            }
                          : undefined
                      }
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-4.5 h-4.5 rounded-full shrink-0 ring-1 ring-white/30 transition-transform duration-200 group-hover:scale-110"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatchFrom}, ${preset.swatchTo})`,
                            boxShadow: selected
                              ? `0 0 14px ${preset.swatchFrom}cc`
                              : `0 0 8px ${preset.swatchFrom}55`,
                          }}
                        />
                        <span className="text-xs font-semibold truncate">{preset.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl hub-card-glass p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <LayoutGrid className="w-5 h-5 text-[var(--hub-accent-bright)]" />
                <div>
                  <h2 className="font-display text-lg text-white leading-tight">Game Library Grid Size</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Choose larger cover artwork or a tighter grid to browse more games without scrolling.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Game library grid size">
                {gridDensityOptions.map((opt) => {
                  const selected = prefs.gridDensity === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        soundFx.uiNav();
                        onUpdatePreferences({ gridDensity: opt.id });
                      }}
                      className={`px-3 py-3 rounded-xl border text-center transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                          : 'border-white/[0.08] bg-black/40 text-zinc-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="font-mono-num text-[11px] text-zinc-400 mt-0.5">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Visual & Motion Toggles */}
          <section className="rounded-3xl hub-card-glass p-6 space-y-3">
            <div className="pb-1">
              <h2 className="font-display text-lg text-white leading-tight">Visuals &amp; Motion</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Fine-tune visual flair, home screen banners, and motion comfort.
              </p>
            </div>
            <div className="divide-y divide-white/[0.07]">
              <ToggleRow
                id="pref-show-spotlight"
                title="Featured Spotlight Banner"
                description="Show the large featured game showcase at the top of the Games page. Turn off to jump straight to the game grid."
                checked={prefs.showSpotlight}
                onChange={(next) => {
                  soundFx.uiToggle(next);
                  onUpdatePreferences({ showSpotlight: next });
                }}
              />
              <ToggleRow
                id="pref-auto-cycle"
                title="Auto-Cycle Featured Spotlight"
                description="Automatically rotate through featured games every few seconds while idle."
                checked={prefs.autoCycleSpotlight}
                disabled={!prefs.showSpotlight || prefs.reducedMotion}
                onChange={(next) => {
                  soundFx.uiToggle(next);
                  onUpdatePreferences({ autoCycleSpotlight: next });
                }}
              />
              <ToggleRow
                id="pref-card-tilt"
                title="3D Card Tilt & Foil Highlight"
                description="Subtle cursor-tracking tilt and specular highlight when hovering game covers."
                checked={prefs.cardTiltEnabled}
                disabled={prefs.reducedMotion}
                onChange={(next) => {
                  soundFx.uiToggle(next);
                  onUpdatePreferences({ cardTiltEnabled: next });
                }}
              />
              <ToggleRow
                id="pref-ambient-effects"
                title="Ambient Background Effects"
                description="Display rising studio embers and atmospheric glow behind the hub."
                checked={prefs.ambientEffects}
                onChange={(next) => {
                  soundFx.uiToggle(next);
                  onUpdatePreferences({ ambientEffects: next });
                }}
              />
              <ToggleRow
                id="pref-reduced-motion"
                title="Reduced Motion"
                description="Disable decorative animations and card hover motion for a calmer, instant-response interface."
                checked={prefs.reducedMotion}
                onChange={(next) => {
                  soundFx.uiToggle(next);
                  onUpdatePreferences({ reducedMotion: next });
                }}
              />
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* GAMEPLAY & IN-GAME EXPERIENCE                                     */}
      {/* ================================================================= */}
      {showGameplay && (
        <section className="rounded-3xl hub-card-glass p-6 space-y-6">
          <div className="flex items-center gap-2.5">
            <Gamepad2 className="w-5 h-5 text-[var(--hub-accent-bright)]" />
            <div>
              <h2 className="font-display text-lg text-white leading-tight">Gameplay &amp; Library</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Control in-game corner bars, default sorting, and unobtrusive leveling alerts.
              </p>
            </div>
          </div>

          {/* Bottom-Left Server Bar Auto-Hide Speed */}
          <div className="space-y-2.5">
            <div>
              <div className="text-sm font-semibold text-zinc-100">In-Game Corner Bar Auto-Hide</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                How quickly the bottom-left server switcher disappears inside Dirtillion, Scritchy Scratchy, Shiesty, and OvO. Hovering the bottom-left corner always brings it back.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="Corner bar auto-hide timing">
              {cornerDockOptions.map((opt) => {
                const selected = prefs.cornerDockAutoHide === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      soundFx.uiClick();
                      onUpdatePreferences({ cornerDockAutoHide: opt.id });
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                      selected
                        ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                        : 'border-white/[0.08] bg-black/40 text-zinc-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="font-mono-num text-[11px] text-zinc-400 mt-0.5">{opt.hint}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Default Library Sort */}
          <div className="space-y-2.5 pt-4 border-t border-white/[0.07]">
            <div>
              <div className="text-sm font-semibold text-zinc-100">Default Library Sort Order</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Automatically order the Game Library by your preferred sorting mode whenever you open the hub.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="Default library sort order">
              {sortOptions.map((opt) => {
                const selected = prefs.defaultSortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      soundFx.uiNav();
                      onUpdatePreferences({ defaultSortMode: opt.id });
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      selected
                        ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                        : 'border-white/[0.08] bg-black/40 text-zinc-300 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quiet Leveling */}
          <div className="pt-4 border-t border-white/[0.07]">
            <ToggleRow
              id="pref-quiet-leveling"
              title="Quiet Leveling"
              description="Hide top-bar level meters, XP popups, rank-up ribbons, and level chimes while still saving your XP quietly in Profile."
              checked={save.quietLeveling}
              onChange={() => onToggleQuietLeveling()}
            />
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* AUDIO & SOUND CONTROLS                                            */}
      {/* ================================================================= */}
      {showAudio && (
        <section className="rounded-3xl hub-card-glass p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {save.soundEnabled ? (
                <Volume2 className="w-5 h-5 text-[var(--hub-accent-bright)]" />
              ) : (
                <VolumeX className="w-5 h-5 text-zinc-500" />
              )}
              <div>
                <h2 className="font-display text-lg text-white leading-tight">Audio &amp; UI Sounds</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Control website clicks, hover feedback, and master game mute state.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={save.soundEnabled}
                onClick={onToggleSound}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  save.soundEnabled
                    ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                    : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300'
                }`}
              >
                {save.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                )}
                {save.soundEnabled ? 'Master Audio: On' : 'Master Audio: Muted'}
              </button>
              <button
                type="button"
                disabled={!save.soundEnabled || prefs.uiVolume === 0}
                onClick={() => soundFx.uiPreview()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                Test Sound
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="pref-ui-volume" className="text-sm font-semibold text-zinc-100">
                UI Sound Volume
              </label>
              <span className="font-mono-num text-xs font-bold text-[var(--hub-accent-bright)]">
                {save.soundEnabled ? `${prefs.uiVolume}%` : 'Muted'}
              </span>
            </div>
            <input
              id="pref-ui-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={!save.soundEnabled}
              value={prefs.uiVolume}
              onChange={(e) => {
                const nextVol = Number(e.target.value);
                soundFx.uiVolume = nextVol;
                onUpdatePreferences({ uiVolume: nextVol });
              }}
              className="w-full h-2 rounded-full appearance-none bg-white/10 accent-[var(--hub-accent)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            />
          </div>

          <div className="pt-2 border-t border-white/[0.07]">
            <ToggleRow
              id="pref-hover-sounds"
              title="Game Card Hover Sounds"
              description="Play a subtle crystalline tick when gliding your cursor across game covers."
              checked={prefs.hoverSounds}
              disabled={!save.soundEnabled || prefs.uiVolume === 0}
              onChange={(next) => {
                soundFx.hoverSoundsEnabled = next;
                soundFx.uiToggle(next);
                onUpdatePreferences({ hoverSounds: next });
              }}
            />
          </div>
        </section>
      )}

      {/* ================================================================= */}
      {/* PRIVACY, STEALTH SHORTCUTS & SAVE DATA                            */}
      {/* ================================================================= */}
      {showData && (
        <div className="space-y-4">
          {/* Quick Stealth & Panic Key */}
          <section className="rounded-3xl hub-card-glass p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-[var(--hub-accent-bright)]" />
                <div>
                  <h2 className="font-display text-lg text-white leading-tight">Quick Stealth &amp; Panic Key</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Adjust your browser tab disguise and instant panic hotkey without leaving Settings.
                  </p>
                </div>
              </div>
              {onOpenStealth && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiNav();
                    onOpenStealth();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-semibold text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  Open Stealth Studio →
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label htmlFor="pref-cloak-preset" className="block text-xs font-semibold text-zinc-300">
                  Browser Tab Cloak
                </label>
                <select
                  id="pref-cloak-preset"
                  value={save.cloakPresetId}
                  onChange={(e) => {
                    soundFx.uiClick();
                    onSelectCloakPreset(e.target.value);
                  }}
                  className="w-full h-10 rounded-xl bg-black/60 border border-white/[0.12] focus:border-[var(--hub-accent)] focus:outline-none px-3 text-xs font-semibold text-white cursor-pointer"
                >
                  {CLOAK_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id} className="bg-[#0e0e14] text-white">
                      {preset.label} — {preset.tabTitle}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-zinc-300">Instant Panic Key</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Panic hotkey">
                  {PANIC_KEY_OPTIONS.map((opt) => {
                    const active = !recordingPanicKey && save.panicKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => {
                          soundFx.uiClick();
                          setRecordingPanicKey(false);
                          setPanicKeyError(null);
                          onChangePanicKey(opt.key);
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-xs font-mono-num font-bold transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                            : 'border-white/[0.08] bg-black/40 text-zinc-400 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    role="radio"
                    data-settings-custom-panic="true"
                    aria-checked={recordingPanicKey || !isPresetPanicKey}
                    onClick={() => {
                      soundFx.uiClick();
                      setPanicKeyError(null);
                      setRecordingPanicKey((prev) => !prev);
                    }}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-mono-num font-bold transition-all cursor-pointer whitespace-nowrap truncate ${
                      recordingPanicKey
                        ? 'border-[var(--hub-accent-bright)] bg-[var(--hub-accent)]/20 text-white'
                        : !isPresetPanicKey
                        ? 'border-[var(--hub-accent)] bg-white/[0.08] text-white'
                        : 'border-white/[0.08] bg-black/40 text-zinc-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {recordingPanicKey
                      ? 'Press key…'
                      : !isPresetPanicKey
                      ? `Custom (${formatPanicKeyBadge(save.panicKey)})`
                      : 'Custom…'}
                  </button>
                </div>
                {panicKeyError && (
                  <p role="alert" className="text-[11px] text-rose-300 font-medium">
                    {panicKeyError}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Automatic Computer Save & Backups */}
          <section className="rounded-3xl hub-card-glass p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
                  <HardDrive className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="space-y-0.5">
                  <h2 className="font-display text-lg text-white leading-tight">
                    Automatic Computer Save
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed max-w-xl">
                    Every level, high score, playtime stat, favorite, and preference saves automatically to this computer’s browser storage and IndexedDB backup. No sign-in or account required.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-emerald-300 font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{lastSavedText}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="text-zinc-400">
                  {storagePersisted ? 'Persistent storage granted' : 'Dual local backup active'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-white/[0.08] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
              <div className="py-3 sm:pr-4">
                <div className="text-[11px] font-medium text-zinc-400">Rank &amp; XP</div>
                <div className="font-mono-num tabular-nums text-sm font-bold text-white mt-0.5">
                  LVL {lvl.level}{' '}
                  <span className="text-zinc-400 font-normal">({save.xp.toLocaleString()} XP)</span>
                </div>
              </div>
              <div className="py-3 sm:px-4">
                <div className="text-[11px] font-medium text-zinc-400">Saved Game Levels</div>
                <div className="font-mono-num tabular-nums text-sm font-bold text-white mt-0.5">
                  {savedLevelCount} {savedLevelCount === 1 ? 'game' : 'games'}
                </div>
              </div>
              <div className="py-3 sm:px-4">
                <div className="text-[11px] font-medium text-zinc-400">Personal Bests</div>
                <div className="font-mono-num tabular-nums text-sm font-bold text-white mt-0.5">
                  {scoredTitles} {scoredTitles === 1 ? 'high score' : 'high scores'}
                </div>
              </div>
              <div className="py-3 sm:pl-4">
                <div className="text-[11px] font-medium text-zinc-400">Tracked Playtime</div>
                <div className="font-mono-num tabular-nums text-sm font-bold text-white mt-0.5">
                  {totalPlayFormatted}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                {fileBackupSupported && (
                  linkedFileName ? (
                    <>
                      <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-emerald-200 text-xs font-semibold">
                        <FolderSync className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate max-w-[220px]">Auto-mirroring to {linkedFileName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={onUnlinkComputerFile}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Unlink File
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={onLinkComputerFile}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer"
                    >
                      <FolderSync className="w-3.5 h-3.5" />
                      Link Auto-Save File on Computer
                    </button>
                  )
                )}

                <button
                  type="button"
                  onClick={onExportSave}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  Export Backup (.json)
                </button>
                <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  Import Backup (.json)
                  <input
                    type="file"
                    accept="application/json"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportSaveFile(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {importFeedback && <p className="text-xs text-emerald-400 font-medium">{importFeedback}</p>}
            </div>
          </section>

          {/* Portable Save Code */}
          <section className="rounded-3xl hub-card-glass p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[var(--hub-accent-bright)]" />
                <div>
                  <h2 className="font-display text-lg text-white leading-tight">Portable Save Code</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Copy your short <span className="font-mono-num text-zinc-200">RJ1</span> code to transfer levels &amp; XP between computers without signing in.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopySaveCode}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer shrink-0"
              >
                {codeCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {codeCopied ? 'Save Code Copied' : 'Copy My Save Code'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label htmlFor="my-save-code" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Your Current Save Code
                </label>
                <input
                  id="my-save-code"
                  type="text"
                  readOnly
                  value={generatedCode}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full rounded-xl bg-black/60 border border-white/[0.1] px-3.5 py-2.5 font-mono-num text-xs text-zinc-300 focus:border-[var(--hub-accent)] focus:outline-none"
                />
              </div>

              <form onSubmit={handleRestoreSaveCode} className="space-y-1.5">
                <label htmlFor="restore-save-code" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
                  Paste Save Code to Restore
                </label>
                <div className="flex gap-2">
                  <input
                    id="restore-save-code"
                    type="text"
                    value={saveCodeInput}
                    onChange={(e) => {
                      setSaveCodeInput(e.target.value);
                      if (codeFeedback) setCodeFeedback(null);
                    }}
                    placeholder="Paste RJ1-... code here"
                    className="flex-1 min-w-0 rounded-xl bg-black/60 border border-white/[0.1] px-3.5 py-2.5 font-mono-num text-xs text-white placeholder:text-zinc-500 focus:border-[var(--hub-accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!saveCodeInput.trim()}
                    className="px-4 py-2.5 rounded-xl hub-glass-btn hover:border-[var(--hub-accent)] text-xs font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                  >
                    Restore
                  </button>
                </div>
              </form>
            </div>

            {codeFeedback && (
              <p className={`text-xs font-medium ${codeFeedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                {codeFeedback.message}
              </p>
            )}
          </section>

          {/* Danger Zone */}
          <section className="rounded-3xl border border-rose-500/25 bg-gradient-to-r from-rose-950/20 via-[#120d12] to-[#0c0c12] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <BellOff className="w-4 h-4 text-rose-400 hidden" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-rose-300">Reset All Hub Data</h2>
              </div>
              <p className="text-xs text-zinc-400">
                Permanently clears local XP, Skill Bounties, favorites, notes, preferences, and personal best scores.
              </p>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.uiClick();
                  setConfirmReset(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Progress
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClose();
                    setConfirmReset(false);
                  }}
                  className="px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
