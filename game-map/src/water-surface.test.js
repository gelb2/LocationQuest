// 정본: [광원과 효과](../../design/LIGHTING-EFFECTS-CANON.md)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { fileFetch } from './file-fetch.js';
import { currentAt, waterGeometry } from './world-real/water-mesh.js';
import { waterFragment } from './world-real/water-shader.js';
import { shoreDetailSteps, shoreDetails } from './mapped/shore-details.js';
import { makeShoreHighlights, shoreHighlightSteps } from './world-real/shore.js';
import { hanRiver } from './mapped/water-level.js';
import { makeMappedWater } from './world-real/water.js';
import { tileWaterHeight, tileWaterSteps } from './world-real/tile-water.js';
import { sunLight } from './lighting.js';
import { streamCells } from './world-real/water-cells.js';
import { loadMappedScene } from './mapped/load-scene.js';
import { keepOnGpuOnly } from './webgl-resources.js';
import { Group } from 'three';

const square = (size, holes = []) => ({ ring: [[0, 0], [size, 0], [size, size], [0, size], [0, 0]], holes });
const island = [[180, 190], [180, 210], [200, 210], [200, 190], [180, 190]];

/** Twice the plan area, the edges used by one triangle only, and the corners. */
function shape(geo) {
  const p = geo.getAttribute('position').array, edges = new Map();
  let area = 0;
  for (let i = 0; i < p.length; i += 9) {
    const c = [0, 3, 6].map(o => [p[i + o], p[i + o + 1]]);
    area += Math.abs((c[1][0] - c[0][0]) * (c[2][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[2][0] - c[0][0]));
    for (let k = 0; k < 3; k++) {
      const a = c[k], b = c[(k + 1) % 3], key = [String(a), String(b)].sort().join('|');
      if (edges.has(key)) edges.delete(key); else edges.set(key, [a, b]);
    }
  }
  return { area, open: [...edges.values()] };
}

test('조각이 없거나 땅이면 수면이 없고 한강은 동서 방향 수위를 쓴다', () => {
  const tile = {
    offset: [960, -1920],
    wet: (x, z) => x === -4 && z === 3 ? { sourceId: hanRiver } : undefined,
    water: x => 9 + x / 4,
    waterAt: () => assert.fail('한강에서 지류의 수위를 읽었다'),
  };
  assert.equal(tileWaterHeight(undefined, 956, -1917), -Infinity);
  assert.equal(tileWaterHeight(tile, 955, -1917), -Infinity);
  assert.equal(tileWaterHeight(tile, 956, -1917), 8);
});

test('다른 물길은 그린 수면, 자료에 적힌 높이, 강의 수위 순으로 읽고 높이 0도 지킨다', () => {
  const water = { level: 7 };
  const tile = {
    offset: [-960, 960],
    wet: () => water,
    waterAt: (x, z) => x === 4 && z === -7 ? 0 : undefined,
    riverLevel: (x, z) => x - z,
  };
  assert.equal(tileWaterHeight(tile, -956, 953), 0);
  assert.equal(tileWaterHeight(tile, -955, 953), 7);
  water.level = 0;
  assert.equal(tileWaterHeight(tile, -955, 953), 0);
  delete water.level;
  delete tile.waterAt;
  assert.equal(tileWaterHeight(tile, -955, 953), 12);
});

test('물가에서 먼 강은 성기게 나누고 틈 없이 같은 모양을 지킨다', () => {
  const water = square(400, [island]), bounds = [-500, -500, 900, 900], level = (x, z) => 5 + x * .01 + z * .002;
  const fine = waterGeometry([water], 8, bounds, level, false), coarse = waterGeometry([water], 8, bounds, level, true);
  const { area, open } = shape(coarse);
  assert.ok(Math.abs(area - 2 * (400 * 400 - 20 * 20)) < 1);
  // 한 삼각형만 쓰는 변은 모두 물가 위에 있다. 안쪽에 남으면 메시가 벌어진 자리다. 평면 좌표는 (x, -z)다.
  const lines = [[0, 0], [0, 400], [1, 0], [1, -400], [0, 180], [0, 200], [1, -190], [1, -210]];
  const onShore = (a, b) => lines.some(([axis, value]) => Math.abs(a[axis] - value) < .001 && Math.abs(b[axis] - value) < .001);
  assert.deepEqual(open.filter(([a, b]) => !onShore(a, b)), []);
  assert.ok(coarse.getAttribute('position').count < fine.getAttribute('position').count * .5);
  const p = coarse.getAttribute('position').array, bank = coarse.getAttribute('bankDistance').array;
  for (let i = 0; i < bank.length; i += 3) {
    const sides = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(p[(i + a) * 3] - p[(i + b) * 3], p[(i + a) * 3 + 1] - p[(i + b) * 3 + 1]));
    assert.ok(Math.max(...sides) <= 32.001);
    if ([0, 1, 2].some(o => bank[i + o] < 32)) assert.ok(Math.min(...sides) <= 8.001);
  }
  for (let i = 0; i < p.length; i += 3) assert.ok(Math.abs(p[i + 2] - level(p[i], -p[i + 1])) < .0001);
  fine.dispose(); coarse.dispose();
});

test('가까운 흐름선이 없는 한강은 서쪽으로 흐른다', () => {
  assert.deepEqual(currentAt([], [-1, 0])(0, 0), [-1, 0]);
  const near = currentAt([[[0, 0], [0, 100]]], [-1, 0]);
  assert.deepEqual(near(5, 50), [0, 1]);
  assert.deepEqual(near(5000, 50), [-1, 0]);
  assert.deepEqual(currentAt([])(0, 0), [0, 0]);
});

test('물길 선에서 멀어지면 한강의 흐름은 서쪽으로 서서히 돌아간다', () => {
  const at = currentAt([[[0, -2000], [0, 2000]]], [-1, 0]);
  let last = at(1, 0);
  for (let x = 2; x <= 300; x++) {
    const next = at(x, 0);
    assert.ok(last[0] * next[0] + last[1] * next[1] > Math.cos(5 * Math.PI / 180), `${x}m`);
    last = next;
  }
  assert.deepEqual(last, [-1, 0]);
});

test('맞닿은 조각의 한강은 경계에서 같은 물가 거리와 흐름을 낸다', () => {
  const root = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root))), half = index.grid.size / 2;
  const read = (id, layer) => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file)).data;
  };
  // 조각이 지도에서 짓는 그대로 만든다. 평면 좌표는 (x, -z)다.
  const along = (id, axis, edge) => {
    const water = read(id, 'surface').water.filter(item => item.sourceId === hanRiver), geo = waterGeometry(water, 8, [-half, -half, half, half], () => 0, true, [-1, 0], 8, [], read(id, 'edge').river);
    const p = geo.getAttribute('position').array, bank = geo.getAttribute('bankDistance').array, current = geo.getAttribute('current').array, found = new Map();
    for (let i = 0; i < bank.length; i++) if (Math.abs(p[i * 3 + axis] - edge) < .001 && Math.abs(p[i * 3 + 1 - axis]) < half && p[i * 3 + 2] === 0) found.set(p[i * 3 + 1 - axis].toFixed(1), [bank[i], current[i * 2], current[i * 2 + 1]]);
    geo.dispose();
    return found;
  };
  // 성수대교 남단(-8_2, -8_3)에서는 강둑이 두 조각의 경계를 비스듬히 넘는다. 나머지 두 곳은 고치기 전 흐름이 69도와 34도 달랐다.
  for (const [one, other, axis] of [['-8_2', '-8_3', 1], ['-1_1', '0_1', 0], ['-6_3', '-5_3', 0]]) {
    const near = along(one, axis, axis ? -half : half), far = along(other, axis, axis ? half : -half);
    let compared = 0;
    for (const [at, [bank, east, down]] of near) {
      const across = far.get(at);
      if (!across) continue;
      compared++;
      assert.ok(Math.abs(bank - across[0]) < .2, `${one} ${at} ${bank} ${across[0]}`);
      assert.ok(east * across[1] + down * across[2] > .99, `${one} ${at}`);
    }
    assert.ok(compared > 10, `${one} ${compared}`);
  }
});

test('한강 물가 반짝임은 수면과 같은 높이에 선다', () => {
  const data = { manifest: { originWgs84: [127, 37.5], bounds: [-500, -500, 500, 500] }, elevation: { waterY: 2 }, mobility: { bridges: [] }, street: { fences: [] },
    surface: { water: [{ ...square(100), id: hanRiver, sourceId: hanRiver, role: 'stream' }] } };
  const { mesh } = makeShoreHighlights(data, x => 7 + x * .001);
  const p = mesh.geometry.getAttribute('position').array;
  assert.ok(p.length > 0);
  for (let i = 0; i < p.length; i += 3) assert.ok(Math.abs(p[i + 1] - (7.12 + p[i] * .001)) < .2);
});

// 중랑천 조각은 물가의 줄이 천이백 개라 한 걸음에 지으면 화면이 42ms 멈췄다.
test('물가의 빛과 물건은 줄이 많으면 여러 걸음에 나눠 짓고 한 번에 지은 것과 같다', () => {
  const ring = Array.from({ length: 401 }, (_, i) => { const turn = i % 400 / 400 * Math.PI * 2; return [Math.cos(turn) * 400, Math.sin(turn) * 400]; });
  const data = { manifest: { originWgs84: [127, 37.5], bounds: [-500, -500, 500, 500] }, elevation: { waterY: 2 }, mobility: { bridges: [], roads: [], bikePaths: [] }, street: { fences: [] }, structures: { buildings: [] },
    surface: { water: [{ id: hanRiver, sourceId: hanRiver, role: 'stream', ring, holes: [] }] } };
  const level = x => 7 + x * .001;
  const walk = steps => { for (let count = 0; ; count++) { const { value, done } = steps.next(); if (done) return [value, count]; } };
  const [light, rests] = walk(shoreHighlightSteps(data, level)), [things, stops] = walk(shoreDetailSteps(data));
  assert.ok(rests >= 10, String(rests));
  assert.ok(stops >= 4, String(stops));
  assert.deepEqual(light.mesh.geometry.attributes.position.array, makeShoreHighlights(data, level).mesh.geometry.attributes.position.array);
  assert.ok(things.length > 50);
  assert.deepEqual(things, shoreDetails(data));
});

// 삼성동 개천은 조각의 두 모서리가 언덕이라, 가장자리에 닿은 물이 그 높이를 따라 하늘로 끌려 올라가 구멍으로 보였다.
test('조각 가장자리에 닿은 개울과 넓은 물은 모서리의 언덕을 따라 솟지 않고 이웃과의 틈을 가린다', () => {
  const { document } = globalThis;
  const context = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  try {
    const hill = z => 5 + Math.max(0, Math.abs(z) - 30), cols = 17, ring = [[-50, -20], [-40, -20], [-40, 20], [-50, 20], [-50, -20]];
    const elevation = { origin: [-80, -80], pitch: 10, cols, rows: cols, waterY: 3, heights: Array.from({ length: cols * cols }, (_, i) => hill(Math.floor(i / cols) * 10 - 80)) };
    const open = item => makeMappedWater({ manifest: { originWgs84: [127, 37.5], bounds: [-50, -50, 50, 50] }, elevation, mobility: { bridges: [] }, street: { fences: [] }, surface: { riverZone: [], water: [{ holes: [], ring, ...item }] } },
      { reflection: false, bedColor: null, materialLayers: null, tiled: true, riverLevel: (x, z) => 4 + z * .01 });
    for (const wide of [false, true]) {
      const { meshes: [mesh] } = open({ role: 'stream', sourceId: 'streams/water/1', wide }), p = mesh.geometry.getAttribute('position');
      let lowest = Infinity, edge = 0;
      for (let i = 0; i < p.count; i++) {
        assert.ok(p.getZ(i) + mesh.position.y <= hill(p.getY(i)) + .1, `${wide} ${p.getY(i)} ${p.getZ(i)}`);
        if (p.getX(i) === -50) { edge++; lowest = Math.min(lowest, p.getZ(i) + mesh.position.y); }
      }
      assert.ok(edge > 3 && lowest < hill(0) - 8, String(lowest));
    }
    // 도시 전체에서 이어지는 강은 두 모서리를 이은 선에 놓인다. 선 밖의 꼭짓점은 조각 변의 커튼뿐이고 모두 선 밑이다.
    const { meshes: [river] } = open({ sourceId: 'osm/way/1' }), p = river.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const off = p.getZ(i) + river.position.y - .07 - (4 - p.getY(i) * .01);
      assert.ok(Math.abs(off) < .001 || p.getX(i) === -50 && off < -7, `${p.getX(i)} ${off}`);
    }
  } finally { globalThis.document = document; }
});

test('수면 셰이더의 smoothstep 은 작은 경계를 앞에 둔다', () => {
  for (const source of [waterFragment(true), waterFragment(false)])
    for (const [, from, to] of source.matchAll(/smoothstep\((-?[\d.]+),\s*(-?[\d.]+),/g)) assert.ok(Number(from) < Number(to), `${from}, ${to}`);
});

test('물 조각 하나가 떠나도 함께 쓰는 물결 그림은 남는다', async () => {
  const { document } = globalThis;
  const context = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  try {
    const data = await loadMappedScene(new URL('../public/data/gyeongan/', import.meta.url).href, { fetcher: fileFetch });
    const open = () => makeMappedWater(data, { reflection: false, bedColor: null, materialLayers: null });
    const near = open(), far = open(), picture = far.meshes[0].material.uniforms.detailNormals.value;
    assert.equal(near.meshes[0].material.uniforms.detailNormals.value, picture);
    let dropped = 0;
    picture.addEventListener('dispose', () => dropped++);
    keepOnGpuOnly(new Group().add(...far.meshes));
    picture.onUpdate(picture);
    near.dispose();
    assert.equal(dropped, 0);
    assert.equal(picture.image.width, 128);
  } finally { globalThis.document = document; }
});

test('서울의 한강 밖 하천은 한강 한가운데의 물색 쪽으로 당기되 깊이 차이를 남기고, 한강과 광주시 강은 그대로다', async () => {
  const { document } = globalThis;
  const context = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  try {
    const data = await loadMappedScene(new URL('../public/data/gyeongan/', import.meta.url).href, { fetcher: fileFetch });
    const channels = (scene, more) => { const water = makeMappedWater(scene, { reflection: false, bedColor: null, materialLayers: null, ...more }); const found = water.meshes.map(mesh => [mesh.material.uniforms.deepRiver.value, mesh.material.uniforms.channel.value]); water.dispose(); return found; };
    assert.ok(channels(data).every(([, channel]) => channel === 0));
    const han = { ...data, surface: { ...data.surface, water: data.surface.water.map((item, index) => index ? item : { ...item, sourceId: hanRiver }) } };
    const seoul = channels(han, { seoul: true, hanLevel: () => data.elevation.waterY });
    assert.ok(seoul.some(([deep]) => deep === 1) && seoul.some(([deep]) => deep === 0));
    for (const [deep, channel] of seoul) assert.ok(deep ? channel === 0 : channel > .5 && channel < 1, String(channel));
    // 높이 물러난 자유모드에서만 물이 높이를 받는다. 전투와 가까운 눈은 0 이라 그대로다.
    const water = makeMappedWater(han, { reflection: false, bedColor: null, materialLayers: null, seoul: true, hanLevel: () => data.elevation.waterY });
    const distant = (...height) => { water.tick(1, 1, false, ...height); return water.meshes.map(({ material: { uniforms } }) => uniforms.high.value); };
    for (const [height, share] of [[undefined, 0], [0, 0], [300, 0], [700, 1], [1100, 1]])
      for (const high of distant(height)) assert.equal(high, share, `${height}`);
    water.dispose();
  } finally { globalThis.document = document; }
  for (const source of [waterFragment(true), waterFragment(false)]) {
    assert.match(source, /aerialSurface\(position,[^;]*fogColor,[^;]*relief, high\)/, '모래톱과 물에 비친 하늘은 자유모드의 눈 높이만큼만 가까운 물의 셈으로 옮겨 간다');
    const [, distant] = source.match(/vec3 aerialSurface\([\s\S]*?\{([\s\S]*?)\n  \}/), [, main] = source.match(/void main\(\)([\s\S]*)/);
    assert.equal(distant.match(/waveletFlash\(/g).length, 1);
    assert.match(distant, /if \(high > 0\.\) water \+= sunColor \* high \* waveletFlash\(at, pixel, seconds\)/, '전투와 땅에서는 먼 물의 반짝임을 셈하지 않는다');
    assert.equal(main.match(/waveletFlash\(position, perPixel, timeAt\)/g).length, 1, '가까운 물과 먼 물은 같은 자리의 같은 반짝임을 나눠 섞는다');
    assert.match(main, /aloft = aerial \? 1\. : deepRiver \* high \* smoothstep/, '먼 강물로 이어지는 물은 한강뿐이다');
    assert.match(main, /mix\(water, distant, aloft\)/);
    // 비행 때의 먼 물색은 유지한다. 가까운 물에서는 색만 푸르게 하고 수심은 강과 같은 식을 거친다.
    assert.match(source, /mix\(smoothstep\(1\., 13\., shore\), 1\., channel\)/);
    assert.doesNotMatch(source, /mix\(bankward, 1\., channel\)/);
    assert.match(source, /exp\(-column \* 3\.6\)/);
    assert.match(source, /float lap = shore -/);
    assert.match(source, /wavelets\(position - run \* timeAt \* \.055, timeAt\)/);
  }
});

test('서울의 하천은 제 높이에 놓인 거울을 읽고, 광주시의 개울은 하늘만 비춘다', () => {
  const { document } = globalThis;
  const context = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  try {
    // 땅이 동쪽으로 100m에 1m씩 높아지는 골짜기.
    const cols = 21, elevation = { origin: [-500, -500], pitch: 50, cols, rows: cols, waterY: 3, heights: Array.from({ length: cols * cols }, (_, i) => 20 + (i % cols) * .5) };
    const brook = { id: 'b', role: 'stream', sourceId: 'streams/water/1', holes: [], ring: [[-300, 0], [300, 0], [300, 12], [-300, 12], [-300, 0]] };
    const river = { id: 'r', role: 'river', sourceId: 'osm/way/1', holes: [], ring: [[-300, 100], [300, 100], [300, 300], [-300, 300], [-300, 100]] };
    const data = { manifest: { originWgs84: [127, 37.5], bounds: [-480, -480, 480, 480] }, elevation, mobility: { bridges: [] }, street: { fences: [] }, surface: { riverZone: [], water: [brook, river] } };
    const mirror = { texture: {}, matrixFor() {}, fit: (stream, target) => target.set(stream ? 7 : 9, 1, 0) };
    const open = seoul => makeMappedWater(data, { reflection: false, mirror, bedColor: null, materialLayers: null, tiled: true, seoul, riverLevel: () => 4 });
    const reading = water => water.meshes.filter(mesh => mesh.userData.readsMirror).map(mesh => mesh.userData.stream);
    assert.deepEqual(reading(open(false)), [false]);
    const seoul = open(true);
    assert.deepEqual(reading(seoul), [false, true]);
    // 하천도 강과 같은 셰이더 원문을 쓴다. 다르면 로딩 뒤에 새로 엮인다.
    assert.equal(seoul.meshes[0].material.fragmentShader, seoul.meshes[1].material.fragmentShader);
    seoul.meshes[1].onBeforeRender();
    assert.deepEqual(seoul.meshes[1].material.uniforms.mirrorFit.value.toArray(), [7, 1, 0]);
    const cells = streamCells(seoul.meshes[1], [1000, 2000]);
    assert.ok(Math.abs(cells.reduce((sum, { area }) => sum + area, 0) - 600 * 12) < 5);
    for (const { corners: [[x0, low, z0], [x1, high]], level } of cells) {
      assert.ok(level > low && level < high && high - low < 4.5, `${low} ${level} ${high}`);
      // 물은 그 자리 땅에서 벽 높이만큼 아래다.
      const ground = 25 + ((x0 + x1) / 2 - 1000) * .01;
      assert.ok(Math.abs(level - (ground - 2.1)) < .9, `${level} ${ground}`);
      assert.equal(z0, 2000);
    }
  } finally { globalThis.document = document; }
});

// 수면을 옮기거나 물가를 좁히지 않고 얕은 곳과 깊은 곳을 한강의 거리로 환산한다.
function channelTile(width, { seoul = true, role = 'stream', sourceId = 'streams/water/1', flow = true, first, outline, reflect = true, at = [0, 0], mats = {}, level = () => 20, lakeY } = {}) {
  const context = { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  const { document } = globalThis;
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const ring = outline ?? [[-480, 0], [480, 0], [480, width], [-480, width], [-480, 0]];
    const flows = Array.isArray(flow) ? flow : flow ? [[[-480, width / 2], [480, width / 2]]] : [];
    const water = [{ id: 'a', sourceId, role, holes: [], wide: width >= 18, ring, flows: first ? [] : flows, ...lakeY !== undefined && { level: lakeY } }];
    if (first) water.unshift({ id: 'b', sourceId: first, role: 'stream', holes: [], flows,
      ring: [[-50, -70], [50, -70], [50, -61], [-50, -61], [-50, -70]] });
    const elevation = { origin: [-500, -500], pitch: 50, cols: 21, rows: 21, waterY: 20, heights: Array(441).fill(22) };
    const data = { manifest: { originWgs84: [127, 37.5], bounds: [-480, -480, 480, 480], tile: at }, elevation, mobility: { bridges: [] }, street: { fences: [] }, surface: { riverZone: [], water } };
    const mirror = { texture: {}, matrixFor() {}, fit: (stream, target) => target.set(4, 1, stream ? 1 : 0) };
    const group = new Group(), tile = { offset: at.map(n => n * 960), water: () => 4, data, light: [], tick: [], lifetime: [] }, watched = [];
    const steps = tileWaterSteps(group, tile, {
      seoul, mirror: reflect ? mirror : undefined, level, profile: () => sunLight({ day: 361, minute: 840 }), mats,
      keepRipples() {}, watch(mesh) { watched.push(mesh); },
    });
    let turns = 0;
    while (!group.children.length) {
      assert.equal(steps.next().done, false);
      turns++;
      if (!group.children.length) {
        assert.equal(watched.length, 0);
        assert.equal(tile.streams, undefined);
      }
    }
    steps.return();
    const mesh = group.children[0];
    mesh.onBeforeRender();
    return { mesh, u: mesh.material.uniforms, tile, watched, turns };
  } finally { globalThis.document = document; }
}

// 석촌호수는 서쪽 조각에 하천(`stream`), 동쪽 조각에 강(`surface`)으로 적혀 물결이 조각 변에서 곧은 선으로 갈라졌다.
test('한 호수는 조각 자료의 종류와 관계없이 같은 높이의 같은 잔잔한 물이다', () => {
  const lake = more => { const { mesh, u, tile } = channelTile(30, { lakeY: 20.5, sourceId: 'osm/way/lake', ...more }); return { flowing: u.flowing.value, fit: u.mirrorFit.value.z, top: mesh.position.y + mesh.geometry.attributes.position.array[2], levels: tile.streams.map(({ level }) => +level.toFixed(3)) }; };
  const surface = lake({ role: 'surface' }), stream = lake({ role: 'stream' });
  assert.deepEqual(stream, surface);
  assert.equal(surface.flowing, .18);
  assert.ok(surface.levels.length && surface.levels.every(level => Math.abs(level - 20.57) < .001), String(surface.levels));
  // 하구처럼 기울어 내려가는 물과 흐르는 강은 호수로 세지 않는다.
  assert.equal(channelTile(30, { role: 'surface', sourceId: 'osm/way/880952762' }).u.flowing.value, 1);
});

test('일반 강으로 기록된 서울 하천도 제 높이에서 반사하고 한강·광주시 강의 거울은 지킨다', () => {
  const local = channelTile(30, { role: 'surface', sourceId: 'osm/way/880952762' });
  assert.deepEqual(local.watched, [local.mesh]);
  assert.equal(local.mesh.userData.stream, true);
  assert.equal(local.u.mirrorFit.value.z, 1);
  assert.ok(!local.tile.river && local.tile.streams.every(({ level }) => Math.abs(level - 20.07) < .001));
  for (const test of [{ sourceId: hanRiver }, { role: 'surface', seoul: false }]) {
    const { tile, mesh, u } = channelTile(90, test);
    assert.equal(tile.river, true);
    assert.ok(tile.waterBoxes.length > 0 && !tile.streams);
    assert.equal(mesh.userData.stream, false);
    assert.equal(u.channel.value, 0);
    assert.equal(u.mirrorFit.value.z, 0);
  }
});

test('물 폭이 좁으면 물가부터 가운데까지 한강의 깊이와 잔물결을 보이고 포말은 제자리에 둔다', () => {
  for (const width of [5, 12, 20, 46, 90]) {
    const { mesh, u, tile } = channelTile(width);
    tile.tick[0](5, { zoom: 3, userData: {} });
    const spans = u.bankWidths?.value;
    assert.ok(spans && spans.length === 64);
    const scale = 34 / Math.max(...spans);
    assert.ok(Math.abs(scale - Math.max(1, 68 / width)) < .001, width + 'm ' + scale);
    assert.equal(mesh.geometry.attributes.current.getX(0), 1);
    assert.equal(u.flowing.value, width >= 18 ? .18 : 1);
    assert.equal(u.timeAt.value, 5);
    assert.equal(u.detailScale.value, 3);
    const { position, bankDistance } = mesh.geometry.attributes;
    let deepest = 0;
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) >= 470) continue;
      const z = -position.getY(i);
      assert.ok(Math.abs(bankDistance.getX(i) - Math.min(40, z, width - z)) < .001);
      deepest = Math.max(deepest, bankDistance.getX(i) * scale);
    }
    assert.ok(deepest >= 34 - .001);
    assert.ok(tile.streams.every(({ area }) => area > 0));
  }
  assert.equal(channelTile(90, { flow: false }).u.flowing.value, .18);
});

test('너른 하천의 폭과 거울 높이는 여러 걸음에 나누어 계산하고 다 만든 뒤에만 그린다', () => {
  const { turns, mesh, watched } = channelTile(90);
  // 수위 한 번, 사각형의 두 면 한 번씩과 마지막 표시 외에 폭을 읽는 걸음이 더 있어야 한다.
  assert.ok(turns > 4, String(turns));
  assert.deepEqual(watched, [mesh]);
});

test('같은 조각에서 좁아지는 하천은 구간별로 폭을 재고 장막을 물 한가운데로 세지 않는다', () => {
  const outline = [[-480, 0], [480, 0], [480, 12], [60, 12], [-60, 48], [-480, 48], [-480, 0]];
  for (const reflect of [false, true]) {
    const { u } = channelTile(48, { outline, reflect });
    assert.ok(u.bankWidths);
    const widths = u.bankWidths.value;
    // 120m 칸의 서쪽 끝과 동쪽 끝. 좁은 하천의 양 끝에 조각 장막이 달린다.
    assert.equal(widths[4 * 8], 24);
    assert.equal(widths[4 * 8 + 7], 6);
    assert.deepEqual(u.bankGrid.value.toArray(), [0, 0, 1 / 120]);
  }
});

test('한 메시에 흐름선이 닿는 물과 고인 물이 함께 있어도 흐름선이 있는 곳에만 강의 물살을 그린다', () => {
  const { mesh, u } = channelTile(60, { flow: [[[-480, 30], [-320, 30]]] });
  const { position, current } = mesh.geometry.attributes;
  const west = position.array.findIndex((x, i) => i % 3 === 0 && x < -300) / 3;
  const east = position.array.findIndex((x, i) => i % 3 === 0 && x > 300) / 3;
  assert.equal(current.getX(west), 1);
  assert.equal(current.getX(east), 0);
  assert.equal(u.flowing.value, .18);
  for (const reflection of [true, false]) {
    assert.match(waterFragment(reflection), /channel > 0\. && dot\(stream, stream\) > 0\. \? 1\. : flowing/);
  }
});

test('청계천처럼 첫 개울에 조각의 흐름선이 다 들어 있으면 따로 그리는 넓은 수면도 그 선을 읽는다', () => {
  const first = 'osm/relation/5688759', sourceId = 'streams/water/442';
  for (const reflect of [true, false]) {
    const { tile, mesh } = channelTile(24, { first, sourceId, reflect });
    assert.equal(tile.data.surface.water[1].flows.length, 0);
    assert.equal(mesh.material.uniforms.flowing.value, .18);
    const { current } = mesh.geometry.attributes;
    for (let i = 0; i < current.count; i++) {
      assert.equal(current.getX(i), 1);
      assert.equal(current.getY(i), 0);
    }
  }
  const region = channelTile(24, { first, sourceId, seoul: false });
  assert.equal(region.mesh.geometry.attributes.current.getX(0), 0);
});

test('이웃 조각이 서로 다르게 자른 물은 겹치는 구간의 양 끝과 흐름을 양쪽이 함께 쓴다', () => {
  const outline = [[-480, 10], [480, 10], [480, 70], [-480, 70], [-480, 10]];
  for (const vertical of [false, true]) for (const reverse of [false, true]) {
    const mats = {}, turn = points => vertical ? points.map(([x, z]) => [z, x]) : points;
    const along = [[-480, 0], [480, 0], [480, 50], [-480, 50], [-480, 0]];
    const direction = vertical ? [0, 1] : [1, 0];
    const first = () => channelTile(50, { mats, outline: turn(along), flow: [turn([[-480, 25], [480, 25]])] });
    const next = () => channelTile(60, { mats, at: direction, outline: turn(outline), flow: false });
    const a = reverse ? next() : first();
    assert.ok(a.u.cutEnds);
    assert.equal(a.u.cutEnds.value[3], 0);
    const foreign = channelTile(50, { at: reverse ? [0, 0] : direction });
    assert.equal(foreign.u.cutEnds.value[3], 0);
    const b = reverse ? first() : next();
    for (const { u } of [a, b]) {
      assert.equal(u.cutEnds.value[3], 1);
      assert.deepEqual(Array.from(u.bankCuts.value.slice(0, 4)), [10, 50, ...direction]);
    }
    const ends = reverse ? [b.u, a.u] : [a.u, b.u];
    assert.deepEqual(Array.from(ends[0].cutEnds.value), vertical ? [0, 0, 0, 1] : [0, 0, 1, 1]);
    assert.deepEqual(Array.from(ends[1].cutEnds.value), vertical ? [0, 1, 1, 1] : [1, 1, 1, 1]);
    for (const dispose of b.tile.lifetime) dispose();
    assert.equal(a.u.cutEnds.value[3], 0);
    if (reverse) first(); else next();
    assert.equal(a.u.cutEnds.value[3], 1);
  }
});

test('거울에 쓸 수면 높이는 메시에서 한 번 읽는다. 물 장막과 마른 곳, 다른 조각은 빼고 7cm를 한 번 센다', () => {
  const { tile } = channelTile(30, { role: 'surface', at: [2, -3] });
  const [x, z] = tile.offset;
  assert.equal(typeof tile.streamHeight, 'function');
  for (const delta of [-479, -121, 1, 118, 479]) assert.ok(Math.abs(tile.streamHeight(x + delta, z + 15) - 20.07) < .00001);
  for (const [dx, dz] of [[0, -40], [0, 50], [490, 15], [-490, 15]]) assert.ok(!Number.isFinite(tile.streamHeight(x + dx, z + dz)));
  assert.equal(channelTile(30, { reflect: false }).tile.streamHeight, undefined);
  assert.equal(channelTile(90, { sourceId: hanRiver }).tile.streamHeight, undefined);
});

test('한 칸 안에 80cm 넘는 경사가 있을 때 높은 끝의 반사를 낮은 물에 쓰지 않는다', () => {
  const { tile, mesh } = channelTile(30, { role: 'surface', level: x => 20 + x / 2 });
  const { position: p } = mesh.geometry.attributes;
  let checked = 0;
  for (let i = 0; i < p.count; i += 3) {
    const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const z = -(p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    if (Math.abs(x) >= 20) continue;
    const level = mesh.position.y + (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    assert.ok(Math.abs(tile.streamHeight(x, z) - level) <= .8, x + ' / ' + z);
    checked++;
  }
  assert.ok(checked > 10);
});
