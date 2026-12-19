class ArcadeSoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public click(): void {
    this.tone(540, 0.045, 'sine', 0.045, 720);
  }

  public nav(): void {
    this.tone(420, 0.055, 'triangle', 0.045, 620);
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

  public newBest(): void {
    this.tone(587, 0.09, 'triangle', 0.08);
    setTimeout(() => this.tone(880, 0.16, 'triangle', 0.09), 75);
  }

  public achievement(): void {
    this.tone(523, 0.1, 'triangle', 0.08);
    setTimeout(() => this.tone(659, 0.1, 'triangle', 0.08), 80);
    setTimeout(() => this.tone(784, 0.12, 'triangle', 0.09), 160);
    setTimeout(() => this.tone(1046, 0.22, 'triangle', 0.09), 240);
  }

  public victory(): void {
    this.tone(523, 0.12, 'triangle', 0.09);
    setTimeout(() => this.tone(659, 0.12, 'triangle', 0.09), 90);
    setTimeout(() => this.tone(784, 0.22, 'triangle', 0.1), 180);
  }

  public xpTick(): void {
    this.tone(680, 0.07, 'sine', 0.055, 960);
  }

  public confettiPop(): void {
    this.tone(240, 0.06, 'sine', 0.08, 95);
    setTimeout(() => this.tone(920, 0.055, 'triangle', 0.045, 1380), 25);
    setTimeout(() => this.tone(1180, 0.07, 'sine', 0.04, 1680), 55);
  }

  public levelUp(promotedRankTier = false): void {
    // Punchy sub-bass launch + celebratory rising fanfare chord
    this.tone(120, 0.14, 'sine', 0.11, 52);
    this.tone(523.25, 0.13, 'triangle', 0.095); // C5
    setTimeout(() => this.tone(659.25, 0.13, 'triangle', 0.095), 75); // E5
    setTimeout(() => this.tone(783.99, 0.15, 'triangle', 0.1), 150); // G5
    setTimeout(() => {
      this.tone(1046.5, 0.34, 'triangle', 0.11); // C6
      this.tone(523.25, 0.32, 'sine', 0.07); // C5 warmth
      if (promotedRankTier) {
        this.tone(1318.5, 0.36, 'sine', 0.065); // E6 shimmer
      }
    }, 230);
    setTimeout(() => {
      this.confettiPop();
      if (promotedRankTier) {
        this.tone(1567.98, 0.38, 'triangle', 0.085); // G6 crown note
      }
    }, 340);
  }

  public crash(): void {
    this.tone(125, 0.16, 'sawtooth', 0.1, 45);
    setTimeout(() => this.tone(95, 0.2, 'square', 0.07, 42), 55);
  }

  public gameOver(): void {
    this.tone(320, 0.16, 'sawtooth', 0.08, 210);
    setTimeout(() => this.tone(200, 0.26, 'sawtooth', 0.08, 95), 140);
  }
}

export const soundFx = new ArcadeSoundEngine();
