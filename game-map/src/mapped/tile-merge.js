// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// 두 도시가 함께 가진 자리의 조각을 하나로 합친다. 같은 물건은 앞 도시의 것만 두고, 뒤 도시에만 있는 물건을 더한다. DOM을 부르지 않는다.
import { boxOf } from './area-index.js';
import { groundSampler } from './spatial.js';

/** 같은 점으로 보는 거리(m). 두 도시의 자료가 좌표를 따로 반올림하고 줄였다. */
const near = 2;
/** 겹쳐 칠해도 되는 바닥은 거의 다 덮였을 때만 같은 것으로 본다. 나머지는 서는 물건이라 겹치면 두 번 선다. */
const painted = new Set(['water', 'green', 'riverZone', 'roadSurfaces', 'roads', 'bikePaths']);
const enough = name => painted.has(name) ? .9 : .3;

function inRing(ring, x, z) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
  }
  return hit;
}
const inside = ({ ring, holes = [] }, x, z) => inRing(ring, x, z) && !holes.some(hole => inRing(hole, x, z));
const touches = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** 외곽 안의 점들. 길고 가는 외곽에도 점이 있도록 변의 가운데를 더한다. */
function samples(item) {
  const [west, north, east, south] = boxOf(item), spots = [], many = 12;
  for (let row = 0; row < many; row++) for (let col = 0; col < many; col++) {
    const x = west + (east - west) * (col + .5) / many, z = north + (south - north) * (row + .5) / many;
    if (inside(item, x, z)) spots.push([x, z]);
  }
  return spots.length > 7 ? spots : [...spots, ...item.ring.slice(1).map(([x, z], at) => [(x + item.ring[at][0]) / 2, (z + item.ring[at][1]) / 2])];
}

function fromLine(path, x, z) {
  let least = Infinity;
  for (let at = 1; at < path.length; at++) {
    const [ax, az] = path[at - 1], dx = path[at][0] - ax, dz = path[at][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return least;
}
const along = path => path.flatMap((b, at) => at ? [0, .25, .5, .75].map(t => [path[at - 1][0] + (b[0] - path[at - 1][0]) * t, path[at - 1][1] + (b[1] - path[at - 1][1]) * t]) : []).concat([path.at(-1)]);

/** 앞 도시의 목록 `held` 가 `item` 을 이미 갖고 있는가. */
function recorded(item, held, name) {
  if (item.ring) {
    const box = boxOf(item), beside = held.filter(other => other.ring && touches(box, boxOf(other)));
    if (beside.some(({ id }) => id !== undefined && id === item.id)) return true;
    const spots = beside.length ? samples(item) : [];
    return spots.length > 0 && spots.filter(([x, z]) => beside.some(other => inside(other, x, z))).length >= spots.length * enough(name);
  }
  if (item.path) {
    const beside = held.filter(other => other.path && other.role === item.role), spots = along(item.path);
    return beside.length > 0 && spots.filter(([x, z]) => beside.some(({ path }) => fromLine(path, x, z) < near)).length >= spots.length * .9;
  }
  if (item.point) return held.some(({ point, role }) => point && role === item.role && Math.hypot(point[0] - item.point[0], point[1] - item.point[1]) < near);
  return held.some(other => JSON.stringify(other) === JSON.stringify(item));
}

/** `base` 는 앞 도시의 층들, `extra` 는 `{ city, layers }` 로 준 뒤 도시의 층들이다. 두 조각은 같은 격자의 같은 자리라 좌표가 같다.
 * 땅은 `base` 의 것 하나다. 더한 물건의 해발 높이는 두 땅의 높이 차만큼 옮긴다. 번호가 겹치면 도시 이름을 붙여, 앞 도시의 설정을 다른 물건에 걸지 않는다. */
export function mergeLayers(base, { city, layers }) {
  const [here, there] = [base, layers].map(({ elevation }) => groundSampler(elevation.data));
  function moved(item, ids) {
    const out = item.id !== undefined && ids.has(item.id) ?{ ...item, id: city + '/' + item.id, ...item.sourceId !== undefined && { sourceId: city + '/' + item.sourceId } } : { ...item };
    const [x, z] = item.point ?? item.ring?.[0] ?? item.path?.[0] ?? [0, 0], lift = here(x, z) - there(x, z);
    for (const key of ['baseY', 'deckY']) if (Number.isFinite(item[key])) out[key] = item[key] + lift;
    return out;
  }
  return Object.fromEntries(Object.entries(base).map(([layer, held]) => {
    if (layer === 'elevation') return [layer, held];
    const data = { ...held.data };
    for (const [name, items] of Object.entries(layers[layer]?.data ?? {})) {
      if (!Array.isArray(items)) continue;
      const own = data[name] ?? [], ids = new Set(own.map(({ id }) => id));
      data[name] = [...own, ...items.filter(item => !recorded(item, own, name)).map(item => moved(item, ids))];
    }
    return [layer, { ...held, data }];
  }));
}
