import { hashId } from '../mapped/spatial.js';
import { triangulate } from './geometry.js';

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

// Split each triangle at the ridge. Even a recessed entrance keeps its exact outline.
export function drawGable(item, { distances, half, rise }, tiles, ends) {
  const y = item.baseY + item.heightM, { faces } = triangulate(item);
  const lifted = item.ring.map(([x, z], i) => [x, y + rise * (1 - Math.abs(distances[i]) / half), z]);
  function crossing(a, b) {
    const t = distances[a] / (distances[a] - distances[b]), p = lifted[a], q = lifted[b];
    return [p[0] + t * (q[0] - p[0]), y + rise, p[2] + t * (q[2] - p[2])];
  }
  for (const face of faces) for (const sign of [-1, 1]) {
    const polygon = [];
    for (let i = 0; i < 3; i++) {
      const a = face[i], b = face[(i + 1) % 3];
      if (sign * distances[a] >= 0) polygon.push(lifted[a]);
      if (distances[a] * distances[b] < 0) polygon.push(crossing(a, b));
    }
    for (let i = 2; i < polygon.length; i++) tiles.triangle(polygon[0], polygon[i], polygon[i - 1]);
  }
  function close(a, b) {
    const p = [a[0], y, a[2]], q = [b[0], y, b[2]];
    if (a[1] > y + .00001) ends.triangle(p, a, b);
    if (b[1] > y + .00001) ends.triangle(p, b, q);
  }
  for (let i = 1; i < lifted.length; i++) {
    if (distances[i - 1] * distances[i] < 0) {
      const peak = crossing(i - 1, i);
      close(lifted[i - 1], peak);
      close(peak, lifted[i]);
    } else close(lifted[i - 1], lifted[i]);
  }
}
