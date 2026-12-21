// 정본: [서울 조각 검사](../../../../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { packTileCoordinates } from '../../pack-tile-coordinates.mjs';
import { restoreCoordinates } from '../../../src/mapped/coordinate-stream.js';

const [base, target, mode] = process.argv.slice(2);
const hash = data => createHash('sha256').update(data).digest('hex');
const index = join(target, 'tiles/index.json');
function layer(root, key, [sha, length, binary]) {
  const name = join(root, key, 'street-' + sha.slice(0, 12) + '.json');
  const raw = existsSync(name + '.gz') ? gunzipSync(readFileSync(name + '.gz')) : readFileSync(name);
  assert.equal(hash(raw), sha);
  assert.equal(raw.length, length);
  if (binary) {
    const bin = gunzipSync(readFileSync(join(root, key, 'street-' + binary + '.bin.gz')));
    assert.equal(hash(bin).slice(0, 12), binary);
    assert.ok(raw.equals(restoreCoordinates(bin, length)), '게임 좌표 복원 실패 ' + key);
  }
  return JSON.parse(raw);
}
if (mode === '--pack') packTileCoordinates(target, 'street');
const before = JSON.parse(readFileSync(join(base, 'index.json'))), next = JSON.parse(readFileSync(index));
assert.deepEqual(Object.keys(next.tiles), Object.keys(before.tiles));
let changed = 0;
for (const [key, tile] of Object.entries(next.tiles)) {
  const old = before.tiles[key];
  if (tile.layers.street[0] === old.layers.street[0]) {
    assert.deepEqual(tile, old);
    continue;
  }
  assert.deepEqual({ ...tile, layers: { ...tile.layers, street: old.layers.street } }, old);
  const initial = layer(base, key, old.layers.street);
  const revised = layer(join(target, 'tiles'), key, tile.layers.street);
  const added = revised.data.roadSurfaces.splice(initial.data.roadSurfaces.length);
  assert.deepEqual(revised, initial);
  assert.ok(added.length > 0);
  const ids = new Set(initial.data.roadSurfaces.map(x => x.id));
  for (const s of added) {
    assert.ok(s.id.startsWith('street_objects/ngii-fill/' + key + '/') && !ids.has(s.id));
    ids.add(s.id);
    assert.ok(s.source === 'street_objects' && s.role === 'road_surface');
    for (const ring of [s.ring, ...s.holes]) {
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring.at(-1), ring[0]);
      assert.ok(ring.every(p => p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) <= before.grid.size / 2)));
    }
  }
  changed++;
}
const revision = hash(JSON.stringify(next.tiles));
if (mode === '--pack') {
  next.revision = revision;
  writeFileSync(index, JSON.stringify(next));
}
assert.equal(next.revision, revision);
assert.deepEqual({ ...next, revision: before.revision, tiles: before.tiles }, before);
console.log('차도만 추가한 조각', changed);
