// 정본: [광원과 효과](../../design/LIGHTING-EFFECTS-CANON.md)
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { fileFetch } from './file-fetch.js';
import { currentAt, waterGeometry } from './world-real/water-mesh.js';
import { waterFragment } from './world-real/water-shader.js';
import { makeShoreHighlights } from './world-real/shore.js';
import { hanRiver } from './mapped/water-level.js';
import { makeMappedWater } from './world-real/water.js';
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
  const along = (id, edge) => {
    const water = read(id, 'surface').water.filter(item => item.sourceId === hanRiver), geo = waterGeometry(water, 8, [-half, -half, half, half], () => 0, true, [-1, 0], read(id, 'edge').river);
    const p = geo.getAttribute('position').array, bank = geo.getAttribute('bankDistance').array, current = geo.getAttribute('current').array, found = [];
    for (let i = 0; i < bank.length; i++) if (Math.abs(p[i * 3 + 1] - edge) < .001) found.push([p[i * 3], bank[i], current[i * 2], current[i * 2 + 1]]);
    geo.dispose();
    return found.sort((a, b) => a[0] - b[0]);
  };
  // 평면 좌표는 (x, -z)다. 성수대교 남단에서는 강둑이 두 조각의 경계를 비스듬히 넘는다.
  const north = along('-8_2', -half), south = along('-8_3', half);
  assert.ok(north.length > 20 && south.length > 20);
  let compared = 0;
  for (const [x, bank, east, down] of north) {
    const other = south.find(point => Math.abs(point[0] - x) < .01);
    if (!other) continue;
    compared++;
    assert.ok(Math.abs(bank - other[1]) < .2, `${x} ${bank} ${other[1]}`);
    assert.ok(east * other[2] + down * other[3] > .99, `${x}`);
  }
  assert.ok(compared > 10, String(compared));
});

test('한강 물가 반짝임은 수면과 같은 높이에 선다', () => {
  const data = { manifest: { originWgs84: [127, 37.5], bounds: [-500, -500, 500, 500] }, elevation: { waterY: 2 }, mobility: { bridges: [] }, street: { fences: [] },
    surface: { water: [{ ...square(100), id: hanRiver, sourceId: hanRiver, role: 'stream' }] } };
  const { mesh } = makeShoreHighlights(data, x => 7 + x * .001);
  const p = mesh.geometry.getAttribute('position').array;
  assert.ok(p.length > 0);
  for (let i = 0; i < p.length; i += 3) assert.ok(Math.abs(p[i + 1] - (7.12 + p[i] * .001)) < .2);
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
