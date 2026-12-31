import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECONDARY_IDS } from '../../game-mode/src/weapons/catalog.js';
import { floorOf } from '../../verification/test-gate/rules.mjs';
import { stressSheet } from '../../verification/cheat/stress-sheet.mjs';
import { battleStats, doorNames, endsOf, filledRows, judgeSections, openOverlap, openSpans, sliceStats, stopped, stressRows, weighed } from './cheat/stress-judge.js';

const data = gaps => ({ gaps: Float64Array.from(gaps), works: Float64Array.from(gaps, gap => gap / 2), draws: Float64Array.from(gaps, gap => gap / 4), calls: Uint32Array.from(gaps, () => 300), triangles: Uint32Array.from(gaps, () => 1e6) });

test('구간의 초당 장수와 늦은 장을 센다', () => {
  const found = sliceStats(data([...Array(90).fill(16), ...Array(8).fill(40), 60, 100]), 0, 100);
  assert.deepEqual([found.frames, found.over34, found.over50, found.max, found.calls], [100, 10, 2, 100, 300]);
  assert.deepEqual([found.work, found.draw], [+(found.mean / 2).toFixed(1), +(found.mean / 4).toFixed(1)]);
  assert.equal(found.fps, +(100000 / (90 * 16 + 320 + 160)).toFixed(1));
  assert.equal(sliceStats(data([]), 0, 0).fps, null);
});
test('처음과 마지막 구간은 겹치지 않는다', () => {
  const { gaps } = data(Array(300).fill(100)); // 30초
  const { first, last } = endsOf(gaps, 0, 300);
  assert.ok(first[1] <= last[0]);
  const long = endsOf(data(Array(1200).fill(100)).gaps, 0, 1200);
  assert.deepEqual([long.first, long.last], [[0, 300], [900, 1200]]);
});
test('무기와 타격마다 행이 있고 한 번도 쏘지 않은 것은 실패다', () => {
  for (const id of ['main', 'pod', ...SECONDARY_IDS, 'escortDeploy', 'iffSpoof', 'cruiseSalvo', 'rodsFromGod', 'precisionStrike', 'deck', 'view', 'hide']) assert.ok(stressRows.some(row => row.id === id), id);
  const counts = Object.fromEntries(stressRows.map(row => [row.id, 3]));
  assert.deepEqual(filledRows(counts).missing, []);
  delete counts.losat;
  assert.equal(filledRows(counts).missing.length, 1);
});
test('화면을 여닫는 단추마다 행이 있고, 눌러도 듣지 않았으면 센 수가 있어도 실패다', () => {
  for (const id of [...Object.keys(doorNames).flatMap(id => [id + '-open', id + '-shut']), 'target', 'gunCamera']) assert.ok(stressRows.some(row => row.id === id && row.kind === '단추'), id);
  const counts = Object.fromEntries(stressRows.map(row => [row.id, 3])), { rows, missing } = filledRows(counts, undefined, { faults: { 'map-shut': '눌러도 그대로' }, notes: { iffSpoof: '가려진 단추 2번' } });
  assert.deepEqual(missing, ['큰 지도 닫기']);
  assert.equal(rows.find(row => row.id === 'map-shut').why, '눌러도 그대로');
  assert.deepEqual([rows.find(row => row.id === 'iffSpoof').verdict, rows.find(row => row.id === 'iffSpoof').why], ['통과', '가려진 단추 2번']);
});
/** `list` 는 [이름, 한 장의 ms, 장 수, 종류, 멈추고 잇는 순간인지] 이다. */
function measured(list) {
  const gaps = [], spans = openSpans(() => gaps.length);
  for (const [name, gap, count, kind = '시점', edge] of list) { spans.begin(name, kind, edge); gaps.push(...Array(count).fill(gap)); spans.end(name); }
  return { data: data(gaps), spans };
}
test('떨어진 바퀴의 장을 이어 구간마다 판정하고 가장 느린 구간을 고른다', () => {
  const lap = [['탑뷰', 24, 40], ['큰 지도 여는 순간', 26, 25], ['낮고 가까이', 16, 50]], { data: all, spans } = measured([...lap, ...lap, ...lap]);
  const { sections, slowest } = judgeSections(all, spans.spans, floorOf('ios-device'));
  assert.deepEqual(sections.map(({ name, frames, times, verdict }) => [name, frames, times, verdict]), [['탑뷰', 120, 3, '통과'], ['큰 지도 여는 순간', 75, 3, '방어선 밑'], ['낮고 가까이', 150, 3, '통과']]);
  assert.deepEqual(slowest, { name: '큰 지도 여는 순간', fps: 38.5, p95: 26, max: 26, frames: 75, times: 3, verdict: '방어선 밑' });
  assert.deepEqual(judgeSections(all, spans.spans, floorOf('tauri')).sections.map(each => each.verdict), ['방어선 밑', '방어선 밑', '통과']);
});
test('방어선은 휴대폰 25ms, 60Hz 화면에서는 배포 관문과 같은 16.8ms 다', () => {
  const verdict = (gap, floor) => { const { data: all, spans } = measured([['가', gap, 30], ['가', gap, 30], ['가', gap, 30]]); return judgeSections(all, spans.spans, floor).sections[0].verdict; };
  assert.deepEqual([verdict(25, 40), verdict(25.03, 40), verdict(16.7, 60), verdict(16.9, 60)], ['통과', '방어선 밑', '통과', '방어선 밑']);
});
test('몇 장 되지 않는 구간은 판정하지 않고, 가장 느린 구간으로도 고르지 않는다', () => {
  const lap = [['탑뷰', 16, 60]], { data: all, spans } = measured([...lap, ['잠깐', 80, 5], ...lap, ...lap, ['두 번', 50, 90], ['두 번', 50, 90]]);
  assert.deepEqual(spans.thin, ['잠깐', '두 번']);
  const { sections, slowest } = judgeSections(all, spans.spans, 40);
  assert.deepEqual(sections.map(each => each.verdict), ['통과', '장 모자람', '장 모자람']);
  assert.equal(slowest.name, '탑뷰');
  assert.equal(judgeSections(all, [], 40).slowest, undefined);
});
test('전투의 값은 멈춘 장을 빼고 세고, 멈추고 잇는 순간은 가장 긴 장만 보탠다', () => {
  const { data: all, spans } = measured([['탑뷰', 20, 50], ['여는 순간', 60, 1, stopped, true], ['여는 순간 뒤', 8, 40, stopped, true], ['멈춤 화면', 90, 2, stopped], ['닫는 순간', 30, 10, stopped, true], ['탑뷰', 20, 50]]);
  const whole = battleStats(all, spans.spans, 0, all.gaps.length);
  assert.deepEqual([whole.frames, whole.fps, whole.max], [100, 50, 60], '멈춤 화면이 열린 동안의 긴 장은 전투의 값이 아니다');
  assert.equal(battleStats(all, spans.spans, 0, 50).max, 20);
  assert.equal(battleStats(all, spans.spans, 52, 80).fps, null);
  assert.deepEqual(judgeSections(all, spans.spans, 40).edges.map(({ name, max }) => [name, max]), [['여는 순간', 60], ['여는 순간 뒤', 8], ['닫는 순간', 30]]);
});
test('FPS 표시 바로 다음 줄은 가장 느린 구간이다', () => {
  const lap = [['탑뷰', 24, 40], ['한 바퀴', 30, 40]], { data: all, spans } = measured([...lap, ...lap, ...lap]);
  const sheet = stressSheet({ ...judgeSections(all, spans.spans, 40), floor: 40, passed: false, ...filledRows({}) });
  assert.match(sheet.split('\n')[2], /^가장 느린 구간: 한 바퀴 · 초당 33\.3장\(방어선 40\) · p95 30ms · 가장 긴 장 30ms · 3번에 120장 · 방어선 밑$/);
  assert.ok(sheet.indexOf('| 한 바퀴 |') < sheet.indexOf('| 탑뷰 |'), '느린 구간부터 적는다');
});
test('같은 순간에 겹친 수의 최대와 이름을 남긴다', () => {
  const overlap = openOverlap();
  overlap.mark('주포', 1); overlap.mark('주행', 5); overlap.step(.5);
  overlap.mark('붕괴', 3); overlap.step(2); overlap.step(4);
  assert.equal(overlap.result.most, 2);
  assert.deepEqual(overlap.result.names, ['주포', '주행']);
  assert.equal(overlap.result.at, .5);
});
test('뺀 구간은 앞뒤의 그대로인 구간과 견준다', () => {
  const frame = mean => ({ mean, work: mean / 2, draw: mean / 4, fps: 1000 / mean, calls: 400 });
  const [row] = weighed([{ id: 'base', name: '그대로', frame: frame(20) }, { id: 'smoke', name: '연기', frame: frame(15) }, { id: 'base', name: '그대로', frame: frame(22) }]);
  assert.deepEqual([row.base.mean, row.saved.mean, row.saved.work], [21, 6, 3]);
});
