// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 먼 물: 서로 다른 꼭짓점 수가 줄면서 삼각형, 장막, 높이, 물가 거리, 흐름이 완전히 같은지, 칸마다 한 도형만 보내는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { drawRules } from './shared/draw-rules.js';
import { cellSpans, chooseSpans, packGroupSteps, spanSender, steps } from './world-real/part-spans.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';
import { farWaterOf, farWaterSteps, paintFarWater } from './world-real/water-far.js';
import { waterGeometry } from './world-real/water-mesh.js';

const bounds = [-200, -200, 200, 200], rule = drawRules().water;
/** 동서로 곧게 흐르는 400m 물길. 양 끝이 조각의 변이라 장막이 달린다. */
function brook({ ring = [[-200, -15], [200, -15], [200, 15], [-200, 15], [-200, -15]], level = x => x * .01, flows = [[[-200, 0], [200, 0]]] } = {}) {
  const geometry = waterGeometry([{ ring, holes: [], flows }], 8, bounds, level, false), plain = geometry.attributes.position.count, source = copyOf(geometry);
  const material = new THREE.ShaderMaterial({ name: 'GyeonganSurveyWater', uniforms: { timeAt: { value: 0 } } }), mesh = new THREE.Mesh(geometry, material), group = new THREE.Group();
  paintFarWater(material);
  mesh.rotation.x = -Math.PI / 2; mesh.userData.laid = true;
  group.add(mesh); group.updateMatrixWorld(true);
  drain(packGroupSteps(group));
  return { mesh, group, geometry, material, plain, source, spans: geometry.userData.spans };
}
const cornersOf = ({ index }, from, count) => Array.from(index.array.subarray(from, from + count));
const area = ({ attributes: { position: p } }, corners) => { let sum = 0; for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = corners.slice(i, i + 3); sum += Math.abs((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))) / 2; } return sum; };
const curtains = (geometry, corners) => { const found = []; for (let i = 0; i < corners.length; i += 3) { const one = corners.slice(i, i + 3); if (area(geometry, one) === 0) found.push(one); } return found; };
const eyeAt = (x, y, z, tx, ty, tz) => { const camera = new THREE.PerspectiveCamera(44, 2, .5, 3000); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); return camera; };
const listsOf = () => Array.from({ length: 4 }, () => ({ starts: new Int32Array(256), counts: new Int32Array(256), drawn: 0, total: 0, end: -1 }));
function pick({ spans, mesh }, camera, given = rule) {
  const lists = listsOf();
  chooseSpans(spans, new THREE.Matrix4().copyPosition(mesh.matrixWorld), camera, 400, undefined, undefined, undefined, 0, undefined, 0, { rule: given, lists }, undefined, given);
  return lists.map(({ starts, counts, drawn }) => Array.from({ length: drawn }, (_, i) => [starts[i], counts[i]]));
}
const cornersIn = (geometry, ranges) => ranges.flatMap(([from, count]) => cornersOf(geometry, from, count));
const cellsOf = ({ far, count }, f) => Array.from({ length: far.from }, (_, i) => i).filter(i => far.of[i] === f && i < count);

/** 꼭짓점마다 자리, 높이, 물가 거리, 흐름의 비트를 적은 글. 어림 없이 견준다. */
const valuesOf = ({ attributes }, corners) => {
  const parts = ['position', 'bankDistance', 'current'].map(name => { const { array, itemSize } = attributes[name]; return [new Uint32Array(array.buffer, array.byteOffset, array.length), itemSize]; });
  return corners.map(v => parts.map(([bits, wide]) => bits.subarray(v * wide, (v + 1) * wide).join(' ')).join('/'));
};
const copyOf = ({ attributes }) => ['position', 'bankDistance', 'current'].map(name => attributes[name].array.slice());

test('먼 물은 삼각형의 수와 차례와 모든 값이 가까운 물과 같고, 서로 다른 꼭짓점 수만 준다', () => {
  // 곧은 수면, 굽은 수면, 굽이쳐 꼭짓점마다 흐름이 다른 물길.
  for (const shape of [{}, { level: x => Math.sin(x / 9) * .4 }, { flows: [[[-200, 0], [-60, 12], [40, -12], [200, 0]]] }]) {
    const { geometry, spans, plain, source } = brook(shape), { far } = spans;
    assert.ok(far && spans.count > far.from);
    // 원본 꼭짓점과 가까운 물의 삼각형은 하나도 바뀌지 않고, 구간을 고르지 않는 그림에는 가까운 물만 나온다.
    assert.deepEqual(copyOf(geometry), source);
    assert.deepEqual(cornersOf(geometry, 0, plain).sort((a, b) => a - b), Array.from({ length: plain }, (_, i) => i));
    assert.equal(geometry.drawRange.count, plain);
    assert.equal(spans.drawn, plain);
    assert.ok([...far.of].every(f => f < spans.count - far.from), '모든 칸에 먼 도형이 있다');
    let corners = 0, hung = 0;
    for (let f = 0; f < spans.count - far.from; f++) {
      const i = far.from + f, near = cornersIn(geometry, cellsOf(spans, f).map(k => [spans.start[k], spans.sizes[k * steps]])), thin = cornersOf(geometry, spans.start[i], spans.sizes[i * steps]), values = valuesOf(geometry, near);
      assert.equal(thin.length, near.length);
      assert.deepEqual(valuesOf(geometry, thin), values);
      // 값이 다른 꼭짓점의 수만큼만 남는다.
      assert.equal(new Set(thin).size, new Set(values).size);
      assert.ok(new Set(thin).size < new Set(near).size, `${new Set(near).size} → ${new Set(thin).size}`);
      const curtain = curtains(geometry, thin), sheer = curtain.flat();
      assert.equal(curtain.length, curtains(geometry, near).length);
      if (sheer.length) assert.ok(new Set(sheer).size < sheer.length, '장막도 꼭짓점을 함께 쓴다');
      corners += thin.length; hung += curtain.length;
    }
    assert.equal(corners, plain);
    assert.ok(hung > 0, '장막이 든 칸도 견준다');
  }
});

/** 꼭짓점 여섯으로 적은 5m 네모. 3번은 0번과, 4번은 2번과 값이 같다. `corners` 는 색인이다. */
function square(corners, change = () => {}) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([1, -1, 2, 6, -1, 2, 6, -6, 2, 1, -1, 2, 6, -6, 2, 1, -6, 2]), 3));
  geometry.setAttribute('bankDistance', new THREE.BufferAttribute(new Float32Array(6).fill(1), 1));
  geometry.setAttribute('current', new THREE.BufferAttribute(new Float32Array(12).fill(.5), 2));
  geometry.setIndex(corners);
  change(geometry.attributes);
  const spans = cellSpans(geometry, 32, undefined, true);
  drain(farWaterSteps(geometry, spans));
  return { geometry, spans, thin: spans.far && cornersOf(geometry, spans.start[spans.far.from], spans.sizes[spans.far.from * steps]) };
}

test('여섯 값 가운데 하나라도 가장 작은 비트만큼 다르면 꼭짓점을 합치지 않는다', () => {
  assert.deepEqual(square([0, 1, 2, 3, 4, 5]).thin, [0, 1, 2, 0, 2, 5]);
  for (const [name, at] of [['position', 0], ['position', 1], ['position', 2], ['bankDistance', 0], ['current', 0], ['current', 1]]) {
    const { thin } = square([0, 1, 2, 3, 4, 5], attributes => { const { array, itemSize } = attributes[name]; new Uint32Array(array.buffer)[3 * itemSize + at]++; });
    assert.deepEqual(thin, [0, 1, 2, 3, 2, 5], `${name} ${at}`);
  }
});

test('원래 색인이 꼭짓점을 이미 함께 쓰면 먼 도형을 만들지 않는다', () => {
  const { geometry, spans } = square([0, 1, 2, 0, 2, 5]);
  assert.equal(spans.far, undefined);
  assert.deepEqual([...geometry.index.array], [0, 1, 2, 0, 2, 5]);
});

test('경계에 걸친 물은 칸마다 한 도형만 보내 빈 곳도 겹친 곳도 없다', () => {
  const made = brook(), { geometry, spans, plain } = made, whole = area(geometry, cornersOf(geometry, 0, plain));
  const sent = camera => { const [near, , far] = pick(made, camera); return [cornersIn(geometry, near), cornersIn(geometry, far)]; };
  const [near, far] = sent(eyeAt(-200 - rule.impostor.m + 150, 60, 0, 0, 0, 0));
  assert.ok(near.length && far.length, `${near.length} ${far.length}`);
  assert.ok(Math.abs(area(geometry, near) + area(geometry, far) - whole) < 1);
  // 가까우면 모두 가까운 도형, 멀면 먼 도형이다. 물 밑에서 올려다봐도 같다.
  assert.equal(sent(eyeAt(-260, 60, 0, 0, 0, 0))[1].length, 0);
  for (const y of [60, -40]) {
    const all = sent(eyeAt(-200 - rule.impostor.m - 60, y, 0, 0, 0, 0));
    assert.ok(all[1].length && Math.abs(area(geometry, all[0]) + area(geometry, all[1]) - whole) < 1);
    // 삼각형 수는 같고 서로 다른 꼭짓점 수가 준다.
    assert.equal(all[0].length + all[1].length, plain);
    assert.ok(new Set(all[0]).size + new Set(all[1]).size < plain);
  }
  // 뒤를 보면 아무것도 보내지 않는다.
  assert.deepEqual(sent(eyeAt(-900, 60, 0, -1500, 0, 0)), [[], []]);
  assert.ok(spans.count > 0);
});

test('위에서 볼 때와 직교 카메라에는 가까운 물만 보낸다', () => {
  const made = brook(), away = eyeAt(-900, 300, 0, 0, 0, 0), flat = new THREE.OrthographicCamera(-400, 400, 400, -400, .1, 3000);
  away.userData.mapAerial = true;
  flat.position.set(0, 1000, 0); flat.lookAt(0, 0, 0); flat.updateMatrixWorld();
  for (const camera of [away, flat]) {
    const [near, , far] = pick(made, camera);
    assert.equal(far.length, 0);
    assert.equal(near.reduce((sum, [, count]) => sum + count, 0), made.plain);
  }
});

/** 동쪽을 보는 카메라의 100m 앞에 폭 100m의 건물을 세우고 `run` 을 부른다. 가리개는 반지름보다 가까이 선 건물을 쓰지 않으므로(occlusion-houses.js) 건물의 반지름 51m를 거리보다 작게 둔다. */
function behindHouse(camera, run) {
  const { x, z } = camera.position, ring = [[x + 100, z - 50], [x + 120, z - 50], [x + 120, z + 50], [x + 100, z + 50], [x + 100, z - 50]];
  const tile = { id: 't', offset: [0, 0], group: { visible: true }, housesGroup: { visible: true, parent: {} } }, chooser = coverChooser();
  tile.coverHouses = drain(coverHouseSteps([{ id: 'wall', ring, holes: [], baseY: -20, heightM: 160, floors: 30, roof: 'flat' }], new Set(), tile.offset));
  try {
    const count = chooser.choose(camera, [tile], () => true, undefined, undefined, 0, 400);
    assert.ok(count > 0, '건물이 가리개로 뽑힌다');
    drawBuildingCover(camera, chooser.faces, count);
    assert.equal(coveredByBuildings(camera, x + 300, 0, z - 5, x + 310, 5, z + 5), true, '건물 뒤');
    assert.equal(coveredByBuildings(camera, x + 60, 0, z - 5, x + 70, 5, z + 5), false, '건물 앞');
    run();
  } finally { drawBuildingCover(camera, chooser.faces, 0); }
}

test('건물 뒤에 숨은 먼 물은 보내지 않고, 건물이 사라지면 다시 보낸다', () => {
  const made = brook(), camera = eyeAt(-900, 20, 0, 0, 0, 0), open = pick(made, camera);
  assert.ok(open[2].length);
  behindHouse(camera, () => assert.deepEqual(pick(made, camera), [[], [], [], []]));
  assert.deepEqual(pick(made, camera), open);
});

test('꼭짓점이 줄지 않는 물에는 먼 도형을 만들지 않는다', () => {
  const { spans, geometry, plain } = brook({ ring: [[0, 0], [5, 0], [0, 5], [0, 0]] });
  assert.equal(plain, 3);
  assert.equal(spans.far, undefined);
  assert.equal(geometry.index.count, plain);
  assert.equal(geometry.drawRange.count, Infinity);
});

test('네모는 두 삼각형이 꼭짓점을 함께 써서 여섯이 넷으로 준다', () => {
  const { spans, geometry, plain } = brook({ ring: [[0, 0], [5, 0], [5, 5], [0, 5], [0, 0]] }), { from } = spans.far, thin = cornersOf(geometry, spans.start[from], spans.sizes[from * steps]);
  assert.equal(plain, 6);
  assert.equal(spans.count - from, 1);
  assert.equal(thin.length, 6);
  assert.equal(new Set(thin).size, 4);
  assert.deepEqual(valuesOf(geometry, thin), valuesOf(geometry, cornersOf(geometry, 0, plain)));
});

// 광주시 경안천 지도의 작은 연못처럼 64m 금에 걸친 물. 가장 긴 대각선이 8m보다 짧아 수면을 더 나누지 않는다.
test('64m 금에 걸친 작은 연못은 도형 하나로 이어 꼭짓점 66개를 24개로 줄이고, 모든 값은 그대로다', () => {
  const edge = Array.from({ length: 24 }, (_, i) => { const turn = (i + .5) / 12 * Math.PI; return [104 + Math.cos(turn) * 2.5, 64 + Math.sin(turn) * 3.9]; });
  const made = brook({ ring: [...edge, edge[0]], level: (x, z) => Math.sin(z) * .06 }), { spans, geometry, plain } = made, { from, of } = spans.far;
  assert.equal(plain, 66);
  assert.ok(from > 1, '가까운 도형은 여러 칸이다');
  const sides = new Set(Array.from({ length: from }, (_, i) => Math.floor(-geometry.attributes.position.getY(geometry.index.array[spans.start[i]]) / 64)));
  assert.equal(sides.size, 2, '가까운 칸이 64m 금의 양쪽에 있다');
  assert.equal(spans.count - from, 1);
  assert.deepEqual([...of], Array(from).fill(0));
  const near = cornersOf(geometry, 0, plain), thin = cornersOf(geometry, spans.start[from], spans.sizes[from * steps]);
  assert.equal(new Set(near).size, 66);
  assert.equal(new Set(thin).size, 24);
  // 삼각형의 수와 차례, 감는 방향, 자리, 높이, 물가 거리, 흐름이 모두 같다.
  assert.equal(thin.length, 66);
  assert.deepEqual(valuesOf(geometry, thin), valuesOf(geometry, near));
  // 먼 도형의 상자는 가까운 칸들의 상자를 합친 것이다.
  const wide = new THREE.Box3();
  for (let i = 0; i < from; i++) wide.union(new THREE.Box3(new THREE.Vector3().fromArray(spans.boxes, i * 6), new THREE.Vector3().fromArray(spans.boxes, i * 6 + 3)));
  assert.deepEqual([...spans.boxes.subarray(from * 6)], [...wide.min.toArray(), ...wide.max.toArray()]);
  // 가까우면 원래 칸들, 멀면 도형 하나이고, 건물 뒤에서는 아무것도 보내지 않는다.
  const [close, , none] = pick(made, eyeAt(-96, 20, 64, 104, 0, 64));
  assert.equal(close.reduce((sum, [, count]) => sum + count, 0), 66);
  assert.deepEqual(none, []);
  const camera = eyeAt(-596, 20, 64, 104, 0, 64), far = [[], [], [[spans.start[from], 66]], []];
  assert.deepEqual(pick(made, camera), far);
  behindHouse(camera, () => assert.deepEqual(pick(made, camera), [[], [], [], []]));
  assert.deepEqual(pick(made, camera), far);
});

test('먼 물의 재질은 글과 값이 가까운 물과 같고, 먼 칸을 보낼 때만 쓰인다', () => {
  const { mesh, group, geometry, material } = brook(), own = farWaterOf(material).pick(2), used = [];
  assert.equal(own.name, 'Impostor water');
  assert.equal(own.uniforms, material.uniforms);
  for (const key of ['vertexShader', 'fragmentShader', 'lights', 'clipping', 'side']) assert.equal(own[key], material[key], key);
  assert.equal(own.customProgramCacheKey(), material.customProgramCacheKey());
  const gl = { getExtension: () => ({ multiDrawElementsWEBGL() {} }), drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 400 }), properties: { get: ({ version }) => ({ __version: version }) }, renderBufferDirect: (camera, scene, shape, paint) => used.push(paint.name) };
  const sender = spanSender(renderer);
  sender.attach(group);
  const draw = camera => { used.length = 0; sender.stand(camera, {}); mesh.onBeforeRender(renderer, null, camera); renderer.renderBufferDirect(camera, null, geometry, material, mesh, null); mesh.onAfterRender(); return [...used]; };
  assert.deepEqual(draw(eyeAt(-260, 60, 0, 0, 0, 0)), ['GyeonganSurveyWater']);
  assert.ok(draw(eyeAt(-900, 60, 0, 0, 0, 0)).includes('Impostor water'));
  sender.close();
  let gone = 0;
  own.addEventListener('dispose', () => gone++);
  material.dispose();
  assert.equal(gone, 1);
});
