// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, grid, metal, offset, panel, shrink, stone } from '../facade-kit.js';
import { turned } from '../mesh-utils.js';

function civicHall(parts, ring, floor, top, spec) {
  const edges = faces(ring), front = frontOf(edges, spec.facing);
  const rows = spec.storeys * 2, roof = [];
  // Bend the east curtain and its plaza-side return together, sharing seam vertices.
  const east = ([x, z]) => (x - front.a[0]) * front.nx + (z - front.a[1]) * front.nz;
  const south = ([x, z]) => -(x * Math.cos(spec.facing * Math.PI / 180) + z * Math.sin(spec.facing * Math.PI / 180));
  const bounds = fn => {
    const values = ring.map(fn), lo = Math.min(...values), span = Math.max(...values) - lo;
    return p => (fn(p) - lo) / span;
  };
  const u = bounds(east), v = bounds(south);
  function point(p, t) {
    const a = u(p), b = v(p), sweep = t ** 3.4;
    const overhang = a ** 3 * (8.5 + 1.35 * Math.sin(b * Math.PI * 2)) * sweep;
    const wave = (1 - b) ** 3 * (5 + 3.4 * Math.sin(a * Math.PI * 2.5)) * sweep;
    return [p[0] + front.nx * overhang - front.nz * wave, floor + (top - floor - .8) * t, p[1] + front.nz * overhang + front.nx * wave];
  }
  for (const e of edges) {
    const curtain = e === front || e.nz > .65;
    const cols = Math.max(1, Math.round(e.length / (curtain ? 2.35 : 3.4)));
    const samples = Array.from({ length: cols + 1 }, (_, i) => [
      e.a[0] + e.tx * e.length * i / cols, e.a[1] + e.tz * e.length * i / cols,
    ]);
    const nodes = Array.from({ length: rows + 1 }, (_, j) => samples.map(p => point(p, j / rows)));
    roof.push(...nodes.at(-1).slice(0, -1).map(([x, , z]) => [x, z]));
    const panes = [], rails = [];
    // Each diagonal follows the actual triangulation of its pane. Use narrow ribbons for the lattice.
    function rail(a, b, width) {
      const dy = b[1] - a[1], dx = (b[0] - a[0]) * e.tx + (b[2] - a[2]) * e.tz;
      const k = width / (2 * Math.hypot(dx, dy));
      const side = (p, s) => [p[0] + .075 * e.nx + s * k * dy * e.tx, p[1] - s * k * dx, p[2] + .075 * e.nz + s * k * dy * e.tz];
      const l = side(a, -1), r = side(a, 1), m = side(b, 1), n = side(b, -1);
      rails.push(...l, ...r, ...m, ...l, ...m, ...n);
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = nodes[j][i], b = nodes[j][i + 1], c = nodes[j + 1][i + 1], d = nodes[j + 1][i];
        if (curtain && (i + j) % 2) {
          panes.push(...a, ...b, ...d, ...b, ...c, ...d);
          rail(b, d, .14);
        } else {
          panes.push(...a, ...b, ...c, ...a, ...c, ...d);
          rail(a, curtain ? c : d, .14);
        }
        if (j % 2 === 0) rail(a, b, .18);
        if (curtain && i % 4 === 0) rail(a, d, .1);
      }
    }
    parts.flat(panes, curtain ? '#46798a' : '#426471', glass);
    parts.flat(rails, '#afc6ca', metal);
  }
  roof.push(roof[0]);
  envelope(parts, { ring: roof }, flat(top - .8), flat(top), '#c4d0d1', '#78898c', metal);
  envelope(parts, { ring: shrink(ring, .55) }, flat(top), flat(top + 1.2), '#728185', '#939d9f', metal);
  const mid = front.length / 2;
  panel(parts, front, mid, floor + 3, 12, 6, '#264551', glass, { inset: .16 });
  grid(parts, front, floor, floor + 6, 2, 3.5, '#b0bfc0', { from: mid - 6, to: mid + 6, depth: .4 });
  panel(parts, front, mid, floor + 5.2, 15, .33, '#a2b8bf', metal, { depth: 4 });
}

function library(parts, ring, floor, height) {
  const edges = faces(ring), granite = '#d0cdc4', trim = '#e5e0d4';
  const eaves = floor + 18, outer = offset(ring, -.4);
  envelope(parts, { ring }, flat(floor), flat(eaves), '#38494c', '#707774', glass);
  // The plaza elevation is split into several almost collinear OSM edges.
  const south = frontOf(edges, 180);
  const along = ([x, z]) => (x - south.a[0]) * south.tx + (z - south.a[1]) * south.tz;
  const facade = edges.filter(e => e.nz > .95 && Math.abs((e.a[0] - south.a[0]) * south.nx + (e.a[1] - south.a[1]) * south.nz) < 1);
  const runs = facade.flatMap(e => [along(e.a), along(e.b)]);
  const mid = (Math.min(...runs) + Math.max(...runs)) / 2;
  const half = Math.max(...runs) - mid - .7;
  const step = half / Math.max(1, Math.round(half / 3.15));
  for (const e of edges) {
    if (facade.includes(e)) {
      const start = along(e.a) - mid, end = along(e.b) - mid;
      for (let i = Math.ceil(start / step); i * step < end; i++) {
        panel(parts, e, i * step - start, floor + 9, 1.38, 18, granite, stone, { depth: .56 });
      }
      continue;
    }
    if (e.length < 2.8) {
      panel(parts, e, e.length / 2, floor + 9, e.length, 18, granite, stone, { depth: .55 });
      continue;
    }
    grid(parts, e, floor, eaves, 3.15, 0, granite, { width: 1.38, from: .68, to: e.length - .68, depth: .56, finish: stone });
  }
  for (let i = 0; i < 4; i++) {
    const y = floor + i * 4.5;
    envelope(parts, { ring: outer }, flat(y), flat(y + 1.35), i ? granite : '#9e9a90', null, stone);
    envelope(parts, { ring: offset(ring, -.63) }, flat(y + 1.22), flat(y + 1.42), trim, null, stone);
  }
  envelope(parts, { ring: offset(ring, -.85) }, flat(eaves - .6), flat(eaves + .3), trim, '#aaa89f', stone);
  envelope(parts, { ring: outer, holes: [ring] }, flat(eaves + .3), flat(eaves + 1.3), granite, trim, stone);

  const block = (y, w, h, depth, color, finish = stone, inset = 0) =>
    panel(parts, south, mid, floor + y, w, h, color, finish, { depth, inset });
  block(9.5, 16, 19, 3, granite);
  block(7.8, 13, 13.6, .18, '#34454a', glass, 3);
  for (const x of [-6.5, -3.25, 0, 3.25, 6.5]) {
    panel(parts, south, mid + x, floor + 8, 1, 14, trim, stone, { inset: 3, depth: .78 });
    panel(parts, south, mid + x, floor + 14.8, 1.45, .65, trim, stone, { inset: 3, depth: 1 });
  }
  block(5, 14, .65, 5, granite);
  block(15.6, 17, .8, 4.2, trim);
  block(18.7, 17, .85, 4, trim);
  block(21.4, 8, 5.8, 7, granite, stone, -4);
  block(24.3, 8.7, .6, 7.7, trim, stone, -4.35);
  const at = (x, y, out) => [south.a[0] + south.tx * (mid + x) + south.nx * out, floor + y, south.a[1] + south.tz * (mid + x) + south.nz * out];
  parts.bar(at(0, 21.6, 3), at(0, 21.6, 3.22), 1.99, '#4d514c', { ...metal, sides: 32 });
  parts.bar(at(0, 21.6, 3.22), at(0, 21.6, 3.26), 1.74, '#f4ebd4', { ...stone, sides: 32 });
  for (let i = 0; i < 12; i++) {
    const p = r => at(r * Math.sin(i * Math.PI / 6), 21.6 + r * Math.cos(i * Math.PI / 6), 3.3);
    parts.bar(p(1.35), p(1.6), .065, '#383b37', metal);
  }
  for (const [x, y] of [[-.77, 22.2], [1.11, 22.3]]) parts.bar(at(0, 21.6, 3.32), at(x, y, 3.32), .09, '#292f30', metal);
  parts.add(turned([[3.35, 24.6], [3.15, 25.4], [2.6, 26.2], [1.6, 26.9], [.4, 27.35], [.24, 27.8], [.06, height]]), at(0, 0, -.5), '#526e68', metal);
}

// Data: OSM w198561926 (13 storeys, 58.5 m) and r10757525 (four storeys, 30 m).
// Visual estimates: blue-green glass with a 9 m crest, pale granite and a patinated dome.
export function drawCityHall(parts, { rings, floor, top, spec }) {
  civicHall(parts, rings[0], floor, top, spec);
  library(parts, rings[1], floor, spec.library);
}
