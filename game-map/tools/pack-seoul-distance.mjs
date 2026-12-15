// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { epsg5186 } from '../src/mapped/tile-index.js';

// Keep original quantised positions. The roof plane has a one-bit flag; its upper bits
// carry the old index modulo five, so filtering never changes wall or roof colours.
export function nearby(bytes, meta, [east, north], radius) {
  const n = meta.boxes.count, step = meta.span / 65535, keep = [];
  if (bytes.length !== 9 * n) throw new Error('서울 원거리 건물 자료 크기 오류');
  for (let i = 0; i < n; i++) {
    const x = bytes.readUInt16LE(i * 2), z = bytes.readUInt16LE((n + i) * 2);
    if (Math.hypot(meta.west + step * x - east, meta.north - step * z - north) <= radius) keep.push(i);
  }
  return selectedBoxes(bytes, n, keep);
}

function selectedBoxes(bytes, n, keep) {
  const m = keep.length, out = Buffer.alloc(m * 9);
  keep.forEach((i, j) => {
    for (const k of [0, 1]) out.writeUInt16LE(bytes.readUInt16LE((k * n + i) * 2), (k * m + j) * 2);
    for (let k = 4; k < 8; k++) out[k * m + j] = bytes[k * n + i];
    out[8 * m + j] = (i % 5) * 2 + Number(Boolean(bytes[8 * n + i]));
  });
  return out;
}

// The three common opening views have their own packs. Elsewhere in central
// Seoul each distant building goes in exactly one square, on the tile grid.
export function boxGrid(bytes, meta, save) {
  const west = 191040, north = 558720, size = 1920, side = 8;
  const bins = Array.from({ length: side * side }, () => []);
  const n = meta.boxes.count, unit = meta.span / 65535;
  for (let i = 0; i < n; i++) {
    const column = Math.floor((meta.west + unit * bytes.readUInt16LE(2 * i) - west) / size);
    const row = Math.floor((north - meta.north + unit * bytes.readUInt16LE(2 * (i + n))) / size);
    if (row >= 0 && row < side && column >= 0 && column < side) bins[row * side + column].push(i);
  }
  const cells = bins.map(ids => ids.length ? { file: save('block', selectedBoxes(bytes, n, ids)), count: ids.length } : null);
  return { west, north, size, side, cells };
}

// Differences of adjacent decimetre samples, split into byte planes for gzip.
export function heightPlanes(bytes) {
  const out = Buffer.alloc(bytes.length);
  let last = 0;
  for (let i = 0; i < bytes.length / 2; i++) {
    const next = bytes.readUInt16LE(2 * i), delta = next - last;
    out[i] = delta & 255;
    out[i + bytes.length / 2] = (delta >> 8) & 255;
    last = next;
  }
  return out;
}

export async function packSeoulDistance(root) {
  const folder = join(root, 'far'), manifest = join(folder, 'ground.json');
  const meta = JSON.parse(readFileSync(manifest));
  const { regions } = JSON.parse(readFileSync(join(root, 'tiles/index.json')));
  const write = (type, bytes, extension = 'bin') => {
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
    const file = type + '-' + hash + '.' + extension;
    writeFileSync(join(folder, file), bytes);
    if (extension === 'bin') writeFileSync(join(folder, file + '.gz'), gzipSync(bytes, { level: 9 }));
    return file;
  };
  const boxes = readFileSync(join(folder, meta.boxes.file)), radius = 3400;
  const centres = [regions.namsan, regions.jongno, epsg5186(126.97686, 37.57591)];
  // Overhead views use the 96 × 75 m grid. Crop its footprint plus 900 m on
  // each side without resampling. Ground views still use the full ridge image.
  const unit = meta.picture.size / meta.span, width = Math.ceil(9000 * unit);
  const picture = sharp(readFileSync(join(folder, meta.picture.file)));
  const groups = [];
  for (const center of centres) {
    const data = nearby(boxes, meta, center, radius);
    const left = Math.round((center[0] - meta.west) * unit - width / 2);
    const top = Math.round((meta.north - center[1]) * unit - width / 2);
    const image = await picture.clone().extract({ left, top, width, height: width }).webp({ lossless: true }).toBuffer();
    const crop = { left, top, width, file: write('district', image, 'webp') };
    groups.push({ center, radius, count: data.length / 9, file: write('nearby', data), crop });
  }
  const source = readFileSync(join(folder, meta.heights.file));
  groups[0].overview = await namsanOverview(meta, regions.namsan, boxes, source, picture, write);
  const heights = write('delta', heightPlanes(source));
  meta.districts = { groups, heights, grid: boxGrid(boxes, meta, write) };
  writeFileSync(manifest, JSON.stringify(meta));
}

// Preserve the exact terrain nodes and texture pixels under the Namsan opening camera.
// The extra perimeter covers normals at adjacent nodes, box footprints and motion.
export async function namsanOverview(meta, center, boxes, heights, picture, write) {
  const { pitch, size } = meta.heights, side = 64, radius = 1900;
  const col = Math.round((center[0] - meta.west) / pitch) - side / 2;
  const row = Math.round((meta.north - center[1]) / pitch) - side / 2;
  if (Math.min(col, row) < 0 || Math.max(col, row) + side > size) throw new Error('남산 전경이 고도 격자를 벗어났습니다.');
  const nodes = Buffer.alloc(side * side * 2);
  for (let y = 0; y < side; y++) {
    const offset = ((row + y) * size + col) * 2;
    heights.copy(nodes, y * side * 2, offset, offset + side * 2);
  }
  const scale = meta.picture.size / size, left = col * scale, top = row * scale, width = side * scale;
  const image = await picture.clone().extract({ left, top, width, height: width }).webp({ lossless: true }).toBuffer();
  const local = nearby(boxes, meta, center, radius);
  return { center, radius, count: local.length / 9, file: write('namsan-boxes', local),
    terrain: { col, row, side, file: write('namsan-grid', heightPlanes(nodes)) },
    crop: { left, top, width, file: write('namsan-view', image, 'webp') } };
}
