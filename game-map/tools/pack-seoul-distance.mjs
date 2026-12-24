// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { epsg5186 } from '../src/mapped/tile-index.js';

// Keep original quantised positions. The roof plane has a one-bit flag; its upper bits
// carry the old index modulo five, so filtering never changes wall or roof colours.
export function nearby(bytes, meta, [east, north], radius, sortByEast = false) {
  const { count: n, west = meta.west, north: top = meta.north, span = meta.span } = meta.boxes;
  const step = span / 65535, keep = [];
  if (bytes.length !== 9 * n) throw new Error('서울 원거리 건물 자료 크기 오류');
  for (let i = 0; i < n; i++) {
    const x = bytes.readUInt16LE(i * 2), z = bytes.readUInt16LE((n + i) * 2);
    if (Math.hypot(west + step * x - east, top - step * z - north) <= radius) keep.push(i);
  }
  if (sortByEast) keep.sort((a, b) => bytes.readUInt16LE(2 * a) - bytes.readUInt16LE(2 * b));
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
  const { count: n, west: left = meta.west, north: top = meta.north, span = meta.span } = meta.boxes;
  const unit = span / 65535;
  for (let i = 0; i < n; i++) {
    const column = Math.floor((left + unit * bytes.readUInt16LE(2 * i) - west) / size);
    const row = Math.floor((north - top + unit * bytes.readUInt16LE(2 * (i + n))) / size);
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
  writeFileSync(join(folder, meta.boxes.file + '.gz'), gzipSync(boxes, { level: 9 }));
  meta.boxes.packed = true;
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
  groups[0].tower = await towerDistance(meta, boxes, source, picture, write);
  const heights = write('delta', heightPlanes(source));
  meta.districts = { groups, heights, grid: boxGrid(boxes, meta, write) };
  writeFileSync(manifest, JSON.stringify(meta));
}

// Only the two Namsan opening packs use this layout. Delta-code the
// consecutive x and z planes together, preserving every original index.
function openingBoxes(bytes) {
  const end = bytes.length / 9 * 4;
  bytes.set(heightPlanes(bytes.subarray(0, end)));
  return bytes;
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
  const image = await picture.clone().extract({ left, top, width, height: width }).webp({ lossless: true, effort: 6, quality: 100 }).toBuffer();
  const local = nearby(boxes, meta, center, radius);
  return { center, radius, count: local.length / 9, positionDelta: true, file: write('namsan-boxes', openingBoxes(local)),
    terrain: { col, row, side, file: write('namsan-grid', heightPlanes(nodes)) },
    crop: { left, top, width, file: write('namsan-view', image, 'webp') } };
}

// A perspective view can see distant colour only where the ray rises above
// the opaque haze in film.js. Keep that part of the original picture without
// resampling, plus all pixels around the temporary ground out to 1,600 m.
export async function towerDistance(meta, boxes, heights, picture, write) {
  const { towerNodes, towerMinEye } = await import('../src/world-real/far-ground.js'), { ringGeometry } = await import('../src/world-real/far-ridges.js');
  const { towerSite } = await import('../src/world-real/street-buildings/namsan-tower.js');
  const geometry = ringGeometry();
  const { col, row, mask } = towerNodes(meta, towerSite, geometry);
  const { pitch, size } = meta.heights, side = meta.picture.size, scale = side / size;
  const packed = Buffer.alloc(mask.reduce((sum, flag) => sum + flag, 0) * 2);
  let cursor = 0;
  mask.forEach((flag, i) => { if (flag) cursor = packed.writeUInt16LE(heights.readUInt16LE(2 * i), cursor); });
  const raw = await picture.clone().removeAlpha().raw().toBuffer(), output = Buffer.alloc(raw.length);
  const px = x => (col + .5 + x / pitch) * scale, py = z => (row + .5 + z / pitch) * scale;
  function strip(y, left, right) {
    const a = (y * side + Math.max(0, Math.floor(left))) * 3;
    const b = (y * side + Math.min(side, Math.ceil(right))) * 3;
    if (a < b && y >= 0 && y < side) raw.copy(output, a, a, b);
  }
  const radius = Math.ceil(1750 * scale / pitch);
  for (let y = -radius; y <= radius; y++) {
    const half = Math.sqrt(radius * radius - y * y);
    strip(py(0) + y, px(0) - half, px(0) + half);
  }
  const vertices = geometry.attributes.position.array, points = [], faces = geometry.index.array;
  const clamp = n => Math.min(size - 1, Math.max(0, n));
  const at = (x, z) => heights.readUInt16LE(2 * (clamp(x) + size * clamp(z))) / 10;
  const mix = (a, b, t) => a + (b - a) * t;
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], z = vertices[i + 2], u = col + x / pitch, v = row + z / pitch;
    const a = Math.floor(u), b = Math.floor(v);
    const sample = k => mix(at(a, k), at(a + 1, k), u - a);
    points.push({ x, z, height: mix(sample(b), sample(b + 1), v - b), distance: Math.hypot(x, z) });
  }
  // Bound the full range of headings in 0.01 radian intervals. Include the
  // shift from the tower to its grid node and the maximum eye displacement.
  const views = Array.from({ length: 122 }, (_, i) => {
    const yaw = -.51 + i * .01;
    return { s: Math.sin(yaw), c: Math.cos(yaw), minY: towerMinEye(yaw - .005) };
  });
  for (let i = 0; i < faces.length; i += 3) {
    const tri = [points[faces[i]], points[faces[i + 1]], points[faces[i + 2]]];
    const distance = Math.max(...tri.map(p => p.distance));
    if (distance < 1700) continue;
    const top = Math.max(...tri.map(p => p.height));
    if (!views.some(({ s, c, minY }) => {
      if (top < minY - .0052 * (distance + 1700)) return false;
      const pad = 80 + distance * .006;
      const inside = sign => tri.some(({ x, z }) => sign * (c * x - s * z) <= .37 * (1600 - s * x - c * z) + pad);
      return inside(1) && inside(-1);
    })) continue;
    const xs = tri.map(p => px(p.x)), ys = tri.map(p => py(p.z));
    for (let y = Math.floor(Math.min(...ys)) - 5; y <= Math.ceil(Math.max(...ys)) + 5; y++) {
      strip(y, Math.min(...xs) - 5, Math.max(...xs) + 5);
    }
  }
  geometry.dispose();
  const image = await sharp(output, { raw: { width: side, height: side, channels: 3 } }).webp({ lossless: true, effort: 3, quality: 100 }).toBuffer();
  const local = nearby(boxes, meta, towerSite, 1601, true);
  return { center: towerSite, count: local.length / 9, positionDelta: true, file: write('tower-boxes', openingBoxes(local)),
    samples: packed.length / 2, heights: write('tower-heights', heightPlanes(packed)), picture: write('tower-view', image, 'webp') };
}
