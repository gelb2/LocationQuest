import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parts as thirteen } from '../frame-parts/parts.mjs';
import { items, judge, phone } from './budget.mjs';

const sum = key => Math.round(items.reduce((all, item) => all + item[key], 0) * 10) / 10;
const within = Object.fromEntries(items.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length, low: 0 }])));

test('항목의 예산을 더하면 한 장의 예산과 같다', () => {
  assert.deepEqual([sum('ms'), sum('goal'), sum('cpu'), sum('gpu'), sum('calls'), sum('triangles')], [phone.line, phone.goal, phone.cpu, phone.gpu, phone.calls, phone.triangles]);
  for (const item of items) assert.equal(Math.round((item.cpu + item.gpu) * 10) / 10, item.ms, item.name);
});
test('기여도 분해의 열세 항목이 한 번씩 들어 있다', () => {
  assert.deepEqual(items.flatMap(item => item.ids).filter(id => id !== 'floor').sort(), thirteen.map(part => part.id).sort());
});
test('예산 안이면 통과하고 못 잰 항목이 있으면 통과하지 못한다', () => {
  assert.equal(judge({ total: 20, parts: within }).ok, true);
  const { water, ...rest } = within, told = judge({ total: 18, parts: rest });
  assert.equal(told.ok, false); assert.deepEqual(told.missing, ['물과 거울']);
  assert.equal(judge({ parts: within }).ok, false);
});
test('2026-12-28 아이폰 에어의 39.9ms는 불합격이고 넘은 항목이 큰 것부터 나온다', () => {
  const told = judge({ total: 39.9, parts: { ...within, walls: { ms: 6.1, low: 4.71 }, enemies: { ms: 5.65, low: 4.23 }, film: { ms: 3.24, low: 1.83 }, effects: { ms: 2.72, low: 1.39 }, ground: { ms: 2.24, low: .95 }, far: { ms: 1.63, low: .23 }, escort: { ms: 1.48, low: .14 } } });
  assert.equal(told.ok, false); assert.equal(told.late, 19.9);
  assert.deepEqual(told.over.map(each => [each.name, each.by]), [['벽과 지붕', 2.9], ['적과 잔해', 2.85]]);
  assert.deepEqual(told.warn.map(each => each.name), ['후처리', '하늘과 먼 배경', '땅과 도로, 다리', '호위전차', '폭발·연기·탄·파편']);
});
test('한강 옆에서는 물만 1.5ms까지 본다', () => {
  const wet = { ...within, water: { ms: 1.4, low: 1.2 } };
  assert.equal(judge({ total: 19, parts: wet }).ok, false);
  assert.equal(judge({ total: 19, parts: wet, river: true }).ok, true);
});
