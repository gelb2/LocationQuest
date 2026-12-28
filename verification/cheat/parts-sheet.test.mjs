// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import test from 'node:test';
import { analyse } from '../../game-map/src/cheat/parts/fit.js';
import { laps } from '../../game-map/src/cheat/parts/plan.js';
import { partsSheet, solved } from './parts-sheet.mjs';

const ids = ['1', '2', '3', '4'], cost = { 1: 2, 2: 6, 3: 4, 4: 0 };
/** 한 항목이 정한 만큼 드는 가짜 결과. 끄지 못한 항목 하나를 더 둔다. */
function given(more) {
  const spans = [...laps(ids, 2), ...laps(ids, 3)].flat().map((plan, i) => {
    const ms = 20 + ids.reduce((sum, id) => sum + (plan.off.includes(id) ? 0 : cost[id]), 0) + (i * 7 % 5 - 2) * .05;
    return { ...plan, at: i * 2.6, frames: 60, mean: ms, p95: ms + 3, cpu: 8, calls: 300 - plan.off.length, triangles: 1200000, capped: false };
  });
  return { format: 'lq-frame-parts/1', complete: true, build: 'h5', commit: 'abc', picture: [1, 1], scene: { view: '기본', dist: 34, pitch: .36, fell: 40 }, spans, heat: { first: '보통', last: '조금', list: [{ at: 0, heat: '보통' }, { at: 90, heat: '조금' }] },
    rows: [...ids.map(id => ({ id, name: '항목' + id, hidden: 3 })), { id: '5', name: '항목5', hidden: 0, state: '끄지 못함' }], ...more };
}

test('원자료를 다시 풀어 큰 차례로 적는다', () => {
  const report = solved(given());
  assert.deepEqual(report.rows.slice(0, 3).map(({ rank, id }) => [rank, id]), [[1, '2'], [2, '3'], [3, '1']]);
  for (const { id, fit } of report.rows.slice(0, 3)) assert.ok(Math.abs(fit.ms - cost[id]) < .3, id + ' ' + JSON.stringify(fit));
  const sheet = partsSheet(given()), rows = sheet.split('\n').filter(line => /^\| (?:\d+|—) \| \d/.test(line));
  assert.equal(rows.length, 5);
  assert.match(rows[0], /항목2/);
  assert.match(rows.at(-1), /항목5 \| — .*끄지 못함/);
  assert.match(sheet, /막힌 곳 그래픽 칩/);
  assert.match(sheet, /보통 → 조금 · 0초 보통, 90초 조금/);
});
test('거리 단계를 바꾸는 항목을 쟀으면 바뀐 수와 두 벌로 그린 장의 드로우콜을 적는다', () => {
  const lod = (n, calls) => ({ changed: { enemies: n, wrecks: n * 2 }, levels: { enemies: [1, 2, 3], wrecks: [4, 0, 6] }, twice: { frames: n, meshes: n ? 40 : null, most: n ? 50 : 0, calls: n ? calls : null, callsMost: n ? calls + 9 : 0 }, plain: { frames: 60 - n, calls: 300 } });
  const report = given(), half = 'enemies.half';
  for (const span of report.spans) { span.off = span.off.map(id => id === '4' ? half : id); span.counts = { lod: lod(span.off.includes(half) ? 6 : 0, 420) }; }
  report.rows[3] = { ...report.rows[3], id: half };
  const text = partsSheet(report), alone = report.spans.filter(({ kind, off }) => kind === 'one' && off[0] === half).length;
  assert.match(text, /\| 모두 켬 \| 0 · 0 \| 0 \/ \d+ \| — \(0\) \| — \(0\) \| 300 \| 1 \/ 2 \/ 3 \| 4 \/ 0 \/ 6 \|/);
  assert.ok(text.includes(`| enemies.half 항목4 | ${6 * alone} · ${12 * alone} | ${6 * alone} / ${60 * alone} | 40 (50) | 420 (429) | 300 |`), text);
  assert.doesNotMatch(partsSheet(given()), /거리 단계/, '셈이 없는 옛 결과');
});
test('시작하지 못한 결과는 까닭을 적는다', () => {
  const lines = partsSheet({ 'FPS 표시': '꺼져 있음', fps: { screen: null, ours: null, pairs: 0, apart: false }, complete: true, problem: 'FPS 표시가 꺼져 있음', rows: [], spans: [], scene: {} }).split('\n');
  assert.equal(lines[0], 'FPS 표시: 꺼져 있음 · 견준 숫자 없음');
  assert.match(lines[2], /FPS 표시가 꺼져 있음/);
  assert.match(partsSheet(given()), /^FPS 표시: 기록 없음\n/, '표시를 보지 않던 앞의 결과');
  assert.match(partsSheet({ complete: true, problem: '없는 스위치 99', rows: [], spans: [], scene: {} }), /없는 스위치 99/);
});

test('시점이 바뀌면 잔해와 적 수를 넣어 앱과 같은 값을 구하고 원본을 보존한다', () => {
  const report = given({
    scene: { view: '움직이는 전투', dist: 100, pitch: .6, legs: [{ name: '앞' }], fell: 40 },
    fit: { r2: 0.1, residual: 99, beside: { fake: { ms: 9 } } },
  });
  report.spans = report.spans.map((span, i) => {
    const wrecks = 80 + (i % 7) * 10 + (span.off.includes('2') ? 15 : 0);
    const foes = 10 + (i % 5) * 4 + (span.off.includes('1') ? 6 : 0);
    const mean = +(span.mean + (wrecks - 110) * 0.05 + (foes - 18) * 0.12).toFixed(2);
    return { ...span, mean, wrecks, foes, phases: { 앞: { mean } } };
  });
  const snapshot = structuredClone(report);
  const items = report.rows;
  const expected = analyse(report.spans, items, ['wrecks', 'foes']);
  const withoutBeside = analyse(report.spans, items, []);
  const actual = solved(report);

  assert.deepEqual(actual.fit, expected.fit);
  assert.deepEqual(actual.rows, expected.rows);
  assert.notDeepEqual(actual.fit, withoutBeside.fit);
  assert.ok(actual.fit.beside.wrecks && actual.fit.beside.foes);
  assert.deepEqual(report, snapshot);
});

test('시점을 고정하면 이동 계획과 지난 결과가 있어도 적과 잔해 수를 넣지 않는다', () => {
  const report = given({
    scene: { view: '움직이는 전투', dist: 100, pitch: .6, legs: [{ name: '앞' }], fell: 40 },
    fit: { r2: 0.1, residual: 99, beside: { wrecks: { ms: 5 } } },
  });
  report.spans = report.spans.map((span, i) => ({ ...span, wrecks: 80 + (i % 7) * 10, foes: 10 + (i % 5) * 4 }));
  const items = report.rows;
  const expected = analyse(report.spans, items, []);
  const actual = solved(report);

  assert.deepEqual(actual.fit, expected.fit);
  assert.deepEqual(actual.fit.beside, {});
});

test('이동 중 수가 바뀌는 항목만 회귀식에 들어간다', () => {
  const report = given();
  report.spans = report.spans.map((span, i) => {
    const wrecks = 80 + (i % 7) * 10;
    const mean = +(span.mean + (wrecks - 110) * 0.05).toFixed(2);
    return { ...span, mean, wrecks, foes: 20, phases: { 앞: { mean } } };
  });
  const items = report.rows;
  const expected = analyse(report.spans, items, ['wrecks', 'foes']);
  const actual = solved(report);

  assert.deepEqual(actual.fit, expected.fit);
  assert.ok(actual.fit.beside.wrecks);
  assert.equal(actual.fit.beside.foes, undefined);
});

test('모두 끈 차례를 복원하고 해당 구간이 없으면 행 순서를 따른다', () => {
  const report = given();
  report.spans = report.spans.map(span => ({
    ...span,
    mean: +(span.mean + (span.off.includes('1') && span.off.includes('3') ? 3.5 : 0)).toFixed(2),
  }));
  const rankedRows = [report.rows[1], report.rows[2], report.rows[0], report.rows[3], report.rows[4]];
  const reordered = { ...report, rows: rankedRows };
  const snapshot = structuredClone(reordered);

  const actual = solved(reordered);
  assert.deepEqual(actual.fit.pairs[0]?.pair, ['1', '3']);
  assert.deepEqual(reordered, snapshot);

  const withoutAll = { ...reordered, spans: reordered.spans.filter(span => span.kind !== 'all') };
  const expectedFallback = analyse(withoutAll.spans, rankedRows, []);
  assert.deepEqual(solved(withoutAll).fit, expectedFallback.fit);
  assert.deepEqual(solved(withoutAll).fit.pairs[0]?.pair, ['3', '1']);
});

test('중단된 측정의 항목 이름과 재지 못한 이유를 남긴다', () => {
  const report = given({
    complete: false,
    stopped: '도중에 멈춤',
    rows: [
      ...ids.map(id => ({ id, ...(id === '1' ? { label: '라벨1' } : { name: '항목' + id }), hidden: 3, state: '쟀음' })),
      { id: '5', name: '항목5', hidden: 0, state: '끄지 못함' },
      { id: '6', name: '항목6', hidden: 0, state: '이 판에는 없음', absent: true },
      { id: '7', name: '항목7', hidden: 0, state: '단계 없음', absent: true },
      { id: '8', name: '항목8', hidden: 0, state: '건물 없음', absent: true },
    ],
  });
  report.spans = report.spans.filter(span => span.kind !== 'all');
  const actual = solved(report);

  assert.equal(actual.complete, false);
  assert.equal(actual.stopped, '도중에 멈춤');
  assert.equal(actual.rows.find(row => row.id === '1')?.name, '라벨1');
  for (const [id, state] of [['5', '끄지 못함'], ['6', '이 판에는 없음'], ['7', '단계 없음'], ['8', '건물 없음']]) {
    const row = actual.rows.find(each => each.id === id);
    assert.equal(row?.state, state);
    assert.equal(row?.absent, true);
  }
  const empty = { complete: true, problem: '없는 스위치 99', spans: [], rows: [] };
  assert.equal(solved(empty), empty);
});
