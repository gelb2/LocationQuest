// 정본: [지도·게임 코드의 층](../../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 건물 값만 보고 지붕을 고른다. 그리는 일은 world-real/ 이 한다.
import { hashId } from './spatial.js';

// The first two digits of the building register's district code identify Seoul.
export function lowHome(item) {
  return item.source === 'gis_buildings' && /^gis_buildings\/11/.test(item.id) &&
    item.floors >= 1 && item.floors <= 4 && ['단독주택', '공동주택'].includes(item.use) && item.roof !== 'hanok';
}

export function gable(item) {
  if ((!item.followRidge && !lowHome(item)) || item.holes.length) return;
  const share = item.use === '공동주택' ? 15 : item.floors <= 2 ? 60 : 30;
  if (item.roof !== 'pitched' && hashId('pitch' + item.id) % 100 >= share) return;
  let length = 0, nx, nz;
  for (let i = 1; i < item.ring.length; i++) {
    const [x, z] = item.ring[i - 1], [u, v] = item.ring[i], span = Math.hypot(u - x, v - z);
    if (span > length) { length = span; nx = (z - v) / span; nz = (u - x) / span; }
  }
  if (!length) return;
  const offsets = item.ring.map(([x, z]) => x * nx + z * nz);
  const min = Math.min(...offsets), max = Math.max(...offsets), width = max - min;
  if (width <= 0 || (!item.followRidge && (width < 3 || width > 18))) return;
  const middle = (min + max) / 2;
  return { distances: offsets.map(value => value - middle), half: width / 2, rise: Math.min(2.8, width * .235) };
}

/** Hips every edge up to a ridge along the longest side. Returns nothing for outlines a simple roof would not cover. */
export function tiledRoof({ ring, holes, roof }) {
  if (roof !== 'pitched' || holes.length) return undefined;
  const points = ring.slice(0, -1), count = points.length;
  const turn = index => {
    const [a, b, c] = [0, 1, 2].map(step => points[(index + step) % count]);
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  const turns = points.map((_, index) => turn(index));
  if (Math.min(...turns) < -1.2 && Math.max(...turns) > 1.2) return undefined;
  const [from, to] = points.map((point, index) => [point, points[(index + 1) % count]])
    .reduce((best, edge) => Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1]) > Math.hypot(best[1][0] - best[0][0], best[1][1] - best[0][1]) ? edge : best);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), axis = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const along = points.map(([x, z]) => x * axis[0] + z * axis[1]), across = points.map(([x, z]) => z * axis[0] - x * axis[1]);
  const [low, high, left, right] = [Math.min(...along), Math.max(...along), Math.min(...across), Math.max(...across)];
  const width = right - left, reach = Math.max(0, (high - low - width) / 2), middle = (low + high) / 2, side = (left + right) / 2;
  const ridge = [middle - reach, middle + reach].map(u => [u * axis[0] - side * axis[1], u * axis[1] + side * axis[0]]);
  const nearest = index => along[index] < middle ? 0 : 1;
  return points.map((point, index) => {
    const next = (index + 1) % count;
    return { a: point, b: points[next], top: ridge[nearest(index)], end: ridge[nearest(next)], rise: Math.min(2.6, width * .28) };
  });
}
