// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 먼 시설과 먼 차의 상자 묶음: 드로우콜 하나, 단계마다 한 벌, 섞는 동안 반대 화소.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { drawBuildingCover } from './shared/building-cover.js';
import { drawRules, hold, pixelsAt } from './shared/draw-rules.js';
import { busFar, busModel } from './world-real/bus-model.js';
import { carFar, carModel } from './world-real/car-model.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { boundsOf, box, streetBoxes } from './world-real/detail-range/boxes.js';
import { glows, mostPower } from './world-real/detail-range/look.js';
import { solidSteps } from './world-real/detail-range/solids.js';
import { Parts } from './world-real/parts.js';
import { addPerson } from './world-real/people.js';
import { drain } from './world-real/steps.js';
import { assembleFixtures } from './world-real/street-fixtures.js';
import { busName, trafficSteps } from './world-real/traffic.js';

const pen = new Proxy({}, { get: (_, name) => name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
function canvas(t) {
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  t.after(() => { globalThis.document = before; });
}
const camera = () => new THREE.PerspectiveCamera(44, 2, 1, 5000);
const aim = (eye, at, from) => { eye.position.set(...from); eye.lookAt(...at); eye.updateMatrixWorld(); return eye; };

test('여러 조각이 고른 상자를 메시 하나에 이어 붙이고, 떠난 조각의 것은 뺀다', () => {
  const cards = streetBoxes('Impostor lamp', { room: 128 }), place = new THREE.Matrix4().makeRotationY(1).setPosition(3, 0, 4), cube = [box([1, 2, 3], [0, 1, 0], '#808080'), box([1, 1, 1], [0, 3, 0], '#ffffff', { paint: true })];
  const [one, two] = [cards.owner(), cards.owner()];
  one.begin(); one.put(cube, place.elements, 0, [100, 0], [1, 0, 0], 0, 0);
  two.begin(); two.put(cube, place.elements, 0, [0, 900], [0, 1, 0], 0, 1.5);
  cards.send();
  assert.deepEqual([cards.group.children.length, cards.mesh.count, cards.mesh.visible, cards.mesh.frustumCulled], [1, 4, true, true]);
  const at = new THREE.Matrix4(), tone = new THREE.Color();
  cards.mesh.getMatrixAt(0, at);
  assert.ok(at.equals(new THREE.Matrix4().makeTranslation(100, 0, 0).multiply(place).multiply(new THREE.Matrix4().makeScale(1, 2, 3).setPosition(0, 1, 0))) || at.elements.every((v, i) => Math.abs(v - new THREE.Matrix4().makeTranslation(100, 0, 0).multiply(place).multiply(new THREE.Matrix4().makeTranslation(0, 1, 0).scale(new THREE.Vector3(1, 2, 3))).elements[i]) < 1e-5));
  cards.mesh.getColorAt(3, tone);
  assert.deepEqual(tone.toArray(), [0, 1, 0]);
  assert.deepEqual([...cards.mesh.geometry.attributes.lodDither.array.slice(0, 4)], [0, 0, 1.5, 1.5]);
  // 경계 구는 두 조각의 상자를 모두 담는다.
  for (let i = 0; i < 4; i++) { cards.mesh.getMatrixAt(i, at); assert.ok(cards.mesh.boundingSphere.containsPoint(new THREE.Vector3().setFromMatrixPosition(at))); }
  cards.drop(one); cards.send();
  assert.equal(cards.mesh.count, 2);
  cards.drop(two); cards.send();
  assert.equal(cards.mesh.visible, false, '그릴 것이 없으면 드로우콜도 없다');
});

test('자리는 처음에 한 번만 잡고 모자라면 적지 않는다. 떠난 조각의 자리는 다음 조각이 쓴다', () => {
  const cards = streetBoxes('Impostor lamp', { room: 128 }), { mesh, shelf } = cards, { instanceMatrix } = mesh, held = shelf.matrix, one = Array.from({ length: 50 }, (_, i) => box([1, 1, 1], [0, i, 0], '#808080')), place = new THREE.Matrix4().elements;
  const owners = [cards.owner(), cards.owner(), cards.owner()], fill = own => { own.begin(); for (let i = 0; i < 2; i++) own.put(one, place, 0, [0, 0], [1, 1, 1], 0, 0); };
  fill(owners[0]); cards.send();
  assert.deepEqual([mesh.count, shelf.used, shelf.missed], [100, 2, 0]);
  fill(owners[1]); cards.send();
  assert.equal(mesh.count, 100, '남은 쪽이 없으면 뒤에 온 조각이 비운다');
  assert.equal(shelf.missed, 2);
  // 여러 번 다시 골라도 쪽이 새지 않는다.
  for (let i = 0; i < 40; i++) { for (const own of owners) own.begin(); fill(owners[i % 3]); cards.send(); assert.deepEqual([mesh.count, shelf.used], [100, 2]); }
  // 쪽을 넘어가는 자리의 상자도 차례대로 이어진다.
  const at = new THREE.Matrix4();
  for (let i = 0; i < 100; i++) { mesh.getMatrixAt(i, at); assert.equal(at.elements[13], i % 50); }
  for (const own of owners) cards.drop(own);
  cards.send();
  assert.deepEqual([mesh.visible, shelf.used, cards.group.children[0] === mesh, mesh.instanceMatrix === instanceMatrix, shelf.matrix === held], [false, 0, true, true, true]);
});

test('먼 차와 버스의 상자는 모형의 길이, 폭, 높이에서 6cm 안이고 삼각형은 열째 아래다', () => {
  for (const [name, far, model] of [...Object.entries(carFar).map(([kind, far]) => [kind, far, carModel(kind)]), ['bus', busFar, busModel()]]) {
    model.computeBoundingBox();
    const size = model.boundingBox.getSize(new THREE.Vector3());
    for (const step of ['lod', 'impostor']) {
      const own = boundsOf(far[step]).getSize(new THREE.Vector3());
      assert.ok(Math.abs(own.x - size.x) < .25 && Math.abs(own.y - size.y) < .5, `${name} ${step} ${own.toArray()} ${size.toArray()}`);
      assert.ok(far[step].length * 12 < model.attributes.position.count / 3 / (step === 'lod' ? 2 : 4), name);
    }
  }
});

test('전신주는 84m까지 모형, 130m까지 LOD 상자, 224m까지 임포스터 상자다. 칸 전체가 건물에 가리면 보내지 않는다', () => {
  const group = new THREE.Group(), eye = camera(), rows = [{ id: 'a', point: [0, 0], toRoad: [0, 1], role: 'utility_pole' }];
  globalThis.document = { createElement: () => ({ getContext: () => pen }) };
  assembleFixtures(group, { street: { signals: rows }, structures: { buildings: [] } }, () => 0, () => false);
  delete globalThis.document;
  const details = makeDetailRange(group), poles = group.children.find(mesh => mesh.name === 'Utility poles'), far = group.children.at(-1).children[0], { lod, impostor } = poles.userData.far;
  let time = 0;
  const stands = (z, frames = 20) => { aim(eye, [0, 2, 0], [0, 2, z]); for (let i = 0; i < frames; i++) details.update(eye, eye.position, eye.position, time += 1 / 30); return [poles.visible ? 1 : 0, far.visible ? far.count : 0]; };
  assert.deepEqual(stands(60), [1, 0]);
  assert.deepEqual(stands(100), [0, lod.length]);
  assert.deepEqual(stands(180), [0, impostor.length]);
  assert.deepEqual(stands(250), [0, 0]);
  // 섞는 동안에는 모형과 상자가 반대 화소에 함께 선다.
  stands(75);
  for (let z = 80; z < 96; z += 5) stands(z, 1);
  assert.deepEqual(stands(98, 3), [1, lod.length]);
  const near = poles.geometry.attributes.lodDither.array[0], other = far.geometry.attributes.lodDither.array[0];
  assert.ok(near > 1 && near < 2 && Math.abs(near + other) < 1e-6, near + ' ' + other);
  stands(100);
  drawBuildingCover(eye, Float64Array.from([0, -60, 60, 60, 60, -40, 60]), 7);
  assert.deepEqual(stands(100), [0, 0]);
  drawBuildingCover(eye, new Float64Array(6), 0);
});

test('달리는 차는 66화소까지 모형, 24화소까지 LOD 상자, 끝까지 임포스터 상자다. 화면 밖, 끝 밖, 건물 뒤의 차는 그리지 않는다', t => {
  canvas(t);
  const road = { id: 'a', role: 'primary', centerlines: [[[-470, 0], [470, 0]]] }, data = { manifest: { bounds: [-480, -480, 480, 480], tile: [0, 0] }, surface: { water: [] }, mobility: { roads: [road], bridges: [] } };
  const group = new THREE.Group(), traffic = drain(trafficSteps(group, data, Object.assign(() => 0, { levels: () => [0] }), undefined, true)), far = group.children.at(-1).children[0], rule = drawRules().movingCar;
  const bodies = group.children.filter(mesh => mesh.instanceColor), eye = aim(camera(), [100, 3, 0], [-300, 6, 0]), at = new THREE.Matrix4(), scale = 540 * eye.projectionMatrix.elements[5];
  let modelled = 0, boxed = 0, clear;
  for (let i = 0; i < 3000; i++) {
    traffic.update(i / 30, eye);
    let nearest = Infinity;
    for (const mesh of bodies) {
      assert.equal(mesh.visible, mesh.count > 0);
      for (let k = 0; k < mesh.count; k++, modelled++) {
        mesh.getMatrixAt(k, at);
        const away = Math.hypot(at.elements[12] + 300, at.elements[13] - 6, at.elements[14]), size = mesh.name === busName ? 11.6 : 4.6;
        nearest = Math.min(nearest, away);
        // 섞는 0.25초 동안 25m/초 안쪽으로 멀어진다.
        assert.ok(pixelsAt(scale, size, away) >= rule.edges[0].px * .9, `${mesh.name} ${away}m`);
      }
    }
    for (let k = 0; k < far.count; k++, boxed++) { far.getMatrixAt(k, at); assert.ok(Math.hypot(at.elements[12] + 300, at.elements[14]) < rule.end.m * (1 + hold) + 10, '끝을 넘은 상자'); }
    if (nearest > 40 && far.count) clear = i / 30;
  }
  assert.ok(modelled > 0 && boxed > 0, `${modelled} ${boxed}`);
  // 뒤를 보면 앞의 차가, 벽 뒤에서는 모든 차가 빠진다.
  drawBuildingCover(eye, Float64Array.from([0, -280, -200, -280, 200, -40, 90]), 7);
  traffic.update(clear, eye);
  assert.equal(bodies.reduce((sum, mesh) => sum + mesh.count, 0) + far.count, 0, '모두 가렸다');
  assert.equal(group.children[0].visible, false, '바닥 그늘도 함께 빠진다');
  drawBuildingCover(eye, new Float64Array(6), 0);
  aim(eye, [-300, 6, 900], [-300, 6, 600]);
  traffic.update(clear + .1, eye);
  assert.equal(far.visible, false);
});

test('도로 표지판의 먼 상자는 기둥과 판의 자리에 선다', t => {
  canvas(t);
  const group = new THREE.Group(), rows = ['guide_sign', 'traffic_sign'].map((role, i) => ({ id: 's' + i, point: [i * 9, 3], toRoad: [.6, .8], role, code: 'AET009' }));
  assembleFixtures(group, { street: { signals: rows }, structures: { buildings: [] } }, () => 2, () => false);
  const { geometry } = group.children.find(({ name }) => name === 'Street signs'), { rows: boards, looks } = geometry.userData.boards, own = new THREE.Box3(), at = new THREE.Vector3();
  assert.equal(boards.length, 40);
  for (let i = 0; i < 2; i++) {
    const [from, count, long, look] = boards.subarray(i * 20), place = new THREE.Matrix4().fromArray(boards, i * 20 + 4), far = new THREE.Box3(), one = new THREE.Box3();
    own.makeEmpty();
    for (let v = from; v < from + count; v++) own.expandByPoint(at.fromBufferAttribute(geometry.attributes.position, v));
    for (const { size, at: middle } of looks[look]) far.union(one.setFromCenterAndSize(new THREE.Vector3(...middle), new THREE.Vector3(...size)).applyMatrix4(place));
    for (const end of ['min', 'max']) assert.ok(own[end].distanceTo(far[end]) < .2, `${i} ${end} ${own[end].toArray()} ${far[end].toArray()}`);
    assert.ok(Math.abs(long - (own.max.y - 2)) < .15 && place.determinant() > 0);
  }
});

const light = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b, bytesOf = word => [...new Uint8Array(new Uint32Array([word]).buffer)];
/** 상자의 면 [+x, -x, +z, -z, +y]마다의 밝기. */
const levelsOf = each => [...bytesOf(each.shade), bytesOf(each.taper)[2]].map(value => light(each.tone) * (value / 128) ** 2);

test('모형에서 구한 상자의 면은 앞에 덧댄 가는 판재까지 섞인 밝기를 갖고, 앞뒤가 다른 벽은 두 장으로 선다', () => {
  const parts = new Parts(), dark = '#26282b', bright = '#d8d4c8', level = hex => light(new THREE.Color(hex).toArray());
  parts.box([6, 4, .2], [0, 3, 0], dark);
  // 폭 8cm 판재를 10cm마다 세운다. 앞면의 열에 여덟을 덮는다.
  for (let i = 0; i < 60; i++) parts.box([.08, 4, .05], [-2.95 + i * .1, 3, .125], bright, { soft: 0 });
  const boxes = drain(solidSteps(parts)), front = boxes.find(({ at }) => at[2] > 0), back = boxes.find(({ at }) => at[2] < 0);
  assert.equal(boxes.length, 2);
  assert.ok(Math.abs(levelsOf(front)[2] / (level(bright) * .8 + level(dark) * .2) - 1) < .05, `앞면 ${levelsOf(front)[2]}`);
  assert.ok(Math.abs(levelsOf(back)[3] / level(dark) - 1) < .05, `뒷면 ${levelsOf(back)[3]}`);
});

test('사람은 다리, 몸, 머리 세 상자로 서고 색이 서로 다르다', () => {
  const parts = new Parts();
  parts.box([8, 6, .3], [0, 3, 0], '#77736a');
  addPerson(parts, [0, 0, 2], .7, { coat: '#c94f3a', legs: '#2b3038' });
  const people = drain(solidSteps(parts, { most: 1 })).slice(-3), [legs, body, head] = people.map(({ at }) => at[1]);
  assert.ok(legs < body && body < head && head < 1.8);
  assert.equal(new Set(people.map(({ tone }) => tone.map(value => value.toFixed(2)).join())).size, 3);
  assert.deepEqual(people[1].tone, new THREE.Color('#c94f3a').toArray());
});

test('불 켜진 창이 있는 벽은 그 넓이만큼 밤에 빛나고, 원뿔은 위가 좁은 상자가 된다', () => {
  const parts = new Parts();
  parts.box([6, 4, .3], [0, 3, 0], '#77736a');
  // 두 면이 24㎡이고 앞면의 4분의 1이 창이다.
  parts.box([3, 2, .02], [0, 3, .165], '#51656f', { glow: -.6 });
  const [front] = drain(solidSteps(parts, { most: 1 })).filter(({ at }) => at[2] > 0), power = (bytesOf(front.taper)[3] / 255) ** 2 * mostPower;
  assert.equal(bytesOf(front.finish)[3], glows.warm);
  assert.ok(Math.abs(power - .15) < .02, `세기 ${power}`);
  const cone = new Parts().add(new THREE.CylinderGeometry(.2, 2, 3, 16), [0, 1.5, 0], '#8c8074');
  const [only] = drain(solidSteps(cone));
  assert.ok(only.narrow[0] < .3 && only.narrow[1] < .3, only.narrow.join());
});

test('기운 얇은 판(경사로)은 두께를 지킨 채 같은 기울기로 선다', () => {
  for (const turn of [[0, 0, .18], [.3, 0, 0], [0, .7, .2]]) {
    const parts = new Parts().box([4.8, .14, 1.3], [1, .5, 2], '#a7a196', { turn }), [only, more] = drain(solidSteps(parts));
    assert.equal(more, undefined);
    assert.ok(Math.abs(Math.min(...only.size) - .14) < .02 && Math.abs(Math.max(...only.size) - 4.8) < .05, `${turn} ${only.size}`);
    assert.ok(only.basis && Math.hypot(...only.at.map((value, k) => value - [1, .5, 2][k])) < .02);
  }
});
