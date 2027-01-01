export type SynthMoodId =
  | 'night-drive'
  | 'obsidian-lofi'
  | 'turbo-arcade'
  | 'chill-rain'
  | 'cyber-drift'
  | 'boss-rush';

export interface SynthChannelInfo {
  id: SynthMoodId;
  title: string;
  subtitle: string;
  bpm: number;
  vibe: string;
}

export const SYNTH_CHANNELS: readonly SynthChannelInfo[] = [
  {
    id: 'night-drive',
    title: 'Night Drive',
    subtitle: 'Warm synthwave arpeggio & deep pulse',
    bpm: 108,
    vibe: 'Analog Synthwave',
  },
  {
    id: 'obsidian-lofi',
    title: 'Obsidian Lo-Fi',
    subtitle: 'Soft Rhodes chords & midnight sub-bass',
    bpm: 82,
    vibe: 'Focus Beats',
  },
  {
    id: 'turbo-arcade',
    title: 'Turbo Arcade',
    subtitle: 'Crisp retro bassline & bright lead',
    bpm: 132,
    vibe: 'High-Energy',
  },
  {
    id: 'chill-rain',
    title: 'Midnight Chill',
    subtitle: 'Lush ambient electric piano & velvet sub',
    bpm: 74,
    vibe: 'Late-Night Ambient',
  },
  {
    id: 'cyber-drift',
    title: 'Cyber Drift',
    subtitle: 'Driving outrun bassline & neon phaser arp',
    bpm: 122,
    vibe: 'Outrun Drift',
  },
  {
    id: 'boss-rush',
    title: 'Boss Rush',
    subtitle: 'Hyper-tempo chiptune lead & turbo overdrive',
    bpm: 144,
    vibe: 'Speedrun Overdrive',
  },
] as const;

export interface AmbientSynthSnapshot {
  playing: boolean;
  mood: SynthMoodId;
  volume: number;
  muted: boolean;
  step: number;
}

type SynthListener = (snapshot: AmbientSynthSnapshot) => void;

const MOOD_PATTERNS: Record<
  SynthMoodId,
  {
    bpm: number;
    leadWave: OscillatorType;
    bassWave: OscillatorType;
    filterHz: number;
    bassNotes: number[];
    arpNotes: number[];
  }
> = {
  'night-drive': {
    bpm: 108,
    leadWave: 'sawtooth',
    bassWave: 'triangle',
    filterHz: 1150,
    // A minor -> F -> C -> G (in Hz)
    bassNotes: [110, 110, 87.31, 87.31, 130.81, 130.81, 98.0, 98.0],
    arpNotes: [
      220, 261.63, 329.63, 440,
      174.61, 220, 261.63, 349.23,
      261.63, 329.63, 392.0, 523.25,
      196.0, 246.94, 293.66, 392.0,
    ],
  },
  'obsidian-lofi': {
    bpm: 82,
    leadWave: 'sine',
    bassWave: 'sine',
    filterHz: 780,
    // Warm Dm9 -> G13 -> Cmaj9 -> Am9
    bassNotes: [73.42, 73.42, 98.0, 98.0, 65.41, 65.41, 110.0, 110.0],
    arpNotes: [
      293.66, 349.23, 440.0, 329.63,
      246.94, 293.66, 392.0, 329.63,
      261.63, 329.63, 392.0, 493.88,
      220.0, 261.63, 329.63, 392.0,
    ],
  },
  'turbo-arcade': {
    bpm: 132,
    leadWave: 'square',
    bassWave: 'sawtooth',
    filterHz: 1650,
    // Energetic E minor progression
    bassNotes: [82.41, 82.41, 98.0, 98.0, 110.0, 110.0, 123.47, 98.0],
    arpNotes: [
      329.63, 392.0, 493.88, 659.25,
      392.0, 493.88, 587.33, 783.99,
      440.0, 523.25, 659.25, 523.25,
      493.88, 587.33, 493.88, 392.0,
    ],
  },
  'chill-rain': {
    bpm: 74,
    leadWave: 'triangle',
    bassWave: 'sine',
    filterHz: 690,
    // Lush Fmaj7 -> Em7 -> Dm9 -> Cmaj7
    bassNotes: [87.31, 87.31, 82.41, 82.41, 73.42, 73.42, 65.41, 65.41],
    arpNotes: [
      349.23, 440.0, 523.25, 659.25,
      329.63, 392.0, 493.88, 587.33,
      293.66, 349.23, 440.0, 523.25,
      261.63, 329.63, 392.0, 493.88,
    ],
  },
  'cyber-drift': {
    bpm: 122,
    leadWave: 'sawtooth',
    bassWave: 'sawtooth',
    filterHz: 1480,
    // Neon D minor -> Bb -> C -> A outrun drive
    bassNotes: [73.42, 73.42, 116.54, 116.54, 130.81, 130.81, 110.0, 98.0],
    arpNotes: [
      293.66, 349.23, 440.0, 587.33,
      233.08, 293.66, 349.23, 466.16,
      261.63, 329.63, 392.0, 523.25,
      220.0, 277.18, 329.63, 440.0,
    ],
  },
  'boss-rush': {
    bpm: 144,
    leadWave: 'square',
    bassWave: 'square',
    filterHz: 2150,
    // Intense C minor -> Ab -> Bb -> G7 chiptune
    bassNotes: [65.41, 65.41, 103.83, 103.83, 116.54, 116.54, 98.0, 123.47],
    arpNotes: [
      523.25, 622.25, 783.99, 622.25,
      415.3, 523.25, 622.25, 830.61,
      466.16, 587.33, 698.46, 587.33,
      392.0, 493.88, 587.33, 783.99,
    ],
  },
};

class AmbientSynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private timerId: number | null = null;
  private playing = false;
  private mood: SynthMoodId = 'night-drive';
  private volume = 0.45;
  private muted = false;
  private step = 0;
  private listeners = new Set<SynthListener>();

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = MOOD_PATTERNS[this.mood].filterHz;
      this.filterNode.Q.value = 1.6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.effectiveGain();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.filterNode.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private effectiveGain(): number {
    if (this.muted || !this.playing) return 0;
    return Math.max(0, Math.min(1, this.volume)) * 0.16;
  }

  private syncGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.effectiveGain(), now, 0.04);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private triggerStep(): void {
    if (!this.playing) return;
    const ctx = this.ensureAudioGraph();
    if (!ctx || !this.filterNode || this.muted) {
      this.step = (this.step + 1) % 16;
      return;
    }

    const pattern = MOOD_PATTERNS[this.mood];
    const now = ctx.currentTime;
    const stepDurSec = 60 / pattern.bpm / 2; // 8th-note grid

    // Lead / Arp voice
    const arpFreq = pattern.arpNotes[this.step % pattern.arpNotes.length];
    const leadOsc = ctx.createOscillator();
    const leadGain = ctx.createGain();
    leadOsc.type = pattern.leadWave;
    leadOsc.frequency.setValueAtTime(arpFreq, now);
    leadGain.gain.setValueAtTime(0.0001, now);
    leadGain.gain.linearRampToValueAtTime(this.mood === 'obsidian-lofi' ? 0.34 : 0.24, now + 0.018);
    leadGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDurSec * 1.45);
    leadOsc.connect(leadGain);
    leadGain.connect(this.filterNode);
    leadOsc.start(now);
    leadOsc.stop(now + stepDurSec * 1.55);

    // Warm Bass pulse on every 2nd step
    if (this.step % 2 === 0) {
      const bassFreq = pattern.bassNotes[Math.floor(this.step / 2) % pattern.bassNotes.length];
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = pattern.bassWave;
      bassOsc.frequency.setValueAtTime(bassFreq, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.42, now + 0.025);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + stepDurSec * 1.9);
      bassOsc.connect(bassGain);
      bassGain.connect(this.filterNode);
      bassOsc.start(now);
      bassOsc.stop(now + stepDurSec * 2.0);
    }

    // Soft rhythmic tick on beat 0 & 4 for groove
    if (this.step % 4 === 0 && this.mood !== 'obsidian-lofi') {
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(125, now);
      kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      kickGain.gain.setValueAtTime(0.32, now);
      kickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      kickOsc.connect(kickGain);
      kickGain.connect(this.filterNode);
      kickOsc.start(now);
      kickOsc.stop(now + 0.12);
    }

    this.step = (this.step + 1) % 16;
  }

  private scheduleLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (!this.playing || typeof window === 'undefined') return;
    const pattern = MOOD_PATTERNS[this.mood];
    const intervalMs = Math.round((60 / pattern.bpm / 2) * 1000);
    this.triggerStep();
    this.timerId = window.setInterval(() => {
      this.triggerStep();
    }, intervalMs);
  }

  public start(mood?: SynthMoodId): void {
    if (mood) this.mood = mood;
    this.playing = true;
    this.ensureAudioGraph();
    if (this.filterNode && this.ctx) {
      this.filterNode.frequency.setTargetAtTime(
        MOOD_PATTERNS[this.mood].filterHz,
        this.ctx.currentTime,
        0.05
      );
    }
    this.syncGain();
    this.scheduleLoop();
    this.emit();
  }

  public stop(): void {
    this.playing = false;
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.syncGain();
    this.emit();
  }

  public toggle(): void {
    if (this.playing) this.stop();
    else this.start();
  }

  public setMood(mood: SynthMoodId): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.step = 0;
    if (this.filterNode && this.ctx) {
      this.filterNode.frequency.setTargetAtTime(
        MOOD_PATTERNS[mood].filterHz,
        this.ctx.currentTime,
        0.05
      );
    }
    if (this.playing) {
      this.scheduleLoop();
    }
    this.emit();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncGain();
    this.emit();
  }

  public setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;
    this.syncGain();
    this.emit();
  }

  public getSnapshot(): AmbientSynthSnapshot {
    return {
      playing: this.playing,
      mood: this.mood,
      volume: this.volume,
      muted: this.muted,
      step: this.step,
    };
  }

  public getVisualizerLevels(barCount = 16): number[] {
    if (!this.playing || this.muted) {
      return Array.from({ length: barCount }, () => 0.08);
    }

    const bpm = MOOD_PATTERNS[this.mood].bpm;
    const beatPhase = Date.now() * 0.001 * (bpm / 60) * Math.PI;
    const stepPulse = this.step % 4 === 0 ? 0.14 : this.step % 2 === 0 ? 0.06 : 0;

    if (this.analyser && this.freqData) {
      this.analyser.getByteFrequencyData(this.freqData);
      const scanLimit = Math.min(this.freqData.length, 24);
      let maxBin = 0;
      for (let i = 1; i < scanLimit; i += 1) {
        if (this.freqData[i] > maxBin) maxBin = this.freqData[i];
      }
      if (maxBin >= 32) {
        const scale = Math.max(96, maxBin);
        return Array.from({ length: barCount }, (_, i) => {
          const normPos = i / Math.max(1, barCount - 1);
          const bin = Math.min(scanLimit - 1, 1 + Math.floor(normPos * (scanLimit - 2)));
          const tiltBoost = 1 + normPos * 0.55;
          const fftVal = (this.freqData![bin] / scale) * tiltBoost;
          const shimmer = 0.14 * Math.sin(beatPhase * 1.4 + i * 0.6) + stepPulse * (1 - Math.abs(normPos - 0.4));
          return Math.max(0.18, Math.min(0.96, fftVal * 0.84 + Math.max(0, shimmer)));
        });
      }
    }

    // BPM-synced rhythmic spectrum when analyser is between notes or running in silent/headless environments
    return Array.from({ length: barCount }, (_, i) => {
      const normPos = i / Math.max(1, barCount - 1);
      const arch = 1 - Math.abs(normPos - 0.42) * 0.55;
      const harmonicA = 0.36 * Math.sin(beatPhase + i * 0.52);
      const harmonicB = 0.22 * Math.cos(beatPhase * 1.75 - i * 0.38);
      const harmonicC = 0.12 * Math.sin(beatPhase * 0.65 + i * 1.1);
      const level = (0.46 + harmonicA + harmonicB + harmonicC + stepPulse) * arch;
      return Math.max(0.18, Math.min(0.94, level));
    });
  }

  public subscribe(listener: SynthListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const ambientSynth = new AmbientSynthEngine();
