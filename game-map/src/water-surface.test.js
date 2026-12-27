// 정본: [광원과 효과](../../design/LIGHTING-EFFECTS-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { currentAt, waterGeometry } from './world-real/water-mesh.js';
import { waterFragment } from './world-real/water-shader.js';
import { shoreDetailSteps, shoreDetails } from './mapped/shore-details.js';
import { makeShoreHighlights, shoreHighlightSteps } from './world-real/shore.js';
import { hanRiver } from './mapped/water-level.js';
import { makeMappedWater } from './world-real/water.js';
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
    // 높이 물러난 자유모드에서는 한강만 먼 강물로 이어진다. 전투와 가까운 눈은 높이를 0 으로 받아 그대로다.
    const water = makeMappedWater(han, { reflection: false, bedColor: null, materialLayers: null, seoul: true, hanLevel: () => data.elevation.waterY });
    const distant = (...height) => { water.tick(1, 1, false, ...height); return water.meshes.map(({ material: { uniforms } }) => [uniforms.deepRiver.value, uniforms.farWater.value]); };
    for (const [height, share] of [[undefined, 0], [0, 0], [300, 0], [700, 1], [1100, 1]])
      for (const [deep, far] of distant(height)) assert.equal(far, deep ? share : 0, `${height}`);
    water.dispose();
  } finally { globalThis.document = document; }
  for (const source of [waterFragment(true), waterFragment(false)]) {
    assert.equal(source.match(/, 1\., channel\)/g).length, 2);
    assert.match(source, /aerialSurface\(position,[^;]*relief, farWater\)/, '모래톱은 자유모드의 눈 높이만큼만 가까운 물의 셈으로 옮겨 간다');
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
