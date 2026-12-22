import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createChamberState,
  firePortalShot,
  PORTAL_CHAMBERS,
  raycastPortalSurface,
  stepPortal2,
  toggleCarryCube,
} from './portal2Engine.ts';

const IDLE = { left: false, right: false, jump: false };

describe('Portal 2 Test Chamber Engine', () => {
  it('defines 8 valid chambers with spawns, blocks, and exit doors', () => {
    assert.equal(PORTAL_CHAMBERS.length, 8);
    PORTAL_CHAMBERS.forEach((chamber, idx) => {
      const state = createChamberState(idx);
      assert.equal(state.chamber.number, idx + 1);
      assert.ok(state.chamber.blocks.length >= 4);
      assert.ok(state.chamber.door.w > 0 && state.chamber.door.h > 0);
      assert.equal(state.chamberCleared, false);
    });
  });

  it('places portals on white portalable panels and rejects metal surfaces', () => {
    const state = createChamberState(0); // Chamber 01
    // Fire Blue left onto portalable left wall (x=32..60, y=240..468)
    const blue = firePortalShot(state, 'blue', 40, 380);
    assert.equal(blue.placed, true);
    assert.ok(state.portals.blue !== null);
    assert.equal(state.portals.blue?.normal, 'right');

    // Fire Orange straight up at metal ceiling (y=0..32) -> rejected
    const metalShot = firePortalShot(state, 'orange', state.player.x, 10);
    assert.equal(metalShot.placed, false);
    assert.equal(state.portals.orange, null);

    // Fire Orange right onto far portalable wall (x=900..928, y=240..468)
    const orange = firePortalShot(state, 'orange', 910, 380);
    assert.equal(orange.placed, true);
    const orangePortal = state.portals.orange as { normal: string } | null;
    assert.ok(orangePortal !== null);
    assert.equal(orangePortal.normal, 'left');
  });

  it('allows portal shots to pass straight through glass barriers', () => {
    const state = createChamberState(3); // Chamber 04 has full-height glass at x=460
    const hit = raycastPortalSurface(
      state.chamber.blocks,
      state.player.x,
      state.player.y - 6,
      910,
      380
    );
    assert.ok(hit !== null);
    assert.equal(hit.block.type, 'portalable');
    assert.ok(hit.x >= 898, `Expected hit beyond glass barrier, got x=${hit.x}`);
  });

  it('teleports player between linked Blue and Orange portals and clears Chamber 01', () => {
    const state = createChamberState(0);
    // Place Blue on left portalable wall and Orange on right portalable wall
    assert.equal(firePortalShot(state, 'blue', 40, 420).placed, true);
    assert.equal(firePortalShot(state, 'orange', 910, 420).placed, true);

    // Walk left into Blue portal
    let teleported = false;
    for (let i = 0; i < 80; i += 1) {
      stepPortal2(state, { left: true, right: false, jump: false }, 1 / 60);
      if (state.player.x > 650) {
        teleported = true;
        break;
      }
    }
    assert.equal(teleported, true, 'Player should teleport across chasm through linked portals');

    // Walk left toward exit door at x=790..844
    for (let i = 0; i < 120 && !state.chamberCleared; i += 1) {
      const targetX = state.chamber.door.x + state.chamber.door.w / 2;
      const moveLeft = state.player.x > targetX;
      stepPortal2(state, { left: moveLeft, right: !moveLeft, jump: false }, 1 / 60);
    }
    assert.equal(state.chamberCleared, true, 'Player should clear Chamber 01 upon entering open exit door');
  });

  it('picks up & drops Weighted Cubes and opens locked Exit Doors via Floor Buttons', () => {
    const state = createChamberState(2); // Chamber 03 has button btn-3 and cube-3
    assert.equal(state.doorOpen, false);

    // Move player next to cube-3 and pick it up
    const cube = state.cubes[0];
    state.player.x = cube.x + 20;
    state.player.y = cube.y;
    assert.equal(toggleCarryCube(state), 'picked');
    assert.equal(state.player.holdingCubeId, cube.id);

    // Move over floor button btn-3 (x=580..652, y=468) and drop cube onto it
    const btn = state.chamber.buttons[0];
    state.player.x = btn.x + btn.w / 2 - 20;
    state.player.y = btn.y - 24;
    stepPortal2(state, IDLE, 1 / 60);
    assert.equal(toggleCarryCube(state), 'dropped');

    // Place cube squarely on button and settle physics
    cube.x = btn.x + btn.w / 2;
    cube.y = btn.y - cube.size / 2;
    cube.vx = 0;
    cube.vy = 0;
    // Move player away so only the cube presses the button
    state.player.x = 420;
    state.player.y = 440;
    for (let i = 0; i < 15; i += 1) {
      stepPortal2(state, IDLE, 1 / 60);
    }

    assert.ok(state.pressedButtonIds.includes(btn.id), 'Weighted Cube should depress the floor button');
    assert.equal(state.doorOpen, true, 'Exit Door should open when required button is pressed');
  });
});
