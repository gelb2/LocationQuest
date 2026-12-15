// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, shrink, stone } from '../facade-kit.js';

// Follow the perimeter in both directions from the southwest corner, including the rounded OSM arc.
function cornerRuns(edges, bearing) {
  const angle = bearing * Math.PI / 180;
  const score = ({ a: [x, z] }) => x * Math.sin(angle) - z * Math.cos(angle);
  const start = edges.indexOf(edges.reduce((a, b) => score(a) > score(b) ? a : b));
  const perimeter = edges.reduce((sum, e) => sum + e.length, 0);
  let distance = 0;
  return edges.map((_, i) => {
    const index = (start + i) % edges.length, edge = edges[index];
    const from = distance + edge.length / 2 > perimeter / 2 ? distance - perimeter : distance;
    distance += edge.length;
    return { edge, index, from };
  });
}

// Fold the top and bottom returns into each continuous spandrel.
function bands(parts, edge, a, b, lobby, shoulder, pitch, height, depth, color, finish) {
  const at = (x, y, d) => [edge.a[0] + edge.tx * x + edge.nx * d, y, edge.a[1] + edge.tz * x + edge.nz * d];
  for (let y = lobby + pitch; y < shoulder - .1; y += pitch) {
    const lo = y - height / 2, hi = y + height / 2;
    parts.skin([[lo, 0], [lo, depth], [hi, depth], [hi, 0]].map(([h, d]) => [at(a, h, d), at(b, h, d)]), color, finish);
  }
}

// Data: OSM w223166193, 21 storeys, 102.98 m.
// Visual estimates: pale granite, 18 m of corner glass and a 38 × 58 m wraparound LED display.
export function drawDonga(parts, { rings: [ring], floor, top, spec }) {
  const edges = faces(ring), front = frontOf(edges, spec.facing);
  const lobby = floor + 8, shoulder = top - 6, pitch = (shoulder - lobby) / (spec.storeys - 2);
  envelope(parts, { ring }, flat(floor), flat(shoulder), '#375261', '#838787', glass);
  const screen = offset(ring, -.9);
  for (const { edge, index, from } of cornerRuns(edges, spec.facing)) {
    const w = edge.length, mid = w / 2;
    const left = Math.max(0, Math.min(w, -9 - from)), right = Math.max(0, Math.min(w, 9 - from));
    grid(parts, edge, floor, lobby, 2, 4, '#879498', { width: .13 });
    panel(parts, edge, mid, floor + .35, w, .7, '#686d70', stone, { depth: .32 });
    panel(parts, edge, mid, lobby, w, .68, '#d3d3cc', stone, { depth: .54 });
    if (right > left) {
      panel(parts, edge, (left + right) / 2, (lobby + shoulder) / 2, right - left, shoulder - lobby, '#477789', glass);
      grid(parts, edge, lobby, shoulder, 1.65, 0, '#9db2b8', { from: left, to: right, depth: .25, width: .11 });
      bands(parts, edge, left, right, lobby, shoulder, pitch, .15, .18, '#9db2b8', metal);
    }
    for (const [a, b] of [[0, left], [right, w]]) {
      if (b - a < .05) continue;
      if (b - a < 2.4) {
        panel(parts, edge, (a + b) / 2, (lobby + shoulder) / 2, b - a, shoulder - lobby, '#bfc0bb', stone, { depth: .4 });
        continue;
      }
      grid(parts, edge, lobby, shoulder, 4.2, 0, '#cdcec9', {
        from: a + .42, to: b - .42, width: .42, depth: .46, finish: stone,
      });
      bands(parts, edge, a, b, lobby, shoulder, pitch, pitch - 1.84, .34, '#cdcec9', stone);
    }
    const a = Math.max(0, -19 - from), b = Math.min(w, 19 - from);
    if (b > a) {
      const y = floor + 49;
      panel(parts, edge, (a + b) / 2, y, b - a + .32, 58.8, '#22292f', metal, { depth: .82 });
      const [x, z] = screen[index], [endX, endZ] = screen[index + 1];
      const row = h => [a, b].map(d => [x + (endX - x) * d / w, h, z + (endZ - z) * d / w]);
      parts.skin([row(y - 29), row(y + 29)], '#192f48', { ...glass, glow: 1.4 });
    }
  }
  const door = front.length * .53;
  panel(parts, front, door, floor + 2.3, 6, 4.6, '#25404c', glass, { inset: .35 });
  grid(parts, front, floor, floor + 4.6, 1.5, 0, '#b4b8b7', { from: door - 3, to: door + 3, depth: .55 });
  panel(parts, front, door, floor + 4.8, 10, .38, '#a7afb0', metal, { depth: 3.1 });
  const crown = shrink(ring, .91);
  envelope(parts, { ring: crown }, flat(shoulder), flat(top - .7), '#538093', '#757d80', glass);
  envelope(parts, { ring: crown }, flat(top - .7), flat(top), '#c5cbca', '#858b8d', metal);
  for (const e of faces(crown)) grid(parts, e, shoulder, top - .7, 1.85, 0, '#aebfc2');
  envelope(parts, { ring: shrink(ring, .48) }, flat(top), flat(top + 1.3), '#687277', '#959c9d', metal);
}
