// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { restoreCoordinates } from '../src/mapped/coordinate-stream.js';

export function encodeCoordinates(raw) {
  let x = 0, y = 0;
  const low = [], mid = [], high = [];
  const add = delta => {
    const code = (delta << 1) ^ (delta >> 31);
    low.push(code & 255);
    mid.push((code >>> 8) & 255);
    high.push(code >>> 16);
  };
  // Leave integers, negative zero, extra precision and trailing zeroes verbatim.
  const text = raw.toString('utf8').replace(/\[(-?\d{1,4}\.\d[1-9]?),(-?\d{1,4}\.\d[1-9]?)\]/g, (match, a, b) => {
    if (a === '-0.0' || b === '-0.0') return match;
    const u = Math.round(Number(a) * 100), v = Math.round(Number(b) * 100);
    add(u - x);
    add(v - y);
    x = u;
    y = v;
    return '\0';
  });
  const header = Buffer.from([76, 81, 1, 0, 0, 0, 0, 0]);
  header.writeUInt32LE(low.length, 4);
  return Buffer.concat([header, Buffer.from(text), Buffer.from(low), Buffer.from(mid), Buffer.from(high)]);
}

/** `only`를 주면 그 층('조각/층')만 묶는다. */
export function packTileCoordinates(root, onlyLayer, only) {
  const path = join(root, 'tiles/index.json'), index = JSON.parse(readFileSync(path));
  for (const [id, tile] of Object.entries(index.tiles)) {
    if (onlyLayer !== undefined && !Object.hasOwn(tile.layers, onlyLayer)) throw new Error('지도 층 누락 ' + id + '/' + onlyLayer);
    for (const [name, layer] of Object.entries(tile.layers)) {
      if (onlyLayer !== undefined && name !== onlyLayer) continue;
      if (only && !only.includes(id + '/' + name)) continue;
      const [hash, size] = layer;
      if (name === 'elevation' || size < 8000) continue;
      const file = join(root, 'tiles', id, name + '-' + hash.slice(0, 12));
      if (!existsSync(file + '.json.gz')) continue;
      const gzip = readFileSync(file + '.json.gz'), raw = gunzipSync(gzip);
      if (raw.length !== size || createHash('sha256').update(raw).digest('hex') !== hash) throw new Error('지도 원본 불일치 ' + file);
      const packed = encodeCoordinates(raw);
      if (packed.length >= size) continue;
      const compressed = gzipSync(packed, { level: 9 });
      if (compressed.length + 512 >= gzip.length) continue;
      if (!raw.equals(restoreCoordinates(packed, size))) throw new Error('지도 좌표 복원 실패 ' + file);
      const key = createHash('sha256').update(packed).digest('hex').slice(0, 12);
      writeFileSync(join(root, 'tiles', id, name + '-' + key + '.bin.gz'), compressed);
      layer[2] = key;
    }
  }
  writeFileSync(path, JSON.stringify(index));
}
