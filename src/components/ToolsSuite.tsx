import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  Dices,
  Download,
  EyeOff,
  FileText,
  Gauge,
  Keyboard,
  Radio,
  RotateCcw,
  Shield,
  Trash2,
} from 'lucide-react';
import { ToolId } from '../types';
import { StudyCalculator } from './StudyCalculator';
import { SynthRadioPanel } from './SynthRadioPanel';
import { CpsTesterPanel } from './CpsTesterPanel';
import { AimTrainerPanel } from './AimTrainerPanel';
import { TypingSprintPanel } from './TypingSprintPanel';
import { ambientSynth, SYNTH_CHANNELS } from '../utils/ambientSynth';
import { soundFx } from '../utils/sound';
import {
  computeReflexSessionStats,
  getReflexTier,
  MAX_REFLEX_HISTORY,
  recordReflexRun,
} from '../utils/reflexStats';

interface ToolsSuiteProps {
  initialTool?: ToolId;
  initialArenaMode?: 'reflex' | 'cps' | 'aim';
  notesText: string;
  bestReactionMs: number | null;
  bestCps?: number | null;
  bestAimScore?: number | null;
  bestWpm?: number | null;
  soundEnabled?: boolean;
  onEnableSound?: () => void;
  onNotesChange: (text: string) => void;
  onRecordReaction: (ms: number) => void;
  onRecordCps?: (cps: number, xpReward: number) => void;
  onRecordAim?: (score: number, xpReward: number) => void;
  onRecordTyping?: (wpm: number, accuracy: number, reward: { xp: number }) => void;
  onOpenStealth: () => void;
  onActivateStealth: () => void;
  onLaunchRandom: () => void;
}

export const ToolsSuite: React.FC<ToolsSuiteProps> = ({
  initialTool = 'calculator',
  initialArenaMode = 'reflex',
  notesText,
  bestReactionMs,
  bestCps = null,
  bestAimScore = null,
  bestWpm = null,
  soundEnabled = true,
  onEnableSound,
  onNotesChange,
  onRecordReaction,
  onRecordCps,
  onRecordAim,
  onRecordTyping,
  onOpenStealth,
  onActivateStealth,
  onLaunchRandom,
}) => {
  const [activeTool, setActiveTool] = useState<ToolId>(initialTool);
  const [arenaMode, setArenaMode] = useState<'reflex' | 'cps' | 'aim'>(initialArenaMode);
  const [lightState, setLightState] = useState<'idle' | 'counting' | 'go' | 'result' | 'false-start'>('idle');
  const [litLights, setLitLights] = useState(0);
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [sessionRuns, setSessionRuns] = useState<number[]>([]);
  const [lastWasNewPb, setLastWasNewPb] = useState(false);
  const [copiedNotes, setCopiedNotes] = useState(false);
  const [radioSnap, setRadioSnap] = useState(() => ambientSynth.getSnapshot());

  useEffect(() => ambientSynth.subscribe(setRadioSnap), []);

  useEffect(() => {
    setActiveTool(initialTool);
  }, [initialTool]);

  useEffect(() => {
    setArenaMode(initialArenaMode);
  }, [initialArenaMode]);

  const goTimeRef = useRef(0);
  const resultLockUntilRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const copyTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Cancel any active F1 start-light countdown if the user switches away from the Reflex tab
  useEffect(() => {
    if (activeTool !== 'reaction') {
      clearTimers();
      setLightState('idle');
      setLitLights(0);
    }
  }, [activeTool]);

  const startF1Sequence = () => {
    clearTimers();
    setLightState('counting');
    setLitLights(0);
    setLastMs(null);

    for (let i = 1; i <= 5; i++) {
      timersRef.current.push(
        window.setTimeout(() => {
          setLitLights(i);
          soundFx.uiClick();
        }, i * 480)
      );
    }

    const randomDelay = 2400 + 700 + Math.random() * 1900;
    timersRef.current.push(
      window.setTimeout(() => {
        setLitLights(0);
        goTimeRef.current = performance.now();
        setLightState('go');
        soundFx.boost();
      }, randomDelay)
    );
  };

  const handleF1Press = () => {
    if (lightState === 'idle' || lightState === 'result' || lightState === 'false-start') {
      if (lightState !== 'idle' && performance.now() < resultLockUntilRef.current) {
        return;
      }
      startF1Sequence();
    } else if (lightState === 'counting') {
      clearTimers();
      resultLockUntilRef.current = performance.now() + 350;
      setLightState('false-start');
      soundFx.hit();
    } else if (lightState === 'go') {
      const elapsed = Math.max(1, Math.round(performance.now() - goTimeRef.current));
      const beatPb = bestReactionMs === null || elapsed < bestReactionMs;
      resultLockUntilRef.current = performance.now() + 350;
      setLastMs(elapsed);
      setLastWasNewPb(beatPb);
      setSessionRuns((prev) => recordReflexRun(prev, elapsed, MAX_REFLEX_HISTORY));
      setLightState('result');
      if (beatPb) soundFx.newBest();
      else soundFx.score();
      onRecordReaction(elapsed);
    }
  };

  const handleF1PressRef = useRef(handleF1Press);
  handleF1PressRef.current = handleF1Press;

  useEffect(() => {
    if (activeTool !== 'reaction' || arenaMode !== 'reflex') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.code !== 'Space' || e.repeat) return;
      if (document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      handleF1PressRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, arenaMode]);

  const reflexTier = getReflexTier(lastMs);
  const reflexStats = useMemo(
    () => computeReflexSessionStats(sessionRuns, bestReactionMs),
    [sessionRuns, bestReactionMs]
  );

  const wordCount = notesText.trim() ? notesText.trim().split(/\s+/).length : 0;
  const lineCount = notesText ? notesText.split('\n').length : 0;
  const activeRadioChannel =
    SYNTH_CHANNELS.find((c) => c.id === radioSnap.mood)?.title ?? 'Night Drive';
  const radioLive = radioSnap.playing && soundEnabled;
  const reflexDetail =
    bestReactionMs !== null && bestAimScore !== null
      ? `${bestReactionMs}ms · Aim ${bestAimScore.toLocaleString()}`
      : bestReactionMs !== null && bestCps !== null
      ? `${bestReactionMs}ms · ${bestCps.toFixed(1)} CPS`
      : bestAimScore !== null
      ? `Best Aim ${bestAimScore.toLocaleString()}`
      : bestReactionMs !== null
      ? `Best ${bestReactionMs}ms · CPS & Aim`
      : bestCps !== null
      ? `Best ${bestCps.toFixed(1)} CPS · F1 & Aim`
      : 'F1 starts, CPS & Aim';

  const workspaceTabs: Array<{
    id: ToolId;
    label: string;
    detail: string;
    liveHighlight?: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'calculator',
      label: 'Calculator',
      detail: 'Offline math & tape',
      icon: Calculator,
    },
    {
      id: 'reaction',
      label: 'Skill Arena',
      detail: reflexDetail,
      icon: Gauge,
    },
    {
      id: 'typing',
      label: 'Typing Sprint',
      detail: bestWpm !== null ? `Best ${bestWpm} WPM` : 'Speed & accuracy drill',
      icon: Keyboard,
    },
    {
      id: 'radio',
      label: 'Synth Radio',
      detail: radioLive ? `On Air · ${activeRadioChannel}` : 'Offline focus beats',
      liveHighlight: radioLive,
      icon: Radio,
    },
    {
      id: 'notes',
      label: 'Scratchpad',
      detail: wordCount > 0 ? `${wordCount} ${wordCount === 1 ? 'word' : 'words'} saved` : 'Auto-saved locally',
      icon: FileText,
    },
  ];

  const handleCopyNotes = () => {
    if (!notesText.trim()) return;
    navigator.clipboard?.writeText(notesText).catch(() => {});
    soundFx.uiCopy();
    setCopiedNotes(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedNotes(false), 1800);
  };

  const handleDownloadNotes = () => {
    if (!notesText.trim()) return;
    soundFx.uiCopy();
    const blob = new Blob([notesText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'racerjay-studio-notes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Row with Quick Utility Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-[0.18em] text-[var(--hub-accent-bright)]">
            <span>Utility Suite</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="text-zinc-400">Local Instruments</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
            Console Tools
          </h1>
          <p className="text-sm text-zinc-400">
            Offline calculator, F1 reflex, CPS &amp; Aim arena, procedural synth radio, and scratchpad.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundFx.uiNav();
              onOpenStealth();
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Shield className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
            Tab Cloak
          </button>
          <button
            type="button"
            onClick={onLaunchRandom}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Dices className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
            Surprise Me
          </button>
          <button
            type="button"
            onClick={onActivateStealth}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            <EyeOff className="w-3.5 h-3.5" />
            Panic Screen
          </button>
        </div>
      </div>

      {/* Cohesive 5-Module Architectural Workspace Selector */}
      <div
        role="tablist"
        aria-label="Select console tool"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        {workspaceTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTool === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (activeTool !== tab.id) {
                  soundFx.uiNav();
                  setActiveTool(tab.id);
                }
              }}
              className={`group relative rounded-2xl p-4 text-left flex items-center gap-3.5 transition-all duration-200 cursor-pointer overflow-hidden hover:-translate-y-0.5 ${
                active
                  ? 'bg-white/[0.065] border border-[var(--hub-accent-border)] shadow-[0_16px_34px_-16px_rgba(var(--hub-accent-glow),0.58),inset_0_1px_0_rgba(255,255,255,0.12)]'
                  : 'hub-card-glass hover:border-white/22'
              }`}
            >
              {active && (
                <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
              )}
              <span
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                  active
                    ? 'hub-crimson-cta text-white'
                    : 'bg-white/[0.05] border border-white/[0.08] text-zinc-300 group-hover:text-[var(--hub-accent-bright)]'
                }`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="font-display text-sm sm:text-base font-bold text-white truncate">
                  {tab.label}
                </div>
                <div
                  className={`text-xs truncate mt-0.5 ${
                    tab.liveHighlight
                      ? 'text-[var(--hub-accent-bright)] font-semibold'
                      : 'text-zinc-400'
                  }`}
                >
                  {tab.detail}
                </div>
              </div>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-4 bottom-0 h-[2px]"
                  style={{
                    background: 'linear-gradient(90deg, transparent, var(--hub-accent-bright), transparent)',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tool Workspace */}
      <div key={activeTool} className="hub-view-enter">
        {activeTool === 'calculator' && <StudyCalculator />}
        {activeTool === 'radio' && (
          <SynthRadioPanel
            soundEnabled={soundEnabled}
            onEnableSound={onEnableSound}
          />
        )}

        {activeTool === 'typing' && (
          <div className="relative rounded-3xl hub-card-glass overflow-hidden p-5 sm:p-6">
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 z-10 pointer-events-none" />
            <TypingSprintPanel
              bestWpm={bestWpm}
              onCompleteSprint={(wpm, accuracy, reward) => onRecordTyping?.(wpm, accuracy, reward)}
            />
          </div>
        )}

        {activeTool === 'notes' && (
          <div className="relative rounded-3xl hub-card-glass overflow-hidden">
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 z-10 pointer-events-none" />
            <div className="px-6 py-4 border-b border-white/[0.07] hub-carbon-strip flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center justify-center">
                  <FileText className="w-4 h-4 text-[var(--hub-accent-bright)]" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-white leading-tight">
                    Studio Scratchpad
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Saved automatically in your browser storage.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="font-mono-num text-zinc-400">
                  {wordCount} words · {lineCount} {lineCount === 1 ? 'line' : 'lines'} · {notesText.length} chars
                </span>
                {notesText.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyNotes}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hub-glass-btn text-xs font-semibold cursor-pointer"
                    >
                      {copiedNotes ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-zinc-400" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadNotes}
                      aria-label="Export notes as text file"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hub-glass-btn text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                      Export .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.uiReset();
                        onNotesChange('');
                      }}
                      aria-label="Clear notes"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.08] hover:border-rose-500/40 text-zinc-400 hover:text-rose-300 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="p-5">
              <textarea
                value={notesText}
                onChange={(e) => onNotesChange(e.target.value)}
                rows={12}
                placeholder="Write study formulas, game strategies, or quick reminders here..."
                aria-label="Study Notes Scratchpad"
                className="w-full rounded-2xl hub-recessed-well focus:border-[var(--hub-accent-border)] focus:ring-2 focus:ring-[var(--hub-accent)]/20 focus:outline-none p-5 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 leading-relaxed resize-y transition-all"
              />
            </div>
          </div>
        )}

        {activeTool === 'reaction' && (
          <div className="relative rounded-3xl hub-card-glass overflow-hidden">
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 z-10 pointer-events-none" />
            {/* Telemetry Header with F1 Reflex / CPS Mode Switcher */}
            <div className="px-6 py-4 border-b border-white/[0.07] hub-carbon-strip flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <div
                  role="tablist"
                  aria-label="Select skill benchmark mode"
                  className="inline-flex items-center p-1 rounded-xl hub-recessed-well shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={arenaMode === 'reflex'}
                    onClick={() => {
                      soundFx.uiNav();
                      setArenaMode('reflex');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      arenaMode === 'reflex'
                        ? 'hub-segment-active text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    F1 Start Lights
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={arenaMode === 'cps'}
                    onClick={() => {
                      soundFx.uiNav();
                      clearTimers();
                      setLightState('idle');
                      setLitLights(0);
                      setArenaMode('cps');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      arenaMode === 'cps'
                        ? 'hub-segment-active text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    CPS Turbo Test
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={arenaMode === 'aim'}
                    onClick={() => {
                      soundFx.uiNav();
                      clearTimers();
                      setLightState('idle');
                      setLitLights(0);
                      setArenaMode('aim');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      arenaMode === 'aim'
                        ? 'hub-segment-active text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Aim Trainer
                  </button>
                </div>

                <div>
                  <h2 className="font-display text-lg font-bold text-white leading-tight">
                    {arenaMode === 'reflex'
                      ? 'F1 Start Lights Reflex Gantry'
                      : arenaMode === 'cps'
                      ? 'CPS Click-Speed Turbo Test'
                      : 'Apex Precision Aim Trainer'}
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {arenaMode === 'reflex'
                      ? 'Wait for all 5 red pods to ignite, then launch the instant they go dark. Beat 350ms to earn Skill XP.'
                      : arenaMode === 'cps'
                      ? 'Click as fast as possible for 5 or 10 seconds to test your peak clicks-per-second and earn Skill XP.'
                      : 'Track and click glowing targets as fast and accurately as possible to beat your high score and earn Skill XP.'}
                  </p>
                </div>
              </div>

              {arenaMode === 'reflex' && (
                <div className="flex items-center gap-5 font-mono-num text-xs">
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500">Last Run</div>
                    <div className="text-sm font-bold text-white">
                      {lastMs !== null ? `${lastMs} ms` : '—'}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500">Session Avg</div>
                    <div className="text-sm font-bold text-zinc-200">
                      {reflexStats.averageMs !== null ? `${reflexStats.averageMs} ms` : '—'}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-white/[0.08]" aria-hidden="true" />
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500">Personal Best</div>
                    <div className="text-sm font-bold text-[var(--hub-accent-bright)]">
                      {bestReactionMs !== null ? `${bestReactionMs} ms` : '—'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {arenaMode === 'cps' ? (
              <CpsTesterPanel
                bestCps={bestCps}
                onCompleteCps={(cps, xpReward) => onRecordCps?.(cps, xpReward)}
              />
            ) : arenaMode === 'aim' ? (
              <AimTrainerPanel
                bestAimScore={bestAimScore}
                onCompleteAim={(score, xpReward) => onRecordAim?.(score, xpReward)}
              />
            ) : (
            <div className="p-6 sm:p-10 space-y-8 text-center">
              <div className="relative max-w-2xl mx-auto pt-3">
                {/* Brushed Carbon Truss Bar */}
                <div
                  aria-hidden="true"
                  className="absolute left-8 right-8 top-0 h-3 rounded-full bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-950 border border-white/10 shadow-lg"
                />
                <div className="relative flex items-center justify-center gap-3 sm:gap-5 pt-2.5">
                  {[1, 2, 3, 4, 5].map((pod) => {
                    const on = lightState === 'counting' && pod <= litLights;
                    const go = lightState === 'go';
                    return (
                      <div
                        key={pod}
                        className="bg-gradient-to-b from-[#1a1922] to-[#08080c] border border-white/12 rounded-2xl p-2.5 sm:p-3.5 flex flex-col gap-2.5 shadow-[0_18px_34px_-12px_rgba(0,0,0,0.95)]"
                      >
                        {[0, 1].map((lamp) => (
                          <span
                            key={lamp}
                            className={`relative w-8 h-8 sm:w-11 sm:h-11 rounded-full transition-all duration-100 ${
                              on
                                ? 'bg-radial from-[#ff9898] via-[#ff1e2d] to-[#8a0812] shadow-[0_0_28px_5px_rgba(255,30,45,0.88)] ring-2 ring-red-400/75'
                                : go
                                ? 'bg-emerald-950/70 border border-emerald-400/45 shadow-[0_0_16px_rgba(16,185,129,0.25)]'
                                : 'bg-[#0f0f15] border border-white/[0.08] shadow-inner'
                            }`}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Large Tactile Launch Pad */}
              <button
                type="button"
                onClick={handleF1Press}
                className={`w-full max-w-xl mx-auto py-8 px-6 rounded-2xl font-display text-2xl sm:text-3xl font-extrabold tracking-tight transition-all active:scale-[0.985] cursor-pointer ${
                  lightState === 'go'
                    ? 'bg-gradient-to-r from-emerald-400 to-emerald-500 text-zinc-950 shadow-[0_0_48px_-4px_rgba(16,185,129,0.8)] scale-[1.01]'
                    : lightState === 'false-start'
                    ? 'bg-gradient-to-r from-rose-600 to-red-700 text-white shadow-[0_0_36px_-6px_rgba(244,63,94,0.75)]'
                    : 'hub-recessed-well hover:bg-[#12111a] hover:border-[var(--hub-accent-border)] text-white shadow-[0_22px_44px_-18px_rgba(0,0,0,0.95),inset_0_2px_12px_rgba(0,0,0,0.7)]'
                }`}
              >
                {lightState === 'idle' && (
                  <span className="flex flex-col items-center gap-1.5">
                    <span>Click or Press Space to Start</span>
                    <span className="text-xs font-sans font-medium text-zinc-400">
                      5 lights ignite sequentially, then cut out at a random interval
                    </span>
                  </span>
                )}
                {lightState === 'counting' && (
                  <span className="flex flex-col items-center gap-1.5">
                    <span>Hold Steady…</span>
                    <span className="text-xs font-sans font-medium text-zinc-400">
                      Wait for lights out before reacting
                    </span>
                  </span>
                )}
                {lightState === 'go' && 'GO! LAUNCH NOW!'}
                {lightState === 'false-start' && (
                  <span className="flex flex-col items-center gap-1">
                    <span>Jump Start</span>
                    <span className="text-xs font-sans font-medium text-rose-100">
                      Too early — click or press Space to retry
                    </span>
                  </span>
                )}
                {lightState === 'result' && (
                  <span className="flex flex-col items-center gap-1.5">
                    <span className="font-mono-num text-3xl sm:text-4xl text-white">
                      {lastMs} ms
                    </span>
                    <span className="text-xs font-sans font-semibold text-[var(--hub-accent-bright)]">
                      {lastWasNewPb ? 'New Personal Best · ' : ''}
                      {reflexTier} · Click or press Space to run again
                    </span>
                  </span>
                )}
              </button>

              {/* Rolling 5-Run Session Telemetry */}
              {reflexStats.count > 0 && (
                <div className="max-w-xl mx-auto rounded-2xl bg-white/[0.025] border border-white/[0.08] px-4 py-3 text-left space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3 font-mono-num text-zinc-300">
                      <span className="text-zinc-500 uppercase tracking-wider text-[10px] font-bold">
                        Last {reflexStats.count} {reflexStats.count === 1 ? 'Run' : 'Runs'}
                      </span>
                      {reflexStats.spreadMs !== null && (
                        <span>Spread ±{Math.round(reflexStats.spreadMs / 2)}ms</span>
                      )}
                      {reflexStats.latestDeltaVsPb !== null && (
                        <span
                          className={
                            reflexStats.latestDeltaVsPb <= 0
                              ? 'text-emerald-400 font-semibold'
                              : 'text-zinc-400'
                          }
                        >
                          {reflexStats.latestDeltaVsPb <= 0
                            ? 'Matched PB'
                            : `+${reflexStats.latestDeltaVsPb}ms vs PB`}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        soundFx.uiReset();
                        setSessionRuns([]);
                        setLastMs(null);
                        setLastWasNewPb(false);
                        setLightState('idle');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Session
                    </button>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {Array.from({ length: MAX_REFLEX_HISTORY }).map((_, idx) => {
                      const val = sessionRuns[idx];
                      const isSessionBest =
                        val !== undefined && reflexStats.bestMs !== null && val === reflexStats.bestMs;
                      return (
                        <div
                          key={idx}
                          className={`rounded-xl px-2 py-1.5 text-center font-mono-num border ${
                            val === undefined
                              ? 'bg-black/30 border-white/[0.05] text-zinc-600'
                              : isSessionBest
                              ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-200'
                              : 'bg-white/[0.04] border-white/[0.08] text-zinc-200'
                          }`}
                        >
                          <div className="text-[10px] text-zinc-500">#{idx + 1}</div>
                          <div className="text-xs font-bold tabular-nums">
                            {val !== undefined ? `${val}ms` : '—'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Clean Benchmark Scale (Zero Pills) */}
              <div className="max-w-xl mx-auto pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-zinc-400 font-mono-num">
                <span>&lt;200ms Apex Pro (+30 XP)</span>
                <span aria-hidden="true" className="text-zinc-700">·</span>
                <span>&lt;260ms Podium (+18 XP)</span>
                <span aria-hidden="true" className="text-zinc-700">·</span>
                <span>&lt;350ms Track Ready (+10 XP)</span>
              </div>
            </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
