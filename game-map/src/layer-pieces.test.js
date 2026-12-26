// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { keepCuts, layerCuts, layerSteps } from './mapped/layer-pieces.js';
import { readJson } from './mapped/load-scene.js';

const road = i => ({ id: 'road/' + i, name: i % 7 ? '을지로 "3가" \\ ] } ,' : '', ring: Array.from({ length: 12 }, (_, k) => [i + k / 100, -k]), holes: i % 5 ? [] : [[[1, 2], [3, 4]]], attrs: { 이름: '길', 폭: i / 3, 없음: null } });
const layer = { schemaVersion: 1, layer: 'street', tile: '1_2', data: { lamps: [{ id: '등', point: [1, 2] }], roadSurfaces: Array.from({ length: 4000 }, (_, i) => road(i)), records: { 큰목록: Array.from({ length: 900 }, (_, i) => road(i)) }, empty: [], fences: Array.from({ length: 2000 }, (_, i) => road(i + 9)) } };
const bytes = new TextEncoder().encode(JSON.stringify(layer));

function walk(from) {
  const steps = layerSteps(from), parse = JSON.parse;
  let most = 0, turns = 0;
  JSON.parse = text => { most = Math.max(most, text.length); return parse(text); };
  try { for (;;) { const { done, value } = steps.next(); if (done) return { value, most, turns }; turns++; } } finally { JSON.parse = parse; }
}

test('나눠 읽은 층은 한 번에 읽은 층과 같다', () => {
  const { value, turns } = walk(keepCuts(bytes.slice(), layerCuts(bytes)));
  assert.deepEqual(value, readJson(bytes));
  assert.equal(JSON.stringify(value), JSON.stringify(layer));
  assert.ok(turns >= 5, `${turns}번 쉬었다`);
});

test('한 걸음에 읽는 글은 25만 자를 넘지 않는다. 목록이 아닌 것만 그대로 읽는다', () => {
  const kept = JSON.stringify(layer.data.records).length;
  assert.ok(walk(keepCuts(bytes.slice(), layerCuts(bytes))).most <= Math.max(250000, kept + 1000));
});

test('작업자가 자리를 알려 주지 않은 층과 작은 층은 한 번에 읽는다', () => {
  assert.deepEqual(walk(bytes), { value: readJson(bytes), most: bytes.length ? JSON.stringify(layer).length : 0, turns: 0 });
  const small = new TextEncoder().encode('{"layer":"edge","data":{"trees":[1,2]}}');
  assert.deepEqual(layerCuts(small), []);
  assert.deepEqual(walk(keepCuts(small, layerCuts(small))).value, { layer: 'edge', data: { trees: [1, 2] } });
});
