// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { lowRails, tankHeight } from '../tools/low-rails.mjs';
import { fallLinks, lowLinks, onlyLinks, withoutLowLinks } from '../tools/low-links.mjs';
import { decodeRoads } from './battle/navigation-data.js';
import { fallWatch, known, live, liveFalls, lowRoads, newFall, pauseWatch, worse } from '../../verification/drive/low-roads.mjs';

/** 남북으로 놓인 폭 10m 고가 선로. 상판 두께는 1.8m다. */
const rail = y => ({ kind: 'viaduct', rail: 1, p: [[-500, -10000, 500, -10000, y * 100, 0], [-500, 10000, 500, 10000, y * 100, 0]] });
const across = [[-40, 0], [40, 0]], flat = () => 0;

test('고가 선로 밑의 틈이 전차 높이보다 낮은 길만 막는다', () => {
  assert.equal(lowRails([rail(tankHeight + 1.8 - .1)])(...across, flat), true);
  assert.equal(lowRails([rail(tankHeight + 1.8 + .1)])(...across, flat), false);
  assert.equal(lowRails([rail(8)])([20, 0], [60, 0], flat), false, '옆을 지나는 길은 그대로다');
  assert.equal(lowRails([])(...across, flat), false);
});

test('건널목, 선로 위를 넘는 도로 고가, 길이 내려간 밑은 막지 않는다', () => {
  assert.equal(lowRails([rail(1)])(...across, flat), false, '선로가 땅과 같은 높이다');
  assert.equal(lowRails([rail(8)])(...across, () => 16), false, '길이 선로 위로 넘어간다');
  assert.equal(lowRails([rail(8)])(...across, x => Math.abs(x) < 10 ? -4 : 0), false, '길이 밑으로 파여 틈이 10.2m다');
  assert.equal(lowRails([rail(20), rail(8)])(...across, flat), true, '겹친 두 선로는 낮은 쪽을 본다');
});

test('적어 둔 낮은 이음만 빼고, 도로망에 없는 이음이 적혀 있으면 멈춘다', () => {
  const nodes = [0, 0, 10, 0, 20, 0], links = [0, 1, 0, 1, 2, 3];
  assert.deepEqual(withoutLowLinks(nodes, links, [['고가', 1, [10, 0], [0, 0]]], []), [1, 2, 3], '적은 방향과 상관없이 뺀다');
  assert.throws(() => withoutLowLinks(nodes, links, [['고가', 1, [0, 0], [20, 0]]], []), /도로망에 없는 이음/);
});

test('서울 도로망에는 적어 둔 낮은 이음과 떨어지는 이음이 하나도 없다', () => {
  const { nodes, links } = decodeRoads(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url))));
  for (const link of [...lowLinks, ...fallLinks]) assert.throws(() => withoutLowLinks(nodes, links, [link], []), /도로망에 없는/, link[0]);
});

test('상판이 겹친 자리를 가로지르는 긴 이음은 적어 둔 것만 남기고, 적어 둔 것이 없으면 멈춘다', () => {
  const nodes = [0, 0, 0, 200, 10, 200, 0, 90, 50, 0, 50, 200, 0, 150], links = [0, 1, 0, 0, 2, 0, 3, 6, 0, 4, 5, 0], only = [{ name: '겹친 곳', z: 100, x: [-20, 20], keep: [[[0, 200], [0, 0]]] }];
  assert.deepEqual(withoutLowLinks(nodes, links, [], only), [0, 1, 0, 3, 6, 0, 4, 5, 0], '비스듬한 이음 하나만 빠진다');
  assert.throws(() => withoutLowLinks(nodes, links, [], [{ ...only[0], keep: [[[0, 0], [9, 9]]] }]), /도로망에 없는 이음/);
  const { nodes: X, links: L } = decodeRoads(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url))));
  assert.deepEqual(withoutLowLinks(X, L, [], onlyLinks), [...L], '서울 도로망은 이미 뺀 것이다');
});

test('머리 위 틈을 4m 아래와 전차 높이 아래로 나눠 센다', () => {
  // 0~20m 는 밑면이 3m 위, 40~60m 는 6m 위, 80m 부터는 12m 위에 있는 상판 밑이다.
  const over = x => x < 20 ? [4.8] : x >= 40 && x < 60 ? [7.8] : x >= 80 ? [13.8] : [], points = [[0, 0], [100, 0]];
  const { under4, under9, spots } = lowRoads(points, x => [0, ...over(x)]);
  assert.deepEqual([under4, under9, spots.length], [20, 40, 2]);
  assert.deepEqual(lowRoads(points, x => [x / 20, 40]).spots, [], '비탈을 따라 올라간다');
});

test('합계가 늘지 않아도 4m 아래가 늘거나 새 자리가 생기면 나빠진 것이다', () => {
  const [under4, under9] = live['짧은 길'], [x, z] = known[0], same = { under4, under9, spots: [{ x, z, gap: 2.8 }] };
  assert.deepEqual(worse('짧은 길', same), []);
  assert.equal(worse('짧은 길', { ...same, under4: under9 }).length, 1);
  assert.equal(worse('짧은 길', { ...same, spots: [{ x: x + 500, z, gap: 1.3 }] }).length, 1);
  assert.equal(worse('짧은 길', { ...same, spots: [{ x: x + 500, z, gap: 6 }] }).length, 0);
});

test('떨어지기 시작한 자리와 0.5m 넘게 떨어진 높이를 적는다', () => {
  const watch = fallWatch();
  for (const [x, y, falling] of [[0, 10, false], [1, 9.8, true], [2, 8, true], [3, 6.7, false], [4, 6.7, false], [5, 6, true], [6, 5.4, false]]) watch.step(x, y, 0, falling);
  watch.step(7, 5.3, 0, true); watch.step(8, 5, 0, false);
  assert.deepEqual(watch.falls.map(({ x, metres }) => [x, metres.toFixed(1)]), [[1, '3.3'], [5, '1.3']], '0.4m 턱은 적지 않는다');
});

test('운영에 없던 자리에서 1.5m 넘게 떨어질 때만 실패로 센다', () => {
  const [[x, z]] = liveFalls;
  assert.equal(newFall({ x: x + 20, z, metres: 3.8 }), false);
  assert.equal(newFall({ x: x + 200, z, metres: 3.8 }), true);
  assert.equal(newFall({ x: x + 200, z, metres: 1.4 }), false);
});

test('남은 길을 3m 줄이는 데 5초 넘게 걸린 자리를 적는다', () => {
  const watch = pauseWatch(0);
  for (const [x, left, now] of [[0, 100, 0], [4, 96, 1], [8, 92, 5], [6, 94, 9], [7, 93, 12]]) watch.step(x, 0, left, now);
  assert.equal(watch.pauses.length, 0, '아직 빠져나오지 않았다');
  assert.equal(watch.step(7, 0, 93, 13), 8, '못 줄인 시간');
  watch.step(12, 0, 88, 14);
  assert.deepEqual(watch.pauses, [{ x: 8, z: 0, seconds: 9 }]);
});
