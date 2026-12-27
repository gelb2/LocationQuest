// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as stream from './world-real/tile-stream.js';
import { Color, Matrix4, PerspectiveCamera, PlaneGeometry } from 'three';
import { boxPick, makeFarGround, paintedWater, readBoxes, wetness } from './world-real/far-ground.js';
import { groundSquares, heightLots, squareSpans } from './world-real/far-ground-grid.js';
import { chooseSpans } from './world-real/part-spans.js';

test('탐색에서 둘레의 조각이 다 서면 먼 땅과 상자를 끈다', () => {
  // three.js 는 visible 이 false 일 때만 건너뛴다. undefined 면 묵은 가림 값으로 계속 그린다.
  assert.equal(stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 0 }), false);
  assert.equal(stream.farShown({ far: undefined, above: true, missing: true, battle: undefined, since: 0 }), false);
});

test('위에서 보거나 조각이 모자라면 먼 땅을 그리고, 전투는 잠깐 더 그린다', () => {
  const at = more => stream.farShown({ far: {}, above: false, missing: false, battle: undefined, since: 9, ...more });
  assert.equal(at({ above: true }), true);
  assert.equal(at({ missing: true }), true);
  assert.equal(at({ battle: {}, since: 1 }), true);
  assert.equal(at({ battle: {}, since: 2 }), false);
});

test('지도는 이 값으로 먼 땅, 한강, 먼 명소를 켜고 끈다', () => {
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /const shown = farShown\(\{ far, above, missing, battle: battleView, since: seconds - farSeen \}\)/);
});

// 보는 지점의 조각을 가운데로 한 5 × 5 칸. `stands` 는 칸의 가운데에 선 조각이 있는지 답한다.
const size = 960, corner = [-2 * size, -2 * size];
const look = (target, end, stands) => stream.farCells({ corner, cells: 0, missing: false }, target, size, end, stands);
const away = (x, z, target) => Math.hypot(Math.max(0, Math.abs(x - target.x) - size / 2), Math.max(0, Math.abs(z - target.z) - size / 2));

test('휴대폰 탐색은 받는 440m 안의 조각이 다 서도 그리는 끝 800m 안이 비면 먼 땅을 그린다', () => {
  const { open } = stream.tileReach(true), end = stream.gapEnd(800, true, false);
  assert.equal(end, 800);
  let empty = 0;
  for (let x = 40; x < size; x += 80) for (let z = 40; z < size; z += 80) {
    const target = { x, z }, stands = (cx, cz) => away(cx, cz, target) < open;
    const { missing } = look(target, end, stands);
    // 가장 가까운 비어 있는 칸은 네 변 가운데 하나의 너머에 있다.
    const bare = [x, z, size - x, size - z].some(d => d >= open && d < end) ||
      [[x, z], [size - x, z], [x, size - z], [size - x, size - z]].some(([a, b]) => Math.hypot(a, b) >= open && Math.hypot(a, b) < end);
    assert.equal(missing, bare, `${x}, ${z}`);
    empty += bare;
  }
  assert.ok(empty > 100, '받는 거리와 그리는 끝 사이가 비는 자리가 없으면 이 시험은 아무것도 보지 못한다');
});

test('휴대폰 전투는 받는 440m 안이 모자랄 때만 먼 땅을 그리고, 데스크톱은 그리는 끝까지 본다', () => {
  assert.deepEqual([stream.gapEnd(800, true, true), stream.gapEnd(800, false, true), stream.gapEnd(1600, false, false)], [440, 800, 1600]);
  const target = { x: 480, z: 480 }, end = stream.gapEnd(800, true, true);
  assert.equal(look(target, end, (x, z) => x === 480 && z === 480).missing, false, '가장 가까운 빈 칸이 480m 밖이다');
  assert.equal(look(target, end, () => false).missing, true);
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(world, /builtCells\(target, gapEnd\(end, touch, fighting\)\)/);
});

test('그리는 끝 안의 조각이 다 서면 먼 땅을 끈다', () => {
  const target = { x: 480, z: 480 };
  assert.equal(look(target, 1600, () => true).missing, false);
  assert.equal(look(target, 800, (x, z) => away(x, z, target) < 820).missing, false);
  assert.equal(look(target, 800, (x, z) => x === 480 && z === 480).missing, true);
});

test('서울 가장자리에서는 조각이 없는 도시 밖도 먼 땅이 메운다', () => {
  // 위례 가장자리: 보는 지점의 서쪽 칸들이 도시 밖이고, 도시 안의 조각은 다 섰다.
  const view = look({ x: 480, z: 480 }, 800, x => x >= 0);
  const west = [0, 1, 2, 3, 4].reduce((bits, row) => bits | 3 << row * 5, 0);
  assert.equal(view.missing, true);
  assert.equal(view.cells & west, 0, '비운 칸만 먼 땅과 상자가 그려진다');
  assert.equal(view.cells | west, 2 ** 25 - 1);
  const world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.doesNotMatch(world, /filled/, '도시 밖을 메운 칸으로 넘기면 그 자리가 빈다');
});

test('땅에서 볼 때 고른 상자는 다시 고르기 전까지 가도 그리는 끝까지 닿는다', () => {
  for (const touch of [true, false]) assert.equal(boxPick({ outer: 800, battle: false, touch }), 900);
  const phone = boxPick({ outer: 800, battle: true, touch: true });
  assert.ok(phone >= 800 + 100 && phone < 800 + 240, '휴대폰 전투는 100m마다 다시 고른다');
  assert.equal(boxPick({ outer: 1e9, battle: false, touch: true }), 1e9);
  assert.equal(boxPick({ outer: 800, battle: true, touch: false }), 1850);
});

test('땅에서 보는 탐색은 그리는 끝 안의 상자를 빠뜨리지 않고, 그 밖의 상자는 100m까지만 보낸다', t => {
  const span = 200 * 75, n = 400, at = i => 5000 + i * 12.5, bytes = new Uint8Array(n * 9);
  const put = (from, i, metres) => { const v = Math.round(metres / span * 65535); bytes[from + i * 2] = v & 255; bytes[from + i * 2 + 1] = v >> 8; };
  for (let i = 0; i < n; i++) { put(0, i, at(i)); put(n * 2, i, 7500); bytes.set([12], n * 4 + i); bytes[n * 5 + i] = 12; bytes[n * 7 + i] = 20; }
  const far = makeFarGround({ west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} }, new Float32Array(40000), {}, readBoxes(bytes, n), [0, 0], { phone: true });
  t.after(() => far.dispose());
  const boxes = far.mesh.getObjectByName('Far buildings').geometry, camera = new PerspectiveCamera();
  for (let x = 7000; x <= 8000; x += 7) {
    far.update(camera, { x, z: 7500 }, { inner: 760, outer: 800, cells: 0, corner: [5100, 5100], size: 960, shown: true });
    const sent = Array.from({ length: boxes.instanceCount }, (_, i) => boxes.attributes.farBox.array[i * 4]), has = new Set(sent.map(v => Math.round((v - 5000) / 12.5)));
    for (let i = 0; i < n; i++) if (Math.abs(at(i) - x) < 799) assert.ok(has.has(i), `${x}m에서 ${at(i)}m의 상자가 빠졌다`);
    assert.ok(sent.every(v => Math.abs(v - x) < 900 + 61), `${x}m에서 화면 밖의 상자를 보낸다`);
  }
});

test('한 프레임에 멀리 옮겨져도 그 프레임 안에 새 자리의 상자를 다 보낸다', t => {
  // 100m마다 하나씩 15km × 15km. 새 자리에서 처음 만든 먼 땅과 보낸 상자가 같아야 한다.
  const span = 200 * 75, side = 150, n = side * side, bytes = new Uint8Array(n * 9);
  const put = (from, i, metres) => { const v = Math.round(metres / span * 65535); bytes[from + i * 2] = v & 255; bytes[from + i * 2 + 1] = v >> 8; };
  for (let i = 0; i < n; i++) { put(0, i, 50 + i % side * 100); put(n * 2, i, 50 + Math.floor(i / side) * 100); bytes[n * 4 + i] = bytes[n * 5 + i] = 12; bytes[n * 7 + i] = 20; }
  const meta = { west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
  const pose = (kind, x, z) => {
    const camera = new PerspectiveCamera(47, 2, 1, 24000);
    camera.position.set(x - 70, kind === 'sky' ? 300 : 18, z); camera.lookAt(x, 0, z); camera.updateMatrixWorld();
    if (kind === 'sky') camera.userData.mapAerial = true;
    return [camera, { x, z }, { inner: kind === 'sky' ? 1560 : 760, outer: kind === 'sky' ? 1e9 : 800, cells: 0, corner: [x - 2400, z - 2400], size: 960, shown: true, battle: kind === 'battle' }];
  };
  const from = [4000, 4000], jumps = { '100m': [4101, 4000], '옆 동네': [4900, 4600], '먼 동네': [11000, 9000] };
  for (const phone of [true, false]) for (const [before, after] of [['ground', 'ground'], ['sky', 'ground'], ['battle', 'ground'], ['battle', 'sky'], ['sky', 'sky']]) for (const [name, to] of Object.entries(jumps)) {
    const make = () => makeFarGround(meta, new Float32Array(40000), {}, readBoxes(bytes, n), [0, 0], { phone, han: { uniforms: {} } });
    const moved = make(), fresh = make(), geometry = far => far.mesh.getObjectByName('Far buildings').geometry;
    const sent = far => { const { instanceCount, attributes: { farBox } } = geometry(far); return Array.from({ length: instanceCount }, (_, i) => farBox.array[i * 4] + ',' + farBox.array[i * 4 + 1]).sort(); };
    moved.update(...pose(before, ...from));
    // 휴대폰 전투가 상자를 나눠 고르는 중에 떠난다.
    if (before === 'battle') moved.update(...pose(before, from[0] + 120, from[1]));
    const version = geometry(moved).attributes.farBox.version;
    moved.update(...pose(after, ...to));
    fresh.update(...pose(after, ...to));
    const where = `${phone ? '휴대폰' : '데스크톱'} ${before}→${after} ${name}`;
    assert.ok(sent(fresh).length > 100, where);
    assert.deepEqual(sent(moved), sent(fresh), where);
    assert.ok(geometry(moved).attributes.farBox.version > version, where + ': 같은 프레임에 GPU로 올린다');
    moved.dispose(); fresh.dispose();
  }
});

test('전투에서 돌아온 탐색도 하늘에서 내려온 탐색과 같이 위에서 보는 시점이다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.match(read('./battle/on-map/leave.js'), /eye\.userData\.mapAerial = true;/, '달리는 동안 준비하는 첫 그림도 같은 시점이다');
  assert.match(read('./battle/on-map/index.js'), /cameras\.adopt\(eye, target, true\);/);
});

test('하늘에서 보는 탐색과 첫 화면은 안개가 다 덮는 곳까지만 상자와 명소를 보낸다', t => {
  const film = readFileSync(new URL('./world-real/film.js', import.meta.url), 'utf8'), world = readFileSync(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.match(film, /smoothstep\(farEnd \* \.75, farEnd, fromAim\)/);
  assert.match(world, /film\.far\(shown && above \? far\.reach : 0,/);
  assert.match(world, /landmarksFar\?\.update\(target, drawn, above && far \? far\.reach \+ 100 : end,/);
  const span = 400 * 75, places = [3500, 3800, 5000, 12000], n = places.length, bytes = new Uint8Array(n * 9);
  places.forEach((away, i) => { const put = (at, v) => { bytes[at] = v & 255; bytes[at + 1] = v >> 8; }; put(i * 2, Math.round((away + 2000) / span * 65535)); put(n * 2 + i * 2, 32768); bytes.set([12], n * 4 + i); bytes[n * 5 + i] = 12; bytes[n * 7 + i] = 200; });
  const meta = { west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 400, pitch: 75 }, boxes: {} };
  const far = makeFarGround(meta, new Float32Array(160000), {}, readBoxes(bytes, n), [0, 0], { han: { uniforms: {} } });
  t.after(() => far.dispose());
  assert.equal(far.reach, 3600);
  const camera = new PerspectiveCamera(53, 2, 1, 24000), z = span / 2, boxes = far.mesh.getObjectByName('Far buildings').geometry;
  camera.position.set(1500, 200, z); camera.lookAt(2000, 0, z); camera.updateMatrixWorld();
  const sent = flight => {
    Object.assign(camera.userData, { mapAerial: true, seoulFlight: flight });
    far.update(camera, { x: 2000, z }, { inner: 1560, cells: 0, corner: [-400, z - 2400], size: 960, shown: true });
    return Array.from({ length: boxes.instanceCount }, (_, i) => Math.round((boxes.attributes.farBox.array[i * 4] - 2000) / 100) * 100);
  };
  assert.deepEqual(sent(false), [3500, 3800], '3,800m는 다시 고르기 전에 240m를 다가가면 옅게 보인다');
  assert.deepEqual(sent(true), sent(false));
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
  const span = 200 * 75, at = (x, z) => [x, z].flatMap(v => { const n = Math.round(v / span * 65535); return [n & 255, n >> 8]; });
  const [a, b] = [at(7500, 7500), at(8200, 7500)];
  const bytes = new Uint8Array([a[0], a[1], b[0], b[1], a[2], a[3], b[2], b[3], 12, 12, 12, 12, 0, 0, 20, 20, 0, 0]);
  const meta = { west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
  const far = makeFarGround(meta, new Float32Array(40000), {}, readBoxes(bytes, 2), [0, 0], { phone: true });
  t.after(() => far.dispose());
  const ground = far.mesh.getObjectByName('Far ground').geometry, boxes = far.mesh.getObjectByName('Far buildings').geometry;
  const corner = [7500 - 2400, 7500 - 2400], camera = new PerspectiveCamera();
  const look = (cells, options = {}) => {
    far.update(camera, { x: 7500, z: 7500 }, { inner: 760, outer: 800, cells, corner, size: 960, shown: true, battle: true, ...options });
    return { triangles: Math.min(ground.drawRange.count, ground.index.count) / 3, boxes: boxes.instanceCount };
  };
  return { look, ground };
}
const middle = 1 << 12, east = 1 << 13;

test('휴대폰 전투에서 지은 조각 안의 먼 상자와 땅은 GPU에 보내지 않는다', t => {
  const { look } = phoneFar(t), bare = look(0), one = look(middle), two = look(middle | east);
  assert.equal(bare.boxes, 2);
  assert.ok(bare.triangles < 1200, `그리는 끝 밖의 땅도 보낸다: ${bare.triangles}`);
  assert.ok(one.triangles < bare.triangles - 200 && two.triangles < one.triangles, `${bare.triangles} → ${one.triangles} → ${two.triangles}`);
  assert.equal(look(middle, { outer: 1000 }).boxes, 1);
});

test('조각이 내려가면 그 프레임에 먼 땅과 상자가 돌아오고, 조각이 서는 동안에는 상자를 다시 고르지 않는다', t => {
  const { look } = phoneFar(t);
  const bare = look(0);
  assert.equal(look(middle).boxes, 2, '새로 선 조각의 상자는 셰이더가 버린다');
  assert.equal(look(middle, { outer: 1000 }).boxes, 1);
  assert.deepEqual([look(0, { outer: 1000 }).boxes, look(0).triangles], [2, bare.triangles]);
});

test('먼 땅에서 뺀 칸은 모두 지은 조각에 덮이거나 그리는 끝 밖이다', t => {
  const { look, ground } = phoneFar(t);
  look(middle | east);
  const { position } = ground.attributes, kept = new Set(ground.index.array.subarray(0, ground.drawRange.count));
  const cell = v => Math.floor((v + 2400) / 960);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    if (kept.has(i) || Math.hypot(x, z) > 800) continue;
    assert.ok(cell(z) === 2 && (cell(x) === 2 || cell(x) === 3), `${x}, ${z}가 비었다`);
  }
});

test('위에서 볼 때는 그리는 거리 안에서 지은 조각에 다 덮인 칸만 뺀다', t => {
  const { look } = phoneFar(t), all = 96 * 96 * 2;
  assert.equal(look(0, { outer: 1e9, battle: false }).triangles, all);
  const seen = look(middle, { outer: 1e9, battle: false }).triangles;
  assert.ok(seen < all && seen > all - 2 * (960 / 75) ** 2, String(seen));
});

test('휴대폰 전투에서 100m를 가면 상자를 여러 프레임에 나눠 다시 고르고, 다 고를 때까지 앞 목록을 그린다', t => {
  const span = 15000, n = 9000, plane = [[], [], [], []];
  for (let i = 0; i < n; i++) [5500 + i % 100 * 40, 5700 + Math.floor(i / 100) * 40].forEach((v, k) => {
    const at = Math.round(v / span * 65535);
    plane[k * 2].push(at & 255, at >> 8);
  });
  const bytes = new Uint8Array([...plane[0], ...plane[2], ...new Array(n * 2).fill(12), ...new Array(n).fill(0), ...new Array(n).fill(20), ...new Array(n).fill(0)]);
  const meta = { west: 0, north: 0, span, picture: { size: 2 }, heights: { size: 200, pitch: 75 }, boxes: {} };
  const make = () => { const far = makeFarGround(meta, new Float32Array(40000), {}, readBoxes(bytes, n), [0, 0], { phone: true }); t.after(() => far.dispose()); return far; };
  const go = (far, x) => far.update(new PerspectiveCamera(), { x, z: 7500 }, { inner: 760, outer: 800, cells: middle, corner: [5100, 5100], size: 960, shown: true, battle: true });
  const list = far => { const { geometry } = far.mesh.getObjectByName('Far buildings'); return Array.from(geometry.attributes.farBox.array.subarray(0, geometry.instanceCount * 4)); };
  const far = make();
  go(far, 7500);
  const before = far.mesh.getObjectByName('Far buildings').geometry.instanceCount, version = far.mesh.getObjectByName('Far buildings').geometry.attributes.farBox.version;
  assert.ok(before > 1000, String(before));
  let frames = 0;
  while (far.mesh.getObjectByName('Far buildings').geometry.attributes.farBox.version === version && frames < 60) {
    assert.equal(far.mesh.getObjectByName('Far buildings').geometry.instanceCount, before);
    go(far, 7610); frames++;
  }
  assert.ok(frames > 3 && frames < 20, `${frames}프레임`);
  const whole = make();
  go(whole, 7610);
  assert.deepEqual(list(far), list(whole), '한 번에 고른 목록과 같다');
});

test('휴대폰 전투에서 먼 땅을 끈 동안에도 상자 목록이 따라와 켜지는 프레임에 다시 고르지 않는다', t => {
  const { look } = phoneFar(t);
  assert.equal(look(0).boxes, 2);
  assert.equal(look(middle, { outer: 1000, shown: false, ridges: 780 }).boxes, 1);
});

test('440m보다 먼 지은 조각의 상자는 목록에 남아 있어 조각이 내려가는 프레임에 바로 보인다', t => {
  const { look } = phoneFar(t);
  assert.equal(look(middle | east, { outer: 1000 }).boxes, 1, '480m 떨어진 동쪽 조각의 상자는 남는다');
  assert.equal(look(middle, { outer: 1000 }).boxes, 1);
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
