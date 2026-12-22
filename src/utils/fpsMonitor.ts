import { FpsBoostMode } from '../types';

export interface FpsMonitorSnapshot {
  fps: number;
  avgFrameMs: number;
  p95FrameMs: number;
  lagSpikes: number;
  autoTriggered: boolean;
  boostActive: boolean;
  reliefActivations: number;
}

/**
 * Pure frame-time & automatic lag handler engine (unit-testable without DOM).
 * Measures rolling frame duration, ignores tab-background pauses (>250ms),
 * and engages lag relief with hysteresis so low-end school Chromebooks stay smooth.
 */
export class FpsLagTracker {
  private readonly maxSamples: number;
  private readonly samples: number[] = [];
  private mode: FpsBoostMode;
  private autoTriggered = false;
  private sustainedLagMs = 0;
  private sustainedSmoothMs = 0;
  private lagSpikes = 0;
  private reliefActivations = 0;

  constructor(initialMode: FpsBoostMode = 'auto', maxSamples = 30) {
    this.mode = initialMode;
    this.maxSamples = Math.max(10, maxSamples);
  }

  public setMode(mode: FpsBoostMode): FpsMonitorSnapshot {
    this.mode = mode;
    if (mode !== 'auto') {
      this.autoTriggered = false;
      this.sustainedLagMs = 0;
      this.sustainedSmoothMs = 0;
    }
    return this.getSnapshot();
  }

  public getMode(): FpsBoostMode {
    return this.mode;
  }

  public reset(): void {
    this.samples.length = 0;
    this.sustainedLagMs = 0;
    this.sustainedSmoothMs = 0;
    this.lagSpikes = 0;
    this.autoTriggered = false;
  }

  /**
   * Feeds a single requestAnimationFrame delta (in milliseconds).
   * Returns updated snapshot and whether auto lag relief was just triggered on this frame.
   */
  public recordFrame(rawDeltaMs: number): {
    snapshot: FpsMonitorSnapshot;
    justTriggeredAuto: boolean;
  } {
    let justTriggeredAuto = false;

    // Ignore non-positive or tab-backgrounded stall jumps (> 250ms)
    if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0 || rawDeltaMs > 250) {
      return { snapshot: this.getSnapshot(), justTriggeredAuto: false };
    }

    const dt = Math.max(4, rawDeltaMs);
    this.samples.push(dt);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }

    if (dt >= 45) {
      this.lagSpikes += 1;
    }

    const { avgFrameMs, p95FrameMs } = this.computeMetrics();

    if (this.mode === 'auto' && this.samples.length >= 12) {
      const isLagging = avgFrameMs > 34 || p95FrameMs > 52;
      const isVerySmooth = avgFrameMs < 19.5 && p95FrameMs < 25;

      if (!this.autoTriggered) {
        if (isLagging) {
          this.sustainedLagMs += dt;
          if (this.sustainedLagMs >= 2000) {
            this.autoTriggered = true;
            this.reliefActivations += 1;
            this.sustainedSmoothMs = 0;
            justTriggeredAuto = true;
          }
        } else {
          this.sustainedLagMs = Math.max(0, this.sustainedLagMs - dt * 1.5);
        }
      } else if (isVerySmooth) {
        this.sustainedSmoothMs += dt;
        // Require 12 seconds of silky smooth frames before relaxing auto lag relief
        if (this.sustainedSmoothMs >= 12000) {
          this.autoTriggered = false;
          this.sustainedLagMs = 0;
          this.sustainedSmoothMs = 0;
        }
      } else {
        this.sustainedSmoothMs = Math.max(0, this.sustainedSmoothMs - dt * 0.5);
      }
    }

    return { snapshot: this.getSnapshot(), justTriggeredAuto };
  }

  private computeMetrics(): { fps: number; avgFrameMs: number; p95FrameMs: number } {
    if (this.samples.length === 0) {
      return { fps: 60, avgFrameMs: 16.67, p95FrameMs: 16.67 };
    }
    let sum = 0;
    for (let i = 0; i < this.samples.length; i += 1) {
      sum += this.samples[i];
    }
    const avgFrameMs = sum / this.samples.length;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const p95Idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
    const p95FrameMs = sorted[p95Idx];
    const fps = Math.max(1, Math.min(144, Math.round(1000 / Math.max(1, avgFrameMs))));
    return {
      fps,
      avgFrameMs: Math.round(avgFrameMs * 10) / 10,
      p95FrameMs: Math.round(p95FrameMs * 10) / 10,
    };
  }

  public getSnapshot(): FpsMonitorSnapshot {
    const { fps, avgFrameMs, p95FrameMs } = this.computeMetrics();
    const boostActive = this.mode === 'on' || (this.mode === 'auto' && this.autoTriggered);
    return {
      fps,
      avgFrameMs,
      p95FrameMs,
      lagSpikes: this.lagSpikes,
      autoTriggered: this.autoTriggered,
      boostActive,
      reliefActivations: this.reliefActivations,
    };
  }
}

/**
 * Applies GPU/CPU relief flags onto the document & global runtime so CSS effects,
 * ambient hub animations, and Canvas DPR scaling respond immediately.
 */
export function applyFpsBoostEnvironment(boostActive: boolean, gameOpen: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.fpsBoost = boostActive ? 'on' : 'off';
    document.documentElement.dataset.gameOpen = gameOpen ? 'true' : 'false';
  }
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).__RJ_FPS_BOOST__ = boostActive;
  }
}

export function getOptimalCanvasDpr(maxNormalDpr = 2): number {
  if (typeof window === 'undefined') return 1;
  const boosted = Boolean((window as unknown as Record<string, unknown>).__RJ_FPS_BOOST__);
  if (boosted) return 1;
  return Math.min(maxNormalDpr, window.devicePixelRatio || 1);
}
