// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifyTileIndex } from './shared-seoul.mjs';

const directory = fileURLToPath(new URL('../../game-map/public/cities/seoul/tiles/', import.meta.url));
const published = readFileSync(directory + 'index.json');
const id = '-19_5';
const change = update => {
  const index = JSON.parse(published);
  update(index.tiles[id], index);
  return JSON.stringify(index);
};
const original = change(({ layers }) => {
  assert.equal(layers.structures.length, 3);
  layers.structures.pop();
});

test('신길동 원본의 길이와 해시가 복원된 좌표와 같을 때만 빌드 포장을 받아들인다', () => {
  const { index, added } = verifyTileIndex(original, published, directory);
  assert.deepEqual(index, JSON.parse(published));
  assert.deepEqual([...added], [id + '/structures']);
  assert.equal(verifyTileIndex(published, published, directory).added.size, 0);
});

test('좌표 파일 누락, 다른 해시와 원본 크기 변경을 거부한다', () => {
  for (const [part, bad] of [[0, '0'.repeat(64)], [1, 1], [2, '0'.repeat(12)]]) {
    const changed = change(({ layers }) => { layers.structures[part] = bad; });
    assert.throws(() => verifyTileIndex(original, changed, directory), part === 2 ? /ENOENT/ : /원본 변경/);
  }
});

test('이미 정한 압축 파일과 다른 조각 및 좌표를 바꾸지 못한다', () => {
  for (const edit of [
    ({ layers }) => { layers.street.pop(); },
    ({ layers }) => { layers.structures[2] = 'f'.repeat(12); },
    ({ center }) => { center[0] += 0.001; },
    (_, index) => { delete index.tiles['-19_6']; },
  ]) assert.throws(() => verifyTileIndex(published, change(edit), directory), /조각 목록 변경/);
});
