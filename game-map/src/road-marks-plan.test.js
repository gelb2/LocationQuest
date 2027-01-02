// 정본: [벽과 땅을 넘겨주는 원](../../design/RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)
import assert from 'node:assert/strict';
import test from 'node:test';
import { lines } from './mapped/lane-paint.js';
import { levelsOf } from './world-real/plan-levels.js';
import { drawRoadMarks, packRoads, roadLength } from './world-real/plan-roads.js';

/** 그린 것을 적는 캔버스. */
function recorder(t) {
  const saved = globalThis.OffscreenCanvas, drawn = [];
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { Object.assign(this, { width, height }); }
    getContext() {
      let path = [], dash = [];
      const state = { canvas: this, lineWidth: 0, fillStyle: '', beginPath() { path = []; }, moveTo: (...at) => path.push(at), lineTo: (...at) => path.push(at), closePath() {},
        setLineDash: value => { dash = value; }, setTransform() {}, fillRect() {},
        stroke() { drawn.push({ kind: 'stroke', width: state.lineWidth, dash, points: path.length }); },
        fill(rule) { drawn.push({ kind: 'fill', style: state.fillStyle, rule, points: path.length }); } };
      return state;
    }
  };
  t.after(() => { if (saved === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = saved; });
  return drawn;
}

test('차선의 폭과 점선은 lane-paint.js 그대로이고, 글자는 빼고 횡단보도는 .46 만 덮는다', t => {
  const drawn = recorder(t), path = [[0, 0], [10, 0]], ring = [[0, 0], [4, 0], [4, 4], [0, 0]];
  const data = {
    mobility: { roads: [{ markings: [{ type: 'median', points: path }, { type: 'dashed', points: path }, { type: 'text', points: path }, { type: 'fill', points: ring }] }] },
    street: { crosswalks: [{ ring, holes: [] }, { ring, holes: [], unpainted: true }, { center: [0, 0] }] },
  };
  const canvas = drawRoadMarks(data, [-480, -480, 480, 480], 256);
  assert.deepEqual([canvas.width, canvas.height], [256, 256]);
  const strokes = drawn.filter(each => each.kind === 'stroke'), fills = drawn.filter(each => each.kind === 'fill');
  assert.deepEqual(strokes.map(({ width, dash }) => [width, dash]), [[lines.median[1], []], [lines.dashed[1], [3, 5]]]);
  assert.deepEqual(fills.map(({ style }) => style), ['#f00', 'rgb(117,0,0)']);
  assert.equal(Math.round(.46 * 255), 117);
});

test('중심선 토막(middles)은 roads.js 의 markStretch 로 그린다', t => {
  const drawn = recorder(t);
  drawRoadMarks({ mobility: { roads: [{ middles: [{ path: [[0, 0], [40, 0]], widthM: 14, oneway: false }] }] }, street: {} }, [-480, -480, 480, 480], 256);
  assert.ok(drawn.some(({ width, dash }) => width === .13 && dash[0] === 3 && dash[1] === 5), '차로의 점선');
  assert.ok(drawn.filter(({ width }) => width === .14).length >= 4, '가운데 두 줄과 가장자리');
});

/** `size` 캔버스에 왼쪽 절반만 빨강 255 로 칠한 칠 그림. */
const paint = (size, value) => ({ width: size, height: size, getContext: () => ({ getImageData: () => ({ data: Uint8ClampedArray.from({ length: size * size * 4 }, (_, i) => i % 4 === 0 && (i >> 2) % size < size / 2 ? value : 0) }) }) });
/** 평면도의 모든 단계. 빨강 255, 초록 0, 파랑 0. */
function plan(size, small) {
  const texels = (4 * size * size - 1) / 3, data = small ? new Uint16Array(texels).fill(31 << 11) : new Uint8Array(texels * 4);
  if (!small) for (let i = 0; i < data.length; i += 4) data.set([255, 0, 0, 255], i);
  return levelsOf({ data, width: size });
}

test('모든 단계를 RGBA4444 한 배열에 담고 알파는 덮은 몫의 두 배를 8비트 평균에서 옮긴다', () => {
  for (const small of [false, true]) {
    const marks = paint(8, 60), texels = packRoads(plan(16, small), marks, 8);
    assert.equal(texels.length, roadLength(8));
    assert.equal(texels.byteLength, (64 + 16 + 4 + 1) * 2);
    assert.equal(marks.width, 0, '캔버스를 비운다');
    const alpha = at => texels[at] & 15;
    assert.ok([...texels].every(texel => texel >> 4 === 0xf00), '빨강만');
    // 60/255 의 두 배는 120/255 → 7/15. 절반을 덮은 1×1 단계는 30 → 60 → 4/15.
    assert.deepEqual([alpha(0), alpha(7), alpha(texels.length - 1)], [7, 0, 4]);
  }
  assert.equal(packRoads(plan(16), paint(8, 255), 32), undefined, '평면도에 없는 크기는 담지 않는다');
  assert.equal(packRoads(plan(16), paint(8, 255), 8)[0] & 15, 15, '두 배는 255 에서 멈춘다');
});

test('주차장은 초록, 수면은 파랑 칸에 칠하고 구멍은 evenodd 로 뺀다', t => {
  const drawn = recorder(t), ring = [[0, 0], [9, 0], [9, 9], [0, 0]], hole = [[2, 2], [3, 2], [3, 3], [2, 2]];
  drawRoadMarks({ surface: { water: [{ ring, holes: [hole] }] }, street: { parkingLots: [{ ring, holes: [] }] } }, [-480, -480, 480, 480], 256);
  assert.deepEqual(drawn.map(({ style, rule, points }) => [style, rule, points]), [['#0f0', 'evenodd', 4], ['#00f', 'evenodd', 8]]);
});

/** 모든 텍셀이 같은 평면도 값 `road` 와 덮은 몫 [칠, 주차장, 수면]을 묶은 첫 텍셀의 네 칸(0~15). */
function packed(road, [mark, lot, wet]) {
  const size = 4, data = new Uint8Array(roadLength(size) * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...road, 255], i);
  const canvas = { width: size, height: size, getContext: () => ({ getImageData: () => ({ data: Uint8ClampedArray.from({ length: size * size * 4 }, (_, i) => [mark, lot, wet, 255][i % 4]) }) }) };
  const texels = packRoads(levelsOf({ data, width: size }), canvas, size);
  assert.equal(new Set(texels).size, 1, '고른 그림은 모든 단계가 같다');
  return [12, 8, 4, 0].map(shift => texels[0] >> shift & 15);
}

test('수면은 알파만, 주차장은 빨강과 파랑이고, 겹치면 수면·길·주차장의 차례다', () => {
  assert.deepEqual(packed([0, 0, 0], [0, 0, 0]), [0, 0, 0, 0]);
  assert.deepEqual(packed([0, 0, 0], [0, 0, 255]), [0, 0, 0, 15], '수면');
  assert.deepEqual(packed([255, 0, 0], [255, 255, 255]), [0, 0, 0, 15], '수면은 길과 칠과 주차장을 덮는다');
  assert.deepEqual(packed([0, 0, 0], [0, 255, 0]), [15, 0, 15, 0], '주차장');
  assert.deepEqual(packed([255, 0, 0], [0, 255, 0]), [15, 0, 0, 0], '길은 주차장을 덮는다');
  assert.deepEqual(packed([0, 255, 0], [0, 255, 0]), [0, 15, 0, 0], '보도는 주차장을 덮는다');
  assert.deepEqual(packed([0, 0, 255], [0, 0, 0]), [0, 0, 15, 0], '자전거길');
  assert.deepEqual(packed([0, 0, 0], [255, 0, 0]), [0, 0, 0, 0], '길이 없는 곳의 칠은 담지 않는다');
});

test('마른 땅에서는 어느 값에서도 알파가 빨강을 넘지 않는다', () => {
  for (const red of [0, 40, 130, 255]) for (const mark of [0, 20, 100, 255]) for (const lot of [0, 90, 255]) for (const green of [0, 128]) {
    const [r, , , a] = packed([red, Math.min(green, 255 - red), 0], [mark, lot, 0]);
    assert.ok(a <= r, `${red} ${green} ${mark} ${lot}: ${a} > ${r}`);
  }
});
