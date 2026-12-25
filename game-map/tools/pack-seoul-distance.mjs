// 정본: [먼 땅](../../design/TERRAIN-DATA-CANON.md#먼-땅)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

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

/** 서울의 먼 땅에서 건물 상자와 고도의 압축본을 만들고 목록(ground.json)에 적는다. */
export async function packSeoulDistance(root) {
  const folder = join(root, 'far'), manifest = join(folder, 'ground.json'), meta = JSON.parse(readFileSync(manifest));
  const pack = (file, bytes) => writeFileSync(join(folder, file + '.gz'), gzipSync(bytes, { level: 9 }));
  pack(meta.boxes.file, readFileSync(join(folder, meta.boxes.file)));
  meta.boxes.packed = true;
  const planes = heightPlanes(readFileSync(join(folder, meta.heights.file)));
  meta.heights.packed = `delta-${createHash('sha256').update(planes).digest('hex').slice(0, 12)}.bin`;
  pack(meta.heights.packed, planes);
  writeFileSync(manifest, JSON.stringify(meta));
}
