// 정본: [서울 건물 자동 제작기](../README.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { absorbed, linked, modelText } from './link-models.mjs';

const at = path => new URL(path, import.meta.url), read = path => JSON.parse(readFileSync(at(path))), unzip = path => JSON.parse(gunzipSync(readFileSync(at(path))));
const out = '../../../public/cities/seoul/buildings/', shared = type => ({ v: 1, building: 'a', ops: [{ op: 'module', id: 'landmark', args: { type, name: '조계사', seed: 7 } }] });

test('명소 묶음의 목록이 나가 있는 건물 설정에 이어져 있다', () => {
  const { tiles } = read(out + 'current.json'), open = new Map(), loose = [];
  for (const file of readdirSync(at('../models/links')).filter(name => name.endsWith('.json'))) for (const row of read('../models/links/' + file)) {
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
