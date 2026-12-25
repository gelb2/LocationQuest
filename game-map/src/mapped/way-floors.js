// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 길의 점이 어느 바닥에 있는지를 묻는 한 곳이다. 바닥은 땅이거나 상판이고, 상판이면 그 높이를 적는다.
// `levels(x, z)` 는 그 자리의 바닥 `{ y, floor }` 를 상판부터 적고 땅을 맨 뒤에 둔다. 상판과 땅이 3m보다 가까우면 상판만 있다(road-height.js와 같다).
import { wayHeights } from '../world-real/road-height.js';
import { boxIndex, boxOf } from './area-index.js';
import { edgeDistance } from './bridge-grade.js';
import { containsPoint } from './polygon-coverage.js';
import { sections } from './viaducts.js';

const middle = ({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];

const clear = 3, cell = 6, margin = 22; // 상판과 땅의 최소 틈, 땅을 재는 칸과 둘레(m).
const step = 1, along = 4, hole = 4, rise = 1.5; // 거리로 짐작해 잇는 자리에서 전차가 넘는 틈과 턱(m).
/** 땅의 표시. */
export const land = undefined;
const groundOnly = all => all.every(it => it.floor === land);

/** 두 점 사이를 곧게 갈 때 바닥이 이어지는지. `from`·`to` 는 두 점의 바닥 목록이다. 상판이 바로 땅인 받침 자리와 그 옆의 낮은 땅, 1m에 1.5m 넘게 솟는 둑의 위와 아래는 이어지지 않는다. */
export function floorJoins(levels, a, b, from, to) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.ceil(length / step)), each = length / count, reached = [];
  const all = Array.from({ length: count + 1 }, (_, i) => levels(a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count));
  if (all.every(groundOnly)) return true;
  all.forEach((here, i) => reached.push(here.filter(it => {
    if (!i) return from.includes(it.floor);
    for (let j = i - 1; j >= 0 && (j === i - 1 || (i - j) * each <= hole); j--) for (const was of reached[j]) {
      if ((j === i - 1 || was.floor !== land || it.floor !== land) && !(Math.abs(was.y - it.y) > rise)) return true;
    }
    return false;
  })));
  return reached[count].some(it => to.includes(it.floor));
}

/** 선의 점마다 바닥을 정한다. 가장 덜 튀는 길을 따르고, 어느 바닥으로도 갈 수 있으면 `known(점)` 이 아는 바닥을 따른다. 정하지 못하면 `unsure` 가 참이다. */
export function lineFloors(line, levels, known = () => undefined) {
  const points = [], at = [];
  line.forEach((point, i) => {
    if (i) { const from = line[i - 1], n = Math.max(1, Math.ceil(Math.hypot(point[0] - from[0], point[1] - from[1]) / along)); for (let k = 1; k < n; k++) points.push([from[0] + (point[0] - from[0]) * k / n, from[1] + (point[1] - from[1]) * k / n]); }
    at.push(points.length);
    points.push(point);
  });
  const lists = points.map(([x, z]) => levels(x, z));
  if (lists.every(groundOnly)) return { floors: line.map(() => land), unsure: false };
  // 상판에서 먼 땅은 높이를 재지 않는다. 같은 선에서 가장 가까운 아는 땅의 높이로 채운다.
  const soils = lists.map(list => list.at(-1)).map(it => it.floor === land ? it.y : NaN);
  for (const order of [soils.keys(), [...soils.keys()].reverse()]) { let last = NaN; for (const i of order) if (soils[i] === soils[i]) last = soils[i]; else soils[i] = last; }
  lists.forEach((list, i) => { const it = list.at(-1); if (it.floor === land && it.y !== it.y) list[list.length - 1] = { y: soils[i] === soils[i] ? soils[i] : 0, floor: land }; });
  // 높이를 아는 점(고가의 단면)과 이미 정한 점은 그 바닥으로 묶는다.
  let tied = false;
  at.forEach((i, k) => {
    const own = line[k][2], fixed = own === undefined ? known(line[k]) : { y: own };
    if (!fixed || own === undefined && lists[i].length === 1) return;
    tied = true;
    const best = lists[i].reduce((best, it) => 'floor' in fixed ? it.floor === fixed.floor ? it : best : Math.abs(it.y - fixed.y) < Math.abs(best.y - fixed.y) ? it : best);
    // 상판과 고가의 끝점은 자기 도형의 가장자리에 있어 도형 안으로 잡히지 않는다. 가까운 바닥이 없으면 선이 가진 높이가 그 바닥이다.
    lists[i] = [own === undefined || Math.abs(best.y - own) < rise ? best : { y: own, floor: own }];
  });
  const solve = order => {
    let n = 0;
    const kept = lists.map(order), heights = wayHeights(points, () => kept[n++].map(it => it.y));
    return at.map(i => kept[i].find(it => it.y === heights[i]).floor);
  };
  const floors = solve(list => list);
  if (tied) return { floors, unsure: false };
  const other = solve(list => list.toReversed());
  return { floors, unsure: floors.some((floor, i) => floor !== other[i]) };
}

/** 상판들과 땅의 바닥 높이. 땅을 모르는 자리는 `groundAt` 이 NaN이다. 땅은 상판과 `least` 보다 가까우면 뺀다. */
export function deckFloors(decks, groundAt, least = clear) {
  const near = boxIndex(decks.filter(deck => Number.isFinite(deck.deckY)).map(deck => [...boxOf(deck), deck]));
  return (x, z) => {
    const found = near(x, z).filter(([, , , , deck]) => containsPoint(deck, [x, z])).map(([, , , , deck]) => ({ y: deck.deckY, floor: deck.deckY })).sort((a, b) => b.y - a.y), y = groundAt(x, z);
    return found.length && (!(y === y) || found.some(deck => deck.y >= y && deck.y - y < least)) ? found : [...found, { y, floor: land }];
  };
}

/** 상판 밑과 그 둘레 22m의 땅을 6m 칸으로 재어 둔다. 작업 스레드는 땅을 모르므로 화면 쪽이 재서 넘긴다. */
export function* groundUnder(deck, landAt) {
  const [w, n, e, s] = boxOf(deck, margin), cols = Math.ceil((e - w) / cell) + 1, rows = Math.ceil((s - n) / cell) + 1, heights = new Float32Array(cols * rows).fill(NaN);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = w + col * cell, z = n + row * cell;
      if (containsPoint(deck, [x, z]) || edgeDistance(deck, x, z) < margin) heights[row * cols + col] = landAt(x, z);
    }
    if (row % 8 === 7) yield;
  }
  return { w, n, cols, rows, heights };
}

/** `groundUnder` 가 잰 칸에서 땅 높이를 읽는다. 재지 않은 자리는 NaN이다. */
export function groundReader(grids) {
  const near = boxIndex(grids.map(grid => [grid.w, grid.n, grid.w + (grid.cols - 1) * cell, grid.n + (grid.rows - 1) * cell, grid]));
  return (x, z) => {
    for (const [, , , , { w, n, cols, rows, heights }] of near(x, z)) {
      const u = (x - w) / cell, v = (z - n) / cell, col = Math.min(cols - 2, Math.floor(u)), row = Math.min(rows - 2, Math.floor(v)), a = u - col, b = v - row, at = row * cols + col;
      const y = (heights[at] * (1 - a) + heights[at + 1] * a) * (1 - b) + (heights[at + cols] * (1 - a) + heights[at + cols + 1] * a) * b;
      if (y === y) return y;
    }
    return NaN;
  };
}

/** 조각 하나의 바닥 높이. 고가, 다리 상판, 땅의 차례로 적는다. `roadAt` 은 땅의 길 높이다. 상판과 고가는 가운데가 든 조각에만 적혀 있고 경계를 넘어 뻗으므로, 조각 끝까지 물으려면 이웃 조각의 것을 `data` 에 함께 넣는다. */
export function tileFloors(data, roadAt, least = clear) {
  const levels = deckFloors(data.mobility.bridges, roadAt, least), spans = [];
  for (const strip of data.viaducts?.strips ?? []) sections(strip).forEach((b, i, rows) => {
    if (!i) return;
    const a = rows[i - 1], ring = [a.l, b.l, b.r, a.r, a.l], from = middle(a), dx = middle(b)[0] - from[0], dz = middle(b)[1] - from[1];
    spans.push({ ring, holes: [], topAt: (x, z) => a.y + (b.y - a.y) * Math.max(0, Math.min(1, ((x - from[0]) * dx + (z - from[1]) * dz) / (dx * dx + dz * dz || 1))) });
  });
  const near = boxIndex(spans.map(span => [...boxOf(span), span]));
  return (x, z) => {
    const all = levels(x, z), high = near(x, z).filter(([, , , , span]) => containsPoint(span, [x, z])).map(([, , , , span]) => span.topAt(x, z)).map(y => ({ y, floor: y })), base = all.at(-1);
    // 고가가 내려와 땅에 닿은 자리에서는 고가가 곧 땅이다.
    return base.floor === land && high.some(({ y }) => y >= base.y && y - base.y < least) ? [...high, ...all.slice(0, -1)] : [...high, ...all];
  };
}
