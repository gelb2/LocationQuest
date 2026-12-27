// 정본: [서울 건물 자동 제작기](../README.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { sceneOf } from '../../battle-starts.mjs';
import { absorbed, linked, modelText } from './link-models.mjs';

const at = path => new URL(path, import.meta.url), read = path => JSON.parse(readFileSync(at(path))), unzip = path => JSON.parse(gunzipSync(readFileSync(at(path))));
const out = '../../../public/cities/seoul/buildings/', shared = type => ({ v: 1, building: 'a', ops: [{ op: 'module', id: 'landmark', args: { type, name: '조계사', seed: 7 } }] });

test('명소 묶음의 목록이 나가 있는 건물 설정에 이어져 있다', () => {
  const { tiles } = read(out + 'current.json'), open = new Map(), loose = [];
  // `<묶음>-next.json` 은 사진 대조를 마치지 않아 아직 잇지 않은 모형의 목록이다.
  for (const file of readdirSync(at('../models/links')).filter(name => name.endsWith('.json') && !name.endsWith('-next.json'))) for (const row of read('../models/links/' + file)) {
    if (!open.has(row.tile)) open.set(row.tile, unzip(`${out}tiles/${row.tile}-${tiles[row.tile]}.json.gz`).buildings);
    const settings = open.get(row.tile)[row.key], model = settings?.model && unzip(`${out}models/${settings.model.id.slice(6)}.json.gz`);
    if (row.type ? model?.ops[0].args.type !== row.type || row.args?.name === '' && settings.signs?.length : model?.building !== row.key || model.ops.some(op => op.id === 'landmark')) loose.push(row.name ?? row.key);
    for (const other of row.hide ?? []) if (open.get(row.tile)[other]?.part !== row.key) loose.push(other);
  }
  assert.deepEqual(loose, []);
});

test('공용 모형은 종류와 간판만 바꾸고, 목록과 다른 모형이 서 있으면 멈춘다', () => {
  const row = { key: 'a', from: 'church', type: 'hanok', args: { name: '' } }, made = JSON.parse(modelText(row, shared('church')));
  assert.deepEqual(made.ops[0].args, { type: 'hanok', name: '', seed: 7 });
  assert.throws(() => modelText(row, shared('shops')), /목록에는 church/u);
  assert.throws(() => modelText(row, undefined), /바꿀 공용 모형이 없다/u);
  assert.throws(() => modelText({ key: 'a', model: 'x' }, undefined, () => '{"building":"b"}'), /다르다/u);
});

test('이름을 걸지 않는 모형에는 옛 간판이 남지 않는다', () => {
  assert.deepEqual(linked({ v: 1, signs: [{ text: '한국불교역사 문화기념관' }] }, { args: { name: '' } }, 'abc'), { v: 1, signs: [], model: { id: 'parts:abc' } });
  assert.deepEqual(linked({ v: 1, signs: [1] }, { args: {} }, 'abc').signs, [1]);
});

test('전용 모형은 옛 손모형 표시를 떼고 합친 윤곽을 받으며, 옆 건물은 대표 건물만 가리킨다', () => {
  const row = { key: 'a', settings: { signs: [] }, outline: [[0, 0], [1, 0], [1, 1], [0, 0]] };
  assert.deepEqual(linked({ v: 1, keep: 1, facts: { floors: 2 } }, row, 'abc'), { v: 1, signs: [], facts: { floors: 2, outline: row.outline }, model: { id: 'parts:abc' } });
  assert.deepEqual(absorbed(row), { v: 1, part: 'a' });
});

test('새로 지은 건물은 모형의 발자국을 윤곽으로 쓰고, 옛 건물 윤곽을 합치는 차례에서 빠진다', () => {
  const rows = read('../models/links/faith.json').filter(row => row.foot);
  assert.ok(rows.length);
  for (const row of rows) {
    const [ring] = read(`../models/foot/${row.model}.json`), { at: [x, , z], turn } = read(`../models/json/${row.model}.json`).ops[0], { point } = sceneOf(row.tile).structures.buildings.find(item => item.sourceId === row.key);
    const spots = ring.map(([u, w]) => [x + u * Math.cos(turn) + w * Math.sin(turn) - point[0], z - u * Math.sin(turn) + w * Math.cos(turn) - point[1]].map(metres => Math.round(metres * 100)).join());
    assert.deepEqual(row.outline.slice(1).map(String).sort(), spots.sort(), row.name);
    assert.deepEqual(row.outline[0], row.outline.at(-1), row.name);
  }
  const joined = JSON.parse(execFileSync(process.execPath, [at('absorb-rings.mjs').pathname, 'faith'], { stdio: ['ignore', 'pipe', 'ignore'] })).map(row => row.key);
  assert.ok(joined.length);
  assert.deepEqual(rows.filter(row => joined.includes(row.key)), []);
});
