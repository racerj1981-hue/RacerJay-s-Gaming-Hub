import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHttpFromCubes,
  createElementCubeMeta,
  createModifierCubeMeta,
  createTextCubeMeta,
  getHttportalPreset,
  parseHttportalCommand,
} from './httportal';

test('HTTPortal command parser handles authentic p2r3/HTTPortal VScript commands', () => {
  const openH1 = parseHttportalCommand('script newElement(H1)');
  assert.equal(openH1.type, 'spawn');
  if (openH1.type === 'spawn') {
    assert.equal(openH1.meta.kind, 'element');
    assert.equal(openH1.meta.tag, 'H1');
    assert.equal(openH1.meta.closing, false);
    assert.equal(openH1.meta.label, '<H1>');
  }

  const closeH1 = parseHttportalCommand('script newElement(-H1)');
  assert.equal(closeH1.type, 'spawn');
  if (closeH1.type === 'spawn') {
    assert.equal(closeH1.meta.closing, true);
    assert.equal(closeH1.meta.label, '</H1>');
  }

  const textNode = parseHttportalCommand('script newElement("Hello, World!")');
  assert.equal(textNode.type, 'spawn');
  if (textNode.type === 'spawn') {
    assert.equal(textNode.meta.kind, 'text');
    assert.equal(textNode.meta.text, 'Hello, World!');
  }

  const styleMod = parseHttportalCommand('script newModifier("style", "color: red")');
  assert.equal(styleMod.type, 'spawn');
  if (styleMod.type === 'spawn') {
    assert.equal(styleMod.meta.kind, 'modifier');
    assert.equal(styleMod.meta.modifierName, 'style');
    assert.equal(styleMod.meta.modifierValue, 'color: red');
  }

  const getCmd = parseHttportalCommand('GET');
  assert.equal(getCmd.type, 'get');

  // Blocks unsafe script tags and inline event handlers
  const blockedTag = parseHttportalCommand('script newElement(SCRIPT)');
  assert.equal(blockedTag.type, 'error');
  const blockedEvent = parseHttportalCommand('script newModifier("onclick", "alert(1)")');
  assert.equal(blockedEvent.type, 'error');
});

test('buildHttpFromCubes orders cubes top-to-bottom, left-to-right and stacks modifier cubes', () => {
  const h1Open = createElementCubeMeta('H1', false)!;
  const h1Close = createElementCubeMeta('H1', true)!;
  const mod1 = createModifierCubeMeta('style', 'color: #22d3ee')!;
  const mod2 = createModifierCubeMeta('style', 'font-size: 28px')!;
  const text = createTextCubeMeta('Aperture Science');

  const result = buildHttpFromCubes([
    { id: 'c-close', x: 380, y: 244, size: 32, httpMeta: h1Close },
    { id: 'c-mod2', x: 202, y: 180, size: 32, httpMeta: mod2 },
    { id: 'c-open', x: 200, y: 244, size: 32, httpMeta: h1Open },
    { id: 'c-mod1', x: 198, y: 212, size: 32, httpMeta: mod1 },
    { id: 'c-text', x: 290, y: 248, size: 32, httpMeta: text },
  ]);

  assert.equal(
    result.html,
    '<h1 style="color: #22d3ee; font-size: 28px">Aperture Science</h1>'
  );
  assert.equal(result.attachments.length, 2);
  assert.match(result.httpResponse, /^HTTP\/1\.1 200 OK/);
  assert.match(result.httpResponse, /Server: Portal 2 \(HTTPortal\)/);
  assert.match(result.httpResponse, /Content-Type: text\/html/);
});

test('getHttportalPreset produces valid live HTML out of the box', () => {
  const starter = getHttportalPreset('starter').map((c) => ({ ...c, size: 32 }));
  const built = buildHttpFromCubes(starter);
  assert.ok(built.html.includes('Hello from Portal 2!'));
  assert.ok(built.html.includes('<h1 style='));
  assert.ok(built.html.includes('</h1>'));
  assert.ok(built.attachments.length >= 2);
});
