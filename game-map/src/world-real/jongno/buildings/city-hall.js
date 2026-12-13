// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#이름-있는-건물)
import { envelope, faces, flat, frontOf, glass, metal, offset, panel, stone, turned } from '../facade-kit.js';

const silver = '#aec2c1';
const steps = n => Array.from({ length: n + 1 }, (_, i) => i / n);

// Sample the rolling section by arc length so the panes stay short on the steep slope.
function section(run, fall) {
  const reach = run + 12;
  const samples = steps(240).map(t => {
    const d = reach * t, u = Math.max(0, 1 - (reach - d) / 44);
    return [d, u ** 3 * (4 - 3 * u)];
  });
  const length = [0];
  for (let i = 1; i < samples.length; i++) {
    length.push(length[i - 1] + Math.hypot(reach / 240, fall * (samples[i][1] - samples[i - 1][1])));
  }
  const total = length.at(-1);
  let i = 1;
  return steps(Math.round(total / 1.78)).map(t => {
    while (length[i] < total * t) i++;
    const f = (total * t - length[i - 1]) / (length[i] - length[i - 1]);
    return samples[i].map((v, j) => v * f + samples[i - 1][j] * (1 - f));
  });
}

// Narrow metal strips follow both families of curves on the same glass surface.
function glazing(parts, rows) {
  parts.skin(rows.toReversed(), '#2f5a5c', glass);
  const rails = [];
  function strip(line, neighbour, lift) {
    const sides = line.map((p, i) => {
      const [x, y, z] = p, [a, b, c] = neighbour[i];
      const k = .032 / Math.hypot(a - x, b - y, c - z);
      return [-k, k].map(s => [x + s * (a - x), y + lift + s * (b - y), z + s * (c - z)]);
    });
    for (let i = 1; i < sides.length; i++) {
      const [a, b] = sides[i - 1], [c, d] = sides[i];
      rails.push(...a, ...b, ...d, ...a, ...d, ...c);
    }
  }
  rows.forEach((line, i) => strip(line, rows[i + 1] ?? rows[i - 1], .056));
  rows[0].forEach((_, i) => strip(rows.map(row => row[i]), rows.map(row => row[i + 1] ?? row[i - 1]), .07));
  parts.flat(rails, silver, metal);
}

// Clip each transom to the descending roof line on the two rear elevations.
function rearFrames(parts, line, nx, nz, base) {
  const rails = [];
  const push = (a, b, c, d) => rails.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const [x, y, z] of line) {
    const at = (w, h) => [x + nx * .055 - nz * w, h, z + nz * .055 + nx * w];
    push(at(-.035, base), at(.035, base), at(.035, y), at(-.035, y));
  }
  for (let y = base + 1.8; y < line[0][1]; y += 1.8) {
    const i = line.findIndex(p => p[1] < y);
    const a = line[i - 1], b = line[i], t = (a[1] - y) / (a[1] - b[1]);
    const end = a.map((v, j) => v + t * (b[j] - v));
    const at = ([x, , z], h) => [x + nx * .04, h, z + nz * .04];
    push(at(line[0], y), at(end, y), at(end, y - .07), at(line[0], y - .07));
  }
  parts.flat(rails, silver, metal);
}

function civicHall(parts, ring, floor, top, spec) {
  const edges = faces(ring), front = frontOf(edges, spec.facing);
  const { nx, nz, tx, tz, a } = front;
  const depth = Math.max(...ring.map(([x, z]) => (a[0] - x) * nx + (a[1] - z) * nz));
  const width = front.length, lip = floor + 32.5, base = lip - .65;
  const fall = top - lip - .07;
  const east = section(depth, fall), south = section(width, fall);
  // The south return reaches over the library. Blend the two drops at the shared corner.
  const roof = south.map(([v, b]) => east.map(([u, h]) => [
    a[0] + nx * (u - depth) + tx * (width - v),
    lip + fall * (1 - h) * (1 - b),
    a[1] + nz * (u - depth) + tz * (width - v),
  ]));
  glazing(parts, roof);
  rearFrames(parts, roof[0], tx, tz, base);
  rearFrames(parts, roof.map(row => row[0]), -nx, -nz, base);
  const below = ([x, , z]) => [x, base - .26, z];
  const perimeter = [...roof[0], ...roof.slice(1).map(row => row.at(-1)),
    ...roof.at(-1).slice(0, -1).reverse(), ...roof.slice(1, -1).reverse().map(row => row[0])];
  perimeter.push(perimeter[0]);
  parts.skin([perimeter, perimeter.map(([x, , z]) => [x, base, z])], '#25494c', glass);
  parts.skin([perimeter.map(([x, , z]) => [x, base, z]), perimeter.map(below)], '#829b9d', metal);
  // Close the soffit with a downward-facing sheet.
  parts.skin([roof[0].map(below), roof.at(-1).map(below)], '#172e32', metal);

  for (const e of edges) {
    const shaded = e.nx > .7 || e.nz > .7;
    const point = (t, y, out = 0) => [e.a[0] + e.tx * e.length * t + e.nx * out, y, e.a[1] + e.tz * e.length * t + e.nz * out];
    const bottom = [0, 1].map(t => point(t, floor)), upper = [0, 1].map(t => point(t, base));
    parts.skin([bottom, upper], shaded ? '#19383b' : '#2f5154', glass);
    const frames = [];
    function quad(a, b, c, d) { frames.push(...a, ...b, ...c, ...a, ...c, ...d); }
    for (const t of steps(Math.max(1, Math.round(e.length / 1.8)))) {
      const w = .035 / e.length;
      quad(point(t - w, floor, .05), point(t + w, floor, .05), point(t + w, base, .05), point(t - w, base, .05));
    }
    for (let y = floor + 1.8; y < base; y += 1.8) {
      quad(point(0, y, .04), point(1, y, .04), point(1, y + .07, .04), point(0, y + .07, .04));
    }
    parts.flat(frames, shaded ? '#607e80' : silver, metal);
  }
  const mid = width / 2;
  panel(parts, front, mid, floor + 3, 12, 6, '#132d31', glass, { inset: .12 });
  for (const t of steps(6)) panel(parts, front, mid + 12 * t - 6, floor + 2.6, .12, 5.2, silver, metal, { depth: .32 });
  panel(parts, front, mid, floor + 5.2, 15, .33, '#829b9d', metal, { depth: 4 });
}

function library(parts, ring, floor, height) {
  const edges = faces(ring), granite = '#d0d0cb', trim = '#e6e5dc';
  const south = frontOf(edges, 180);
  const along = ([x, z]) => (x - south.a[0]) * south.tx + (z - south.a[1]) * south.tz;
  const facade = edges.filter(e => e.nz > .95 && Math.abs((e.a[0] - south.a[0]) * south.nx + (e.a[1] - south.a[1]) * south.nz) < 1);
  const runs = facade.flatMap(e => [along(e.a), along(e.b)]);
  const mid = (Math.min(...runs) + Math.max(...runs)) / 2;
  const band = (lo, hi, out, color, roof = null) =>
    envelope(parts, { ring: offset(ring, -out) }, flat(floor + lo), flat(floor + hi), color, roof, stone);
  envelope(parts, { ring }, flat(floor), flat(floor + 18), '#37494c', '#707774', glass);
  band(0, 1.25, .72, '#929694', granite);
  band(1.25, 1.6, .62, trim);
  band(5.6, 6.75, .5, granite);
  band(6.35, 6.65, .83, trim, trim);
  band(11.15, 12.15, .44, granite);
  band(11.95, 12.25, .68, trim, trim);
  band(16.65, 17.55, .56, granite);
  band(17.5, 17.8, .78, trim);
  band(17.8, 18.25, 1, trim, '#999d98');
  envelope(parts, { ring: offset(ring, -.42), holes: [ring] }, flat(floor + 18.25), flat(floor + 19.25), granite, trim, stone);
  envelope(parts, { ring: offset(ring, -.56), holes: [offset(ring, .12)] }, flat(floor + 19.25), flat(floor + 19.48), trim, trim, stone);

  function pier(e, x, w, detailed) {
    const slab = (y, width, h, depth, color) => panel(parts, e, x, floor + y, width, h, color, stone, { depth });
    slab(3.6, w + .2, 4.1, .48, '#888d8a');
    for (let i = 0; i < 7; i++) {
      slab(1.89 + i * .58, w + .2, .53, i % 2 ? .65 : .62, i % 2 ? '#bfc1bc' : '#c7c8c2');
    }
    slab(11.7, w, 10.6, .52, granite);
    if (detailed) {
      slab(11.7, w * .68, 9.8, .74, granite);
      slab(6.98, w + .12, .54, .84, trim);
      slab(16.57, w + .22, .52, .88, trim);
    }
  }
  // Keep paired bays on either side of the entrance across the split plaza frontage.
  const half = Math.max(...runs) - mid - .65;
  for (const sign of [-1, 1]) {
    for (const t of steps(6)) pier(south, mid + sign * (8 + (half - 8) * t), 1.36, true);
  }
  for (const e of edges) {
    if (facade.includes(e)) continue;
    if (e.length < 2.8) {
      panel(parts, e, e.length / 2, floor + 9, e.length, 18, granite, stone, { depth: .55 });
      continue;
    }
    for (const t of steps(Math.max(1, Math.round((e.length - 1.3) / 3.4)))) {
      pier(e, .65 + t * (e.length - 1.3), 1.3, e.nz > .5);
    }
  }

  const block = (y, w, h, depth, color, finish = stone, inset = 0) =>
    panel(parts, south, mid, floor + y, w, h, color, finish, { depth, inset });
  block(9.5, 16, 19, 3, granite);
  block(7.8, 13, 13.6, .18, '#34454a', glass, 3);
  for (const x of [-6.5, -3.25, 0, 3.25, 6.5]) {
    panel(parts, south, mid + x, floor + 8, 1, 14, trim, stone, { inset: 3, depth: .78 });
    panel(parts, south, mid + x, floor + 14.8, 1.45, .65, trim, stone, { inset: 3, depth: 1 });
  }
  for (const t of steps(3)) block(.15 + .9 * t, 15 - t, .3, 6.4 - 2.4 * t, '#a5a7a2');
  block(5, 14, .65, 5, granite);
  block(6.3, 15, 1, 3.6, trim);
  block(11.7, 15, 1, 3.6, granite);
  block(15.6, 17, .8, 4.2, trim);
  block(18.7, 17, .85, 4, trim);
  block(21.4, 8, 5.8, 7, granite, stone, -4);
  block(19.45, 8.6, .42, 7.6, trim, stone, -4.3);
  for (const sign of [-1, 1]) {
    panel(parts, south, mid + sign * 3.42, floor + 21.8, .6, 4.4, trim, stone, { inset: 3, depth: .25 });
  }
  block(24.3, 8.7, .6, 7.7, trim, stone, -4.35);
  const at = (x, y, out) => [south.a[0] + south.tx * (mid + x) + south.nx * out, floor + y, south.a[1] + south.tz * (mid + x) + south.nz * out];
  parts.bar(at(0, 21.6, 3), at(0, 21.6, 3.22), 1.99, '#4d514c', { ...metal, sides: 32 });
  parts.bar(at(0, 21.6, 3.22), at(0, 21.6, 3.26), 1.74, '#fffef7', { ...stone, sides: 32 });
  for (let i = 0; i < 12; i++) {
    const p = r => at(r * Math.sin(i * Math.PI / 6), 21.6 + r * Math.cos(i * Math.PI / 6), 3.3);
    parts.bar(p(1.35), p(1.6), .065, '#383b37', metal);
  }
  for (const [x, y] of [[-.77, 22.2], [1.11, 22.3]]) parts.bar(at(0, 21.6, 3.32), at(x, y, 3.32), .09, '#292f30', metal);
  parts.add(turned([[3.35, 24.6], [3.15, 25.4], [2.6, 26.2], [1.6, 26.9], [.4, 27.35], [.24, 27.8], [.06, height]]), at(0, 0, -.5), '#497b70', metal);
}

export function drawCityHall(parts, { rings, floor, top, spec }) {
  civicHall(parts, rings[0], floor, top, spec);
  library(parts, rings[1], floor, spec.library);
}
