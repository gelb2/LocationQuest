// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { namsanOverview } from '../tools/pack-seoul-distance.mjs';
import { namsanViewRadius, readBoxes, restoreHeights } from './world-real/far-ground.js';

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
  const subset = readBoxes(new Uint8Array(group.file), group.count, true);
  const step = meta.span / 65535;
  let count = 0;
  for (let i = 0; i < source.count; i++) {
    const dx = meta.west + step * source.x[i] - center[0], dz = meta.north - step * source.z[i] - center[1];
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
