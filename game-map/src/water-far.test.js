// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 먼 물: 셰이더가 셈할 꼭짓점이 실제로 줄면서 넓이, 장막, 높이, 물가 거리, 흐름이 그대로인지, 칸마다 한 도형만 보내는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { drawRules } from './shared/draw-rules.js';
import { chooseSpans, packGroupSteps, spanSender, steps } from './world-real/part-spans.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';
import { farWaterOf, paintFarWater } from './world-real/water-far.js';
import { waterGeometry } from './world-real/water-mesh.js';

const bounds = [-200, -200, 200, 200], rule = drawRules().water;
/** 동서로 곧게 흐르는 400m 물길. 양 끝이 조각의 변이라 장막이 달린다. */
function brook({ ring = [[-200, -15], [200, -15], [200, 15], [-200, 15], [-200, -15]], level = x => x * .01 } = {}) {
  const geometry = waterGeometry([{ ring, holes: [], flows: [[[-200, 0], [200, 0]]] }], 8, bounds, level, false), plain = geometry.attributes.position.count;
  const material = new THREE.ShaderMaterial({ name: 'GyeonganSurveyWater', uniforms: { timeAt: { value: 0 } } }), mesh = new THREE.Mesh(geometry, material), group = new THREE.Group();
  paintFarWater(material);
  mesh.rotation.x = -Math.PI / 2; mesh.userData.laid = true;
  group.add(mesh); group.updateMatrixWorld(true);
  drain(packGroupSteps(group));
  return { mesh, group, geometry, material, plain, spans: geometry.userData.spans };
}
const cornersOf = ({ index }, from, count) => Array.from(index.array.subarray(from, from + count));
const area = ({ attributes: { position: p } }, corners) => { let sum = 0; for (let i = 0; i < corners.length; i += 3) { const [a, b, c] = corners.slice(i, i + 3); sum += Math.abs((p.getX(b) - p.getX(a)) * (p.getY(c) - p.getY(a)) - (p.getY(b) - p.getY(a)) * (p.getX(c) - p.getX(a))) / 2; } return sum; };
const curtains = (geometry, corners) => { const found = []; for (let i = 0; i < corners.length; i += 3) { const one = corners.slice(i, i + 3); if (area(geometry, one) === 0) found.push(one.join(' ')); } return found.sort(); };
const eyeAt = (x, y, z, tx, ty, tz) => { const camera = new THREE.PerspectiveCamera(44, 2, .5, 3000); camera.position.set(x, y, z); camera.lookAt(tx, ty, tz); camera.updateMatrixWorld(); return camera; };
const listsOf = () => Array.from({ length: 4 }, () => ({ starts: new Int32Array(256), counts: new Int32Array(256), drawn: 0, total: 0, end: -1 }));
function pick({ spans, mesh }, camera, given = rule) {
  const lists = listsOf();
  chooseSpans(spans, new THREE.Matrix4().copyPosition(mesh.matrixWorld), camera, 400, undefined, undefined, undefined, 0, undefined, 0, { rule: given, lists }, undefined, given);
  return lists.map(({ starts, counts, drawn }) => Array.from({ length: drawn }, (_, i) => [starts[i], counts[i]]));
}
const cornersIn = (geometry, ranges) => ranges.flatMap(([from, count]) => cornersOf(geometry, from, count));
const cellsOf = ({ far, count }, f) => Array.from({ length: far.from }, (_, i) => i).filter(i => far.of[i] === f && i < count);

test('먼 물은 삼각형이 줄고 수면의 넓이와 장막은 그대로다', () => {
  const { geometry, spans, plain } = brook(), { far } = spans;
  assert.ok(far && spans.count > far.from);
  // 가까운 물의 삼각형은 하나도 바뀌지 않고, 구간을 고르지 않는 그림에는 가까운 물만 나온다.
  assert.deepEqual(cornersOf(geometry, 0, plain).sort((a, b) => a - b), Array.from({ length: plain }, (_, i) => i));
  assert.equal(geometry.drawRange.count, plain);
  assert.equal(spans.drawn, plain);
  let hung = 0, before = 0, after = 0;
  for (let f = 0; f < spans.count - far.from; f++) {
    const i = far.from + f, near = cornersIn(geometry, cellsOf(spans, f).map(k => [spans.start[k], spans.sizes[k * steps]])), thin = cornersOf(geometry, spans.start[i], spans.sizes[i * steps]);
    // 삼각형은 늘지 않고, 셰이더가 셈할 꼭짓점은 칸마다 준다.
    assert.ok(thin.length > 0 && thin.length <= near.length, `${near.length} → ${thin.length}`);
    assert.ok(new Set(thin).size < new Set(near).size, `${new Set(near).size} → ${new Set(thin).size}`);
    before += near.length; after += thin.length;
    assert.ok(Math.abs(area(geometry, near) - area(geometry, thin)) < .5, `${area(geometry, near)} ${area(geometry, thin)}`);
    assert.deepEqual(curtains(geometry, thin), curtains(geometry, near));
    hung += curtains(geometry, thin).length;
  }
  assert.ok(after < before, `삼각형 ${before / 3} → ${after / 3}`);
  assert.ok(hung > 0, '장막이 든 칸도 견준다');
});

test('먼 물의 높이, 물가 거리, 흐름은 가까운 물의 꼭짓점마다 한계 안에 든다', () => {
  // 가운데가 솟은 수면에서도 한계를 넘는 꼭짓점은 남는다.
  for (const level of [x => x * .01, x => Math.sin(x / 9) * .4]) {
    const { geometry, spans } = brook({ level }), { position: p, bankDistance: bank, current } = geometry.attributes, { far } = spans;
    let compared = 0;
    for (let f = 0; f < spans.count - (far?.from ?? spans.count); f++) {
      const i = far.from + f, thin = cornersOf(geometry, spans.start[i], spans.sizes[i * steps]), near = new Set(cornersIn(geometry, cellsOf(spans, f).map(k => [spans.start[k], spans.sizes[k * steps]])));
      for (const v of near) {
        if (bank.getX(v) === 40) continue;
        let best = -Infinity, weights, face;
        for (let k = 0; k < thin.length; k += 3) {
          const [a, b, c] = thin.slice(k, k + 3), cross = (o, q, r) => (p.getX(q) - p.getX(o)) * (p.getY(r) - p.getY(o)) - (p.getY(q) - p.getY(o)) * (p.getX(r) - p.getX(o)), whole = cross(a, b, c);
          if (!whole) continue;
          const each = [cross(v, b, c) / whole, cross(v, c, a) / whole, cross(v, a, b) / whole];
          if (Math.min(...each) > best) { best = Math.min(...each); weights = each; face = [a, b, c]; }
        }
        const at = read => face.reduce((sum, corner, k) => sum + read(corner) * weights[k], 0);
        assert.ok(best > -.01, `빈 자리 ${best}`);
        for (const [read, most] of [[k => p.getZ(k), .061], [k => bank.getX(k), .051], [k => current.getX(k), 1.1e-5], [k => current.getY(k), 1.1e-5]]) assert.ok(Math.abs(at(read) - read(v)) < most,`${at(read)} ${read(v)}`);
        compared++;
      }
    }
    if (level(9) < .2) assert.ok(compared > 50);
  }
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
    assert.ok(all[0].length + all[1].length < plain);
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

/** 삼각형마다 귀퉁이의 자리, 높이, 물가 거리, 흐름을 적은 글의 목록. */
const facesOf = ({ attributes }, corners) => { const found = []; for (let i = 0; i < corners.length; i += 3) found.push(corners.slice(i, i + 3).map(v => ['position', 'bankDistance', 'current'].map(name => { const { array, itemSize } = attributes[name]; return Array.from(array.subarray(v * itemSize, (v + 1) * itemSize)).join(' '); }).join('/')).join('|')); return found.sort(); };

test('뺄 꼭짓점이 없는 네모도 두 삼각형이 꼭짓점을 함께 써서 여섯이 넷으로 준다', () => {
  const { spans, geometry, plain } = brook({ ring: [[0, 0], [5, 0], [5, 5], [0, 5], [0, 0]] }), { from } = spans.far, thin = cornersOf(geometry, spans.start[from], spans.sizes[from * steps]);
  assert.equal(plain, 6);
  assert.equal(spans.count - from, 1);
  assert.equal(thin.length, 6);
  assert.equal(new Set(thin).size, 4);
  assert.deepEqual(facesOf(geometry, thin), facesOf(geometry, cornersOf(geometry, 0, plain)));
});

// 광주시 경안천 지도의 작은 연못처럼 64m 금에 걸친 물. 외곽 꼭짓점 24개를 하나라도 빼면 물가가 움직인다. 가장 긴 대각선이 8m보다 짧아 수면을 더 나누지 않는다.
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
  // 넓이, 높이, 물가 거리, 흐름, 감는 방향이 삼각형마다 같다.
  assert.deepEqual(facesOf(geometry, thin), facesOf(geometry, near));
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
