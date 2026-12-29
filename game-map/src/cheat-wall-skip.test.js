// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// walls.skip 은 답이 0이 곱해지는 셈만 뺀다. 셰이더와 거리 단계, 전환 후 복귀를 확인한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { farGlass, farWalls } from './cheat/gate/far-walls.js';
import { openRepaint } from './cheat/gate/repaint.js';
import { liftPow, openWallPow } from './cheat/gate/wall-pow.js';
import { wallSkip } from './cheat/gate/wall-skip.js';
import { clashes, switchOf } from './cheat/parts/kinds.js';

// 창 그림은 캔버스에 그리므로 빈 캔버스를 둔다. 셰이더의 글은 게임의 것 그대로다.
const paper = { scale() {}, fillRect() {}, getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) };
const { mergedSkinMaterial } = await import('./world-real/factory/facade-skin.js');
const { solidOf } = await import('./world-real/cover-split.js');
const { cameraOcclusion } = await import('./world-real/occlusion.js');
const { spanSender } = await import('./world-real/part-spans.js');
const { stagesOf } = await import('./world-real/stage-paint.js');
const wall = () => mergedSkinMaterial({ ids: ['a', 'b'], colorArray: null, dataArray: null, mean: [] }, new THREE.Texture());
const compiled = material => { const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader, {}); return shader; };
const own = compiled(wall()).fragmentShader, next = wallSkip.edit(own), count = (text, part) => text.split(part).length - 1;

/** 조건이 붙은 묶음과 문장. 그 안에서는 이웃 화소가 함께 돌지 않을 수 있다. */
function guarded(text) {
  const found = [];
  for (const each of text.matchAll(/\bif \(/g)) {
    let at = each.index + 4;
    for (let depth = 1; depth; at++) depth += { '(': 1, ')': -1 }[text[at]] ?? 0;
    while (/\s/.test(text[at])) at++;
    const from = at;
    if (text[at] === '{') for (let depth = 1; depth; ) depth += { '{': 1, '}': -1 }[text[++at]] ?? 0;
    else at = text.indexOf(';', at);
    found.push(text.slice(from, at + 1));
  }
  return found;
}
test('갈림길 안에는 화면 미분도, 미분을 스스로 하는 읽기도 없다', () => {
  const body = next.slice(next.indexOf('vec3 paneSide = vec3(0.);'), next.indexOf('diffuseColor *= wallTexel;'));
  const before = own.slice(own.indexOf('vec3 paneSide = vec3(0.);'), own.indexOf('diffuseColor *= wallTexel;'));
  assert.equal(guarded(body).length, guarded(before).length + 3);
  for (const part of guarded(body)) assert.doesNotMatch(part, /\bdFd[xy]\(|\btexture2D\(/);
  // 유리가 들어간 깊이를 셈하는 함수는 창이 있는 화소만 부른다.
  assert.doesNotMatch(next.slice(next.indexOf('vec2 recess('), next.indexOf('void main()')), /\bdFd[xy]\(/);
});
test('화면 미분은 값마다 한 번이고 그림은 같은 수를 읽는다', () => {
  for (const value of ['wallAt', 'finAt', 'uvBay']) for (const axis of ['x', 'y']) assert.equal(count(next, `dFd${axis}(${value})`), 1, value);
  const main = text => text.slice(text.indexOf('void main()'));
  assert.equal(main(next).match(/\b(?:texture2D|textureGrad)\(/g).length, main(own).match(/\b(?:texture2D|textureGrad)\(/g).length);
  const details = text => text.split('\n').filter(line => line.includes('texture2D(wallDetail,'));
  assert.deepEqual(details(next), details(own));
  assert.equal(count(next, 'texture2D(wallDetail,'), 5);
  assert.equal(count(next, 'textureGrad(wallDetail,'), 0);
});
test('창이 아닌 벽의 밝기를 칸마다 바꾸는 줄과 1층 돌, 발코니는 그대로다', () => {
  const kept = [/if \(kind < \.3\) wallTexel\.rgb \*= .*\n/, /float seam = [\s\S]*?rail \* \.75\);\n      \}/];
  for (const part of kept) { const [text] = own.match(part); assert.equal(count(next, text), 1); }
  assert.ok(next.indexOf('else if (pane <= 0.) { }') > next.indexOf('if (kind < .3) wallTexel.rgb'), '밝기를 바꾼 뒤에 커튼을 건너뛴다');
  assert.match(next, /bool windowFar = kind >= \.3 && /);
});
test('먼 벽 스위치와 거듭제곱 스위치를 함께 켜도 저마다 제 글을 찾고, 글이 달라진 판에서는 고치지 않는다', () => {
  const far = farWalls.edit(own), both = wallSkip.edit(farGlass.edit(far)), shader = { ...compiled(wall()), fragmentShader: both };
  assert.ok(both.includes('windowFar') && both.includes('wallFlat'));
  assert.equal(count(both, 'textureGrad(wallDetail'), count(far, 'textureGrad(wallDetail'), '먼 벽이 이미 가른 읽기는 다시 가르지 않는다');
  assert.equal(liftPow(shader), true);
  assert.equal(liftPow({ ...compiled(wall()), fragmentShader: next }), true);
  assert.equal(wallSkip.edit('void main() {}'), undefined);
  assert.equal(wallSkip.edit(own.replace('float bay = max(.5', 'float bay = max(.6').replace('else if (kind < .5)', 'else if (kind < .6)')), undefined);
});
test('켜면 벽만 고친 재질로 보내고 끄면 원래 재질이다', t => {
  const sent = [], acts = new Set(), counts = {}, renderer = { renderBufferDirect: (_c, _f, _g, material) => sent.push(material), info: { render: { frame: 1 } } };
  const paint = openRepaint({ renderer, acts, count: name => { counts[name] = (counts[name] ?? 0) + 1; } }, { wallSkip });
  t.after(() => paint.close());
  const house = wall(), plain = new THREE.MeshStandardMaterial(), send = material => renderer.renderBufferDirect({}, {}, {}, material, {}, null);
  acts.add('wallSkip'); paint.changed(); send(house); send(plain);
  assert.deepEqual([sent[0] === house, sent[0].map === house.map, sent[1] === plain, counts.wallSkip], [false, true, true, 1]);
  acts.clear(); paint.changed(); send(house);
  assert.equal(sent[2] === house, true);
});
test('목록에 있고 벽을 통째로 끄는 스위치와는 함께 켤 수 없다', () => {
  assert.deepEqual(switchOf('walls.skip').acts, ['wallSkip']);
  for (const other of ['9', '9.walls', 'cheap.walls']) assert.equal(clashes([other, 'walls.skip']).length, 1, other);
  assert.deepEqual(clashes(['walls.skip', 'walls.far', 'walls.glass', 'wall.pow']), []);
});

test('남은 벽의 세 단계와 가림을 지키고 절단 조각은 묶음에 적은 그대로 보낸다', t => {
  const sent = [], source = wall(), cover = cameraOcclusion(undefined, new Set([source])), solid = solidOf(source), stages = stagesOf(source);
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, renderBufferDirect: (_c, _s, _g, material) => sent.push(material),
    properties: { get: material => ({ __version: material.version }) }, info: { update() {}, render: { frame: 1 } } };
  const sender = spanSender(renderer, undefined, cover.region), acts = new Set(['wallSkip']), kit = { renderer, acts, count() {} };
  const pow = openWallPow(kit), paint = openRepaint(kit, { wallFar: farWalls, wallGlass: farGlass, wallSkip });
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), geometry = new THREE.BoxGeometry(), mesh = new THREE.Mesh(geometry, [source]);
  let active;
  t.after(() => { active?.close(); paint.close(); pow.close(); sender.close(); cover.dispose(); geometry.dispose(); source.dispose(); });
  const draw = (material, object = mesh, group = null) => renderer.renderBufferDirect(camera, scene, geometry, material, object, group);
  const group = stage => ({ stage, materialIndex: 0, start: 0, count: 3 });
  // 켜기 전 준비도 먼 단계로 그릴 때는 등록된 재질을 그대로 넘긴다.
  pow.ready(); paint.ready(new Set(['wallSkip', 'wallFar', 'wallGlass']));
  draw(source, mesh, group(1)); draw(source, mesh, group(2));
  const ids = list => list.map(material => material.id);
  assert.deepEqual(ids(sent), ids([stages.pick(1, true), stages.pick(2, true)]));
  paint.close(); pow.close(); sent.length = 0;
  active = openRepaint(kit, { wallSkip });
  active.changed();
  draw(source, mesh, group(0)); draw(source, mesh, group(1)); draw(source, mesh, group(2));
  draw(solid); draw(stages.edge);
  draw(source, { sheaves: [{ drawn: 1, material: source }, { drawn: 0, material: stages.pick(1, true) }, { drawn: 1, material: stages.pick(2, true) }] });
  geometry.userData.cutSlot = true;
  draw(source);
  delete geometry.userData.cutSlot;
  assert.match(compiled(sent[0]).fragmentShader, /windowFar/);
  assert.match(compiled(sent[0]).fragmentShader, /coverWhole > screenDither/);
  assert.match(compiled(sent[3]).fragmentShader, /windowFar/);
  assert.doesNotMatch(compiled(sent[3]).fragmentShader, /coverWhole/);
  assert.deepEqual(ids(sent), ids([sent[0], stages.pick(1, true), stages.pick(2, true), sent[3], stages.edge, source, stages.pick(2, true), source]));
  acts.clear(); active.changed(); draw(source, mesh, group(0));
  assert.equal(sent.at(-1).id, source.id);
});
