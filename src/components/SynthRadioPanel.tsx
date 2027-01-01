import React, { useEffect, useState } from 'react';
import { Radio, Square, Volume2, VolumeX, Waves } from 'lucide-react';
import {
  ambientSynth,
  AmbientSynthSnapshot,
  SYNTH_CHANNELS,
  SynthMoodId,
} from '../utils/ambientSynth';
import { soundFx } from '../utils/sound';

interface SynthRadioPanelProps {
  soundEnabled: boolean;
  onEnableSound?: () => void;
}

const BAR_COUNT = 20;

export const SynthRadioPanel: React.FC<SynthRadioPanelProps> = ({
  soundEnabled,
  onEnableSound,
}) => {
  const [snap, setSnap] = useState<AmbientSynthSnapshot>(() => ambientSynth.getSnapshot());
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: BAR_COUNT }, () => 0.12));

  useEffect(() => {
    setSnap(ambientSynth.getSnapshot());
    return ambientSynth.subscribe(setSnap);
  }, []);

  useEffect(() => {
    if (!snap.playing || snap.muted || !soundEnabled) {
      setBars(Array.from({ length: BAR_COUNT }, () => 0.1));
      return;
    }
    let rafId = 0;
    let lastDraw = 0;
    const tick = (ts: number) => {
      if (ts - lastDraw >= 60) {
        lastDraw = ts;
        setBars(ambientSynth.getVisualizerLevels(BAR_COUNT));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [snap.playing, snap.muted, soundEnabled]);

  const activeChannel =
    SYNTH_CHANNELS.find((ch) => ch.id === snap.mood) ?? SYNTH_CHANNELS[0];

  const handleTogglePower = () => {
    if (!soundEnabled && onEnableSound) {
      onEnableSound();
    }
    soundFx.uiClick();
    ambientSynth.toggle();
  };

  const handleSelectChannel = (id: SynthMoodId) => {
    soundFx.uiNav();
    if (!soundEnabled && onEnableSound) {
      onEnableSound();
    }
    ambientSynth.setMood(id);
    if (!snap.playing) {
      ambientSynth.start(id);
    }
  };

  return (
    <div
      data-synth-radio="true"
      className="relative rounded-3xl hub-card-glass overflow-hidden"
    >
      <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 z-10 pointer-events-none" />
      {/* Top Deck Header */}
      <div className="px-6 py-4 border-b border-white/[0.07] hub-carbon-strip flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-all ${
              snap.playing && soundEnabled
                ? 'hub-crimson-cta border-transparent text-white'
                : 'bg-white/[0.05] border-white/[0.09] text-[var(--hub-accent-bright)]'
            }`}
          >
            <Radio className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold text-white leading-tight">
              Offline Synth Radio
            </h2>
            <p className="text-xs text-zinc-400">
              100% browser-synthesized background beats — plays across menus and games, auto-mutes on Stealth.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleTogglePower}
          data-radio-toggle="true"
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            snap.playing
              ? 'bg-white/[0.08] hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/50 text-white'
              : 'hub-crimson-cta text-white'
          }`}
        >
          {snap.playing ? (
            <>
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop Radio
            </>
          ) : (
            <>
              <Waves className="w-3.5 h-3.5" />
              Start {activeChannel.title}
            </>
          )}
        </button>
      </div>

      {/* Main Studio Deck Body */}
      <div className="p-6 sm:p-8 space-y-6">
        {!soundEnabled && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
            <span className="inline-flex items-center gap-2 font-medium">
              <VolumeX className="w-4 h-4 shrink-0 text-amber-300" />
              Hub sound is currently muted. Unmute audio to hear Synth Radio.
            </span>
            {onEnableSound && (
              <button
                type="button"
                onClick={() => {
                  onEnableSound();
                  ambientSynth.setMuted(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 font-bold cursor-pointer"
              >
                Unmute Audio
              </button>
            )}
          </div>
        )}

        {/* Live Frequency Visualizer Stage */}
        <div className="rounded-2xl hub-recessed-well p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--hub-accent-bright)]">
                {snap.playing && soundEnabled ? 'Live Broadcast' : 'Standby Deck'}
              </div>
              <div className="font-display text-xl sm:text-2xl font-black text-white mt-0.5">
                {activeChannel.title}
              </div>
            </div>
            <div className="font-mono-num text-xs text-zinc-400 flex items-center gap-2.5">
              <span>{activeChannel.vibe}</span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="text-zinc-200 font-bold tabular-nums">{activeChannel.bpm} BPM</span>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="h-24 flex items-end gap-1.5 sm:gap-2 px-1 pt-2"
          >
            {bars.map((level, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-t-md transition-[height,opacity] duration-100"
                style={{
                  height: `${Math.round(level * 100)}%`,
                  opacity: snap.playing && soundEnabled ? 0.92 : 0.25,
                  background:
                    'linear-gradient(180deg, var(--hub-accent-bright) 0%, var(--hub-accent) 60%, var(--hub-red) 100%)',
                  boxShadow:
                    snap.playing && soundEnabled
                      ? '0 0 12px rgba(var(--hub-accent-glow), 0.35)'
                      : 'none',
                }}
              />
            ))}
          </div>

          {/* Volume Control */}
          <div className="pt-3 border-t border-white/[0.06] flex items-center gap-3">
            <Volume2 className="w-4 h-4 text-[var(--hub-accent-bright)] shrink-0" />
            <label htmlFor="synth-radio-volume" className="text-xs font-semibold text-zinc-300 shrink-0">
              Radio Volume
            </label>
            <input
              id="synth-radio-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(snap.volume * 100)}
              onChange={(e) => ambientSynth.setVolume(Number(e.target.value) / 100)}
              className="flex-1 accent-[var(--hub-accent)] cursor-pointer"
            />
            <span className="font-mono-num text-xs font-bold text-zinc-200 tabular-nums w-9 text-right">
              {Math.round(snap.volume * 100)}%
            </span>
          </div>
        </div>

        {/* Channel Cards (All 6 Synth Radio Channels Unlocked) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SYNTH_CHANNELS.map((channel) => {
            const active = snap.mood === channel.id;
            return (
              <button
                key={channel.id}
                type="button"
                aria-pressed={active}
                data-radio-channel={channel.id}
                onClick={() => handleSelectChannel(channel.id)}
                className={`rounded-2xl p-4 text-left border transition-all cursor-pointer space-y-1.5 hover:-translate-y-0.5 ${
                  active
                    ? 'bg-white/[0.075] border-[var(--hub-accent-border)] shadow-[0_16px_32px_-16px_rgba(var(--hub-accent-glow),0.6),inset_0_1px_0_rgba(255,255,255,0.12)]'
                    : 'bg-white/[0.025] border-white/[0.08] hover:border-white/22 hover:bg-white/[0.05]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-extrabold text-white inline-flex items-center gap-1.5 min-w-0 truncate">
                    <span className="truncate">{channel.title}</span>
                  </span>
                  <span className="font-mono-num text-[11px] font-bold tabular-nums shrink-0 text-[var(--hub-accent-bright)]">
                    {channel.bpm} BPM
                  </span>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed">{channel.subtitle}</p>
                <div className="text-[11px] font-semibold text-zinc-500 pt-0.5">
                  {active && snap.playing ? 'Now Playing' : channel.vibe}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
