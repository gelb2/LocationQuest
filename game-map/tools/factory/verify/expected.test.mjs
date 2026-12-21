import test from 'node:test';
import assert from 'node:assert/strict';
import { vworldGate } from './expected.mjs';

const source = use => ({ from: 'v', use, seen: [['v', use, 'row25']] });
const sample = () => ({ x: { kind: 'gis_buildings' }, floors: source(3), height: source(8.52), outline: { use: 'v', seen: [['v', 421, 'row25']] } });

test('브이월드에 있는 값은 출처와 수치 모두 맞아야 한다', () => {
  const item = sample();
  assert.deepEqual(vworldGate(item), []);
  item.floors.seen[0].push('other_building_on_parcel');
  item.floors.from = 'r';
  item.height.use = 8.51;
  assert.deepEqual(vworldGate(item).map(r => r.field), ['floors', 'height']);
});
test('브이월드 건물에 행 번호·수치·대조 이력이 없거나 겹치면 돌려보낸다', () => {
  const item = sample();
  item.floors.seen[0][2] = '';
  item.height.seen.push(['v', 1, 'row1']);
  delete item.outline;
  assert.deepEqual(vworldGate(item).map(r => r.field), ['floors', 'height', 'outline']);
  item.height.seen = [['v', null, 'row25']];
  assert.equal(vworldGate(item)[1].reason, 'missing_or_invalid_vworld_row');
});
test('브이월드가 0인 속성에만 다른 자료를 쓸 수 있다', () => {
  const item = sample();
  item.height.seen[0][1] = 0;
  assert.equal(vworldGate(item)[0].reason, 'empty_vworld_value');
  item.height.from = 'r';
  assert.deepEqual(vworldGate(item), []);
  assert.deepEqual(vworldGate({ x: { kind: 'osm' }, height: { from: 'n' } }), []);
});

test('같은 건물의 세 값은 같은 브이월드 행이어야 한다', () => {
  const item = sample();
  item.height.seen[0][2] = 'row26';
  assert.equal(vworldGate(item)[0].reason, 'different_vworld_row');
});

test('브이월드 높이가 설정 하한보다 작아도 올려 쓰지 않는다', () => {
  const item = sample();
  item.height = source(2.1);
  assert.equal(vworldGate(item)[0].reason, 'vworld_outside_settings_range');
  assert.equal(item.height.use, 2.1);
  item.height = source(2.2);
  assert.deepEqual(vworldGate(item), []);
});
