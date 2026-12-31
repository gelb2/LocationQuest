// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Color, Frustum, Matrix4, PerspectiveCamera, PlaneGeometry } from 'three';
import { drawRules } from './shared/draw-rules.js';
import { farCells, standReach } from './world-real/tile-stream.js';
import { resetRing, ringHolds, ringSide, ringWidth, setRing, standRing } from './world-real/stand-ring.js';
import { boxPick, makeFarGround, paintedWater, readBoxes, wetness } from './world-real/far-ground.js';
import { groundSquares, heightLots, squareSpans } from './world-real/far-ground-grid.js';
import { chooseSpans } from './world-real/part-spans.js';

const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
const reaches = more => drawRules({ touch: true, battle: true, ...more }).reach;

test('땅에서 볼 때는 카메라 둘레의 원까지 조각이, 그 밖은 먼 땅과 상자가 맡는다', () => {
  for (const touch of [true, false]) for (const battle of [true, false]) {
    const rules = drawRules({ touch, battle }), { reach } = rules, ground = standReach(rules, { far: true, above: false, end: reach.far });
    assert.ok(ground.ring > 0 && ground.ring <= rules.wall.end.m, '벽을 모형으로 그리는 끝을 넘지 않는다');
    assert.equal(ground.drawn, reach.far, '다리와 나무는 안개가 다 덮는 데까지 그린다');
    assert.ok(ground.ring <= ground.drawn - 20, '조각을 그리는 끝이 원을 자르지 않는다');
    assert.ok(ground.ring < reach.far, '안개가 다 덮기 전에 넘겨받는다');
    assert.deepEqual(standReach(rules, { far: true, above: true, end: reach.far }), { drawn: reach.longest, ring: 0 });
    assert.deepEqual(standReach(rules, { far: false, above: false, end: 640 }), { drawn: 640, ring: 0 }, '먼 땅이 오기 전에는 조각이 끝까지 선다');
  }
  assert.equal(standReach(drawRules({ touch: true, battle: true }), { far: true, above: false, end: 560 }).ring, reaches().open, '휴대폰 전투는 조각을 여는 끝에서 넘겨준다');
});

test('지도는 전투의 그리는 끝과 원을 조건표에서 읽어 땅, 상자, 한강, 가리개에 한 번에 준다', () => {
  assert.match(world, /const rules = fighting \? fought : explored, end = reachAt\(target, above && !far, rules\.reach\)/);
  assert.match(world, /standReach\(rules, \{ far, above, end \}\)/);
  assert.match(world, /setRing\(camera, ringWidth\(ring, camera\.position\.y - target\.y\), drawn\)/);
  assert.match(world, /hiders\.choose\(camera, tiles\.values\(\), whole, /, '원 밖에 선 상자는 벽 뒤를 가리지 못한다');
  for (const touch of [true, false]) assert.equal(reaches({ touch }).far, reaches({ touch }).longest, '전투의 끝은 하나다');
});

test('원은 땅에서 볼 때 좁아져 오고, 위에서 볼 때는 넓어진 뒤 사라진다', t => {
  t.after(resetRing); resetRing();
  const camera = { position: { x: 5, z: 7 } }, radius = () => standRing.value.y;
  setRing(camera, 308, 560, 1);
  assert.deepEqual(standRing.value.toArray(), [5, 308, 7], '지도를 열면 바로 선다');
  const wide = []; for (let i = 1; i <= 60; i++) { setRing(camera, 0, 1600, 1 + i / 60); wide.push(radius()); }
  assert.ok(wide[0] > 308 && wide.every((v, i) => !i || !v || v >= wide[i - 1]), wide.slice(0, 4).join());
  assert.equal(wide.at(-1), 0);
  const back = []; for (let i = 1; i <= 60; i++) { setRing(camera, 308, 560, 2 + i / 60); back.push(radius()); }
  assert.ok(back[0] < 560 && back[0] > 308 && back.at(-1) === 308, `${back[0]} ${back.at(-1)}`);
});

test('높이 뜬 카메라의 원은 카메라에서 잰 거리가 같도록 좁다', () => {
  assert.equal(ringWidth(308, 0), 308);
  assert.ok(Math.abs(Math.hypot(ringWidth(308, 120), 120) - 308) < 1e-9);
  assert.ok(Math.abs(ringWidth(308, 900) - 308 * Math.SQRT1_2) < 1e-9, '아무리 높아도 원이 사라지지는 않는다');
  assert.equal(ringWidth(0, 50), 0);
});

test('네모가 원 안인지, 걸쳤는지, 밖인지 가린다', t => {
  t.after(resetRing); resetRing();
  assert.equal(ringSide(900, 900, 960, 960), 0, '원을 쓰지 않으면 모두 안이다');
  setRing({ position: { x: 0, z: 0 } }, 100, 200, 1);
  assert.deepEqual([ringSide(-20, -20, 20, 20), ringSide(60, 60, 90, 90), ringSide(80, 80, 90, 90)], [0, 1, 2]);
  assert.deepEqual([ringHolds([0, 0, 40], 0), ringHolds([9, 70, 0, 40], 1)], [true, false]);
});

// 보는 지점의 조각을 가운데로 한 5 × 5 칸. `stands` 는 칸의 가운데에 선 조각이 있는지 답한다.
test('서울 가장자리에서는 조각이 없는 도시 밖도 먼 땅이 메운다', () => {
  // 위례 가장자리: 보는 지점의 서쪽 칸들이 도시 밖이고, 도시 안의 조각은 다 섰다.
  const view = farCells({ corner: [-1920, -1920], cells: 0 }, 960, x => x >= 0), west = [0, 1, 2, 3, 4].reduce((bits, row) => bits | 3 << row * 5, 0);
  assert.equal(view.cells & west, 0, '비운 칸만 먼 땅과 상자가 그려진다');
  assert.equal(view.cells | west, 2 ** 25 - 1);
  assert.doesNotMatch(world, /filled/, '도시 밖을 메운 칸으로 넘기면 그 자리가 빈다');
});

test('올린 상자는 다시 고르기 전까지 가도 그리는 끝까지 닿는다', () => {
  for (const outer of [560, 800, 1337]) { const reach = boxPick(outer); assert.ok(reach >= outer + 60 && reach < outer + 140, String(reach)); }
  assert.equal(boxPick(1e9), 1e9);
});

/** 상자 `list`([x, z, 가로·세로의 절반 단위 크기, 0.5m 단위 높이])를 광주시의 파일 모양으로 적는다. */
function boxBytes(list, span) {
  const n = list.length, bytes = new Uint8Array(n * 9), put = (at, metres) => { const v = Math.round(metres / span * 65535); bytes[at] = v & 255; bytes[at + 1] = v >> 8; };
  list.forEach(([x, z, wide = 12, tall = 20], i) => { put(i * 2, x); put((n + i) * 2, z); bytes[n * 4 + i] = bytes[n * 5 + i] = wide; bytes[n * 7 + i] = tall; });
  return readBoxes(bytes, n);
}
const span = 200 * 75, meta = { west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
const open = (t, list, options = {}) => { const far = makeFarGround(meta, new Float32Array(40000), {}, boxBytes(list, span), [0, 0], options); t.after(() => far.dispose()); return far; };
const boxesOf = far => far.mesh.getObjectByName('Far buildings').geometry, sent = far => boxesOf(far).userData.standing().filter(({ way }) => way !== 'none');
const looking = (x, z, height = 18) => { const camera = new PerspectiveCamera(47, 2, 1, 24000); camera.position.set(x - 70, height, z); camera.lookAt(x, 0, z); camera.updateMatrixWorld(); return camera; };

test('땅에서 보는 탐색은 그리는 끝 안의 상자를 빠뜨리지 않고, 그 밖의 상자는 칸 하나까지만 보낸다', t => {
  const n = 400, at = i => 5000 + i * 12.5, far = open(t, Array.from({ length: n }, (_, i) => [at(i), 7500])), camera = new PerspectiveCamera();
  for (let x = 7000; x <= 8000; x += 7) {
    far.update(camera, { x, z: 7500 }, { inner: 760, outer: 800, cells: 0, corner: [5100, 5100], size: 960, shown: true });
    const list = sent(far), has = new Set(list.map(box => Math.round((box.x - 5000) / 12.5)));
    for (let i = 0; i < n; i++) if (Math.abs(at(i) - x) < 799) assert.ok(has.has(i), `${x}m에서 ${at(i)}m의 상자가 빠졌다`);
    assert.ok(list.every(box => Math.abs(box.x - x) < 800 + 241), `${x}m에서 화면 밖의 상자를 보낸다`);
  }
});

test('한 프레임에 멀리 옮겨져도 그 프레임 안에 새 자리의 상자를 다 보낸다', t => {
  // 100m마다 하나씩 15km × 15km. 새 자리에서 처음 만든 먼 땅과 보낸 상자가 같아야 한다.
  const side = 150, list = Array.from({ length: side * side }, (_, i) => [50 + i % side * 100, 50 + Math.floor(i / side) * 100]);
  const pose = (kind, x, z) => {
    const camera = looking(x, z, kind === 'sky' ? 300 : 18);
    if (kind === 'sky') camera.userData.mapAerial = true;
    return [camera, { x, z }, { inner: kind === 'sky' ? 1560 : 760, outer: kind === 'sky' ? 1e9 : 800, cells: 0, corner: [x - 2400, z - 2400], size: 960, shown: true }];
  };
  const from = [4000, 4000], jumps = { '100m': [4101, 4000], '옆 동네': [4900, 4600], '먼 동네': [11000, 9000] }, names = far => sent(far).map(({ x, z }) => x + ',' + z).sort();
  for (const [before, after] of [['ground', 'ground'], ['sky', 'ground'], ['ground', 'sky'], ['sky', 'sky']]) for (const [name, to] of Object.entries(jumps)) {
    // 하늘에서는 240m를 가야 다시 고른다. 그만큼 넓게 올려 둔다.
    if (before === 'sky' && after === 'sky' && name === '100m') continue;
    const moved = open(t, list, { han: { uniforms: {} } }), fresh = open(t, list, { han: { uniforms: {} } });
    moved.update(...pose(before, ...from));
    const { version } = boxesOf(moved).attributes.farBox;
    moved.update(...pose(after, ...to));
    fresh.update(...pose(after, ...to));
    const where = `${before}→${after} ${name}`;
    assert.ok(names(fresh).length > 100, where);
    assert.deepEqual(names(moved), names(fresh), where);
    assert.ok(boxesOf(moved).attributes.farBox.version > version, where + ': 같은 프레임에 GPU로 올린다');
  }
});

test('상자는 이어진 칸을 한 번에 보내고, 보낸 수를 도형에 적는다', t => {
  const side = 40, far = open(t, Array.from({ length: side * side }, (_, i) => [6500 + i % side * 50, 6500 + Math.floor(i / side) * 50])), mesh = far.mesh.getObjectByName('Far buildings'), camera = looking(7500, 7500);
  far.update(camera, { x: 7500, z: 7500 }, { inner: 760, outer: 800, cells: 0, corner: [5100, 5100], size: 960, shown: true });
  const gl = { drawn: [], ARRAY_BUFFER: 1, VERTEX_ATTRIB_ARRAY_BUFFER_BINDING: 2, UNSIGNED_INT: 3, getVertexAttrib: () => 'buffer', bindBuffer() {}, vertexAttribIPointer(...given) { this.at = given[4] / 12; }, drawElementsInstanced(...given) { gl.drawn.push([gl.at, given[4]]); } };
  const renderer = { getContext: () => gl, properties: { get: () => ({ currentProgram: { getAttributes: () => ({ farBox: { location: 5 } }) } }) }, info: { render: { calls: 1 } } };
  const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  assert.equal(mesh.frustumCulled, true);
  assert.equal(mesh.intersectsFrustum(frustum), true);
  mesh.onBeforeRender(renderer, undefined, camera);
  const count = mesh.geometry.instanceCount;
  gl.drawElementsInstanced(4, 30, 5123, 0, count);
  mesh.onAfterRender();
  assert.equal(gl.drawn.reduce((sum, [, many]) => sum + many, 0), count);
  assert.ok(count > 100 && count < sent(far).length * .6, `${count}/${sent(far).length}`);
  for (let i = 1; i < gl.drawn.length; i++) assert.ok(gl.drawn[i][0] > gl.drawn[i - 1][0] + gl.drawn[i - 1][1], '이어진 묶음은 하나로 보낸다');
  assert.equal(gl.at, 0, '속성의 자리를 처음으로 되돌린다');
  // 지도 밖을 보면 한 칸도 보내지 않는다.
  const away = looking(7500, 7500); away.rotation.set(Math.PI / 2, 0, 0); away.updateMatrixWorld();
  assert.equal(mesh.intersectsFrustum(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(away.projectionMatrix, away.matrixWorldInverse))), false);
});

test('새 탐색 지도와 첫 화면 비행은 위에서 보는 시점으로 연다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.match(read('./world-real/flyover.js'), /seoulFlight: true, mapAerial: true/);
  assert.match(read('./world-real/camera.js'), /camera\.userData\.mapAerial = above;/);
  assert.doesNotMatch(read('./battle/on-page/navigation.js'), /prepareExplore|warmExplore/);
});

test('하늘에서 보는 탐색과 첫 화면은 안개가 다 덮는 곳까지만 상자와 명소를 보낸다', t => {
  const film = readFileSync(new URL('./world-real/film.js', import.meta.url), 'utf8');
  assert.match(film, /smoothstep\(farEnd \* \.75, farEnd, fromAim\)/);
  assert.match(world, /film\.far\(shown && above \? far\.reach : 0,/);
  assert.match(world, /landmarksFar\?\.update\(target, drawn, above && far \? far\.reach \+ 100 : end,/);
  // 안개가 다 덮는 거리와 다시 고르기 전에 가는 240m 를 더한 곳까지 칸째 보낸다.
  const wide = 400 * 75, z = wide / 2, places = Array.from({ length: 26 }, (_, i) => 500 * i + 100);
  const far = makeFarGround({ ...meta, span: wide, heights: { size: 400, pitch: 75 } }, new Float32Array(160000), {}, boxBytes(places.map(away => [away + 2000, z, 12, 200]), wide), [0, 0], { han: { uniforms: {} } });
  t.after(() => far.dispose());
  assert.equal(far.reach, 3600);
  const camera = new PerspectiveCamera(53, 2, 1, 24000);
  camera.position.set(1500, 200, z); camera.lookAt(2000, 0, z); camera.updateMatrixWorld();
  const farthest = flight => {
    Object.assign(camera.userData, { mapAerial: true, seoulFlight: flight });
    far.update(camera, { x: 2000, z }, { inner: 1560, cells: 0, corner: [-400, z - 2400], size: 960, shown: true });
    return sent(far).map(box => Math.round((box.x - 2000) / 100) * 100).sort((a, b) => a - b);
  };
  const seen = farthest(false);
  assert.deepEqual(seen, places.slice(0, seen.length));
  assert.ok(seen.at(-1) >= 3600 && seen.at(-1) < 3600 + 340 + 240, `${seen.at(-1)}`);
  assert.deepEqual(farthest(true), seen);
});

test('해 질 무렵 높이 물러난 자유모드만 먼 산의 그늘을 밝힌다', t => {
  const meta = { west: 0, north: 0, span: 960, picture: { size: 2 }, heights: { size: 2, pitch: 480 }, boxes: {} };
  const far = makeFarGround(meta, new Float32Array(4), {}, readBoxes(new Uint8Array(9), 1), [0, 0]);
  t.after(() => far.dispose());
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n}' };
  far.mesh.getObjectByName('Far ground').material.onBeforeCompile(shader);
  const camera = new PerspectiveCamera(), sky = { gradient: ['#888888', '#888888', '#cccccc'] };
  const lift = (waterDusk, userData) => {
    far.light({ glow: 0, water: '#1f5560', waterDusk, fog: '#cccccc', sun: { color: '#ffffff', position: [0, 1, 0] }, sky });
    camera.userData = userData;
    far.update(camera, { x: 0, z: 0 }, { inner: 800, cells: 0, corner: [0, 0], size: 960, shown: true });
    return shader.uniforms.farLift.value;
  };
  // 셰이더에 선언하지 않은 이름을 쓰면 지도가 열리지 않는다.
  for (const text of [shader.vertexShader, shader.fragmentShader]) for (const name of Object.keys(shader.uniforms)) {
    if (new RegExp(`\\b${name}\\b`).test(text)) assert.match(text, new RegExp(`uniform [^;]*\\b${name}\\b`), name);
  }
  assert.equal(lift(1, { mapAerial: true, mapHeight: 1000 }), .45);
  for (const [dusk, userData] of [[0, { mapAerial: true, mapHeight: 1000 }], [1, { mapAerial: true, mapHeight: 300 }], [1, { mapHeight: 1000 }], [1, {}]]) assert.equal(lift(dusk, userData), 0);
  assert.equal(lift(1, { mapAerial: true, seoulFlight: true }), 0, '첫 화면은 그대로다');
});

/** 75m 격자 200칸의 평평한 땅. 상자는 가운데 조각에 하나, 동쪽 옆 조각에 하나다. */
function phoneFar(t) {
  const far = open(t, [[7500, 7500], [8300, 7500]]), ground = far.mesh.getObjectByName('Far ground').geometry, corner = [7500 - 2400, 7500 - 2400], camera = new PerspectiveCamera();
  camera.position.set(7500, 20, 7500);
  const look = (cells, options = {}) => {
    far.update(camera, { x: 7500, z: 7500 }, { inner: 352, outer: 560, cells, corner, size: 960, shown: true, ...options });
    return { triangles: Math.min(ground.drawRange.count, ground.index.count) / 3, boxes: sent(far).length, ways: sent(far).map(({ way }) => way) };
  };
  t.after(resetRing);
  return { look, ground, ring: metres => { resetRing(); setRing(camera, metres, 560, 1); }, far };
}
const middle = 1 << 12, east = 1 << 13;

test('지은 조각 안의 먼 상자와 땅은 GPU에 보내지 않고, 조각이 내려간 프레임에 돌아온다', t => {
  const { look, ring } = phoneFar(t);
  for (const metres of [0, 308]) {
    ring(metres);
    const bare = look(0), one = look(middle), two = look(middle | east);
    assert.equal(bare.boxes, 1, '560m 밖의 칸은 보내지 않는다');
    assert.ok(bare.triangles < 700, `그리는 끝 밖의 땅도 보낸다: ${bare.triangles}`);
    assert.ok(one.triangles < bare.triangles - 20 && two.triangles <= one.triangles, `${bare.triangles} → ${one.triangles} → ${two.triangles}`);
    assert.equal(one.boxes, 0);
    assert.deepEqual([look(0).boxes, look(0).triangles], [1, bare.triangles]);
  }
});

test('원에 걸친 칸은 화소마다 가르는 재질로, 원 밖의 칸은 조각이 섰어도 통째로 보낸다', t => {
  const n = 40, far = open(t, Array.from({ length: n * n }, (_, i) => [6500 + i % n * 50, 6500 + Math.floor(i / n) * 50])), camera = new PerspectiveCamera();
  camera.position.set(7500, 20, 7500);
  t.after(resetRing); resetRing(); setRing(camera, 308, 560, 1);
  far.update(camera, { x: 7500, z: 7500 }, { inner: 352, outer: 560, cells: 2 ** 25 - 1, corner: [5100, 5100], size: 960, shown: true });
  const boxes = boxesOf(far).userData.standing(), away = ({ x, z }) => Math.hypot(x - 7500, z - 7500);
  assert.ok(boxes.some(({ way }) => way === 'split') && boxes.some(({ way }) => way === 'whole'));
  for (const box of boxes) {
    if (away(box) > 308 && away(box) < 560) assert.notEqual(box.way, 'none', `${box.x}, ${box.z}가 비었다`);
    if (away(box) < 308) assert.notEqual(box.way, 'whole', `${box.x}, ${box.z}가 조각의 벽과 겹친다`);
  }
  far.update(camera, { x: 7500, z: 7500 }, { inner: 352, outer: 560, cells: 0, corner: [5100, 5100], size: 960, shown: true });
  assert.ok(boxesOf(far).userData.standing().every(box => away(box) > 560 || box.way === 'whole'), '조각이 없으면 원 안도 상자가 선다');
});

test('조각이 제 모형으로 그리는 건물과 무너진 건물의 상자를 숨기고, 되돌리면 다시 세운다', t => {
  const { far, look } = phoneFar(t), ring = (x, z) => [[x - 6, z - 6], [x + 6, z - 6], [x + 6, z + 6], [x - 6, z + 6], [x - 6, z - 6]];
  const tile = { id: '7_7', offset: [7500, 7500], data: { structures: { buildings: [{ id: 'a', ring: ring(0, 0) }, { id: 'b', ring: ring(200, 0) }] } }, replaced: new Set() }, tiles = new Map([[tile.id, tile]]);
  const hidden = () => { look(0); return boxesOf(far).userData.standing().find(({ x }) => Math.abs(x - 7500) < 1).hidden; };
  assert.equal(hidden(), 0);
  tile.replaced = new Set(['a']); far.marks(tiles); assert.equal(hidden(), 1);
  far.marks(tiles, new Map([[tile.id, new Set(['a'])]])); assert.equal(hidden(), 2);
  tiles.clear(); far.marks(tiles, new Map([[tile.id, new Set(['a'])]])); assert.equal(hidden(), 2, '조각이 내려가도 무너진 채다');
  far.marks(tiles, new Map()); assert.equal(hidden(), 0);
});

test('먼 땅에서 뺀 칸은 모두 지은 조각에 덮이거나 그리는 끝 밖이다', t => {
  const { look, ground } = phoneFar(t);
  look(middle | east);
  const { position } = ground.attributes, kept = new Set(ground.index.array.subarray(0, ground.drawRange.count));
  const cell = v => Math.floor((v + 2400) / 960);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    if (kept.has(i) || Math.hypot(x, z) > 560) continue;
    assert.ok(cell(z) === 2 && (cell(x) === 2 || cell(x) === 3), `${x}, ${z}가 비었다`);
  }
});

test('위에서 볼 때는 그리는 거리 안에서 지은 조각에 다 덮인 칸만 뺀다', t => {
  const { look } = phoneFar(t), all = 96 * 96 * 2;
  assert.equal(look(0, { outer: 1e9, inner: 1560 }).triangles, all);
  const seen = look(middle, { outer: 1e9, inner: 1560 }).triangles;
  assert.ok(seen < all && seen > all - 2 * (960 / 75) ** 2, String(seen));
});

test('먼 땅 그림에서 물만 물로 가려내고, 그 자리는 가까운 물과 같은 식으로 시각마다 색을 바꾼다', t => {
  const tool = readFileSync(new URL('../tools/geography/build_far_ground.py', import.meta.url), 'utf8');
  const classes = tool.match(/^CLASSES = .*$/m)[0].match(/#[0-9a-f]{6}/g), painted = tool.match(/^WATER, PARK.* = .*$/m)[0].match(/#[0-9a-f]{6}/g);
  const water = painted[0], wet = hex => wetness(new Color(hex));
  assert.equal(water, paintedWater);
  assert.equal(wet(water), 1);
  for (const hex of [...classes, ...painted]) if (hex !== water) assert.equal(wet(hex), 0, hex);
  // 휴대폰 그림의 물가: 물 9에 나무, 풀, 시가지, 공원, 도로, 주차장이 1 섞인 화소.
  for (const hex of [classes[0], classes[2], classes[4], ...painted.slice(1, 4)]) assert.ok(wetness(new Color(hex).lerp(new Color(water), .9)) > .5, hex);
  // 휴대폰 그림에서 석촌호수 동호 가운데의 화소들.
  for (const hex of ['#0e3737', '#08373e', '#0e3330', '#0d3638', '#07363f', '#0d353c', '#0b323c', '#0e3138']) assert.ok(wet(hex) > .8, hex);

  const meta = { west: 0, north: 0, span: 960, picture: { size: 2 }, heights: { size: 2, pitch: 480 }, boxes: {} };
  const far = makeFarGround(meta, new Float32Array(4), {}, readBoxes(new Uint8Array(9), 1), [0, 0]);
  t.after(() => far.dispose());
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <map_fragment>\n#include <opaque_fragment>\n}' };
  far.mesh.getObjectByName('Far ground').material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /#include <opaque_fragment>[\s\S]*aerialSurface\(farWorld[^;]*vec2\(0\.\), 0\.\)/, '호수는 높이에 따라 바뀌지 않는다');
  const sky = top => ({ gradient: [top, '#888888', '#cccccc'] });
  const profile = (water, top, waterDusk) => ({ glow: 0, water, waterDusk, fog: '#cccccc', sun: { color: '#ffffff', position: [0, 1, 0] }, sky: sky(top) });
  far.light(profile('#1f5560', '#4488cc', 0));
  const noon = [shader.uniforms.farWater.value.getHex(), shader.uniforms.farSkyTop.value.getHex()];
  far.light(profile('#0a1420', '#080c18', 0));
  assert.notDeepEqual([shader.uniforms.farWater.value.getHex(), shader.uniforms.farSkyTop.value.getHex()], noon);
});

test('땅에서 보면 그리는 끝 너머의 남산에 타워가 메시 하나로 서고, 가까운 모형과 겹치지 않는다', async t => {
  const { farLandmarks } = await import('./world-real/far-landmarks.js'), { tileFrame } = await import('./mapped/tile-index.js');
  const base = new URL('../public/cities/seoul/', import.meta.url), index = JSON.parse(readFileSync(new URL('tiles/index.json', base)));
  const frame = tileFrame(index, 'jongno'), origin = index.regions.jongno, far = farLandmarks(frame, origin, null);
  t.after(() => far.dispose());
  const tower = far.group.getObjectByName('Far N Seoul Tower'), [model, x, z] = far.models[0], corner = [0, 0];
  const look = (away, { shown = false, cells = 0, ridges = 800, outer = 800 } = {}) => {
    const target = { x: x - away, z }, [mx, mz] = frame.middle(frame.at(target.x, z));
    corner[0] = mx - 2400; corner[1] = mz - 2400;
    far.update(target, outer - 40, outer, cells, corner, 960, shown, ridges);
    return { 윤곽: far.group.visible && tower.visible, 모형: far.group.visible && model.visible };
  };
  assert.deepEqual(look(3000), { 윤곽: true, 모형: false });
  assert.deepEqual(look(3000, { shown: true }), { 윤곽: true, 모형: false });
  assert.deepEqual(look(700, { shown: true }), { 윤곽: false, 모형: true }, '조각이 서지 않은 가까운 자리는 먼 명소 모형이 선다');
  assert.deepEqual(look(700, { cells: (1 << 25) - 1 }), { 윤곽: false, 모형: false }, '조각이 서면 조각의 모형만 선다');
  assert.deepEqual(look(3000, { shown: true, ridges: 0, outer: 3700 }), { 윤곽: false, 모형: true }, '위에서 볼 때와 비행에서는 모형을 쓴다');

  const { geometry, material, castShadow } = tower, triangles = (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  assert.ok(triangles <= 1000, triangles + '삼각형');
  assert.equal(castShadow, false);
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <project_vertex>\n}', fragmentShader: '#include <emissivemap_fragment>' };
  material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /farLength > 6000\.0/, '산줄기와 같이 카메라의 먼 평면 안으로 당긴다');

  // 산의 몸통은 실제 지형 아래에 묻힌다.
  const meta = JSON.parse(readFileSync(new URL('far/ground.json', base))), bytes = readFileSync(new URL('far/' + meta.heights.file, base)), { size, pitch } = meta.heights;
  const heights = new Uint16Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)), at = (c, r) => heights[r * size + c] / 10;
  const ground = (east, north) => { const u = (east - meta.west) / pitch - .5, v = (meta.north - north) / pitch - .5, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r;
    return (at(c, r) * (1 - a) + at(c + 1, r) * a) * (1 - b) + (at(c, r + 1) * (1 - a) + at(c + 1, r + 1) * a) * b; };
  const { position } = geometry.attributes; let top = -Infinity, foot = Infinity;
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i), y = position.getY(i), pz = position.getZ(i), out = Math.hypot(px - x, pz - z);
    top = Math.max(top, y); foot = Math.min(foot, y);
    if (out > 30) assert.ok(y < ground(origin[0] + px, origin[1] - pz) - 1.5, `${Math.round(out)}m 밖의 산이 ${Math.round(y)}m로 지형 위에 있다`);
  }
  assert.ok(Math.abs(top - 254 - 236.7) < .1);
  assert.ok(foot < 126, '9km 밖 고리의 산꼭대기(126m)보다 아래까지 몸통이 있다');
});

test('먼 땅은 덩이마다 화면 밖과 건물 뒤를 골라 보낸다. 상자에는 셰이더가 놓는 높이가 모두 든다', () => {
  const size = 200, pitch = 75, heights = Float32Array.from({ length: size * size }, (_, i) => Math.sin(i % size / 9) * 90 + Math.cos(Math.floor(i / size) / 7) * 60);
  const lots = heightLots(heights, size), count = 96, plane = new PlaneGeometry(count * pitch, count * pitch, count, count).rotateX(-Math.PI / 2), all = plane.index.array.slice(), into = new Uint16Array(all.length), spans = squareSpans(count);
  // 자료의 가장자리를 벗어난 격자도 본다.
  for (const node of [[52, 52], [-20, 130]]) {
    const middle = node.map(v => (v + count / 2) * pitch), used = groundSquares(into, all, { count, pitch, middle, cells: 1 << 12, corner: middle.map(v => v - 2400), size: 960, inner: 760, outer: 900, spans, lots, node, sink: 1.5 });
    assert.equal(spans.drawn, used);
    assert.ok(spans.count > 10 && spans.count < 64, `${spans.count}`);
    let next = 0;
    for (let i = 0; i < spans.count; i++) {
      const [x0, y0, z0, x1, y1, z1] = spans.boxes.subarray(i * 6), length = spans.sizes[i * (spans.sizes.length / spans.start.length)];
      assert.equal(spans.start[i], next); next += length;
      for (let k = spans.start[i]; k < next; k++) {
        const x = plane.attributes.position.getX(into[k]), z = plane.attributes.position.getZ(into[k]), at = v => Math.max(0, Math.min(size - 1, v)), y = heights[at(Math.round(z / pitch) + count / 2 + node[1]) * size + at(Math.round(x / pitch) + count / 2 + node[0])] - 1.5;
        assert.ok(x >= x0 - .01 && x <= x1 + .01 && z >= z0 - .01 && z <= z1 + .01 && y >= y0 - .01 && y <= y1 + .01, `${i}: ${x} ${y} ${z}`);
      }
    }
    assert.equal(next, used);
  }
  const camera = new PerspectiveCamera(44, 2, .5, 9000), starts = new Int32Array(576), counts = new Int32Array(576);
  camera.position.set(0, 80, 0); camera.lookAt(500, 0, 0); camera.updateMatrixWorld();
  chooseSpans(spans, new Matrix4(), camera, 400, starts, counts);
  assert.ok(spans.total > 0 && spans.total < spans.drawn * .5, `${spans.total} / ${spans.drawn}`);
});
