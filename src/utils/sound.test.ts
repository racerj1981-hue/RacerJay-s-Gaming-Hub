import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAllowHoverTick, soundFx } from './sound';

test('shouldAllowHoverTick enforces cooldown between rapid hover events', () => {
  assert.equal(shouldAllowHoverTick(100, 0, 68), true);
  assert.equal(shouldAllowHoverTick(140, 100, 68), false);
  assert.equal(shouldAllowHoverTick(167, 100, 68), false);
  assert.equal(shouldAllowHoverTick(168, 100, 68), true);
  assert.equal(shouldAllowHoverTick(250, 100, 68), true);
});

test('website UI sound methods safely no-op in non-browser / muted environments', () => {
  const prev = soundFx.enabled;
  soundFx.enabled = false;
  assert.doesNotThrow(() => {
    soundFx.uiHover();
    soundFx.uiClick();
    soundFx.uiNav();
    soundFx.uiLaunch();
    soundFx.uiFavorite(true);
    soundFx.uiFavorite(false);
    soundFx.uiToggle(true);
    soundFx.uiToggle(false);
    soundFx.uiOpen();
    soundFx.uiClose();
    soundFx.uiStealth();
    soundFx.uiCopy();
    soundFx.uiReset();
    soundFx.uiPreview();
    soundFx.xpTick();
    soundFx.newBest();
    soundFx.achievement();
    soundFx.levelUp(true);
  });
  soundFx.enabled = prev;
});
