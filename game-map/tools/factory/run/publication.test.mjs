// 정본: [서울 건물 자동 제작기](../README.md)
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { checkedLayer, digest, mergePublication, selectedTiles, transaction } from './publication.mjs';
import { encodeCoordinates, packTileCoordinates } from '../../pack-tile-coordinates.mjs';

const temp = t => {
  const root = mkdtempSync(join(tmpdir(), 'lq-publication-test-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
};
const entry = { 건물: 1, 설정: 1, 설정없음: [] };
const prior = { v: 1, zone: 'nowon', tiles: { '1_0': 'earlier', '0_0': 'old' }, settings: ['a', 'b'],
  ledger: { '1_0': entry, '0_0': entry }, models: [{ tile: '1_0', building: 'a' }, { tile: '0_0', building: 'b' }] };
const only = { zone: 'nowon', tiles: { '0_0': 'new' }, settings: { c: 'actual' }, ledger: { '0_0': entry },
  models: [{ tile: '0_0', building: 'c' }], modelsWithoutBuilding: [] };
const tiles = { ...prior.tiles, ...only.tiles };

test('개별 건물 포장은 목록에 없는 옛 도로를 제외하고 변조된 현재 도로를 거부한다', t => {
  const root = temp(t), source = join(root, 'active'), id = '-10_-2', layers = {};
  mkdirSync(join(source, id), { recursive: true });
  const store = name => {
    const raw = Buffer.from(JSON.stringify({ schemaVersion: 1, tile: id, layer: name, data: {} }));
    const hash = digest(raw), file = name + '-' + hash.slice(0, 12) + '.json.gz';
    layers[name] = [hash, raw.length];
    writeFileSync(join(source, id, file), gzipSync(raw));
    return file;
  };
  const building = store('structures'), street = store('street');
  const index = JSON.stringify({ tiles: { [id]: { layers } } });
  writeFileSync(join(source, 'index.json'), index);
  writeFileSync(join(source, id, 'street-old.json.gz'), 'old');
  const stage = label => {
    const target = join(root, label), folder = join(target, 'tiles', id);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(target, 'tiles/index.json'), index);
    writeFileSync(join(folder, building), readFileSync(join(source, id, building)));
    return spawnSync(process.execPath, [fileURLToPath(new URL('./pack-repairs.mjs', import.meta.url)), source, target], { encoding: 'utf8' });
  };
  const result = stage('first');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(join(root, 'first/tiles', id)).sort(), [building, street].sort());
  writeFileSync(join(source, id, street), gzipSync('wrong'));
  const next = stage('second');
  assert.equal(next.status, 1);
  assert.match(next.stderr, /원본 해시/);
});

test('건물만 고칠 때 포장할 수 있는 다른 층의 파일과 목록도 그대로 둔다', t => {
  const root = temp(t), dir = join(root, 'tiles', '0_0'), index = join(root, 'tiles/index.json');
  mkdirSync(dir, { recursive: true });
  const coordinates = Array.from({ length: 5000 }, (_, i) => [i + .12, 2 * i + .34]);
  const raw = Buffer.from(JSON.stringify(coordinates)), hash = digest(raw);
  const layers = { structures: [hash, raw.length], street: [hash, raw.length] };
  const file = name => join(dir, name + '-' + hash.slice(0, 12) + '.json.gz');
  for (const name of Object.keys(layers)) writeFileSync(file(name), gzipSync(raw));
  writeFileSync(index, JSON.stringify({ tiles: { '0_0': { layers } } }));
  packTileCoordinates(root, 'structures');
  const after = JSON.parse(readFileSync(index)).tiles['0_0'].layers;
  assert.deepEqual(after.street, layers.street);
  assert.equal(after.structures.length, 3);
  assert.equal(readdirSync(dir).length, 3);
  assert.throws(() => packTileCoordinates(root, 'unknown'), /층 누락/);
  writeFileSync(file('street'), gzipSync(Buffer.from('bad')));
  assert.throws(() => packTileCoordinates(root, 'street'), /원본 불일치/);
});

test('선택하지 않은 조각이 빠지거나 목록이 비면 실패', () => {
  const ids = Object.keys(tiles);
  assert.deepEqual(selectedTiles('0_0', ids, tiles), ['0_0']);
  assert.deepEqual(selectedTiles(undefined, ids, tiles), ids);
  for (const req of ['', '0_0,0_0', '0_0,', '../0', '-1_4']) assert.throws(() => selectedTiles(req, ids, tiles));
  assert.throws(() => selectedTiles(undefined, ids, only.tiles));
});

test('부분 재발행은 검증한 나머지 조각과 모형을 보존하고 건물별 해시를 만든다', () => {
  const kept = mergePublication(prior, only, tiles, id => {
    assert.equal(id, '1_0');
    return new Map([['a', 'untouched']]);
  });
  assert.deepEqual(kept.updatedTiles, ['0_0']);
  assert.deepEqual(kept.tiles, tiles);
  assert.deepEqual(kept.ledger, prior.ledger);
  assert.deepEqual(kept.models, [prior.models[0], only.models[0]]);
  assert.deepEqual(kept.settings, { a: 'untouched', c: 'actual' });
  assert.deepEqual(prior.settings, ['a', 'b']);
});

test('이전 기록 변조·다른 구역·진행 중인 조각·소속 중복은 누락으로 넘기지 않는다', () => {
  const kept = () => new Map([['a', 'value']]);
  assert.throws(() => mergePublication(prior, only, only.tiles, kept));
  assert.throws(() => mergePublication(prior, only, tiles, () => new Map()));
  assert.throws(() => mergePublication(prior, only, tiles, () => new Map([['c', 'other']])));
  assert.throws(() => mergePublication(prior, { ...only, zone: 'else' }, tiles, kept));
  assert.throws(() => mergePublication(prior, { ...only, ledger: { '0_0': { ...entry, 설정없음: ['x'] } } }, tiles, kept));
});

test('현재 목록은 모든 파일을 먼저 쓴 뒤 교체하고 이전 목록은 복구할 수 있다', t => {
  const root = temp(t), path = join(root, 'current.json'), asset = join(root, 'new.gz'), extra = join(root, 'unselected');
  writeFileSync(path, 'old');
  writeFileSync(extra, 'retained');
  const tx = transaction(root, [path]);
  tx.stage(path, 'new');
  tx.stage(asset, gzipSync('added'));
  assert.equal(readFileSync(path, 'utf8'), 'old');
  assert.equal(existsSync(asset), false);
  tx.commit();
  assert.equal(readFileSync(path, 'utf8'), 'new');
  assert.equal(readFileSync(extra, 'utf8'), 'retained');
  assert.equal(readFileSync(join(root, 'published-history', digest('old') + '-current.json'), 'utf8'), 'old');
  assert.equal(existsSync(join(root, 'publish.lock')), false);
  assert.ok(!readdirSync(root).some(s => s.endsWith('.part')));
});

test('후속 파일 손상과 잠금 충돌 때 다른 작업과 기존 지도를 보존한다', t => {
  const root = temp(t), path = join(root, 'current.json'), old = join(root, 'before'), first = join(root, 'added');
  writeFileSync(path, 'old');
  writeFileSync(old, 'original');
  const tx = transaction(root, [path]);
  tx.stage(path, 'new');
  tx.stage(first, 'first');
  tx.stage(old, 'collision');
  const lock = join(root, 'publish.lock');
  mkdirSync(lock);
  assert.throws(() => tx.commit());
  assert.ok(existsSync(lock));
  rmSync(lock, { recursive: true });
  assert.throws(() => tx.commit(), /기존 원본/);
  assert.equal(readFileSync(old, 'utf8'), 'original');
  assert.equal(readFileSync(path, 'utf8'), 'old');
  assert.equal(existsSync(first), false);
  writeFileSync(path, 'parallel');
  assert.throws(() => tx.commit(), /목록이 바뀜/);
  assert.equal(readFileSync(path, 'utf8'), 'parallel');
});

test('두 번째 목록 교체 실패 시 첫 번째 목록과 새 파일을 원상 복구한다', t => {
  const root = temp(t), first = join(root, 'first'), parent = join(root, 'next'), asset = join(root, 'asset');
  const second = join(parent, 'second');
  writeFileSync(first, 'prior');
  const tx = transaction(root, [first, second]);
  tx.stage(asset, 'new');
  tx.stage(first, 'changed');
  tx.stage(second, 'new');
  writeFileSync(parent, 'not a directory');
  assert.throws(() => tx.commit());
  assert.equal(readFileSync(first, 'utf8'), 'prior');
  assert.equal(existsSync(asset), false);
  assert.equal(readFileSync(parent, 'utf8'), 'not a directory');
});

test('좌표 파일을 읽어 원본과 대조하고 주소·길이·해시 불일치를 잡는다', t => {
  const root = temp(t), id = '0_0', layer = 'street';
  mkdirSync(join(root, id));
  const store = bytes => {
    const hash = digest(bytes);
    writeFileSync(join(root, id, 'street-' + hash.slice(0, 12) + '.json.gz'), gzipSync(bytes));
    return [hash, bytes.length];
  };
  const data = { schemaVersion: 1, tile: id, layer, data: { roads: [[1, 2], [3, 4], [5, 6]] } };
  const raw = Buffer.from(JSON.stringify(data)), args = store(raw);
  assert.deepEqual(checkedLayer(root, id, layer, args).value, data);
  const packed = encodeCoordinates(raw), key = digest(packed).slice(0, 12);
  const binary = join(root, id, 'street-' + key + '.bin.gz');
  writeFileSync(binary, gzipSync(packed));
  assert.equal(checkedLayer(root, id, layer, [...args, key]).files.size, 2);
  writeFileSync(binary, gzipSync('broken'));
  assert.throws(() => checkedLayer(root, id, layer, [...args, key]), /게임 좌표/);
  assert.throws(() => checkedLayer(root, id, layer, [args[0], 2]));
  assert.throws(() => checkedLayer(root, id, layer, store(Buffer.from(JSON.stringify({ ...data, tile: '1_0' })))), /층 주소/);
});

test('명소 모형은 완성한 구역만 교체하고 이전 링크와 모형을 함께 보존한다', async t => {
  const { writeModels } = await import('../landmarks/write-models.mjs');
  const root = temp(t), zone = 'nowon', key = 'gis_buildings/11560000299150', old = join(root, zone);
  mkdirSync(old);
  writeFileSync(join(old, 'legacy.json'), 'old');
  const links = join(root, 'links-nowon.json');
  writeFileSync(links, 'prior');
  const record = { v: 1, zone, made: [{ key }], wrong: [], lost: [] };
  const models = new Map([[key, { building: key }]]);
  for (const bad of [{ ...record, wrong: ['x'] }, { ...record, lost: ['x'] }, { ...record, made: [] }])
    assert.throws(() => writeModels(root, zone, models, [], bad));
  assert.throws(() => writeModels(root, zone, new Map([[key, { building: 'x' }]]), [], record));
  assert.equal(readFileSync(links, 'utf8'), 'prior');
  assert.equal(readFileSync(join(old, 'legacy.json'), 'utf8'), 'old');
  writeModels(root, zone, models, [], record);
  const history = join(root, 'before', readdirSync(join(root, 'before'))[0]);
  assert.equal(readFileSync(join(history, zone, 'legacy.json'), 'utf8'), 'old');
  assert.equal(readFileSync(join(history, 'links.json'), 'utf8'), 'prior');
  assert.deepEqual(JSON.parse(readFileSync(links)), record);
  assert.deepEqual(readdirSync(old).sort(), ['gis_buildings_11560000299150.json', 'shared.txt']);
});
