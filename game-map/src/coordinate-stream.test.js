// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { encodeCoordinates } from '../tools/pack-tile-coordinates.mjs';
import { restoreCoordinates } from './mapped/coordinate-stream.js';
import { loadTile, tileLayers } from './mapped/load-tiles.js';
import { checkIndex } from './mapped/tile-index.js';

test('좌표의 음수와 0, 소수 자릿수, 한글, 긴 이동을 바이트 단위로 복원한다', () => {
  const raw = Buffer.from('{"이름":"서울","점":[[9999.99,-9999.99],[-9999.99,9999.99],[0.0,-0.01],[1.1,3.09],[-0.0,0.0],[1.20,1.205],[10,21]]}');
  const compact = encodeCoordinates(raw);
  assert.ok(raw.equals(restoreCoordinates(compact, raw.length)));
  for (const size of [raw.length - 1, raw.length + 1]) assert.throws(() => restoreCoordinates(compact, size));
  assert.throws(() => restoreCoordinates(compact.subarray(1), raw.length));
  compact.writeUInt32LE(0xffffffff, 4);
  assert.throws(() => restoreCoordinates(compact, raw.length));
});

test('종로 조각은 서버 압축 해제와 직접 해제, 확대 재사용 때 원본 해시를 확인한다', async () => {
  const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
  const index = JSON.parse(readFileSync(new URL('index.json', root)));
  const id = '-13_-2', files = new Map(), originals = {};
  for (const name of tileLayers) {
    const layer = index.tiles[id].layers[name];
    const raw = gunzipSync(readFileSync(new URL(id + '/' + name + '-' + layer[0].slice(0, 12) + '.json.gz', root)));
    originals[name] = raw;
    const encoded = encodeCoordinates(raw);
    if (encoded.length >= raw.length) {
      files.set('tiles/' + id + '/' + name + '-' + layer[0].slice(0, 12) + '.json.gz', raw);
      continue;
    }
    const key = createHash('sha256').update(encoded).digest('hex').slice(0, 12);
    layer[2] = key;
    files.set('tiles/' + id + '/' + name + '-' + key + '.bin.gz', encoded);
  }
  checkIndex(index);
  for (const server of [true, false]) {
    const packedLayers = new Map();
    const fetcher = async url => new Response(server ? files.get(url) : gzipSync(files.get(url)));
    const load = () => loadTile('', index, id, { fetcher, packedLayers });
    const { bytes } = await load();
    for (const name of tileLayers) assert.ok(originals[name].equals(bytes[name]));
    assert.deepEqual((await load()).bytes, bytes);
    if (!server) {
      const url = [...packedLayers.keys()].find(path => path.endsWith('.bin'));
      const bad = gunzipSync(packedLayers.get(url));
      bad[10] ^= 1;
      packedLayers.set(url, gzipSync(bad));
      await assert.rejects(load(), /해시/);
    }
  }
  index.tiles[id].layers.street[2] = '../';
  assert.throws(() => checkIndex(index));
});
