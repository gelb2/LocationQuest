// 안내: [서울 건물 자동 제작기](../README.md)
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
  // `<묶음>-next.json` 은 아직 잇지 않는 모형의 대기 목록이다.
  for (const file of readdirSync(at('../models/links')).filter(name => name.endsWith('.json') && !name.endsWith('-next.json'))) for (const row of read('../models/links/' + file)) {
    if (!open.has(row.tile)) open.set(row.tile, unzip(`${out}tiles/${row.tile}-${tiles[row.tile]}.json.gz`).buildings);
    const settings = open.get(row.tile)[row.key], model = settings?.model && unzip(`${out}models/${settings.model.id.slice(6)}.json.gz`);
    if (row.type === null ? model : row.type ? model?.ops[0].args.type !== row.type || row.args?.name === '' && settings.signs?.length : model?.building !== row.key || model.ops.some(op => op.id === 'landmark')) loose.push(row.name ?? row.key);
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

test('모형이 없는 건물에는 공용 모형을 새로 세우고, 다시 돌리면 그대로 둔다', () => {
  const row = { key: 'a', landmark: 'l', from: null, type: 'office' }, made = { ...shared('office'), landmark: 'l' };
  assert.deepEqual(JSON.parse(modelText(row, undefined, undefined, () => made)), made);
  assert.equal(modelText(row, made), JSON.stringify(made));
  assert.throws(() => modelText(row, shared('shops')), /다른 모형/u);
});

test('잘못 이은 건물에서는 공용 모형을 떼고, 목록과 다른 모형이면 멈춘다', () => {
  const row = { key: 'a', from: 'shops', type: null, settings: { signs: [] } };
  assert.equal(modelText(row, shared('shops')), null);
  assert.equal(modelText(row, undefined), null);
  assert.throws(() => modelText(row, shared('civic')), /목록에는 shops/u);
  assert.deepEqual(linked({ v: 1, signs: [1], model: { id: 'parts:old' } }, row, undefined), { v: 1, signs: [] });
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

/** 윤곽 안의 점을 0.5m 간격으로 찍는다. */
function inner(ring, test, step = .5) {
  const [xs, zs] = [0, 1].map(k => ring.map(p => p[k])), points = [];
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step) if (test([x, z], ring)) points.push([x, z]);
  return points;
}
const within = ([x, z], ring) => ring.reduce((odd, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax ? !odd : odd; }, false);
/** 가린 건물 가운데 충돌 윤곽 밖으로 1할 넘게 나간 것. 전투에서 전차가 뚫고 지나간다. 20㎡까지의 부속은 뺀다. */
function uncovered(row, ringOf, [px, pz], outline) {
  const mine = outline.map(([x, z]) => [px + x / 100, pz + z / 100]);
  return row.hide.filter(key => {
    if (row.yard?.includes(key)) return false;
    const points = inner(ringOf(key), within), covered = points.filter(p => within(p, mine)).length;
    return points.length * .25 > 20 && covered < points.length * .9;
  });
}

test('모형이 가린 건물은 전투의 충돌 윤곽 안에 있다', () => {
  const box = (x, z, w) => [[x, z], [x + w, z], [x + w, z + w], [x, z + w]], rings = { near: box(0, 0, 10), far: box(30, 0, 10), shed: box(30, 0, 4) }, own = box(-100, -100, 1200);
  assert.deepEqual(uncovered({ hide: ['near', 'far', 'shed'] }, key => rings[key], [0, 0], own), ['far']);
  assert.deepEqual(uncovered({ hide: ['far'], yard: ['far'] }, key => rings[key], [0, 0], own), []);
  const loose = [];
  for (const file of readdirSync(at('../models/links')).filter(name => name.endsWith('.json') && !name.endsWith('-next.json'))) for (const row of read('../models/links/' + file)) {
    if (row.foot || !row.hide?.length || !row.outline) continue; // `foot` 은 헐린 옛 건물을 새 건물로 바꾼 줄이다.
    const here = new Map(sceneOf(row.tile).structures.buildings.map(item => [item.sourceId.replace(/:0$/u, ''), item]));
    loose.push(...uncovered(row, key => here.get(key).ring, here.get(row.key).point, row.outline).map(key => `${row.name ?? row.key}: ${key}`));
  }
  assert.deepEqual(loose, []);
});
