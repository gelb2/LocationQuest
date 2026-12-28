// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 달리는 차의 모형, 바닥 그늘, 상자를 어느 차의 것인지로 짝짓는다. 자리가 반올림의 경계에 걸쳐도 같은 답을 주고, 어긋난 것은 잡는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { BoxGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { drawRules } from '../../game-map/src/shared/draw-rules.js';
import { noteBoxes } from './box-notes.mjs';
import { carOf, noteCars } from './car-notes.mjs';
import { judge, sorted } from './judge.mjs';
import { makeShooter } from './shots.mjs';

const read = url => readFileSync(url, 'utf8'), source = new URL('../../game-map/src/world-real/', import.meta.url), boxLines = new WeakMap();
globalThis.__boxed = (mesh, lines) => boxLines.set(mesh, lines);
registerHooks({ load(url, context, next) { const text = noteCars(url, read) ?? (url.endsWith('/detail-range/boxes.js') ? noteBoxes(url, read) : undefined); return text ? { shortCircuit: true, format: 'module', source: text } : next(url, context); } });
const { instanceDither } = await import(new URL('lod.js', source)), { trafficSteps } = await import(new URL('traffic.js', source)), { drain } = await import(new URL('steps.js', source));

const rules = drawRules({ battle: true, touch: false }), born = Object.assign(() => [], { boxes: mesh => boxLines.get(mesh) });
function shot(scene, camera, height = 1080) {
  const shooter = makeShooter(), renderer = { ...shooter.stand, getContext: () => shooter.gl, getRenderTarget: () => ({ height }) };
  camera.layers.enableAll(); camera.updateMatrixWorld(); scene.updateMatrixWorld();
  return { name: '한 장', camera, height, focus: new Vector3(), ...sorted(shooter.shoot(renderer, scene, camera), { camera, height, rules, born }) };
}
const isTwice = seen => judge([seen], { rules, born }).some(({ slot }) => slot === '두 번 그림');

/** 40m 자리에서 실제로 잰 가운데. 그늘과 밑판은 모형과 z 의 소수 한 자리가 다르다. */
const spots = { shade: [9476.70238, 27.1343, 1602.95626], body: [9476.72412, 27.83147, 1602.94813], low: [9476.71582, 27.34406, 1602.95142], high: [9476.72265, 27.75398, 1602.94861] };
const full = { shade: true, patched: true, east: 0 };
/** 차들을 세우고 두 번 그렸다고 보는지 답한다. 차마다 `body` 와 `boxes`(밑판, 윗판)는 점묘의 값이고 비우면 그리지 않는다. `car`, `shadeCar`, `boxCar` 는 적힌 차다. `east` 는 옆으로 옮긴 거리(m)다. */
function twice(...cars) {
  const scene = new Scene(), camera = new PerspectiveCamera(44, 2, .5, 2000), [x, y, z] = spots.body;
  const add = (name, rows, patched, laid) => {
    const material = new MeshBasicMaterial({ polygonOffset: laid }), mesh = new InstancedMesh(new BoxGeometry(4, 1, 2), material, rows.length);
    if (patched) instanceDither(material);
    if (rows.some(({ fade }) => fade !== undefined)) mesh.geometry.setAttribute('lodDither', new InstancedBufferAttribute(Float32Array.from(rows, ({ fade }) => fade), 1));
    rows.forEach(({ at: [px, py, pz], east }, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(px + east, py, pz)));
    mesh.name = name; scene.add(mesh);
    return mesh;
  };
  for (const given of cars) {
    const { body, boxes, shade, patched, east, car, shadeCar = car, boxCar = car } = { ...full, ...given };
    if (shade) { const mesh = add('Moving shade', [{ at: spots.shade, east }], false, true); if (shadeCar) globalThis.__carRow(mesh, 0, shadeCar); }
    if (body !== undefined) { const mesh = add('Moving cars', [{ at: spots.body, east, fade: body }], patched, false); if (car) globalThis.__carRow(mesh, 0, car); }
    if (boxes) boxLines.set(add('Impostor movingCar', boxes.map((fade, i) => ({ at: i ? spots.high : spots.low, east, fade })), true, false), boxes.map(() => ({ car: boxCar, thing: {} })));
  }
  camera.position.set(x, y + 40, z); camera.lookAt(x, y, z);
  return isTwice(shot(scene, camera));
}
const part = 1.93333;

test('자리가 반올림의 경계에 걸쳐도 같은 차의 모형과 상자가 서로 반대 화소에 남으면 두 번 그린 것이 아니다', () => {
  for (const way of [1, -1]) assert.equal(twice({ car: {}, body: way * part, boxes: [-way * part, -way * part] }), false, `${way}`);
  // 옆의 차가 반대쪽으로 바뀌는 중이어도 저마다 제 상자와 견준다.
  assert.equal(twice({ car: {}, body: part, boxes: [-part, -part] }, { car: {}, body: -1.4, boxes: [1.4, 1.4], east: 6 }), false);
  assert.equal(twice({ car: {}, body: 0 }), false);
});

test('같은 차라도 몫이나 부호가 어긋나거나 점묘가 없으면 잡는다', () => {
  for (const way of [1, -1]) for (const [why, given] of Object.entries({
    '두 부호가 같다': { body: way * part, boxes: [way * part, way * part] }, '두 몫이 다르다': { body: way * part, boxes: [-way * 1.4, -way * 1.4] },
    '상자 한 장의 몫만 다르다': { body: way * part, boxes: [-way * part, -way * 1.4] }, '상자 한 장이 다 그려진다': { body: way * part, boxes: [-way * part, 0] },
    '모형의 재질에 점묘가 없다': { body: way * part, boxes: [-way * part, -way * part], patched: false }, '모형 없이 그늘만 있다': { boxes: [-way * part, -way * part] },
    '둘 다 그린다': { body: 0, boxes: [0, 0] },
  })) assert.equal(twice({ car: {}, ...given }), true, `${way} ${why}`);
  // 소수 한 자리가 달라 자리로는 만나지 않는 모형과 밑판도 같은 차면 잡는다.
  assert.equal(twice({ car: {}, body: 0, boxes: [0], shade: false }), true);
});

test('다른 차이거나 차를 모르면 짝으로 보지 않는다', () => {
  const pair = { body: part, boxes: [-part, -part] }, back = { body: -part, boxes: [part, part] };
  for (const way of [pair, back]) {
    assert.equal(twice({ car: {}, boxCar: {}, ...way }), true, '상자가 다른 차의 것이다');
    assert.equal(twice({ car: {}, shadeCar: {}, ...way }), true, '제 모형이 없는 다른 차의 그늘이 깔려 있다');
    assert.equal(twice({ car: {}, ...way }, { boxes: [0, 0], car: {}, shade: false }), true, '다른 차의 상자가 겹쳐 있다');
  }
  assert.equal(twice(pair), true, '아무 번호도 없다');
  assert.equal(twice({ ...pair, boxCar: {} }), true, '모형과 그늘의 번호가 없다');
  assert.equal(twice({ ...pair, car: {}, shade: false }, {}), true, '그늘의 번호만 없다');
});

test('게임이 그린 그늘, 모형, 상자를 같은 차로 잇고, 바뀌는 동안 두 번 그린 것으로 보지 않는다', t => {
  const before = globalThis.document, pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { globalThis.document = before; });
  const group = new Group(), scene = new Scene(), camera = new PerspectiveCamera(50, 2, .5, 2000);
  const data = { manifest: { bounds: [-480, -480, 480, 480] }, surface: { water: [] }, mobility: { roads: [-20, 20].map((z, i) => ({ id: 'road' + i, role: 'secondary', centerlines: [[[-470, z], [0, z], [470, z]]] })), bridges: [] } };
  const traffic = drain(trafficSteps(group, data, Object.assign(() => 0, { levels: () => [0] }))), aim = high => { camera.position.set(0, high, 1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); };
  scene.add(group);
  for (const [from, to] of [[110, 45], [45, 110]]) {
    let met = 0;
    for (let seconds = 3; seconds < 15; seconds++) {
      aim(from); traffic.update(seconds, camera);
      aim(to); traffic.update(seconds + .1, camera); traffic.update(seconds + .2, camera);
      const seen = shot(scene, camera), { pieces } = seen.rows.get('movingCar');
      assert.ok(pieces.length && pieces.every(({ car }) => car), '모든 줄의 차를 안다');
      for (const all of Map.groupBy(pieces, ({ car }) => car).values()) {
        for (const { at } of all) assert.ok(Math.hypot(at.x - all[0].at.x, at.z - all[0].at.z) < 5, '한 차의 줄은 한자리에 있다');
        if (all.some(({ stand }) => stand) && all.some(({ stand }) => !stand)) { met++; assert.ok(all.filter(({ stand }) => !stand).length === 2, '모형 하나와 그늘 하나다'); }
      }
      assert.equal(isTwice(seen), false, `${from} → ${to}, ${seconds}초`);
    }
    assert.ok(met > 0, '바뀌는 차를 보았다');
  }
});

test('게임의 글에서 차를 적을 곳을 하나씩 찾고, 없거나 여럿이면 멈춘다', () => {
  const url = new URL('traffic.js', source).href, text = noteCars(url, read);
  assert.equal(text.split('globalThis.__carRow(').length - 1, 2); assert.ok(text.includes('dither, { car: cars[index] })'));
  assert.throws(() => noteCars(url, () => ''), /하나로 정하지 못했습니다/);
  assert.throws(() => noteCars(url, own => read(own) + read(own)), /하나로 정하지 못했습니다/);
  assert.equal(noteCars(new URL('traffic-view.js', source).href, read), undefined);
  assert.equal(carOf(new Group(), 0), undefined);
  // 장면 검사는 이 함수로 바꾼 글에 길의 가운데를 적는 줄을 더한다.
  assert.ok(read(new URL('./live.mjs', import.meta.url)).includes('return change(noteCars(url, ')); assert.ok(text.includes('if (!cars.length) return {'));
});
