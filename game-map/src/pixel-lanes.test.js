// 정본: [차선과 정지선](../../design/GRAPHICS-RENDERING-CANON.md#차선과-정지선)
import assert from 'node:assert/strict';
import test from 'node:test';
import { lines, markStretch } from './mapped/lane-paint.js';
import { paintLanes } from './pixel-real/lane-paint.js';
import { land } from './pixel-real/world.js';
import { assembleRoadPaint, paintLift } from './world-real/roads.js';

const stretch = { widthM: 14, stops: [true, true], path: [[0, 10], [24, 10]] };
function strokes(item) {
  const rows = [];
  markStretch({ white: 'white', yellow: 'yellow' }, item, 0, (color, path, _, width, dash) => {
    rows.push([color, path.map(point => point.map(n => Number(n.toFixed(3)))), width, dash]);
  });
  return rows;
}

test('3D 양방향 도색의 순서·폭·점선 주기와 양끝 정지선을 지킨다', () => {
  const solid = (colour, z, w = .14) => [colour, [[0, z], [24, z]], w, undefined];
  const dashed = z => ['white', [[0, z], [24, z]], .13, [3, 8]];
  assert.deepEqual(strokes(stretch), [
    solid('yellow', 9.84), solid('yellow', 10.16), dashed(6.7), solid('white', 3.4), dashed(13.3), solid('white', 16.6),
    ['white', [[0, 9.7], [0, 3.5]], .42, undefined], ['white', [[24, 10.3], [24, 16.5]], .42, undefined],
  ]);
  assert.deepEqual(strokes({ ...stretch, widthM: 4 }), [solid('white', 8.32, .12), solid('white', 11.68, .12)]);
  assert.deepEqual(strokes({ ...stretch, widthM: 7, oneway: true }), [solid('yellow', 6.82), dashed(10), solid('white', 13.18)]);
  assert.deepEqual(lines.separator, ['white', .13, [3.25, 8]]);
});

test('3D 도색을 흰색·황색·청색 순서로 내며 상판 높이에서 다리 선을 그린다', () => {
  const mats = { laneWhite: { name: 'white' }, laneYellow: { name: 'yellow' }, laneBlue: { name: 'blue' } };
  const roads = [{ middles: [stretch], markings: [{ type: 'bus', points: [[0, 3], [24, 3]] }] }];
  const bridges = [{ id: 'cross', deckY: 8, laneLines: [stretch] }];
  const colors = [], heights = [];
  assembleRoadPaint({ addCutBatch(batch, mat) { colors.push(mat.name); heights.push(batch); } }, { mobility: { roads, bridges } }, () => 0, mats);
  assert.deepEqual(colors, ['white', 'yellow', 'blue']);
  for (const [i, batch] of heights.entries()) {
    const ys = new Set(batch.vertices.filter((_, n) => n % 3 === 1));
    assert.deepEqual([...ys], (i < 2 ? [paintLift, 8 + paintLift] : [paintLift]).map(Math.fround));
  }
});

function sheet({ start = 0, run = 50, middles = [], markings = [], protect } = {}) {
  const width = run, height = 40, kinds = new Uint8Array(width * height).fill(land.road), decks = kinds.slice();
  const at = (col, row) => row * width + col - start;
  if (protect) for (const [col, row, value] of protect) kinds[at(col, row)] = value;
  const local = path => path.map(([x, z]) => [x * 2 - start, z * 2]);
  paintLanes({ middles: () => middles, markings: () => markings }, [start / 2, 0, (start + width) / 2, 20], .5, { kinds, decks, width, height, local });
  return { pixel: (x, y) => kinds[at(x, y)], deck: (x, y) => decks[at(x, y)] };
}

test('2D 도색은 차로 사이 3m 점선과 5m 틈을 지키고 두 조각에 걸쳐도 주기가 이어진다', () => {
  const whole = sheet({ middles: [stretch] }), east = sheet({ start: 17, run: 33, middles: [stretch] });
  assert.equal(whole.pixel(1, 13), land.white);
  assert.equal(whole.pixel(6, 13), land.road);
  assert.equal(whole.pixel(16, 13), land.white);
  assert.equal(whole.pixel(1, 19), land.yellow);
  assert.equal(whole.pixel(0, 10), land.white);
  for (let x = 17; x < 50; x++) for (let z = 0; z < 40; z++) assert.equal(whole.pixel(x, z), east.pixel(x, z));
});

test('실측 도색·화살표와 상판 도색을 구분하고 보도와 횡단보도를 남긴다', () => {
  const markings = [
    { type: 'stop', path: [[1, 2], [5, 2]] }, { type: 'bus', path: [[0, 6], [24, 6]] },
    { type: 'fill', path: [[6, 14], [9, 14], [7, 17], [6, 14]] }, { ...stretch, deck: true },
  ];
  const { pixel, deck } = sheet({ markings, protect: [[3, 4, land.stripe], [4, 4, land.walk], [5, 4, land.hump]] });
  assert.deepEqual([2, 3, 4, 5].map(x => pixel(x, 4)), [land.white, land.stripe, land.walk, land.hump]);
  assert.equal(pixel(14, 29), land.white);
  assert.equal(pixel(7, 12), land.blue);
  assert.equal(deck(7, 12), land.road);
  assert.equal(deck(1, 13), land.white);
  assert.equal(pixel(1, 13), land.road);
});
