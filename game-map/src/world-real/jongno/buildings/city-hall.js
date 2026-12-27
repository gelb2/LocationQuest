// 정본: [종로·광화문 랜드마크](../../../../../design/JONGNO-LANDMARKS-CANON.md#서울시청과-서울도서관)
import * as THREE from 'three';
import { envelope, faces, flat, frontOf, glass, metal, offset, panel, stone, turned } from '../facade-kit.js';

// New hall (2012): the glass shell over the OSM outline. Heights from the 1:1 view of the plaza photographs (표현값) and the
// register's 58.5 at the rooftop plant (자료값). The front facade leans out like eaves over the old hall.
const HALL = {
  lip: 40, round: 3, base: 1, overhang: 11, bend: 2.2, back: 50, // section: front foot, lip height, how far the lip leans out
  flareWest: 9, flareEast: 9, cornerLow: 2.5, cornerTop: 12, cornerBack: 2, // plan: ends lean out too, front corners round off
  row: 2, bay: 2.6, facets: 22, // glass grid: rows along the section, bays along the plan, faceted diamonds below this height
};
const silver = '#93a6a4', frameDark = '#56696a', teal = '#2e5053', roofGlass = '#5b6f70';
const steps = n => Array.from({ length: n + 1 }, (_, i) => i / n);
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The new hall's axes: `along` runs the plaza front, `back` goes into the building. `at(t, u, y)` is a scene point. */
function hallFrame(ring) {
  const front = frontOf(faces(ring), 180), [ax, az] = front.a;
  const along = ([x, z]) => (x - ax) * front.tx + (z - az) * front.tz, inward = ([x, z]) => -((x - ax) * front.nx + (z - az) * front.nz);
  const t0 = Math.min(...ring.map(along)), u0 = Math.min(...ring.map(inward));
  return {
    length: Math.max(...ring.map(along)) - t0, deep: Math.max(...ring.map(inward)) - u0, west: front.tx > 0,
    at: (t, u, y) => [ax + front.tx * (t0 + t) - front.nx * (u0 + u), y, az + front.tz * (t0 + t) - front.nz * (u0 + u)],
  };
}

/** One level of the shell in plan: a rounded rectangle with a fixed number of points, so levels stack into a skin. */
function level({ f, l, r, b, rf, rb }, n) {
  const pts = [], arc = (cx, cu, rad, from, to, side) => {
    for (let i = 0; i < n.c; i++) { const a = lerp(from, to, i / n.c); pts.push([cx + rad * Math.cos(a), cu + rad * Math.sin(a), side]); }
  };
  const line = (t0, u0, t1, u1, count, side) => { for (let i = 0; i < count; i++) pts.push([lerp(t0, t1, i / count), lerp(u0, u1, i / count), side]); };
  const q = Math.PI / 2;
  line(l + rf, f, r - rf, f, n.f, 'front');
  arc(r - rf, f + rf, rf, -q, 0, 'front');
  line(r, f + rf, r, b - rb, n.s, 'right');
  arc(r - rb, b - rb, rb, 0, q, 'back');
  line(r - rb, b, l + rb, b, n.f, 'back');
  arc(l + rb, b - rb, rb, q, 2 * q, 'back');
  line(l, b - rb, l, f + rf, n.s, 'left');
  arc(l + rf, f + rf, rf, 2 * q, 3 * q, 'front');
  return pts;
}

/** The levels from the foot of the glass to the roof crest: the leaning front, the rolled lip and the roof that rises to the back. */
function shellLevels(length, deep, flareLeft, flareRight) {
  const { lip, round, base, overhang, bend, back, cornerLow, cornerTop, cornerBack, row } = HALL;
  const lean = h => (h / lip) ** bend;
  // Rows on the leaning front are spaced by length along the curve.
  const fine = steps(400).map(t => [t * lip, base - overhang * lean(t * lip)]);
  const along = [0];
  for (let i = 1; i < fine.length; i++) along.push(along[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = along.at(-1), levels = [];
  for (const s of steps(Math.round(total / row))) {
    const i = Math.min(fine.length - 1, along.findIndex(v => v >= s * total)), h = fine[Math.max(0, i)][0], e = lean(h);
    levels.push({ y: h, f: base - overhang * e, l: -flareLeft * e, r: length + flareRight * e, b: deep, rf: lerp(cornerLow, cornerTop, e), rb: cornerBack });
  }
  const top = levels.at(-1);
  for (const a of steps(3).slice(1)) {
    const angle = a * Math.PI / 2, inset = round * (1 - Math.cos(angle));
    levels.push({ ...top, y: lip + round * Math.sin(angle), f: top.f + inset, l: top.l + inset, r: top.r - inset });
  }
  const crest = levels.at(-1);
  for (const w of steps(12).slice(1)) {
    levels.push({
      y: crest.y + (back - crest.y) * Math.sin(w * Math.PI / 2), f: lerp(crest.f, deep - 7, w), l: lerp(crest.l, 5, w), r: lerp(crest.r, length - 5, w),
      b: deep, rf: lerp(cornerTop, 3, w), rb: cornerBack,
    });
  }
  return levels;
}

/** 유리와 살을 높이 한 줄씩 계산하며 쉰다. 한 번에 하면 25ms다. */
function* civicHallSteps(parts, ring, floor, top) {
  const { length, deep, west, at } = hallFrame(ring);
  const [flareLeft, flareRight] = west ? [HALL.flareWest, HALL.flareEast] : [HALL.flareEast, HALL.flareWest];
  const counts = { f: Math.round(length / HALL.bay), s: Math.round(deep / HALL.bay), c: 4 };
  const levels = shellLevels(length, deep, flareLeft, flareRight);
  const grid = levels.map(lv => level(lv, counts).map(([t, u, side]) => ({ p: at(t, u, floor + lv.y), side, y: lv.y })));
  const rows = grid.length, cols = grid[0].length;
  const P = (r, c) => grid[r][(c + cols) % cols].p;
  const centre = at(length / 2, deep / 2, floor - 25);
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
  // Smooth normals across the curved glass, turned outwards from a point below the middle of the building.
  const normal = (r, c) => {
    const n = unit(cross(sub(P(Math.min(rows - 1, r + 1), c), P(Math.max(0, r - 1), c)), sub(P(r, c + 1), P(r, c - 1))));
    return n.reduce((s, v, i) => s + v * (P(r, c)[i] - centre[i]), 0) < 0 ? n.map(v => -v) : n;
  };
  const N = [];
  yield;
  for (let r = 0; r < rows; r++) { N.push(grid[r].map((_, c) => normal(r, c))); if (r % 8 === 7) yield; }

  // Glass: each pane its own shade of the sky it reflects. Low on the plaza front the panes fold into diamonds that bulge out.
  const position = [], normals = [], color = [];
  const put = (p, n, shade) => { position.push(...p); normals.push(...n); color.push(shade, shade, shade * 1.02); };
  const glaze = r => { for (let c = 0; c < cols; c++) {
    const [a, b, d, e] = [[r - 1, c], [r - 1, c + 1], [r, c + 1], [r, c]], cell = grid[r][c];
    const pt = ([i, j]) => P(i, j), nm = ([i, j]) => N[i][(j + cols) % cols];
    const faceted = cell.side !== 'back' && cell.y < HALL.facets, roof = cell.y > HALL.lip + HALL.round;
    if (faceted) {
      const mid = [a, b, d, e].map(pt).reduce((s, p) => s.map((v, i) => v + p[i] / 4), [0, 0, 0]);
      const n0 = nm(a), apex = mid.map((v, i) => v + n0[i] * (.28 + .3 * hash(r, c)));
      for (const [p, q] of [[a, b], [b, d], [d, e], [e, a]]) {
        const tri = [pt(p), pt(q), apex], fn = unit(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])));
        const out = fn.reduce((s, v, i) => s + v * n0[i], 0) < 0 ? -1 : 1, shade = .92 + .14 * hash(r * 3 + p[0], c * 5 + q[1]);
        const [x, y, z] = out > 0 ? [tri[0], tri[1], tri[2]] : [tri[0], tri[2], tri[1]];
        for (const v of [x, y, z]) put(v, fn.map(k => k * out), shade);
      }
    } else {
      // The roof is a paler, duller sheet seen from the towers around; the walls darken towards the plaza and catch the sky higher up.
      const shade = roof ? 1.55 + .08 * hash(r, c) : cell.side === 'back' ? .9 : .9 + .08 * hash(r, c) + .12 * Math.min(1, cell.y / HALL.lip);
      for (const v of [a, b, d, a, d, e]) put(pt(v), nm(v), shade);
    }
  } };
  for (let r = 1; r < rows; r++) { glaze(r); if (r % 3 === 0) yield; }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  skin.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  skin.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  // The panes are wound outwards per triangle above; the skin is drawn with the shared double-sided parts material.
  parts.add(skin, undefined, teal, glass);
  yield;

  // Silver frame: a transom on every level and diagonals that alternate bay by bay, the triangle grid of the real facade.
  const rails = [];
  const strip = (p, q, np, nq, half, lift) => {
    const along = unit(sub(q, p)), side = unit(cross(along, np)).map(v => v * half);
    const o = (x, n) => x.map((v, i) => v + n[i] * lift);
    const [p0, q0] = [o(p, np), o(q, nq)];
    rails.push(...p0.map((v, i) => v - side[i]), ...q0.map((v, i) => v - side[i]), ...q0.map((v, i) => v + side[i]),
      ...p0.map((v, i) => v - side[i]), ...q0.map((v, i) => v + side[i]), ...p0.map((v, i) => v + side[i]));
  };
  const transom = r => { for (let c = 0; c < cols; c++) {
    if ((grid[r][c].side === 'back' || grid[r][c].y > HALL.lip + HALL.round) && r % 2) continue;
    strip(P(r, c), P(r, c + 1), N[r][c], N[r][(c + 1) % cols], .05, .06);
  } };
  const diagonals = r => { for (let c = 0; c < cols; c++) {
    const back = grid[r][c].side === 'back' || grid[r][c].y > HALL.lip + HALL.round;
    if (back) { if (c % 2) continue; strip(P(r - 1, c), P(r, c), N[r - 1][c], N[r][c], .04, .05); continue; }
    const [from, to] = (r + c) % 2 ? [[r - 1, c], [r, c + 1]] : [[r - 1, c + 1], [r, c]];
    strip(P(...from), P(...to), N[from[0]][(from[1] + cols) % cols], N[to[0]][(to[1] + cols) % cols], .03, .07);
    if (c % 2 === 0) strip(P(r - 1, c), P(r, c), N[r - 1][c], N[r][c], .035, .065);
  } };
  for (let r = 0; r < rows; r++) { transom(r); if (r % 4 === 3) yield; }
  for (let r = 1; r < rows; r++) { diagonals(r); if (r % 3 === 0) yield; }
  parts.flat(rails.splice(0), frameDark, metal);
  yield;

  // The rolled lip carries a broad silver band; the crest is closed with a dark roof light.
  const lipRow = levels.findIndex(lv => lv.y >= HALL.lip);
  for (const r of [lipRow, lipRow + 1, lipRow + 2]) for (let c = 0; c < cols; c++) strip(P(r, c), P(r, c + 1), N[r][c], N[r][(c + 1) % cols], .22, .09);
  parts.flat(rails.splice(0), silver, { ...metal, rough: .3 });
  const crest = grid.at(-1).map(({ p }) => p), mid = crest.reduce((s, p) => s.map((v, i) => v + p[i] / crest.length), [0, 0, 0]);
  const fan = crest.flatMap((p, i) => [mid, crest[(i + 1) % crest.length], p]), lifted = cross(sub(fan[1], fan[0]), sub(fan[2], fan[0]))[1] > 0;
  parts.flat(fan.flatMap((p, i) => lifted ? p : fan[i - i % 3 + [0, 2, 1][i % 3]]), roofGlass, glass);

  // A stone plinth along the foot of the glass, the plaza entrance with its dark canopy, and the plant on the roof up to 58.5.
  const foot = grid[0].map(({ p }) => p);
  parts.skin([foot.concat([foot[0]]), foot.concat([foot[0]]).map(([x, y, z]) => [x, y + .45, z])], '#8e918c', stone);
  const door = at(length * (west ? .62 : .38), HALL.base, floor);
  const toward = at(length * (west ? .62 : .38), HALL.base - 1, floor).map((v, i) => v - door[i]);
  const turn = Math.atan2(toward[0], toward[2]);
  parts.box([9, .5, 4.2], [door[0] + toward[0] * 2, floor + 4.4, door[2] + toward[2] * 2], '#24343a', { turn: [0, turn, 0], ...metal });
  parts.box([8.4, 3.9, .2], [door[0] + toward[0] * .2, floor + 2.1, door[2] + toward[2] * .2], '#1b2a2f', { turn: [0, turn, 0], ...glass });
  const plant = [[length * .38, deep - 15], [length * .62, deep - 15], [length * .62, deep - 4], [length * .38, deep - 4]].map(([t, u]) => { const [x, , z] = at(t, u, 0); return [x, z]; });
  envelope(parts, { ring: plant }, flat(floor + HALL.back - 2), flat(top - .6), '#8d9597', '#7b8385', metal);
  envelope(parts, { ring: offset(plant, -.15) }, flat(top - .6), flat(top), '#a3abac', '#8a9294', metal);
  for (const e of faces(plant)) for (const t of steps(Math.round(e.length / 1.2))) panel(parts, e, t * e.length, top - 4, .12, 7, '#b0b8b9', metal, { depth: .2 });
}

// Old hall (1926), now 서울도서관: granite, four storeys in pilastered bays, the clock under a square tower with a curved copper roof.
const granite = '#bfb6a5', trim = '#d3cbba', pane = '#3a464b', copper = '#7f978d';

/** A flat rectangle on a face, `out` metres in front of it. */
function plate(list, e, along, y, w, h, out) {
  const p = (s, v) => [e.a[0] + e.tx * (along + s) + e.nx * out, y + v, e.a[1] + e.tz * (along + s) + e.nz * out];
  const [a, b, c, d] = [p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2)];
  // Wound so the face looks out of the wall, whichever way the outline runs.
  const ab = [b[0] - a[0], b[2] - a[2]], outwards = ab[0] * e.nz - ab[1] * e.nx > 0;
  list.push(...(outwards ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c]));
}

function libraryFront(ring) {
  const edges = faces(ring), south = frontOf(edges, 180);
  const along = ([x, z]) => (x - south.a[0]) * south.tx + (z - south.a[1]) * south.tz;
  const facade = edges.filter(e => e.nz > .95 && Math.abs((e.a[0] - south.a[0]) * south.nx + (e.a[1] - south.a[1]) * south.nz) < 1);
  const runs = facade.flatMap(e => [along(e.a), along(e.b)]);
  return { edges, south, facade, along, mid: (Math.min(...runs) + Math.max(...runs)) / 2 };
}

export function librarySubject({ rings, floor }) {
  const { south, mid } = libraryFront(rings[1]);
  const point = [south.a[0] + mid * south.tx, south.a[1] + mid * south.tz];
  return {
    name: '서울도서관', kind: '도서관', point, floor, toRoad: [south.nx, south.nz],
    reach: 120, sun: 30, ideal: 4, wide: 16, target: [0, 0, 13], shown: [[0, 0, 30], [-25, 0, 2], [25, 0, 2]],
    away: [46, 55, 68], up: [2, 4, 7], narrow: 1.45,
  };
}

function library(parts, ring, floor, height) {
  const { edges, south, facade, along, mid } = libraryFront(ring);
  const centre = 8.6; // half width of the central bay
  const band = (lo, hi, out, color, roof = null) => envelope(parts, { ring: offset(ring, -out) }, flat(floor + lo), flat(floor + hi), color, roof, stone);
  envelope(parts, { ring }, flat(floor), flat(floor + 18), granite, '#73776f', stone);
  band(0, 1.1, .55, '#9d9b93');
  band(5.4, 6.1, .42, trim);
  band(16.9, 17.5, .5, trim);
  band(17.5, 18.1, .95, trim, '#a3a69f');
  envelope(parts, { ring: offset(ring, -.25), holes: [offset(ring, .3)] }, flat(floor + 18.1), flat(floor + 19.6), granite, trim, stone);
  envelope(parts, { ring: offset(ring, -.4), holes: [offset(ring, .3)] }, flat(floor + 19.6), flat(floor + 19.85), trim, trim, stone);

  // Every face: rusticated ground storey, then bays of one window a storey between shallow pilasters.
  const glazing = [], frames = [], grooves = [];
  for (const e of edges) {
    const central = facade.includes(e), from = central ? along(e.a) : 0;
    for (let y = 1.7; y < 5.3; y += .62) plate(grooves, e, e.length / 2, floor + y, e.length, .07, .05);
    if (e.length < 2.4) continue;
    const n = Math.max(1, Math.round((e.length - .8) / 3.4)), bay = e.length / n;
    for (let k = 0; k < n; k++) {
      const x = (k + .5) * bay, run = central ? Math.abs(from + (along(e.b) > from ? x : -x) - mid) : 99;
      if (run < centre) continue;
      // Each window: a stone surround, the dark glass, and a cross of glazing bars in front of it.
      for (const [y, w, h] of [[3.4, 1.3, 2.3], [8.1, 1.4, 2.45], [11.5, 1.4, 2.45], [14.9, 1.4, 2.45]]) {
        plate(frames, e, x, floor + y, w + .35, h + .3, .05);
        plate(glazing, e, x, floor + y, w, h, .09);
        plate(frames, e, x, floor + y, .09, h, .12);
        plate(frames, e, x, floor + y + h * .18, w, .08, .12);
      }
      if (k) panel(parts, e, k * bay, floor + 11.5, .62, 10.8, granite, stone, { depth: .32 });
    }
  }
  parts.flat(grooves, '#8f8c83', stone);
  parts.flat(frames, trim, stone);
  parts.flat(glazing, pane, glass);

  // The central bay: a plain stone frontispiece, three doors, narrow windows above, the clock in the attic.
  const block = (y, w, h, depth, color, finish = stone, inset = 0) => panel(parts, south, mid, floor + y, w, h, color, finish, { depth, inset });
  block(9.8, centre * 2, 19.6, 1.2, granite);
  block(.55, centre * 2 + .6, 1.1, 1.7, '#9d9b93');
  block(5.75, centre * 2 + .4, .7, 1.6, trim);
  block(17.2, centre * 2 + .6, .6, 1.7, trim);
  block(17.8, centre * 2 + 1, .6, 2.1, trim);
  const front = [], doors = [];
  for (const x of [-2.6, 0, 2.6]) { plate(front, south, mid + x, floor + 2.6, 2.1, 3.6, 1.24); plate(doors, south, mid + x, floor + 2.5, 1.7, 3.3, 1.26); }
  for (const x of [-6.2, -4.9, 4.9, 6.2]) for (const y of [8.1, 11.5, 14.9]) plate(doors, south, mid + x, floor + y, .9, 2.5, 1.24);
  parts.flat(front, trim, stone);
  parts.flat(doors, '#3b2f27', { rough: .5 });
  const at = (x, y, out) => [south.a[0] + south.tx * (mid + x) + south.nx * out, floor + y, south.a[1] + south.tz * (mid + x) + south.nz * out];
  // The tower: a square stone block with the clock low on its face, a row of six windows, a cornice, and the curved four-sided
  // copper roof with its spire.
  block(22.4, 10, 5.6, 8.4, granite, stone, -7.2);
  block(19.75, 10.6, .3, 8.9, trim, stone, -7.45);
  block(25.4, 10.8, .55, 9.2, trim, stone, -7.6);
  const clock = 21.4;
  parts.bar(at(0, clock, 1.1), at(0, clock, 1.42), 1.58, '#3d413d', { ...metal, sides: 32 });
  parts.bar(at(0, clock, 1.42), at(0, clock, 1.47), 1.38, '#f4f1e6', { ...stone, sides: 32 });
  for (let i = 0; i < 12; i++) {
    const p = r => at(r * Math.sin(i * Math.PI / 6), clock + r * Math.cos(i * Math.PI / 6), 1.5);
    parts.bar(p(1.06), p(1.28), .05, '#30332f', metal);
  }
  for (const [x, y] of [[-.6, clock + .48], [.88, clock + .56]]) parts.bar(at(0, clock, 1.52), at(x, y, 1.52), .075, '#22282a', metal);
  const tower = [];
  for (let i = 0; i < 6; i++) plate(tower, south, mid - 3.1 + i * 1.24, floor + 23.9, .78, 1.4, 1.25);
  parts.flat(tower, pane, glass);
  const roof = turned([[5.2, 25.7], [5.05, 26.4], [4.4, 27.2], [3.1, 27.9], [1.5, 28.35], [.42, 28.6], [.2, 28.75]].map(([r, y]) => [r * Math.SQRT2, y]), 4);
  roof.rotateY(Math.PI / 4 + Math.atan2(-south.tz, south.tx));
  // Four flat curved faces, not a turned dome: each triangle keeps its own light.
  const square = roof.toNonIndexed();
  square.deleteAttribute('normal');
  square.computeVertexNormals();
  const base = at(0, 0, -3);
  parts.add(square, [base[0], floor, base[2]], copper, metal);
  parts.add(turned([[.32, 28.6], [.26, 29.2], [.12, 29.6], [.04, height]], 12), [base[0], floor, base[2]], '#55625c', metal);
}

export function* drawCityHall(parts, { rings, floor, top, spec }) {
  yield* civicHallSteps(parts, rings[0], floor, top);
  yield;
  library(parts, rings[1], floor, spec.library);
}
