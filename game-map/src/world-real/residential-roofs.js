import { triangulate } from './geometry.js';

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
