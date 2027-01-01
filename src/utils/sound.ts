export function shouldAllowHoverTick(
  nowMs: number,
  lastMs: number,
  cooldownMs = 68
): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(lastMs)) return true;
  if (lastMs <= 0) return true;
  return nowMs - lastMs >= Math.max(0, cooldownMs);
}

interface UiVoiceOptions {
  freq: number;
  endFreq?: number;
  duration: number;
  delay?: number;
  type?: OscillatorType;
  gain: number;
  attack?: number;
  detuneCents?: number;
}

class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private uiBus: AudioNode | null = null;
  private uiGainNode: GainNode | null = null;
  private uiNoiseBuffer: AudioBuffer | null = null;
  private lastHoverAt = 0;
  private _enabled = true;
  private _uiVolume = 80;
  private _hoverSoundsEnabled = true;

  public get enabled(): boolean {
    return this._enabled;
  }

  public set enabled(val: boolean) {
    const next = Boolean(val);
    this._enabled = next;
    if (this.ctx) {
      if (this.masterGain) {
        try {
          this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
          this.masterGain.gain.setValueAtTime(next ? 1 : 0, this.ctx.currentTime);
        } catch {
          this.masterGain.gain.value = next ? 1 : 0;
        }
      }
      if (!next && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      } else if (next && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  public get uiVolume(): number {
    return this._uiVolume;
  }

  public set uiVolume(val: number) {
    const clamped = Number.isFinite(val) ? Math.max(0, Math.min(100, Math.round(val))) : 80;
    this._uiVolume = clamped;
    if (this.uiGainNode && this.ctx) {
      const targetGain = (clamped / 100) * 1.15;
      try {
        this.uiGainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.015);
      } catch {
        this.uiGainNode.gain.value = targetGain;
      }
    }
  }

  public get hoverSoundsEnabled(): boolean {
    return this._hoverSoundsEnabled;
  }

  public set hoverSoundsEnabled(val: boolean) {
    this._hoverSoundsEnabled = Boolean(val);
  }

  private ensureContext(): AudioContext | null {
    if (!this._enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.masterGain) {
      this.masterGain.gain.value = 1;
    }
    return this.ctx;
  }

  private ensureMasterGain(ctx: AudioContext): GainNode {
    if (this.masterGain) return this.masterGain;
    const mg = ctx.createGain();
    mg.gain.value = this._enabled ? 1 : 0;
    mg.connect(ctx.destination);
    this.masterGain = mg;
    return mg;
  }

  /**
   * Dedicated studio-mastered audio bus for website UI sounds only.
   * Gentle low-pass warmth + soft limiter prevents harsh digital edges or clipping
   * when hovering cards or clicking rapidly. Built-in game SFX bypass this bus.
   */
  private ensureUiBus(ctx: AudioContext): AudioNode {
    if (this.uiBus) return this.uiBus;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 4800;
    filter.Q.value = 0.65;

    const uiGain = ctx.createGain();
    uiGain.gain.value = (this._uiVolume / 100) * 1.15;
    this.uiGainNode = uiGain;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.004;
      comp.release.value = 0.12;
      filter.connect(comp);
      comp.connect(uiGain);
    } else {
      filter.connect(uiGain);
    }

    uiGain.connect(this.ensureMasterGain(ctx));
    this.uiBus = filter;
    return filter;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.uiNoiseBuffer) return this.uiNoiseBuffer;
    if (typeof ctx.createBuffer !== 'function') return null;
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(256, Math.floor(sampleRate * 0.045));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      // Softly smoothed pink-ish noise for tactile switch clicks
      const white = Math.random() * 2 - 1;
      last = last * 0.55 + white * 0.45;
      data[i] = last;
    }
    this.uiNoiseBuffer = buffer;
    return buffer;
  }

  private uiVoice(opts: UiVoiceOptions): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bus = this.ensureUiBus(ctx);

    const start = ctx.currentTime + (opts.delay ?? 0);
    const attack = Math.min(opts.attack ?? 0.004, opts.duration * 0.35);
    const stop = start + opts.duration;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(30, opts.freq), start);
    if (opts.detuneCents) {
      osc.detune.setValueAtTime(opts.detuneCents, start);
    }
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.endFreq), stop);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(opts.gain, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(gain);
    gain.connect(bus);
    osc.start(start);
    osc.stop(stop + 0.015);
  }

  private uiTransient(
    delay = 0,
    centerFreq = 2400,
    q = 2.2,
    duration = 0.018,
    gainVal = 0.02
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buffer = this.ensureNoiseBuffer(ctx);
    if (!buffer) return;
    const bus = this.ensureUiBus(ctx);

    const start = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(centerFreq, start);
    band.Q.setValueAtTime(q, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainVal, start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(band);
    band.connect(gain);
    gain.connect(bus);
    src.start(start);
    src.stop(start + duration + 0.01);
  }

  // =========================================================================
  // WEBSITE UI SOUND EFFECTS (Studio Console Layer — Never Alters Game SFX)
  // =========================================================================

  /** Ultra-subtle, throttled crystalline tick when gliding across game tiles */
  public uiHover(): void {
    if (!this.enabled || !this._hoverSoundsEnabled || this._uiVolume <= 0) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!shouldAllowHoverTick(nowMs, this.lastHoverAt, 68)) return;
    this.lastHoverAt = nowMs;

    this.uiVoice({
      freq: 1120,
      endFreq: 1380,
      duration: 0.028,
      type: 'sine',
      gain: 0.014,
      attack: 0.002,
    });
    this.uiTransient(0, 3200, 3.0, 0.011, 0.007);
  }

  /** Refined tactile mechanical/glass switch click for website buttons & keys */
  public uiClick(): void {
    this.uiVoice({
      freq: 620,
      endFreq: 330,
      duration: 0.042,
      type: 'sine',
      gain: 0.048,
      attack: 0.002,
    });
    this.uiVoice({
      freq: 1240,
      endFreq: 860,
      duration: 0.026,
      type: 'triangle',
      gain: 0.016,
      attack: 0.002,
    });
    this.uiTransient(0, 2350, 2.1, 0.015, 0.02);
  }

  /** Smooth velvet console tab glide chime for navigation, genre & sort changes */
  public uiNav(): void {
    this.uiVoice({
      freq: 466.16, // Bb4
      endFreq: 523.25, // C5
      duration: 0.068,
      type: 'sine',
      gain: 0.042,
      attack: 0.004,
    });
    this.uiVoice({
      freq: 698.46, // F5 soft fifth overtone
      endFreq: 783.99,
      duration: 0.082,
      delay: 0.022,
      type: 'triangle',
      gain: 0.024,
      attack: 0.005,
    });
    this.uiTransient(0, 2700, 2.4, 0.012, 0.01);
  }

  /** Energizing motorsport ignition chord when launching a game into Theater */
  public uiLaunch(): void {
    // Warm low-end ignition pulse
    this.uiVoice({
      freq: 146.83, // D3
      endFreq: 220, // A3
      duration: 0.14,
      type: 'sine',
      gain: 0.065,
      attack: 0.006,
    });
    // Rising crisp harmonic triad (C5 -> E5 -> G5 -> B5)
    this.uiVoice({
      freq: 523.25,
      duration: 0.12,
      delay: 0.01,
      type: 'triangle',
      gain: 0.046,
      attack: 0.005,
    });
    this.uiVoice({
      freq: 659.25,
      duration: 0.15,
      delay: 0.048,
      type: 'triangle',
      gain: 0.048,
      attack: 0.005,
    });
    this.uiVoice({
      freq: 987.77,
      endFreq: 1046.5,
      duration: 0.22,
      delay: 0.092,
      type: 'sine',
      gain: 0.042,
      attack: 0.008,
    });
    this.uiTransient(0.008, 1900, 1.8, 0.02, 0.016);
  }

  /** Sparkling upward chime when starring a game; soft warm pluck when unstarring */
  public uiFavorite(added: boolean): void {
    if (added) {
      this.uiVoice({
        freq: 659.25, // E5
        duration: 0.085,
        type: 'sine',
        gain: 0.048,
        attack: 0.003,
      });
      this.uiVoice({
        freq: 880, // A5
        duration: 0.11,
        delay: 0.048,
        type: 'triangle',
        gain: 0.044,
        attack: 0.004,
      });
      this.uiVoice({
        freq: 1318.5, // E6 sparkle
        duration: 0.18,
        delay: 0.092,
        type: 'sine',
        gain: 0.032,
        attack: 0.005,
      });
    } else {
      this.uiVoice({
        freq: 587.33, // D5
        endFreq: 440,
        duration: 0.075,
        type: 'sine',
        gain: 0.04,
        attack: 0.003,
      });
      this.uiVoice({
        freq: 440,
        endFreq: 349.23,
        duration: 0.095,
        delay: 0.038,
        type: 'triangle',
        gain: 0.028,
        attack: 0.004,
      });
    }
  }

  /** Crisp rising switch-on / gentle settling switch-off tone for toggles */
  public uiToggle(enabled: boolean): void {
    if (enabled) {
      this.uiVoice({
        freq: 440,
        endFreq: 659.25,
        duration: 0.08,
        type: 'sine',
        gain: 0.048,
        attack: 0.003,
      });
      this.uiVoice({
        freq: 880,
        duration: 0.11,
        delay: 0.045,
        type: 'triangle',
        gain: 0.032,
        attack: 0.004,
      });
      this.uiTransient(0, 2600, 2.3, 0.014, 0.014);
    } else {
      this.uiVoice({
        freq: 523.25,
        endFreq: 329.63,
        duration: 0.09,
        type: 'sine',
        gain: 0.042,
        attack: 0.003,
      });
      this.uiTransient(0, 1700, 1.8, 0.014, 0.012);
    }
  }

  /** Airy glass swell for opening Command Palette, Switcher, or Mobile Drawer */
  public uiOpen(): void {
    this.uiVoice({
      freq: 392, // G4
      endFreq: 523.25, // C5
      duration: 0.095,
      type: 'sine',
      gain: 0.04,
      attack: 0.005,
    });
    this.uiVoice({
      freq: 587.33, // D5
      endFreq: 783.99, // G5
      duration: 0.12,
      delay: 0.03,
      type: 'triangle',
      gain: 0.028,
      attack: 0.006,
    });
  }

  /** Soft muted settle for closing modals or returning to Hub */
  public uiClose(): void {
    this.uiVoice({
      freq: 493.88, // B4
      endFreq: 329.63, // E4
      duration: 0.085,
      type: 'sine',
      gain: 0.038,
      attack: 0.004,
    });
    this.uiVoice({
      freq: 329.63,
      endFreq: 246.94,
      duration: 0.095,
      delay: 0.025,
      type: 'triangle',
      gain: 0.02,
      attack: 0.004,
    });
  }

  /** Discreet hushed downward swoosh when activating Stealth Disguise */
  public uiStealth(): void {
    this.uiVoice({
      freq: 340,
      endFreq: 145,
      duration: 0.11,
      type: 'sine',
      gain: 0.032,
      attack: 0.004,
    });
    this.uiTransient(0, 1400, 1.4, 0.028, 0.012);
  }

  /** Crisp twin glass ping for copying notes or exporting saves */
  public uiCopy(): void {
    this.uiVoice({
      freq: 783.99, // G5
      duration: 0.07,
      type: 'sine',
      gain: 0.042,
      attack: 0.003,
    });
    this.uiVoice({
      freq: 1174.66, // D6
      duration: 0.11,
      delay: 0.048,
      type: 'sine',
      gain: 0.036,
      attack: 0.004,
    });
  }

  /** Calm low resonant pulse for clearing or resetting hub data */
  public uiReset(): void {
    this.uiVoice({
      freq: 329.63,
      endFreq: 185,
      duration: 0.13,
      type: 'triangle',
      gain: 0.048,
      attack: 0.005,
    });
    this.uiVoice({
      freq: 220,
      endFreq: 130.81,
      duration: 0.15,
      delay: 0.045,
      type: 'sine',
      gain: 0.04,
      attack: 0.005,
    });
  }

  /** Audition chime for Settings "Test UI Sounds" button */
  public uiPreview(): void {
    this.uiClick();
    this.uiVoice({
      freq: 523.25, // C5
      duration: 0.12,
      delay: 0.085,
      type: 'sine',
      gain: 0.045,
      attack: 0.004,
    });
    this.uiVoice({
      freq: 659.25, // E5
      duration: 0.14,
      delay: 0.145,
      type: 'triangle',
      gain: 0.044,
      attack: 0.004,
    });
    this.uiVoice({
      freq: 987.77, // B5
      duration: 0.24,
      delay: 0.21,
      type: 'sine',
      gain: 0.04,
      attack: 0.006,
    });
  }

  /** Backwards-compatible alias for website navigation sound */
  public nav(): void {
    this.uiNav();
  }

  // =========================================================================
  // HUB-ONLY PROGRESSION & REWARD SOUNDS (Upgraded Studio Scheduling)
  // =========================================================================

  /** Smooth crystalline ascending XP reward chime */
  public xpTick(): void {
    this.uiVoice({
      freq: 659.25, // E5
      endFreq: 880,
      duration: 0.085,
      type: 'sine',
      gain: 0.046,
      attack: 0.003,
    });
    this.uiVoice({
      freq: 1318.5, // E6 octave glint
      endFreq: 1567.98,
      duration: 0.11,
      delay: 0.032,
      type: 'triangle',
      gain: 0.026,
      attack: 0.004,
    });
  }

  /** Gleaming motorsport podium chime for beating a personal best */
  public newBest(): void {
    this.uiVoice({ freq: 587.33, duration: 0.1, delay: 0, type: 'triangle', gain: 0.055 });
    this.uiVoice({ freq: 739.99, duration: 0.11, delay: 0.065, type: 'triangle', gain: 0.055 });
    this.uiVoice({ freq: 880, duration: 0.14, delay: 0.13, type: 'triangle', gain: 0.06 });
    this.uiVoice({ freq: 1174.66, duration: 0.28, delay: 0.195, type: 'sine', gain: 0.055 });
    this.uiVoice({ freq: 587.33, duration: 0.26, delay: 0.195, type: 'sine', gain: 0.035 });
  }

  /** Rich 4-note trophy & bounty unlock arpeggio */
  public achievement(): void {
    this.uiVoice({ freq: 523.25, duration: 0.11, delay: 0, type: 'triangle', gain: 0.055 });
    this.uiVoice({ freq: 659.25, duration: 0.11, delay: 0.075, type: 'triangle', gain: 0.055 });
    this.uiVoice({ freq: 783.99, duration: 0.13, delay: 0.15, type: 'triangle', gain: 0.06 });
    this.uiVoice({ freq: 1046.5, duration: 0.3, delay: 0.225, type: 'triangle', gain: 0.062 });
    this.uiVoice({
      freq: 1046.5,
      duration: 0.3,
      delay: 0.225,
      type: 'sine',
      gain: 0.038,
      detuneCents: 6,
    });
    this.uiVoice({ freq: 523.25, duration: 0.28, delay: 0.225, type: 'sine', gain: 0.036 });
  }

  /** Subtle festive pop accent used inside rank-up fanfare */
  public confettiPop(baseDelay = 0): void {
    this.uiVoice({
      freq: 250,
      endFreq: 96,
      duration: 0.065,
      delay: baseDelay,
      type: 'sine',
      gain: 0.055,
      attack: 0.002,
    });
    this.uiTransient(baseDelay, 2800, 1.6, 0.022, 0.018);
    this.uiVoice({
      freq: 987.77,
      endFreq: 1480,
      duration: 0.065,
      delay: baseDelay + 0.026,
      type: 'triangle',
      gain: 0.03,
      attack: 0.003,
    });
    this.uiVoice({
      freq: 1318.5,
      endFreq: 1760,
      duration: 0.085,
      delay: baseDelay + 0.058,
      type: 'sine',
      gain: 0.028,
      attack: 0.003,
    });
  }

  /** Lush sample-accurate level-up & rank-promotion fanfare */
  public levelUp(promotedRankTier = false): void {
    // Punchy warm sub-bass launch
    this.uiVoice({
      freq: 130.81,
      endFreq: 55,
      duration: 0.17,
      delay: 0,
      type: 'sine',
      gain: 0.085,
      attack: 0.004,
    });
    // Rising harmonic fanfare (C5 -> E5 -> G5 -> C6 chord)
    this.uiVoice({ freq: 523.25, duration: 0.14, delay: 0.01, type: 'triangle', gain: 0.06 });
    this.uiVoice({ freq: 659.25, duration: 0.14, delay: 0.08, type: 'triangle', gain: 0.062 });
    this.uiVoice({ freq: 783.99, duration: 0.16, delay: 0.155, type: 'triangle', gain: 0.065 });

    // Resolving full studio chord
    this.uiVoice({ freq: 1046.5, duration: 0.38, delay: 0.23, type: 'triangle', gain: 0.072 });
    this.uiVoice({
      freq: 1046.5,
      duration: 0.38,
      delay: 0.23,
      type: 'sine',
      gain: 0.042,
      detuneCents: 7,
    });
    this.uiVoice({ freq: 523.25, duration: 0.36, delay: 0.23, type: 'sine', gain: 0.05 });
    this.uiVoice({ freq: 783.99, duration: 0.34, delay: 0.23, type: 'sine', gain: 0.036 });

    if (promotedRankTier) {
      this.uiVoice({ freq: 1318.5, duration: 0.42, delay: 0.245, type: 'sine', gain: 0.046 });
      this.uiVoice({ freq: 1567.98, duration: 0.45, delay: 0.35, type: 'triangle', gain: 0.055 });
    }
    this.confettiPop(0.33);
  }

  // =========================================================================
  // BUILT-IN GAME SOUND EFFECTS (Preserved Exactly As-Is)
  // =========================================================================

  public tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainVal = 0.08,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const jitter = 1 + (Math.random() - 0.5) * 0.06;

    osc.type = type;
    osc.frequency.setValueAtTime(freq * jitter, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ensureMasterGain(ctx));
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public click(): void {
    this.tone(540, 0.045, 'sine', 0.045, 720);
  }

  public score(): void {
    this.tone(580, 0.09, 'triangle', 0.08, 880);
  }

  public boost(): void {
    this.tone(220, 0.2, 'sawtooth', 0.06, 620);
  }

  public bounce(): void {
    this.tone(260, 0.14, 'triangle', 0.09, 540);
  }

  public hit(): void {
    this.tone(150, 0.12, 'sawtooth', 0.09, 65);
  }

  public laser(): void {
    this.tone(760, 0.07, 'square', 0.04, 280);
  }

  public beat(high = false): void {
    this.tone(high ? 660 : 440, 0.08, 'sine', 0.08, high ? 740 : 490);
  }

  public victory(): void {
    this.tone(523, 0.12, 'triangle', 0.09);
    setTimeout(() => this.tone(659, 0.12, 'triangle', 0.09), 90);
    setTimeout(() => this.tone(784, 0.22, 'triangle', 0.1), 180);
  }

  public crash(): void {
    this.tone(125, 0.16, 'sawtooth', 0.1, 45);
    setTimeout(() => this.tone(95, 0.2, 'square', 0.07, 42), 55);
  }

  public gameOver(): void {
    this.tone(320, 0.16, 'sawtooth', 0.08, 210);
    setTimeout(() => this.tone(200, 0.26, 'sawtooth', 0.08, 95), 140);
  }

  public coinEarned(): void {
    this.tone(988, 0.075, 'sine', 0.06, 1318);
    setTimeout(() => this.tone(1318, 0.13, 'triangle', 0.055, 1568), 65);
  }
}

export const soundFx = new ArcadeSoundEngine();
