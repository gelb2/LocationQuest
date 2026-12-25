// 정본: [광원과 효과](../../design/LIGHTING-EFFECTS-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileFetch } from './file-fetch.js';
import { currentAt, waterGeometry } from './world-real/water-mesh.js';
import { waterFragment } from './world-real/water-shader.js';
import { makeShoreHighlights } from './world-real/shore.js';
import { hanRiver } from './mapped/water-level.js';
import { riverLevel } from './world-real/mirror-choice.js';
import { makeMappedWater, sharedMirror } from './world-real/water.js';
import { loadMappedScene } from './mapped/load-scene.js';
import { keepOnGpuOnly } from './webgl-resources.js';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';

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

/** 물결 그림을 그릴 캔버스를 흉내 낸 동안 `use`를 돌린다. */
async function withCanvas(use) {
  const { document } = globalThis;
  const context = { createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }), putImageData() {}, fillRect() {}, drawImage() {} };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
  try { return await use(); } finally { globalThis.document = document; }
}
/** 넓이 100m 물 여러 개를 가진 조각. 땅은 평평하다. */
const tileWith = water => ({ manifest: { originWgs84: [127, 37.5], bounds: [-500, -500, 500, 500] }, elevation: { waterY: 2, cols: 2, rows: 2, pitch: 1000, origin: [-500, -500], heights: [5, 5, 5, 5] },
  mobility: { bridges: [], roads: [] }, street: { fences: [] }, surface: { water: water.map((item, i) => ({ ...square(100), point: [50, 50], id: 'w' + i, sourceId: 'w' + i, holes: [], ...item })) } });

test('수면 높이가 정해진 호수는 조각 자료의 종류와 관계없이 같은 물로 그린다', () => withCanvas(() => {
  const mirror = { texture: null, matrixFor() {}, fit() {} };
  const drawn = item => makeMappedWater(tileWith([item]), { mirror, bedColor: null, materialLayers: null, riverLevel: () => 9, tiled: true }).meshes
    .map(mesh => ({ mirrors: !!mesh.userData.readsMirror, flowing: mesh.material.uniforms.flowing.value, y: mesh.position.y + mesh.geometry.getAttribute('position').array[2] }));
  const [surface] = drawn({ role: 'surface', level: 4 }), [stream] = drawn({ role: 'stream', wide: true, level: 4 });
  assert.deepEqual(stream, surface);
  assert.deepEqual([stream.mirrors, stream.flowing], [true, .18]);
  assert.ok(Math.abs(stream.y - 4.07) < 1e-6, String(stream.y));
  assert.deepEqual(drawn({ role: 'stream', wide: true }).map(mesh => mesh.mirrors), [false]);
  assert.deepEqual(drawn({ role: 'surface' }).map(mesh => [mesh.mirrors, mesh.flowing]), [[true, 1]]);
}));

test('거울과 높이가 맞지 않는 물은 반사를 읽지 않고, 강은 강의 거울을 그대로 읽는다', () => {
  assert.match(waterFragment(true), /seen = vec4\([\s\S]{0,260}mirrorFit\.z \* step\(mirrorFit\.x, point\.y\) \* step\(point\.y, mirrorFit\.y\)\);/);
  const mirror = sharedMirror(8), fit = new Vector3(), camera = new PerspectiveCamera(), shows = (lake, y) => { mirror.fit(lake, fit); return y >= fit.x && y <= fit.y ? fit.z : 0; };
  const renderer = { getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {}, xr: {}, shadowMap: {}, state: { buffers: { depth: { setMask() {} } }, viewport() {} } };
  camera.position.set(0, 60, 0); camera.lookAt(10, 0, 0); camera.updateMatrixWorld();
  assert.deepEqual([shows(false, 4), shows(true, 15.71)], [1, 0]);
  mirror.draw(renderer, new Scene(), camera, 0, 15.71, 0, 15.64);
  assert.deepEqual([shows(false, 4), shows(true, 15.71), shows(true, 12.69)], [0, 1, 0]);
  mirror.strength = .5;
  mirror.draw(renderer, new Scene(), camera, 0, 4.07, 0, riverLevel);
  assert.deepEqual([shows(false, 4.07), shows(false, 9.07), shows(true, 4.07)], [.5, .5, 0]);
  mirror.dispose();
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
