import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FpsLagTracker } from './fpsMonitor.ts';

describe('FpsLagTracker (FPS Booster & Auto-Lag Handler)', () => {
  it('stays calm on smooth 60fps frames and ignores >250ms background pauses', () => {
    const tracker = new FpsLagTracker('auto');
    for (let i = 0; i < 40; i += 1) {
      const { snapshot, justTriggeredAuto } = tracker.recordFrame(16.67);
      assert.equal(justTriggeredAuto, false);
      assert.equal(snapshot.autoTriggered, false);
      assert.equal(snapshot.boostActive, false);
    }

    // Tab switch / sleep pause of 1200ms should be ignored completely
    const paused = tracker.recordFrame(1200);
    assert.equal(paused.justTriggeredAuto, false);
    assert.equal(paused.snapshot.autoTriggered, false);
    assert.equal(paused.snapshot.lagSpikes, 0);
    assert.ok(paused.snapshot.fps >= 58 && paused.snapshot.fps <= 62);
  });

  it('automatically engages FPS Boost after sustained low FPS (~22fps for >2s)', () => {
    const tracker = new FpsLagTracker('auto');
    let triggeredCount = 0;

    // 70 frames at 45ms (~22 FPS) = 3.15s total
    for (let i = 0; i < 70; i += 1) {
      const { justTriggeredAuto } = tracker.recordFrame(45);
      if (justTriggeredAuto) triggeredCount += 1;
    }

    const snap = tracker.getSnapshot();
    assert.equal(triggeredCount, 1);
    assert.equal(snap.autoTriggered, true);
    assert.equal(snap.boostActive, true);
    assert.equal(snap.reliefActivations, 1);
    assert.ok(snap.fps <= 25);
  });

  it('uses hysteresis and relaxes auto lag relief only after sustained smooth frames', () => {
    const tracker = new FpsLagTracker('auto');
    for (let i = 0; i < 70; i += 1) {
      tracker.recordFrame(48);
    }
    assert.equal(tracker.getSnapshot().autoTriggered, true);

    // 2 seconds of 60fps is NOT enough to turn off relief (avoids thrashing)
    for (let i = 0; i < 120; i += 1) {
      tracker.recordFrame(16.6);
    }
    assert.equal(tracker.getSnapshot().autoTriggered, true);

    // 14+ seconds of silky 60fps relaxes auto relief
    for (let i = 0; i < 900; i += 1) {
      tracker.recordFrame(16.6);
    }
    assert.equal(tracker.getSnapshot().autoTriggered, false);
    assert.equal(tracker.getSnapshot().boostActive, false);
  });

  it('respects forced Always On and Off modes', () => {
    const tracker = new FpsLagTracker('on');
    assert.equal(tracker.getSnapshot().boostActive, true);
    assert.equal(tracker.getSnapshot().autoTriggered, false);

    tracker.setMode('off');
    for (let i = 0; i < 80; i += 1) {
      const { justTriggeredAuto } = tracker.recordFrame(60);
      assert.equal(justTriggeredAuto, false);
    }
    assert.equal(tracker.getSnapshot().boostActive, false);
    assert.equal(tracker.getSnapshot().autoTriggered, false);
  });
});
