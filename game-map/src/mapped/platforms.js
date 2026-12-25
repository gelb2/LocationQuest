// 정본: [선로](../../../design/GRAPHICS-RENDERING-CANON.md#선로)
// 승강장과 지붕의 윤곽을 길이 방향 8m 토막으로 나눈다. 토막마다 높이를 정하고, 차도를 덮는 땅 위의 토막은 뺀다.
// 그림(street-rails.js)과 전투(battle/halts.js)가 같은 토막을 쓴다.
import { ShapeUtils, Vector2 } from 'three';
import { areaIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';

export const slabLength = 8;

/** 다각형에서 축 방향 거리가 low..high 인 부분. 점의 셋째 값은 그 점에서 시작하는 변이 자른 선이면 참이다. */
function clip(points, [ux, uz], low, high) {
  for (const [limit, sign] of [[low, 1], [high, -1]]) {
    const next = [], side = p => sign * (p[0] * ux + p[1] * uz - limit);
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length], sa = side(a), sb = side(b), t = sa / (sa - sb), cross = () => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (sa >= 0) next.push(sb < 0 && sa === 0 ? [a[0], a[1], true] : a);
      if (sa > 0 && sb < 0) next.push([...cross(), true]);
      else if (sa < 0 && sb > 0) next.push([...cross(), a[2]]);
    });
    points = next;
    if (points.length < 3) return [];
  }
  return points;
}

/** 윤곽 하나의 토막들: 세모(faces), 바깥 변(sides), 자른 변(cuts: [a, b, 옆 토막]), 부딪칠 윤곽(ring). */
export function slabsOf({ ring, holes = [] }, long) {
  const along = ring.map(([x, z]) => x * long[0] + z * long[1]), from = Math.min(...along), length = Math.max(...along) - from, count = Math.max(1, Math.round(length / slabLength)), step = length / count;
  const outer = ring.slice(0, -1).map(([x, z]) => new Vector2(x, z)), inner = holes.map(hole => hole.slice(0, -1).map(([x, z]) => new Vector2(x, z))), all = [...outer, ...inner.flat()];
  const faces = ShapeUtils.triangulateShape(outer, inner).map(face => face.map(at => [all[at].x, all[at].y])), out = [];
  for (let k = 0; k < count; k++) {
    const low = from + step * k, high = low + step, body = clip(ring.slice(0, -1), long, low, high);
    if (body.length < 3) continue;
    const slab = { at: k, faces: [], sides: [], cuts: [], ring: [...body, body[0]].map(([x, z]) => [x, z]), holes };
    for (const face of faces) {
      const part = clip(face, long, low, high);
      for (let i = 2; i < part.length; i++) slab.faces.push([part[0], part[i - 1], part[i]]);
      part.forEach((a, i) => { const b = part[(i + 1) % part.length], d = (a[0] + b[0]) / 2 * long[0] + (a[1] + b[1]) / 2 * long[1]; if (a[2]) slab.cuts.push([a, b, d - low < step / 2 ? k - 1 : k + 1]); });
    }
    for (const edge of [ring, ...holes]) for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1], edge[i]], sa = a[0] * long[0] + a[1] * long[1], sb = b[0] * long[0] + b[1] * long[1], [p, q] = [Math.min(sa, sb), Math.max(sa, sb)];
      if (q < low || p > high || p === q && p === high && k + 1 < count) continue;
      const at = s => sa === sb ? undefined : [a[0] + (b[0] - a[0]) * (s - sa) / (sb - sa), a[1] + (b[1] - a[1]) * (s - sa) / (sb - sa)], bound = s => Math.max(low, Math.min(high, s));
      const [c, d] = sa === sb ? [a, b] : [at(bound(sa)), at(bound(sb))];
      if (Math.hypot(d[0] - c[0], d[1] - c[1]) > .01) slab.sides.push([c, d]);
    }
    const [w, n, e, s] = boxOf({ ring: slab.ring }), middle = [(w + e) / 2, (n + s) / 2];
    slab.point = containsPoint({ ring: slab.ring, holes: [] }, middle) ? middle : slab.ring.slice(0, -1).reduce(([x, z], p, i, { length }) => [x + p[0] / length, z + p[1] / length], [0, 0]);
    out.push(slab);
  }
  return out;
}

/** 토막이 차도 위에 있는지. 윤곽 안의 1.5m 간격 점과 길의 가운데 선으로 본다. */
export function roadUnder(roads = []) {
  let at, lines;
  const prepare = () => {
    const own = roads.filter(road => !roadIsFootpath(road));
    at = areaIndex(own.filter(road => road.ring?.length > 3).map(({ ring, holes = [] }) => ({ ring, holes })));
    // 면이 빠진 길도 있어 가운데 선도 본다.
    lines = own.flatMap(road => (road.centerlines ?? []).map(line => ({ line, box: boxOf({ ring: line }) })));
  };
  return ({ ring }) => {
    if (!at) prepare();
    const [w, n, e, s] = boxOf({ ring }), shape = { ring, holes: [] };
    for (let x = w + .5; x <= e; x += 1.5) for (let z = n + .5; z <= s; z += 1.5) if (containsPoint(shape, [x, z]) && at(x, z)) return true;
    for (const { line, box } of lines) {
      if (box[0] > e || box[2] < w || box[1] > s || box[3] < n) continue;
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 1.5));
        for (let k = 0; k <= count; k++) if (containsPoint(shape, [ax + dx * k / count, az + dz * k / count])) return true;
      }
    }
    return false;
  };
}
