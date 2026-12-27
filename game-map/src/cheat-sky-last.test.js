import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { WebGLRenderList } from '../../node_modules/three/src/renderers/webgl/WebGLRenderLists.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { isSky, skyTurn } from './cheat/gate/sky-last.js';
import { switchOf } from './cheat/parts/kinds.js';
import { riverSky } from './world-real/sky.js';
import { keepThin, orderThin } from './world-real/thin-parts.js';

function stage() {
  const scene = new THREE.Scene(), acts = new Set(), counts = {}, ranges = [], sky = riverSky().mesh;
  const box = material => new THREE.Mesh(new THREE.BoxGeometry(), material);
  const wall = box(new THREE.MeshStandardMaterial()), far = box(new THREE.MeshStandardMaterial()), thin = orderThin(box(keepThin(new THREE.MeshStandardMaterial(), 'boxes'))), glass = box(new THREE.MeshStandardMaterial({ transparent: true }));
  Object.assign(wall, { name: '벽' }); Object.assign(far, { name: '먼 땅' }); Object.assign(thin, { name: '가는 것' }); Object.assign(glass, { name: '유리' }); sky.name = '하늘';
  scene.add(thin, wall, sky, glass, far);
  const renderer = { getContext: () => ({ depthRange: (...range) => ranges.push(range) }) };
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = on => { if (on) acts.add('skyLast'); else acts.delete('skyLast'); lean.changed(); };
  /** three.js 의 그릴 차례 그대로 그린다. */
  function draw() {
    const list = new WebGLRenderList(), drawn = [];
    list.init();
    for (const object of scene.children) list.push(object, object.geometry, object.material, 0, object.position.z, null, new THREE.PerspectiveCamera());
    list.sort();
    for (const { object } of [...list.opaque, ...list.transparent]) {
      ranges.length = 0;
      object.onBeforeRender(renderer, scene); drawn.push([object.name, ranges.at(-1)?.join() ?? '그대로']); object.onAfterRender(renderer, scene);
      if (ranges.length) assert.deepEqual(ranges.at(-1), [0, 1], '그린 뒤 깊이의 범위를 되돌림');
    }
    return drawn;
  }
  return { scene, sky, lean, turn, draw, counts };
}

test('켜면 하늘을 불투명한 것 뒤, 섞어 그리는 가는 것 앞에서 가장 먼 깊이로 그린다', () => {
  const { turn, draw, counts } = stage(), plain = draw();
  assert.equal(plain[0][0], '하늘', '게임은 맨 먼저 그린다');
  assert.ok(plain.every(([, range]) => range === '그대로'));
  turn(true);
  const last = draw();
  assert.deepEqual(last.map(([name]) => name).slice(-3), ['하늘', '가는 것', '유리']);
  assert.deepEqual(last.filter(([, range]) => range !== '그대로'), [['하늘', '1,1']]);
  assert.equal(counts.skyLast, 1);
  assert.ok(skyTurn > 0 && skyTurn < 1);
});
test('하늘은 깊이를 적지 않고, 비어 있는 화소의 깊이 1과 같을 때 그려진다', () => {
  const { sky } = stage();
  assert.deepEqual([isSky(sky), sky.material.depthWrite, sky.material.depthTest, sky.material.depthFunc, sky.material.transparent], [true, false, true, THREE.LessEqualDepth, false]);
});
test('끄면 차례와 앞뒤의 함수가 처음과 같다', () => {
  const { sky, turn, draw, lean } = stage(), own = [sky.renderOrder, sky.onBeforeRender, sky.onAfterRender, Object.keys(sky).length, sky.material], first = draw(), now = () => [sky.renderOrder, sky.onBeforeRender, sky.onAfterRender, Object.keys(sky).length, sky.material];
  turn(true); turn(true); turn(false);
  assert.deepEqual(now(), own);
  assert.deepEqual(draw(), first);
  turn(true); lean.close();
  assert.deepEqual(now(), own, '켠 채로 닫아도 되돌림');
});
test('하늘이 없는 판에서는 없다고 답하고 아무것도 바꾸지 않는다', () => {
  const { scene, sky, lean, turn } = stage();
  assert.equal(lean.has('skyLast'), true);
  sky.removeFromParent();
  assert.deepEqual([lean.has('skyLast'), lean.has('shadow')], [false, undefined]);
  turn(true); turn(false);
  assert.equal(scene.children.length, 4);
  assert.deepEqual(switchOf('sky.last').acts, ['skyLast']);
});
