// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 한 번도 열리지 않은 구간은 표의 맨 위에 `안 잼`으로 남고, 나머지가 모두 빨라도 합격이 아니다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { doorNames, judgeSections } from '../../game-map/src/cheat/stress-judge.js';
import { menuSections } from '../../game-map/src/cheat/stress-menus.js';
import { stressSheet } from './stress-sheet.mjs';

const gaps = Float64Array.from(Array(200).fill(16)), zero = new Float64Array(200), data = { gaps, works: zero, draws: zero, calls: zero, triangles: zero };
const laps = (name, kind, edge = false) => [0, 1, 2].map(i => ({ name, kind, edge, from: i * 30, to: i * 30 + 30 }));

test('한 번도 재지 못한 구간은 안 잼이고 표의 맨 위에 온다', () => {
  const asked = [{ name: '탑뷰', kind: '시점' }, { name: '건카메라가 비춘 동안', kind: '화면' }, { name: '멈춤 화면', kind: '멈춤' }, { name: '멈춤 화면 여는 순간', kind: '멈춤' }];
  const found = judgeSections(data, [...laps('탑뷰', '시점'), ...laps('멈춤 화면 여는 순간', '멈춤', true)], 60, asked);
  assert.deepEqual(found.sections.map(({ name, verdict, times, frames, fps }) => [name, verdict, times, frames, fps]), [['건카메라가 비춘 동안', '안 잼', 0, 0, null], ['멈춤 화면', '안 잼', 0, 0, null], ['탑뷰', '통과', 3, 90, 62.5]]);
  assert.equal(found.slowest.name, '탑뷰');
  const lines = stressSheet({ 'FPS 표시': '켬', fps: { screen: 60, ours: 62.5, pairs: 30, apart: false }, ...found, floor: 60, passed: false }).split('\n');
  assert.equal(lines[0], 'FPS 표시: 켬 · 화면에 나온 숫자 60 · 같은 때 우리가 잰 숫자 62.5 (30번 견줌)');
  assert.equal(lines[2], '안 잰 구간 2개: 건카메라가 비춘 동안, 멈춤 화면');
  const table = lines.slice(lines.findIndex(line => line.startsWith('| 구간 |')) + 2);
  assert.deepEqual(table.slice(0, 3).map(line => line.split(' | ').slice(0, 4)), [['| 건카메라가 비춘 동안', '화면', '안 잼', '—'], ['| 멈춤 화면', '멈춤', '안 잼', '—'], ['| 탑뷰', '시점', '통과', '62.5']]);
});
test('하나도 재지 못했으면 모두 안 잼이고 가장 느린 구간이 없다', () => {
  const { sections, slowest } = judgeSections(data, [], 60, menuSections);
  assert.equal(slowest, undefined);
  assert.equal(sections.length, menuSections.length);
  assert.ok(sections.every(each => each.verdict === '안 잼'));
});
test('메뉴마다 여는 순간, 연 동안, 닫는 순간을 재야 한다', () => {
  assert.equal(menuSections.length, Object.keys(doorNames).length * 3 + 1);
  for (const name of ['도구 연 동안', '큰 지도 여는 순간', '멈춤 화면', '멈춤 화면 닫는 순간', '열람 기록 연 동안', '표적 바꾸는 순간']) assert.ok(menuSections.some(each => each.name === name), name);
});
