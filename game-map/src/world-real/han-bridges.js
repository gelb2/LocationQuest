// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
// 측량한 한강 다리의 주탑, 케이블, 중앙분리대, 교각 자리. 자료는 han-bridges.json 이고 길이는 m 다.
// `from`은 조각 안의 원점, `way`는 다리의 길이 방향이다. 자리는 원점에서 길이 방향으로 잰 값과 오른쪽으로 잰 값으로 적는다.
import records from './han-bridges.json' with { type: 'json' };
import { along, lineValue, measure } from '../mapped/bridge-axis.js';

const longest = 60;

export const hanBridge = id => records[id];
export const hanBridges = Object.values(records);

const stride = 24;

/**
 * 주탑이 가운데에 선 다리에서 전차와 적이 지나는 선. 상판의 가운데 선은 주탑과 케이블을 뚫으므로, 중앙분리대가 있는 구간은 한쪽 차도의 가운데로 간다.
 * 조각 가운데를 원점으로 적은 점들이고, 목록에 없는 다리는 빈 값이다. 처음 24m는 상판 가운데에서 차도로 건너오는 자리로 비워 둔다.
 */
export function carriageway(id) {
  const record = records[id];
  if (!record) return undefined;
  const at = along(record), from = record.median[0][0] + stride, to = record.median.at(-1)[0], count = Math.ceil((to - from) / stride);
  return Array.from({ length: count + 1 }, (_, i) => { const s = from + (to - from) * i / count; return at(s, lineValue(record.roads.ahead.find(({ line }) => s <= line.at(-1)[0]).line, s)); });
}

/** 상판의 가운데 선에서 주탑 둘레의 구간을 차도의 선으로 바꾼다. */
export function besideTower(id, line) {
  const way = carriageway(id);
  if (!way) return line;
  const place = measure(records[id]), first = records[id].median[0][0], last = records[id].median.at(-1)[0], turned = place(line[0])[0] > place(line.at(-1))[0];
  const rows = turned ? line.toReversed() : line, made = [...rows.filter(point => place(point)[0] < first), ...way, ...rows.filter(point => place(point)[0] > last)];
  return turned ? made.reverse() : made;
}

/** 난간 한 토막의 안쪽에 보도를 두는지. 본선의 바깥 난간에만 있고, 상행과 하행이 갈라진 틈과 연결로에는 없다. */
export function onFootway(record, start, end) {
  const [s, off] = measure(record)([(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]), { from, to, off: least } = record.footway;
  return s > from && s < to && Math.abs(off) > least;
}

/** 두 점을 잇는 네모난 막대의 긴 면 넷. `width`는 옆, `height`는 위아래의 굵기다. */
export function beam(batch, a, b, width, height) {
  const d = [0, 1, 2].map(i => b[i] - a[i]), flat = Math.hypot(d[0], d[2]) || 1, long = Math.hypot(flat, d[1]);
  const side = [-d[2] / flat * width / 2, 0, d[0] / flat * width / 2], up = [-d[0] * d[1] / flat / long * height / 2, flat / long * height / 2, -d[2] * d[1] / flat / long * height / 2];
  const at = (p, s, u) => [0, 1, 2].map(i => p[i] + side[i] * s + up[i] * u), turns = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  turns.forEach(([s, u], i) => {
    const [t, v] = turns[(i + 1) % 4], tall = (i % 2 ? height : width) / 5;
    batch.triangle(at(a, s, u), at(a, t, v), at(b, t, v), [[0, 0], [0, tall], [long / 5, tall]]);
    batch.triangle(at(a, s, u), at(b, t, v), at(b, s, u), [[0, 0], [long / 5, tall], [long / 5, 0]]);
  });
}

/** 주탑과 케이블을 `batch`에 더한다. `foot`은 주탑의 밑 높이다. */
export function towerAndCables(batch, { tower, cables, ...axis }, deckY, foot, origin = [0, 0]) {
  const at = along(axis, origin), [low, high] = tower.rows;
  const ring = ([, back, front, wide], y) => [[back, -1], [front, -1], [front, 1], [back, 1]].map(([s, side]) => { const [x, z] = at(s, tower.off + side * wide / 2); return [x, y, z]; });
  // 꼭짓점 하나가 그리는 끝을 넘어도 한 면만 사라지게, 상판 위를 `longest`보다 짧은 마디로 나눈다.
  const joints = Math.ceil((high[0] - low[0]) / longest), rings = [ring(low, foot)];
  for (let i = 0; i <= joints; i++) { const row = low.map((value, k) => value + (high[k] - value) * i / joints); rings.push(ring(row, deckY + row[0])); }
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 4; k++) {
    const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][(k + 1) % 4], rings[i][(k + 1) % 4], rings[i][k]], wide = Math.hypot(b[0] - a[0], b[2] - a[2]) / 5;
    batch.triangle(a, c, b, [[0, a[1] / 5], [wide, c[1] / 5], [wide, b[1] / 5]]);
    batch.triangle(a, d, c, [[0, a[1] / 5], [0, d[1] / 5], [wide, c[1] / 5]]);
  }
  const [p, q, r, s] = rings.at(-1);
  batch.triangle(p, r, q);
  batch.triangle(p, s, r);
  // 케이블은 주탑의 앞뒤 면에서 상판의 가운데로 내려온다. 바깥에 닿는 것일수록 높은 데서 시작한다.
  cables.sides.forEach(([first, step], side) => {
    for (let i = 0; i < cables.count; i++) {
      const height = cables.low + cables.step * i, t = height / high[0], face = 2 - side, start = low[face] + (high[face] - low[face]) * t;
      const [ax, az] = at(start, tower.off), [bx, bz] = at(first + step * i, tower.off), pieces = Math.ceil(Math.hypot(bx - ax, bz - az) / longest);
      const point = n => [ax + (bx - ax) * n / pieces, deckY + height * (1 - n / pieces), az + (bz - az) * n / pieces];
      for (let n = 0; n < pieces; n++) beam(batch, point(n), point(n + 1), cables.thick, cables.thick);
    }
  });
}

/** 두 방향 차도 사이의 중앙분리대. 보도와 같은 높이의 턱이다. */
export function medianStrip(batch, record, deckY, lift = .17) {
  const at = along(record), rows = [record.median[0]];
  for (const [s, left, right] of record.median.slice(1)) {
    const [from, a, b] = rows.at(-1), count = Math.ceil((s - from) / longest);
    for (let i = 1; i <= count; i++) { const t = i / count; rows.push([from + (s - from) * t, a + (left - a) * t, b + (right - b) * t]); }
  }
  const spot = (s, off, up) => { const [x, z] = at(s, off); return [x, deckY + up, z]; };
  for (let i = 1; i < rows.length; i++) {
    const [[s, l, r], [t, m, n]] = [rows[i - 1], rows[i]];
    const [a, b, c, d] = [spot(s, l, lift), spot(s, r, lift), spot(t, n, lift), spot(t, m, lift)], [e, f, g, h] = [spot(s, l, 0), spot(s, r, 0), spot(t, n, 0), spot(t, m, 0)];
    for (const triangle of [[a, b, c], [a, c, d], [e, a, d], [e, d, h], [b, f, g], [b, g, c]]) batch.triangle(...triangle);
  }
}
