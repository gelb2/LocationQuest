// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { deckMarks } from './mapped/deck-marks.js';
import { footwayPaint, paintLine } from './world-real/roads.js';

const box = (w, n, e, s) => [[w, n], [e, n], [e, s], [w, s], [w, n]];
const long = path => path.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - path[i][0], z - path[i][1]), 0);
const stretch = (widthM, ...path) => ({ widthM, stops: [0, 0], path });

test('같은 상판을 두 번 잰 차선 줄기와 가로지르는 줄기는 하나만 남긴다', () => {
  const main = stretch(40, [0, 0], [600, 0]), twin = stretch(40, [20, 1], [500, 1]), across = stretch(48, [300, -30], [300, 30]), end = stretch(12, [640, -20], [640, 20]);
  assert.deepEqual(deckMarks([twin, across, main, end]), [main]);
});

test('긴 줄기 밖으로 이어지는 부분과 나란한 다른 차도는 남긴다', () => {
  const main = stretch(20, [0, 0], [600, 0]), further = stretch(20, [500, 0], [700, 0]), side = stretch(8, [0, 20], [150, 20]);
  const kept = deckMarks([main, further, side]);
  assert.equal(kept.length, 3);
  assert.equal(kept[0], main);
  assert.ok(Math.abs(long(kept[1].path) - 100) < 4 && kept[1].path.at(-1)[0] === 700);
  assert.equal(kept[2], side);
});

test('나란한 상판의 짧고 넓은 차도는 길고 좁은 옆 갈래보다 먼저 남고, 휘어 가는 줄기는 가운데가 끊기지 않는다', () => {
  // 성산대교 북쪽: 폭 33.6m의 짧은 차도 위로 폭 9.3m의 긴 갈래가 들어온다.
  const wide = stretch(33.6, [0, 0], [46, 0]), branch = stretch(9.3, [30, 0], [218, 0]), kept = deckMarks([branch, wide]);
  assert.equal(kept[0], wide);
  assert.ok(long(kept[1].path) < 180 && long(kept[1].path) > 160);
  // 워커힐교: 이어지는 줄기가 35도로 휘었다가 돌아온다.
  const main = stretch(20, [0, 0], [500, 0]), bend = stretch(20, [502, 0], [520, 0], [532, 8.4], [560, 8.4]);
  assert.deepEqual(deckMarks([main, bend]), [main, bend]);
});

test('차로 하나가 안 되는 폭의 줄기는 그리지 않고, 줄기가 없으면 빈 목록이다', () => {
  assert.deepEqual(deckMarks([stretch(1.7, [0, 0], [13, 0])]), []);
  assert.deepEqual(deckMarks(undefined), []);
});

test('측량한 차선은 인도 안에서 끊기고, 인도와 겹친 차도와 횡단보도에서는 이어진다', () => {
  const street = { roadSurfaces: [{ role: 'sidewalk', ring: box(20, -5, 60, 5), holes: [] }, { role: 'carriageway', ring: box(40, -5, 50, 5), holes: [] }], crosswalks: [{ ring: box(55, -5, 60, 5), holes: [] }] };
  const off = footwayPaint(street), spans = [], batch = { triangle: (...corners) => spans.push(corners.map(([x]) => x)), edges() {} };
  assert.equal(footwayPaint(street), off);
  paintLine(batch, [[0, 0], [80, 0]], () => 0, .15, undefined, off);
  const painted = x => spans.some(xs => Math.min(...xs) <= x && Math.max(...xs) >= x);
  assert.deepEqual([10, 19, 21, 30, 39, 41, 49, 52, 56, 70].map(painted), [true, true, false, false, false, true, true, false, true, true]);
  // 인도에 닿지 않는 점선은 자르기 전과 같은 삼각형이다.
  const whole = [], cut = [], line = [[0, 0], [17, 0]], keep = list => ({ triangle: (...corners) => list.push(corners), edges() {} });
  paintLine(keep(whole), line, () => 0, .15, [3, 8]);
  paintLine(keep(cut), line, () => 0, .15, [3, 8], off);
  assert.deepEqual(cut, whole);
});
