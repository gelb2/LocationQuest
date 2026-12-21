// 정본: [서울 건물 자동 제작기](../README.md)
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { packTileCoordinates } from '../../pack-tile-coordinates.mjs';
import { checkedLayer } from './publication.mjs';

const [source, target] = process.argv.slice(2).map(path => resolve(path));
const stage = join(target, 'tiles');
assert.notEqual(stage, source);
const index = path => JSON.parse(readFileSync(join(path, 'index.json'))).tiles;
const active = index(source);
// 건물만 압축한다. 이웃 층은 목록에 있는 원본과 게임용 좌표가 일치해야 복사한다.
packTileCoordinates(target, 'structures');
for (const [id, tile] of Object.entries(index(stage))) {
  assert.match(id, /^-?\d+_-?\d+$/u);
  const old = active[id];
  assert.deepEqual({ ...tile, layers: { ...tile.layers, structures: old.layers.structures } }, old);
  checkedLayer(stage, id, 'structures', tile.layers.structures);
  for (const [layer, entry] of Object.entries(old.layers)) {
    if (layer === 'structures') continue;
    for (const [file, bytes] of checkedLayer(source, id, layer, entry).files)
      writeFileSync(join(stage, id, file), bytes, { flag: 'wx' });
  }
}
