import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SOURCE_CHAMBERS,
  SOURCE_VMF_ARCHIVE,
  createSourceChamberState,
  fireSourcePortal,
  parseVmfBlueprint,
  raycast3DBlocks,
  stepSourcePhysics,
  toggleSourceCubeCarry,
  vec3,
} from './portal2SourceEngine';

test('all 6 Portal 2 Source chambers have valid geometry, spawn, and .vmf source', () => {
  assert.equal(SOURCE_CHAMBERS.length, 6);
  assert.ok(SOURCE_VMF_ARCHIVE.length >= 12);

  for (const ch of SOURCE_CHAMBERS) {
    assert.ok(ch.vmfFile.endsWith('.vmf'));
    assert.ok(ch.blocks.length >= 5, `${ch.id} should have enclosure geometry`);
    assert.ok(ch.vmfSource.includes('world'), `${ch.id} should contain valid .vmf source`);
    assert.ok(ch.vmfSource.includes('info_player_start'));
  }
});

test('parseVmfBlueprint parses Source solids, portalable textures, and entities', () => {
  const sampleVmf = `
    world
    {
      "classname" "worldspawn"
      solid
      {
        "id" "10"
        side
        {
          "plane" "(-256 -256 0) (256 -256 0) (256 256 0)"
          "material" "TILE/WHITE_WALL_TILE003A"
        }
        side
        {
          "plane" "(-256 256 -32) (256 256 -32) (256 -256 -32)"
          "material" "TILE/WHITE_WALL_TILE003A"
        }
      }
    }
    entity
    {
      "classname" "info_player_start"
      "origin" "0 -192 16"
    }
    entity
    {
      "classname" "prop_weighted_cube"
      "origin" "64 0 48"
    }
    entity
    {
      "classname" "prop_floor_button"
      "origin" "-64 128 0"
    }
    entity
    {
      "classname" "prop_testchamber_door"
      "origin" "0 320 0"
    }
  `;

  const parsed = parseVmfBlueprint(sampleVmf, 'sp_a1_test_d.vmf');
  assert.equal(parsed.vmfFile, 'sp_a1_test_d.vmf');
  assert.ok(parsed.blocks.some((b) => b.kind === 'portalable'));
  assert.equal(parsed.cubes.length, 1);
  assert.equal(parsed.buttons.length, 1);
  assert.equal(parsed.exitDoor.requiresButton, true);
  assert.ok(Math.abs(parsed.spawn.z - 3) < 0.05);
});

test('3D raycast hits portalable walls and rejects metallic surfaces', () => {
  const state = createSourceChamberState(SOURCE_CHAMBERS[0]);
  // Look toward the west white portalable wall (yaw = +PI/2 looks toward -X)
  state.yaw = Math.PI / 2;
  state.pitch = 0;
  const blueRes = fireSourcePortal(state, 'blue');
  assert.equal(blueRes.placed, true);
  assert.ok(state.bluePortal);
  assert.equal(state.bluePortal.normal.x, 1);

  // Look toward the east metallic wall (yaw = -PI/2 looks toward +X)
  state.yaw = -Math.PI / 2;
  state.pitch = 0;
  const metalRes = fireSourcePortal(state, 'orange');
  assert.equal(metalRes.placed, false);
  assert.ok(metalRes.reason?.toLowerCase().includes('non-portalable'));

  const directHit = raycast3DBlocks(vec3(0, 1.5, 5), vec3(1, 0, 0), state.chamber.blocks);
  assert.ok(directHit);
  assert.equal(directHit.block.kind, 'metal');
});

test('walking into a Blue portal teleports player out of linked Orange portal with velocity', () => {
  const state = createSourceChamberState(SOURCE_CHAMBERS[0]);
  state.bluePortal = {
    color: 'blue',
    pos: vec3(-7, 1.5, 2),
    normal: vec3(1, 0, 0),
    up: vec3(0, 1, 0),
    right: vec3(0, 0, -1),
    blockId: 'wall-west',
  };
  state.orangePortal = {
    color: 'orange',
    pos: vec3(0, 4.5, -7.5),
    normal: vec3(0, 0, 1),
    up: vec3(0, 1, 0),
    right: vec3(1, 0, 0),
    blockId: 'wall-north',
  };

  state.playerPos = vec3(-6.45, 0.5, 2);
  state.playerVel = vec3(-5.0, 0, 0);

  const ev = stepSourcePhysics(state, { forward: 0, strafe: 0, jump: false }, 0.016);
  assert.equal(ev.teleported, true);
  assert.equal(state.teleportsCount, 1);
  assert.ok(state.playerPos.z < -5.5, 'player should emerge near north exit portal');
  assert.ok(state.playerVel.z > 3.0, 'player should exit with forward momentum');
});

test('Weighted Companion Cube pickup, button press, Faith Plate launch, and Fizzler clearing work', () => {
  // Button + Cube in Chamber 2
  const ch2 = createSourceChamberState(SOURCE_CHAMBERS[1]);
  assert.equal(ch2.exitDoor.requiresButton, true);
  const cube = ch2.cubes[0];
  ch2.playerPos = vec3(cube.pos.x, cube.pos.y - 1.2, cube.pos.z + 1.8);
  ch2.yaw = 0;
  ch2.pitch = 0;
  const picked = toggleSourceCubeCarry(ch2);
  assert.equal(picked, true);
  assert.equal(cube.carried, true);

  // Drop cube directly onto button
  toggleSourceCubeCarry(ch2);
  cube.pos = vec3(ch2.buttons[0].pos.x, ch2.buttons[0].pos.y + cube.size * 0.5, ch2.buttons[0].pos.z);
  cube.vel = vec3(0, 0, 0);
  const btnEv = stepSourcePhysics(ch2, { forward: 0, strafe: 0, jump: false }, 0.016);
  assert.equal(btnEv.buttonChanged, true);
  assert.equal(ch2.buttons[0].pressed, true);

  // Faith Plate launch in Chamber 3
  const ch3 = createSourceChamberState(SOURCE_CHAMBERS[2]);
  ch3.playerPos = { ...ch3.faithPlates[0].pos };
  const fpEv = stepSourcePhysics(ch3, { forward: 0, strafe: 0, jump: false }, 0.016);
  assert.equal(fpEv.faithLaunched, true);
  assert.ok(ch3.playerVel.y > 7);

  // Fizzler clears active portals in Chamber 5
  const ch5 = createSourceChamberState(SOURCE_CHAMBERS[4]);
  ch5.bluePortal = {
    color: 'blue',
    pos: vec3(-7, 2, 4),
    normal: vec3(1, 0, 0),
    up: vec3(0, 1, 0),
    right: vec3(0, 0, -1),
    blockId: 'wall-west',
  };
  ch5.playerPos = vec3(0, 0.2, 0.5);
  const fzEv = stepSourcePhysics(ch5, { forward: 0, strafe: 0, jump: false }, 0.016);
  assert.equal(fzEv.fizzled, true);
  assert.equal(ch5.bluePortal, null);
});
