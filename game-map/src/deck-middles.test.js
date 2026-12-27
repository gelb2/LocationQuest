// 정본: [고가도로와 다리](../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carryOver, facing, middled } from '../tools/geography/deck-middles.mjs';

/** 동쪽으로 뻗은 상판을 3m마다 잰 줄. `at`은 몇 번째 줄인지 받아 `[low, high]`를 돌려준다. */
const measured = (count, at, rest = {}) => Array.from({ length: count }, (_, i) => { const [low, high] = at(i) ?? []; return { p: [i * 3, 0], d: [1, 0], two: true, mid: 0, share: .5, low, high, ...rest }; });
/** 노란 선의 자리. 양방향이면 한가운데, 한 방향이면 왼쪽 끝이다. */
const yellow = row => row.left ? row.low : (row.low + row.high) / 2;
const steps = rows => Math.max(...rows.slice(1).map((row, i) => Math.abs(yellow(row) - yellow(rows[i]))));

test('연결로가 붙어 상판이 한쪽으로 넓어져도 두 방향의 중앙선은 본선과 나란히 이어진다', () => {
  // 폭 30m인 상판의 120~180m 자리에 오른쪽으로 연결로 12m가 붙는다. 상판 가운데로 정하면 중앙선이 6m 옮겨 간다.
  const rows = middled(measured(100, i => [-15, i >= 40 && i < 60 ? 27 : 15]));
  for (const row of rows) assert.ok(Math.abs(yellow(row)) < .01, `${row.p[0]}m: ${yellow(row)}`);
  assert.deepEqual([rows[50].low, rows[50].high, rows[50].split], [0, 27, true]);
  // 마주 오는 쪽도 같은 중앙선에서 시작해 왼쪽 난간까지 간다.
  const other = facing(rows).filter(Boolean);
  assert.ok(other.length > 19 && other.every(({ d, low, high }) => d[0] === -1 && Math.abs(low) < .01 && Math.abs(high - 15) < .01));
});

test('한 방향 상판의 노란 선은 폭이 바뀌어도 왼쪽 난간 곁에 머문다', () => {
  const rows = middled(measured(80, i => [i >= 30 && i < 45 ? -9 : -5, 7], { two: false }));
  assert.ok(steps(rows) < .1 && rows.every(({ left, low }) => left && Math.abs(low + 5) < .1));
});

test('너무 넓게 재어진 자리는 앞뒤 90m 안에 잰 폭이 있을 때만 이어 쓴다', () => {
  const short = middled(measured(60, i => i >= 20 && i < 40 ? undefined : [-10, 10])), broad = middled(measured(100, i => i >= 20 && i < 70 ? undefined : [-10, 10]));
  assert.ok(short.every(row => row && Math.abs(row.high - 10) < .01));
  assert.equal(broad[45], undefined);
});

test('줄기를 끊는 자리에서 다음 줄기는 앞 줄기의 노란 선에서 시작한다', () => {
  const [one] = middled(measured(1, () => [-5, 7], { two: false })), wide = { ...one, high: 12, p: [3, 0] };
  assert.deepEqual([carryOver(one, wide).low, carryOver(one, wide).high], [-5, 12]);
  const [both] = middled(measured(1, () => [-10, 10])), after = { ...one, p: [3, 0], low: -10.2, high: 10.2 };
  assert.deepEqual([carryOver(both, after).two, carryOver(both, after).center], [false, 0]);
  // 한가운데가 1m 넘게 다르면 잇지 않는다.
  assert.equal(carryOver(both, { ...after, low: 0 }), undefined);
});

/** 상판마다 노란 중앙선 줄기(도시 격자 좌표). 너무 좁아 중앙선을 긋지 않는 양방향 줄기는 뺀다. */
function middles(tiles, size = 960) {
  const decks = new Map();
  for (const [id, { marks = {} }] of Object.entries(tiles)) for (const [deck, rows] of Object.entries(marks)) for (const [width, kind, ...at] of rows) {
    if (kind > 1 || !kind && width < 54) continue;
    const [ox, oz] = id.split('_').map(value => (Number(value) + .5) * size), path = Array.from({ length: at.length / 2 }, (_, i) => [ox + at[i * 2] / 10, oz + at[i * 2 + 1] / 10]), shift = kind ? .32 - width / 20 : 0;
    decks.set(deck, [...decks.get(deck) ?? [], path.map(([x, z], i) => { const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; return [x - (bz - az) / l * shift, z + (bx - ax) / l * shift]; })]);
  }
  return decks;
}
const apart = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
/** 점 `c`를 지나는 가로줄이 다른 줄기와 만나는 자리. 방향이 18도 안인 줄기만 센다. */
const crossed = (lines, skip, c, d) => lines.flatMap(line => line === skip ? [] : line.slice(1).flatMap((b, i) => {
  const a = line[i], along = p => (p[0] - c[0]) * d[0] + (p[1] - c[1]) * d[1], aside = p => (p[1] - c[1]) * d[0] - (p[0] - c[0]) * d[1], u = along(a), v = along(b);
  if (u > 0 === v > 0 || Math.abs(v - u) / (apart(a, b) || 1) < .95) return [];
  const s = aside(a) + (aside(b) - aside(a)) * u / (u - v);
  return Math.abs(s) < 9 ? [s] : [];
}));
/** 줄기가 끝난 자리의 8m 안에서, 이어지는 줄기 없이 1.5~9m 옆에서 새 줄기가 시작하는 상판. */
function stepped(decks) {
  const found = new Set();
  for (const [deck, lines] of decks) for (const line of lines) for (const path of [line, line.toReversed()]) {
    const end = path.at(-1), back = path.findLast(p => apart(p, end) > 3) ?? path[0], l = apart(back, end) || 1, d = [(end[0] - back[0]) / l, (end[1] - back[1]) / l], at = far => crossed(lines, line, [end[0] + d[0] * far, end[1] + d[1] * far], d);
    const ahead = [1, 4, 8].flatMap(at), behind = at(-8);
    if (path.slice(1).reduce((sum, p, i) => sum + apart(path[i], p), 0) >= 6 && !ahead.some(s => Math.abs(s) < 1) && ahead.some(s => Math.abs(s) >= 1.5 && !behind.some(b => Math.abs(s - b) < 1))) found.add(deck);
  }
  return [...found].sort();
}

test('노란 중앙선이 옆으로 어긋나는 상판은 까닭을 아는 아홉 곳뿐이다', () => {
  const known = [
    'bridges/182:0', 'bridges/284:0', // 계단 모양으로 잘린 상판 끝, 조각 가장자리에서 넓어지는 상판
    'bridges/287:0', // 성수대교: 북행 차도가 다른 상판으로 옮겨 가 한 방향만 남는다
    'bridges/411:0', 'bridges/627:0', // 길이 교차하는 끝, 연결로끼리만 지나는 구간
    'bridges/ngii-bridge_area/A0070000-130', 'bridges/ngii-bridge_area/A0070000-14', 'bridges/ngii-bridge_area/A0070000-542', 'bridges/ngii-bridge_area/A0070000-989', // 갈라지는 상판
  ];
  assert.deepEqual(stepped(middles(JSON.parse(readFileSync(new URL('world-real/deck-roads.json', import.meta.url))))).filter(deck => !known.includes(deck)), []);
});
