// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pack } from '../../game-map/tools/pack-flight.mjs';
import { checkTileBody, neighboursShown, verifyTileIndex } from './shared-seoul.mjs';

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

test('맞닿은 조각이 꺼졌거나 셰이더를 기다리며 숨어 있으면 번호를 돌려준다', () => {
  const tile = (state, visible, ...parts) => ({ state, group: { visible, children: parts.map(why => ({ userData: why ? { held: new Set([why]) } : {} })) } });
  const see = tiles => { globalThis.window = { __battle: { field: { tiles: new Map(tiles) } } }; try { return neighboursShown(id); } finally { delete globalThis.window; } };
  assert.deepEqual(see([[id, tile('built', true)], ['-18_5', tile('built', true, undefined, 'far')], ['-20_6', tile('built', true)]]), [2, []]);
  assert.deepEqual(see([['-18_5', tile('built', false)], ['-20_6', tile('built', true, undefined, 'weaving')], ['-19_4', tile('built', true)]]), [3, ['-18_5', '-20_6']]);
  assert.deepEqual(see([['-18_5', tile('building', false)], ['-16_5', tile('built', false)]]), [0, []], '짓는 중인 조각과 먼 조각은 세지 않는다');
});

test('묶음의 이름과 길이·해시가 실제 파일과 같고 묶은 층은 원본과 같아야 한다', async t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-shared-seoul-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tiles = join(root, 'tiles');
  mkdirSync(tiles);
  const layer = 'tiles/street.gz', data = Buffer.from('test');
  writeFileSync(join(root, layer), data);
  const packs = pack(root, 'flight', [id], () => [layer]);
  const index = edit => change((_, raw) => {
    raw.flight = { first: 1, packs: structuredClone(packs) };
    edit?.(raw.flight.packs[0], raw);
  });
  const check = edit => verifyTileIndex(published, index(edit), tiles);
  assert.deepEqual(check().index, JSON.parse(index()));
  for (const edit of [
    entry => { entry.bytes++; },
    entry => { entry.file = '../' + entry.file; },
    entry => { entry.tiles = ['-19_6']; },
    (entry, raw) => { raw.starts = { first: 1, packs: [entry] }; },
    (_, raw) => { raw.unknown = '추가한 항목'; },
  ]) assert.throws(() => check(edit), assert.AssertionError);
  const file = join(root, packs[0].file), body = readFileSync(file);
  const expected = { ['/game-map/cities/seoul/' + layer]: createHash('sha256').update(data).digest('hex') };
  await checkTileBody(body, expected);
  await assert.rejects(checkTileBody(body, { ...expected, lost: 'missing' }), /누락/);
  body[body.length - 1] ^= 1;
  writeFileSync(file, body);
  assert.throws(() => check(), /조각 목록 변경/);
  await assert.rejects(checkTileBody(body, expected), /변경/);
});
