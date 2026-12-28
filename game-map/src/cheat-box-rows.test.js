// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 한 메시에 함께 든 먼 차, 간판, 시설을 카메라를 멈춘 채 끄고 켠다. 남은 상자가 켠 때의 값과 차례 그대로인지 GPU 로 가는 배열에서 견준다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { openBoxRows } from './cheat/gate/box-rows.js';
import { tankAt } from './cheat/gate/repaint.js';
import { makeDetailRange, streetCards } from './world-real/detail-range.js';
import { box, page, streetBoxes } from './world-real/detail-range/boxes.js';
import { assembleFixtures } from './world-real/street-fixtures.js';
import { pixelStep } from './world-real/thin-parts.js';

const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
/** 상자를 적은 모형마다의 종류. 치트의 표를 읽지 않고 손으로 적었다. */
const kindBy = { 'Utility poles': 'props', 'Street signs': 'signs', 'Car paint': 'cars', Coach: 'cars', crushedCar: 'cars', fallenLamp: 'props', 'Namsan flower beds': 'trees', 'Guard fences': 'props', 'Site works': 'props' };
const byHand = ['Car paint', 'fallenLamp', 'Coach', 'Namsan flower beds', 'crushedCar', 'Guard fences', 'Site works'];

/** 게임이 고른 전신주와 표지판에 다른 물건 `many` 개를 섞은 묶음. */
function street(t, many = page + 20) {
  const before = globalThis.document, step = pixelStep.value;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  pixelStep.value = 2 / 663;
  t.after(() => { globalThis.document = before; pixelStep.value = step; tankAt.value.set(0, 0, 0); });
  const boxes = streetBoxes(streetCards, { room: 1024 }), group = new THREE.Group(), eye = new THREE.PerspectiveCamera(44, 2, 1, 5000), hide = new Set(), acts = new Set(), { mesh, shelf } = boxes, plain = boxes.send;
  assembleFixtures(group, { street: { signals: [{ id: 'a', point: [0, 0], toRoad: [0, 1], role: 'utility_pole' }, { id: 'b', point: [9, 3], toRoad: [.6, .8], role: 'traffic_sign', code: 'AET009' }] }, structures: { buildings: [] } }, () => 0, () => false);
  const details = makeDetailRange(group, { boxes }), other = boxes.owner(), place = new THREE.Matrix4(), solid = [box([1, 1, 1], [0, .5, 0], '#808080', { paint: true }), box([1, 2, 1], [0, 2, 0], '#ffffff')];
  let time = 0;
  /** 카메라는 늘 같은 자리다. */
  const frame = () => { eye.position.set(0, 2, 180); eye.lookAt(0, 2, 0); eye.updateMatrixWorld(); details.update(eye, eye.position, eye.position, time += 1 / 30); boxes.send(); };
  function fill() {
    other.begin();
    for (let i = 0; i < many; i++) other.put(solid, place.makeTranslation(i * 3, 0, -i).elements, 0, [0, 0], [i / many, .5, .25], 0, i % 3 ? 0 : 1 + i / many, byHand[i % byHand.length]);
  }
  fill();
  for (let i = 0; i < 20; i++) frame();
  const { lodDither, boxFinish, boxTaper, boxShade } = mesh.geometry.attributes;
  const rows = () => Array.from({ length: mesh.count }, (_, i) => [mesh.instanceMatrix, mesh.instanceColor, lodDither, boxFinish, boxTaper, boxShade].map(({ array, itemSize }) => [...array.subarray(i * itemSize, (i + 1) * itemSize)]));
  /** 메시에 놓인 차례대로 상자를 적은 모형의 이름. */
  function names() {
    const list = [];
    for (const own of boxes.owners) for (let i = 0, at = own.first; i < own.count; i++) { list.push(shelf.from[at * page + i % page]); if (i % page === page - 1) at = shelf.next[at]; }
    return list;
  }
  const only = openBoxRows({ boxes, hide, acts });
  t.after(() => only.close());
  return { boxes, mesh, hide, acts, plain, frame, fill, rows, names, only, turn(...kinds) { hide.clear(); for (const kind of kinds) hide.add(kind); only.changed(); } };
}

test('멈춘 카메라에서 끈 종류의 상자만 빠지고, 남은 상자의 자리, 색, 점묘, 마감, 차례는 그대로다', t => {
  const at = street(t), all = at.rows(), names = at.names(), { instanceMatrix } = at.mesh;
  assert.equal(all.length, names.length);
  assert.deepEqual([...new Set(names)].sort(), Object.keys(kindBy).sort(), '게임이 상자마다 모형의 이름을 남긴다');
  for (const kinds of [['signs'], ['cars'], ['props'], ['trees'], ['signs', 'cars'], ['signs']]) {
    const kept = all.filter((_, i) => !kinds.includes(kindBy[names[i]])), { version } = instanceMatrix;
    assert.ok(kept.length && kept.length < all.length, kinds.join());
    at.turn(...kinds);
    assert.deepEqual(at.rows(), kept, kinds.join());
    assert.ok(instanceMatrix.version > version, '카메라가 움직이지 않아도 다시 올린다');
    assert.deepEqual(instanceMatrix.updateRanges, [{ start: 0, count: kept.length * 16 }]);
    const seen = [];
    assert.equal(at.only.told(kind => seen.push(kind)), true);
    assert.deepEqual(seen.sort(), [...kinds].sort());
    // 멈춘 장이 이어져도, 게임이 상자를 다시 골라도 빠진 채다.
    const still = instanceMatrix.version;
    at.frame();
    assert.equal(instanceMatrix.version, still, '바뀐 것이 없는 장에는 하는 일이 없다');
    at.fill(); at.frame();
    assert.deepEqual(at.rows(), kept, kinds.join() + ' 다시 고른 뒤');
    at.turn();
    assert.deepEqual(at.rows(), all, kinds.join() + ' 다시 켠 뒤');
  }
});
test('12번은 묶음을 모두 빼고, 12번 밖의 종류는 묶음을 건드리지 않는다. 닫으면 게임의 함수와 상자로 돌아온다', t => {
  const at = street(t), all = at.rows(), { instanceMatrix } = at.mesh, { version } = instanceMatrix;
  at.turn('bridges', 'rails', 'ground', 'walls', 'wrecks');
  assert.deepEqual([instanceMatrix.version, at.mesh.count], [version, all.length]);
  at.turn('trees', 'props', 'signs', 'ads', 'cars');
  assert.deepEqual([at.mesh.count, at.only.told(() => {})], [0, false]);
  at.turn('cars');
  at.only.close();
  assert.equal(at.boxes.send, at.plain);
  assert.deepEqual(at.rows(), all);
});
test('props.half 는 전차에서 112m 밖의 상자만 빼고, 전차가 움직이면 다시 고른다', t => {
  const at = street(t), all = at.rows(), near = x => all.filter(([matrix]) => Math.hypot(matrix[12] - x, matrix[14]) < 112);
  at.acts.add('propHalf');
  at.turn();
  assert.ok(near(0).length < all.length);
  assert.deepEqual(at.rows(), near(0));
  let cut = 0;
  at.only.told(() => {}, (name, n) => { assert.equal(name, 'propHalf'); cut = n; });
  assert.equal(cut, all.length - near(0).length);
  tankAt.value.set(3, 0, 0); at.only.frame();
  assert.deepEqual(at.rows(), near(0), '4m 를 넘어야 다시 고른다');
  tankAt.value.set(90, 0, 0); at.only.frame();
  assert.notDeepEqual(near(90), near(0));
  assert.deepEqual(at.rows(), near(90));
  at.acts.clear(); at.turn();
  assert.deepEqual(at.rows(), all);
});
test('상자 묶음이 없는 장면에서는 하는 일이 없다', () => {
  const only = openBoxRows({ boxes: undefined, hide: new Set(['cars']), acts: new Set(['propHalf']) });
  only.changed(); only.frame(); only.close();
  assert.equal(only.mesh, undefined);
});
