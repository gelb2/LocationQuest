// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Color, PerspectiveCamera } from 'three';
import { buildingsOf, buildSeoulBoxes } from '../tools/build-seoul-boxes.mjs';
import { boxOf, packBoxes, palette, unpackBoxes } from './world-real/far-box-file.js';
import { makeFarGround, readBoxes } from './world-real/far-ground.js';
import { farTones } from './world-real/far-tones.js';

const root = new URL('../public/cities/seoul/', import.meta.url).pathname, json = name => JSON.parse(readFileSync(root + name));
const index = json('tiles/index.json'), current = json('buildings/current.json'), { boxes: meta } = json('far/ground.json');
const boxes = unpackBoxes(new Uint8Array(readFileSync(root + 'far/' + meta.file)), meta), step = meta.span / 65535;
const heightAt = i => boxes.tall.get(i) ?? boxes.height[i] / 2;
const near = new Map();
for (let i = 0; i < boxes.count; i++) {
  const key = Math.floor((meta.west + boxes.x[i] * step) / 20) + '_' + Math.floor((meta.north - boxes.z[i] * step) / 20);
  (near.get(key) ?? near.set(key, []).get(key)).push(i);
}
function boxFor({ east, north, height }) {
  let best, least = 2;
  for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) for (const i of near.get(Math.floor(east / 20) + dx + '_' + (Math.floor(north / 20) + dz)) ?? []) {
    const away = Math.hypot(meta.west + boxes.x[i] * step - east, meta.north - boxes.z[i] * step - north) + Math.abs(heightAt(i) - height) / 100;
    if (away < least) { least = away; best = i; }
  }
  return best;
}
const apart = (a, b) => Math.hypot(...a.map((value, i) => Math.cbrt(value) - Math.cbrt(b[i])));

test('조각이나 건물 설정을 다시 구우면 상자도 같은 명령으로 다시 만들어야 한다', () => {
  const { same, count } = buildSeoulBoxes(root, { check: true });
  assert.ok(same, 'node game-map/tools/build-seoul-boxes.mjs 로 먼 건물 상자를 다시 만든다');
  assert.equal(count, boxes.count);
});

test('상자는 조각이 그리는 건물마다 하나이고, 높이와 색이 그 건물의 것이다', () => {
  // 강남, 홍대, 노원, 롯데월드타워와 63빌딩 둘레.
  const ids = ['-9_5', '-18_-1', '-3_-9', '-2_4', '-14_2'].filter(id => index.tiles[id]);
  assert.ok(ids.length >= 4);
  let seen = 0, off = 0;
  for (const id of ids) for (const item of buildingsOf(root, index, current, id)) {
    const i = boxFor(item);
    assert.notEqual(i, undefined, `${id} ${item.id} 의 상자가 없다`);
    assert.ok(Math.abs(heightAt(i) - Math.max(1, item.height)) <= .3, `${item.id} ${heightAt(i)} ${item.height}`);
    seen++;
    if (apart(meta.walls[boxes.tone[i] >> 4].slice(0, 3), item.wall) > .16) off++;
  }
  assert.ok(seen > 2000, seen + '채');
  assert.ok(off < seen * .01, `벽색이 크게 다른 상자 ${off}/${seen}`);
});

test('색표는 흔한 회색에 밀리지 않고 짙은 유리, 붉은 벽돌, 초록 지붕을 따로 둔다', () => {
  const gray = Array(20000).fill([.3, .3, .29]), rare = [[.05, .08, .1], [.25, .07, .05], [.1, .25, .12]];
  const found = palette([...gray, ...rare.flatMap(color => Array(60).fill(color))], 16);
  for (const color of rare) assert.ok(found.some(seat => apart(seat, color) < .03), color.join());
  const walls = meta.walls.map(([r, g, b]) => [r, g, b]);
  assert.ok(walls.some(([r, g, b]) => b > r * 1.3), '유리벽');
  assert.ok(walls.some(([r, , b]) => r > b * 2), '붉은 벽돌');
  assert.ok(meta.roofs.some(([r, g, b]) => g > r * 1.2 && g > b * 1.05), '초록 지붕');
});

test('흰 벽의 상자도 상세 조각이 멀리서 내는 밝기를 넘지 않는다', () => {
  const white = { id: 'gis_buildings/11000000000001:0', sourceId: 'gis_buildings/11000000000001', source: 'gis_buildings', use: '업무시설', floors: 5, heightM: 18, roof: 'flat', holes: [], ring: [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
    settings: { facade: { color: '#ffffff', finish: 'stucco', window: 'none' }, roof: { shape: 'flat', color: '#5f8a66' } } };
  const light = ([r, g, b]) => .2126 * r + .7152 * g + .0722 * b;
  assert.ok(Math.abs(light(farTones(white).wall) - .25) < .002);
  assert.deepEqual(farTones(white).roof, new Color('#5f8a66').toArray());
  const glazed = farTones({ ...white, settings: { ...white.settings, facade: { ...white.settings.facade, window: 'curtain' } } });
  assert.ok(light(glazed.wall) < .18 && glazed.wall[2] > glazed.wall[0], '커튼월은 어둡고 푸르다');
  for (const [r, g, b] of meta.walls) assert.ok(light([r, g, b]) < .46);
});

test('상자 파일은 자리, 크기, 방향, 높이를 되돌리고 이웃을 차례로 놓는다', () => {
  const ring = [[0, 0], [20, 10], [15, 20], [-5, 10], [0, 0]], box = boxOf(ring);
  assert.ok(Math.abs(box.x - 7.5) < 1e-9 && Math.abs(box.z - 10) < 1e-9);
  assert.deepEqual([box.width, box.depth].map(value => +value.toFixed(3)).sort((a, b) => a - b), [11.18, 22.361]);
  const items = Array.from({ length: 3000 }, (_, i) => ({ east: 200000 + i * 7919 % 9000, north: 550000 - i * 104729 % 9000, width: 8 + i % 20, depth: 9 + i % 7, turn: i % 31 / 10, height: i % 500 ? 3 + i % 90 : 236.7,
    wall: [.1 + i % 5 / 20, .1, .1], roof: [.2, .1 + i % 3 / 10, .2], share: .3 }));
  const { bytes, ...info } = packBoxes(items), back = unpackBoxes(bytes, info), unit = info.span / 65535;
  assert.equal(bytes.length, items.length * 9);
  const key = (east, north) => Math.round(east) + '_' + Math.round(north), places = new Map(items.map(item => [key(item.east, item.north), item]));
  let hop = 0;
  for (let i = 0; i < back.count; i++) {
    const item = places.get(key(info.west + back.x[i] * unit, info.north - back.z[i] * unit));
    assert.ok(item, i + '번');
    assert.ok(Math.abs((back.tall.get(i) ?? back.height[i] / 2) - item.height) <= .25);
    if (i) hop += Math.hypot(back.x[i] - back.x[i - 1], back.z[i] - back.z[i - 1]) * unit / back.count;
  }
  assert.ok(hop < 500, `이웃한 상자 사이가 평균 ${Math.round(hop)}m`);
  assert.equal(back.tall.size, 6);
});

test('상자는 한 번에 그리고, 색 번호 하나로 벽과 지붕의 색을 고른다', () => {
  const ground = { west: 0, north: 0, span: 9600, picture: { size: 2 }, heights: { size: 129, pitch: 75 } };
  const items = [['높음', 5000, 300], ['낮음', 5030, 12]].map(([, east, height]) => ({ east, north: -5000, width: 20, depth: 10, turn: 0, height, wall: [.2, .1, .05], roof: [.1, .3, .1], share: .4 }));
  const { bytes, ...info } = packBoxes(items), far = makeFarGround({ ...ground, boxes: info }, new Float32Array(129 ** 2), {}, unpackBoxes(bytes, info), [0, 0]);
  const mesh = far.mesh.getObjectByName('Far buildings'), camera = new PerspectiveCamera(50, 1, 1, 9000), target = { x: 5000, y: 0, z: 5000 };
  far.update(camera, target, { inner: 0, outer: 3000, cells: 0, corner: [0, 0], size: 960, shown: true });
  const standing = mesh.geometry.userData.standing().sort((a, b) => a.height - b.height);
  assert.deepEqual(standing.map(({ height }) => height), [12, 300], '127.5m보다 높은 건물도 제 높이로 선다');
  assert.deepEqual([mesh.geometry.attributes.farBox.itemSize, mesh.geometry.attributes.farBox.array.BYTES_PER_ELEMENT], [3, 4], '상자 하나가 12바이트다');
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>', fragmentShader: '#include <color_fragment>' };
  mesh.material.onBeforeCompile(shader);
  const { x, y, z, w } = shader.uniforms.farWalls.value[standing[0].tone >> 4];
  assert.deepEqual([x, y, z, w], [.2, .1, .05, .4]);
  assert.equal(shader.uniforms.farWalls.value.length, 16);
  assert.equal(shader.uniforms.farRoofs.value.length, 16);
  far.dispose();
});

test('광주시의 상자는 색이 없어 전과 같은 색을 돌려 쓴다', () => {
  const back = readBoxes(new Uint8Array([0, 128, 0, 128, 0, 128, 0, 128, 12, 12, 12, 12, 0, 0, 20, 20, 0, 1]), 2);
  assert.deepEqual([...back.tone], [0, 16 + 5]);
});

test('먼 상자의 밤 창은 상세 벽과 같은 비율, 색, 세기로 켜진다', () => {
  const ground = { west: 0, north: 0, span: 9600, picture: { size: 2 }, heights: { size: 129, pitch: 75 } };
  const { bytes, ...info } = packBoxes([{ east: 5000, north: -5000, width: 20, depth: 10, turn: 0, height: 30, wall: [.2, .1, .05], roof: [.1, .3, .1], share: .4 }]);
  const far = makeFarGround({ ...ground, boxes: info }, new Float32Array(129 ** 2), {}, unpackBoxes(bytes, info), [0, 0]);
  const shader = { uniforms: {}, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>', fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
  far.mesh.getObjectByName('Far buildings').material.onBeforeCompile(shader);
  const wall = readFileSync(new URL('./world-real/factory/facade-skin.js', import.meta.url), 'utf8'), number = (text, pattern) => Number(text.match(pattern)[1]);
  const [rooms, glass] = [/pane \* step\((\.\d+), fract\(tenant \* 7\.3\)\)/, /step\((\.\d+), room\)/].map(pattern => number(wall, pattern));
  assert.equal(number(shader.fragmentShader, /step\((\.\d+), tenant\) \* \.86/), rooms);
  assert.equal(number(shader.fragmentShader, /step\((\.\d+), tenant\) \* \(\.44/), glass);
  const lamp = new Color('#fff1bf').toArray(), tint = (text, pattern) => text.match(pattern)[1].split(',').map(Number);
  const found = tint(shader.fragmentShader, /mix\(vec3\((1\.[^)]*)\)/), wanted = tint(wall, /emissive \* vec3\((1\.[^)]*)\) \* pane \* step/);
  wanted.forEach((value, i) => assert.ok(Math.abs(value * lamp[i] - found[i]) < .005));
  far.light({ glow: 1, sky: { gradient: ['#000000', '#000000', '#000000'] }, sun: { position: [0, 1, 0], color: '#ffffff' }, fog: '#000000', water: '#000000' });
  assert.equal(shader.uniforms.farGlow.value, number(readFileSync(new URL('./world-real/lighting.js', import.meta.url), 'utf8'), /emissiveIntensity = p\.glow \* (\.\d+)/));
  far.dispose();
});
