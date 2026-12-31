import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parts as thirteen } from '../frame-parts/parts.mjs';
import { items, itemsAt, judge, judgeMemory, memoryLimits, memoryTable, phone, redrawn, riverside } from './budget.mjs';

const sum = (list, key) => Math.round(list.reduce((all, item) => all + item[key], 0) * 10) / 10, still = { whole: { calls: 0, triangles: 0 }, share: 0 };
const inside = list => { const parts = Object.fromEntries(list.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length, low: 0, calls: item.calls / item.ids.length, triangles: item.triangles / item.ids.length }]))); Object.assign(parts.shadow, still); return parts; }, within = inside(items), beside = inside(riverside), frame = { calls: phone.calls, triangles: phone.triangles };

test('도심과 한강 모두 항목의 예산을 더하면 한 장의 예산과 같다', () => {
  for (const list of [items, riverside]) assert.deepEqual(['ms', 'goal', 'cpu', 'gpu', 'calls', 'triangles'].map(key => sum(list, key)), [phone.line, phone.goal, phone.cpu, phone.gpu, phone.calls, phone.triangles]);
  for (const item of [...items, ...riverside]) assert.equal(Math.round((item.cpu + item.gpu) * 10) / 10, item.ms, item.name);
});
test('기여도 분해의 열세 항목이 한 번씩 들어 있다', () => {
  assert.deepEqual(items.flatMap(item => item.ids).filter(id => id !== 'floor').sort(), thirteen.map(part => part.id).sort());
});
test('예산 안이면 통과하고 못 잰 항목이 있으면 통과하지 못한다', () => {
  assert.equal(judge({ total: 20, frame, parts: within }).ok, true);
  const { water, ...rest } = within, told = judge({ total: 18, frame, parts: rest });
  assert.equal(told.ok, false); assert.deepEqual(told.missing, ['물과 거울']);
  assert.equal(judge({ frame, parts: within }).ok, false);
});
test('20.000ms는 통과하고 20.001ms는 프레임과 그림자를 다시 그린 장 모두 불합격이다', () => {
  const at = total => judge({ total, frame, parts: within });
  assert.equal(at(20.000).ok, true);
  assert.equal(at(20.001).ok, false);

  const parts = { ...within, shadow: { ...within.shadow, share: .02 } };
  const withRedraw = redraw => judge({ total: 19, redraw, frame, parts });
  assert.equal(withRedraw(1).ok, true);
  const over = withRedraw(1.001);
  assert.equal(over.ok, false);
  assert.equal(over.late, 0);
  assert.ok(over.spike.by > 0);
});
test('항목의 시간과 신뢰구간도 반올림 전에 예산과 견준다', () => {
  const wall = low => judge({ total: 19, frame, parts: { ...within, walls: { ...within.walls, ms: 3.201, low } } });
  const over = wall(3.2005);
  assert.equal(over.ok, false);
  assert.deepEqual(over.over.map(({ name }) => name), ['벽과 지붕']);
  const warn = wall(3.2);
  assert.equal(warn.ok, true);
  assert.deepEqual(warn.warn.map(({ name }) => name), ['벽과 지붕']);
});
test('2026-12-28 아이폰 에어의 39.9ms는 불합격이고 넘은 항목이 큰 것부터 나온다', () => {
  const told = judge({ total: 39.9, parts: { ...within, walls: { ms: 6.1, low: 4.71 }, enemies: { ms: 5.65, low: 4.23 }, film: { ms: 3.24, low: 1.83 }, effects: { ms: 2.72, low: 1.39 }, ground: { ms: 2.24, low: .95 }, far: { ms: 1.63, low: .23 }, escort: { ms: 1.48, low: .14 } } });
  assert.equal(told.ok, false); assert.ok(Math.abs(told.late - 19.9) < 1e-9);
  assert.deepEqual(told.over.map(each => [each.name, each.by.toFixed(2)]), [['벽과 지붕', '2.90'], ['적과 잔해', '2.85']]);
  assert.deepEqual(told.warn.map(each => each.name), ['후처리', '하늘과 먼 배경', '땅과 도로, 다리', '호위전차', '폭발·연기·탄·파편']);
});
test('한강 옆에서는 벽, 땅, 나무의 몫을 물과 거울로 옮긴 표를 쓴다', () => {
  const row = item => [item.name, item.ms, item.cpu, item.gpu, item.goal, item.calls, item.triangles];
  assert.deepEqual(riverside.filter((item, i) => String(row(item)) !== String(row(items[i]))).map(row), [
    ['벽과 지붕', 2.4, .4, 2, 1.6, 55, 100_000], ['땅과 도로, 다리', 1.4, .3, 1.1, .9, 30, 70_000], ['나무와 거리 소품', .6, .2, .4, .4, 35, 60_000], ['물과 거울', 1.5, .3, 1.2, 1, 55, 110_000]]);
  assert.deepEqual([itemsAt(true), itemsAt(false)], [riverside, items]);
  assert.equal(judge({ total: 20, frame, parts: beside, river: true }).ok, true);
  assert.deepEqual(judge({ total: 20, frame, parts: beside }).crowded.map(({ name }) => name), ['물과 거울', '물과 거울']);
  assert.deepEqual(judge({ total: 20, frame, parts: within, river: true }).warn.map(({ name }) => name), ['벽과 지붕', '땅과 도로, 다리', '나무와 거리 소품'], '도심의 예산을 다 쓰면 한강에서는 넘는다');
});
test('그림자를 다시 그린 장은 65번, 14만 개로 따로 견주고, 100장에 5장부터 불합격이다', () => {
  const say = (more, redraw = 1, total = 19) => judge({ total, redraw, frame, parts: { ...within, shadow: { ...within.shadow, share: .04, whole: { calls: redrawn.calls, triangles: redrawn.triangles }, ...more } } });
  assert.equal(say({}).ok, true);
  assert.deepEqual(say({ whole: { calls: 66, triangles: 140_001 } }).crowded.map(({ name, what, by }) => [name, what, by]), [['그림자를 다시 그린 장', '드로우콜', 1], ['그림자를 다시 그린 장', '트리스', 1]]);
  assert.deepEqual(say({ calls: 36 }).crowded.map(({ name }) => name), ['그림자'], '나머지 장은 35번 그대로다');
  assert.equal(say({ share: .05 }).ok, false); assert.deepEqual(say({ share: .073 }).crowded, [{ name: '그림자를 다시 그린 장', what: '100장 가운데 장 수', budget: 5, count: 7.3, by: 2.3 }]);
  const slow = say({}, 1.5); assert.deepEqual([slow.ok, slow.late, slow.spike], [false, 0, { ms: 20.5, by: .5 }]);
  assert.equal(say({}, null).ok, false); assert.deepEqual(judge({ total: 19, frame, parts: { ...within, shadow: { ...within.shadow, share: .04 } } }).missing, ['그림자를 다시 그린 장의 시간']);
  assert.deepEqual(say({ share: undefined }).missing, ['그림자를 다시 그린 장의 몫']);
});
test('드로우콜과 트리스는 하나라도 상한을 넘으면 시간이 남아도 불합격이고, 못 세면 안 잼이다', () => {
  const say = (change, more = {}) => judge({ total: 10, frame: { ...frame, ...more }, parts: { ...within, ...change } });
  const calls = say({ walls: { ms: 1, low: 0, calls: 81, triangles: 1 } });
  assert.equal(calls.ok, false); assert.deepEqual(calls.crowded, [{ name: '벽과 지붕', what: '드로우콜', budget: 80, count: 81, by: 1 }]);
  assert.deepEqual(say({}, { calls: 361, triangles: 700_001 }).crowded.map(({ name, what, by }) => [name, what, by]), [['한 장', '드로우콜', 1], ['한 장', '트리스', 1]]);
  assert.deepEqual(say({ walls: { ms: 1, low: 0, calls: 5 } }).missing, ['벽과 지붕의 트리스']);
  const blind = judge({ total: 10, parts: within }); assert.equal(blind.ok, false); assert.deepEqual(blind.missing, ['한 장의 드로우콜', '한 장의 트리스']);
  assert.equal(say({ film: { ms: 1, low: 0, calls: 10, triangles: 12 } }).ok, true, '후처리에는 트리스의 상한이 없다');
  assert.equal(say({ hud: { ms: .1, low: 0, calls: 6, triangles: 0 } }).crowded[0].name, '건카메라·가림·HUD·소리', '한 줄로 묶인 셋은 합으로 견준다');
});
test('물리 메모리 예산은 기기별 최고치·안정 평균·증가량을 견주고, 웹/GPU 누락이나 0을 분명히 가린다', () => {
  assert.deepEqual(Object.keys(memoryLimits), ['iphone', 'ipad', 'desktop']);
  const fit = {
    iphone: { runPeak: { app: 120, web: 700, gpu: 600, total: 1400 }, steady: { total: 1250 }, growth: { total: 50 }, missing: [] },
    ipad: { runPeak: { app: 160, web: 1000, gpu: 700, total: 1700 }, steady: { total: 1550 }, growth: { total: 70 }, missing: [] },
    desktop: { runPeak: { app: 200, web: 1350, gpu: 950, total: 2300 }, steady: { total: 2100 }, growth: { total: -12 }, missing: [] },
  };
  for (const id of ['iphone', 'iphone-river', 'ipad', 'desktop']) {
    const key = id.replace(/-river$/, '');
    assert.equal(judgeMemory(id, fit[key]).ok, true, id);
  }
  const grown = { ...fit.iphone, growth: { total: 80 } };
  assert.equal(judgeMemory('iphone', grown).ok, false);
  assert.deepEqual(judgeMemory('iphone', grown).over.map(e => [e.key, e.by]), [['growth', 16]]);
  assert.equal(judgeMemory('iphone', grown, { long: true }).ok, true, '--long 은 96 MiB 까지 통과한다');
  assert.equal(judgeMemory('iphone', { ...fit.iphone, growth: { total: 97 } }, { long: true }).ok, false);

  const overAll = judgeMemory('iphone', { runPeak: { app: 160, web: 800, gpu: 700, total: 1660 }, steady: { total: 1400 }, growth: { total: 70 }, missing: [] });
  assert.equal(overAll.ok, false);
  assert.deepEqual(overAll.over.map(e => e.key), ['totalPeak', 'steadyTotal', 'webPeak', 'gpuPeak', 'appPeak', 'growth']);

  // web/gpu 누락 또는 0 값은 빠짐으로 표시되어야 한다
  const zeroWeb = judgeMemory('iphone', { runPeak: { app: 100, web: 0, gpu: 400, total: 500 }, steady: { total: 480 }, growth: { total: 0 }, missing: [] });
  assert.equal(zeroWeb.ok, false);
  assert.ok(zeroWeb.missing.includes('웹 프로세스 최고'));
  const missingGpu = judgeMemory('desktop', { runPeak: { app: 100, web: 600, gpu: null, total: 700 }, steady: { total: 680 }, growth: { total: 5 }, missing: ['gpu'] });
  assert.equal(missingGpu.ok, false);
  assert.ok(missingGpu.missing.includes('GPU 프로세스 최고'));
  assert.equal(judgeMemory('iphone', undefined).ok, false);

  const table = memoryTable('iphone', zeroWeb ? { ...fit.iphone, runPeak: { ...fit.iphone.runPeak, web: 0 } } : fit.iphone);
  assert.match(table, /물리 메모리 \(MiB\): 안 잼\(웹 프로세스 최고\)/);
  assert.match(table, /\| 웹 프로세스 최고 \| 0 \(안 잼\) \| 750 \| 안 잼 \|/);

  // 4B: runPeak 에는 web 이 있었으나 steady.web 이 null 인 경우도 안 잼으로 잡는다
  const deadSteadyWeb = judgeMemory('iphone', { runPeak: { app: 90, web: 500, gpu: 400, total: 990 }, steady: { app: 90, web: null, gpu: 405, total: 495 }, growth: { total: null }, missing: [] });
  assert.equal(deadSteadyWeb.ok, false);
  assert.ok(deadSteadyWeb.missing.includes('웹 프로세스 최고'));
});
