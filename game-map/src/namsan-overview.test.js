// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { gzipSync } from 'node:zlib';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { nearby, namsanOverview, towerDistance } from '../tools/pack-seoul-distance.mjs';
import { namsanViewRadius, readBoxes, restoreHeights, towerNodes, towerWindow } from './world-real/far-ground.js';
import { ringGeometry } from './world-real/far-ridges.js';

const root = new URL('../public/cities/seoul/far/', import.meta.url);
const read = name => readFileSync(new URL(name, root));
const meta = JSON.parse(read('ground.json'));
const center = JSON.parse(read('../tiles/index.json')).regions.namsan;

test('남산 첫 화면의 지면 화소, 고도, 건물과 색이 원본과 같다', async () => {
  const boxes = read(meta.boxes.file), heights = read(meta.heights.file), image = sharp(read(meta.picture.file));
  const group = await namsanOverview(meta, center, boxes, heights, image, (_, bytes) => bytes);
  const { col, row, side, file } = group.terrain, nodes = restoreHeights(file);
  const { left, top, width } = group.crop;
  assert.deepEqual(await sharp(group.crop.file).raw().toBuffer(),
    await image.clone().extract({ left, top, width, height: width }).raw().toBuffer());
  for (let i = 0; i < nodes.length; i++) {
    const k = (row + Math.floor(i / side)) * meta.heights.size + col + i % side;
    assert.equal(nodes[i], heights.readUInt16LE(k * 2));
    assert.ok(nodes[i] <= 2900);
  }
  const source = readBoxes(new Uint8Array(boxes), meta.boxes.count);
  const plain = nearby(boxes, meta, group.center, group.radius, false);
  assert.equal(group.positionDelta, true);
  assert.ok(gzipSync(group.file).length < gzipSync(plain).length);
  const subset = readBoxes(new Uint8Array(group.file), group.count, true, group.positionDelta);
  assert.deepEqual(Buffer.from(subset.x.buffer), plain);
  const { west, north, span } = meta.boxes, step = span / 65535;
  let count = 0;
  for (let i = 0; i < source.count; i++) {
    const dx = west + step * source.x[i] - center[0], dz = north - step * source.z[i] - center[1];
    if (Math.hypot(dx, dz) > group.radius) continue;
    for (const key of ['x', 'z', 'turn', 'width', 'depth', 'height']) assert.equal(subset[key][count], source[key][i]);
    assert.equal(subset.roof[count] >> 1, i % 5);
    assert.equal(subset.roof[count] & 1, Number(Boolean(source.roof[i])));
    count++;
  }
  assert.equal(count, group.count);
});

test('남산 직교 화면을 축소하거나 이동하거나 원근 화면으로 바꾸면 넓은 지도가 필요하다', () => {
  const target = new Vector3(0, 242, 0), camera = new OrthographicCamera(-400, 400, 644, -644);
  camera.position.copy(target).add(new Vector3(540, 650, 600));
  camera.zoom = 1.12;
  assert.ok(namsanViewRadius(camera, target) < 1780);
  camera.zoom = .75;
  assert.ok(namsanViewRadius(camera, target) > 1900);
  camera.zoom = 1.12;
  target.z += 500;
  camera.position.z += 500;
  assert.ok(namsanViewRadius(camera, target) > 1900);
  assert.equal(namsanViewRadius(new PerspectiveCamera(), target), Infinity);
});

test('타워에서 내려다보는 지면과 반경 20km 능선의 고도 및 법선 표본을 보존한다', async () => {
  const boxes = read(meta.boxes.file), heights = read(meta.heights.file), image = sharp(read(meta.picture.file));
  const tower = await towerDistance(meta, boxes, heights, image, (_, bytes) => bytes);
  const source = readBoxes(new Uint8Array(boxes), meta.boxes.count);
  const plain = nearby(boxes, meta, tower.center, 1601, true);
  assert.equal(tower.positionDelta, true);
  assert.ok(gzipSync(tower.file).length < gzipSync(plain).length);
  const subset = readBoxes(new Uint8Array(tower.file), tower.count, true, tower.positionDelta);
  assert.deepEqual(Buffer.from(subset.x.buffer), plain);
  const { west, north, span } = meta.boxes, unit = span / 65535, ids = [];
  for (let i = 0; i < source.count; i++) {
    const x = west + unit * source.x[i], z = north - unit * source.z[i];
    if (Math.hypot(x - tower.center[0], z - tower.center[1]) <= 1601) ids.push(i);
  }
  assert.equal(ids.length, tower.count);
  ids.sort((a, b) => source.x[a] - source.x[b]).forEach((i, j) => {
    for (const key of ['x', 'z', 'turn', 'width', 'depth', 'height']) assert.equal(subset[key][j], source[key][i]);
    assert.equal(subset.roof[j], (i % 5) * 2 + Number(Boolean(source.roof[i])));
  });
  const geometry = ringGeometry(), { col, row, mask } = towerNodes(meta, tower.center, geometry);
  const restored = restoreHeights(tower.heights), { pitch, size } = meta.heights;
  let count = 0;
  for (let i = 0; i < mask.length; i++) if (mask[i]) assert.equal(restored[count++], heights.readUInt16LE(i * 2));
  assert.equal(count, tower.samples);
  const clamp = i => Math.max(0, Math.min(size - 1, i));
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = Math.floor(col + vertices.getX(i) / pitch), z = Math.floor(row + vertices.getZ(i) / pitch);
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      for (const dx of [0, 1]) for (const dz of [0, 1]) assert.equal(mask[clamp(x + a + dx) + size * clamp(z + b + dz)], 1);
    }
  }
  geometry.dispose();
  const original = await image.raw().toBuffer(), selected = await sharp(tower.picture).raw().toBuffer();
  assert.equal(selected.length, original.length);
  const side = meta.picture.size, step = meta.span / side;
  for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
    const offset = (z * side + x) * 3;
    const dx = meta.west + (x + .5) * step - tower.center[0], dz = meta.north - (z + .5) * step - tower.center[1];
    if (dx * dx + dz * dz <= 1600 ** 2) {
      for (let k = 0; k < 3; k++) assert.equal(selected[offset + k], original[offset + k]);
    }
  }
});

test('타워 촬영 구도에서 벗어나거나 넓은 화면으로 바뀌면 전체 자료를 쓴다', () => {
  const site = [198958.1, 550191.7], target = new Vector3(site[0] - center[0], 375.68, center[1] - site[1]);
  const camera = new PerspectiveCamera(57, 390 / 574, .8, 9500);
  camera.position.set(838.31, 2346.29, 1083.11);
  assert.ok(towerWindow(camera, target, center, site));
  camera.position.set(-214.66, 404.68, 328.24);
  assert.ok(towerWindow(camera, target, center, site));
  assert.ok(!towerWindow(camera, target.clone().setX(0), center, site));
  camera.aspect = 1.5;
  assert.ok(!towerWindow(camera, target, center, site));
  camera.aspect = .66;
  camera.position.set(330, 416, 162);
  assert.ok(!towerWindow(camera, target, center, site));
});
