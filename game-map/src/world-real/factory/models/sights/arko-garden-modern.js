// 정본: [구 서울대학교 본관, 예술가의집](../../../../../../design/landmarks/MODERN-CANON.md#구-서울대학교-본관-예술가의집)
import { belt, cover, edges, holesAt, metal, wall } from './parts-modern.js';

// 남쪽 뜰의 두 사진에서 빗물관을 경계로 위층의 열세 창을 잇는다. 아래층 간격은 다르다.
const archLine = [8.5, 10.84, 13.14, 15.4, 17.99, 21.09, 22.92, 24.91, 27.95, 29.93, 32.35, 34.96, 37.34];
const middleLine = [8.48, 10.68, 13.09, 15.49, 18.02, 21.62, 24.12, 27.92, 29.92, 32.24, 34.89, 37.26];
const groundLine = [8.49, 10.72, 13.13, 15.53, 21.65, 24.45, 26.74, 28.61, 30.77, 33.18, 35.41, 37.67];
const topArch = { w: 1.13, y0: 7.12, y1: 10.14, arch: .56, bars: [0, 1] };
const window = { w: 1.14, y0: 3.43, y1: 5.87, bars: [0, 1] };
const low = { w: 1.19, y0: .57, y1: 2.14, bars: [0, 1] };
const shortArch = { w: 1.2, y0: 3.48, y1: 5.65, arch: .6, bars: [0, 1] };
const door = { w: 1.46, y0: .09, y1: 2.14, bars: [1, 0], door: true, pane: 'entry' };
const list = (centres, r) => holesAt(centres, [r]);
const glass = '#617578', frame = '#363538';

export function drain(m, f, x, h, base = -.28) {
  if (!m.fine) return;
  m.bar(f, x, (h + base) / 2, .095, [.085, h - base, .085], '#976048', metal);
  m.bar(f, x, h, .116, [.231, .24, .235], '#8e5941', metal);
  m.bar(f, x, h + .094, .118, [.261, .045, .255], '#764532', metal);
}

function canopy(m, f, c, half, s, rounded = false) {
  const y = 2.39, depth = 1.08;
  if (!rounded || !m.fine) {
    m.slab(f, c - half, c + half, y, y + .27, -.06, depth, s.curb, 'flrtu');
  } else {
    const path = [[c - half, -.03]];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI * i / 16;
      path.push([c - half * Math.cos(a), .56 + .7 * Math.sin(a)]);
    }
    path.push([c + half, -.03]);
    const at = (p, h) => [p[0], h, p[1]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      m.sheet(f, [at(a, y), at(b, y), at(b, y + .25), at(a, y + .25)], s.curb, [a[0] - c, 0, 1]);
      m.sheet(f, [[c, y + .25, -.03], at(a, y + .25), at(b, y + .25)], s.curb, [0, 1, 0]);
      m.sheet(f, [[c, y, -.03], at(a, y), at(b, y)], s.plaster, [0, -1, 0]);
    }
  }
  if (!m.fine) return;
  m.slab(f, c - .94, c + .94, -.45, .098, -.12, .62, s.curb, 'flrt');
  for (const u of [c - .092, c + .092]) m.bar(f, u, 1.11, -.071, [.038, .56, .071], '#c9bc9c', metal);
}

export function garden(m, e, y, s) {
  const { f, length } = e;
  const pick = (arr, row) => list(arr.map(x => (x - f.ox) / f.tx), row)
    .filter(h => h.u0 > .02 && h.u1 < length - .02);
  const doorAt = pick([17.76], { ...door, w: 1.85 });
  const tall = pick([4.68], { ...topArch, y0: 7.22, w: 1.09 });
  const upperDoor = pick([2.04], { ...door, w: 1.05, y0: 6.91, y1: 8.72, bars: [0, 0], pane: 'attic' });
  const holes = [...upperDoor, ...pick(archLine, topArch), ...pick(middleLine, window), ...pick(groundLine, { ...low, pane: 'entry' }), ...doorAt, ...tall];
  wall(m, f, 0, length, -1.67, y, s.tile, holes, { glass, frame, depth: .217, trim: s.russet, sill: false });
  for (const h of doorAt) canopy(m, f, (h.u0 + h.u1) / 2, 2.61, s);
  if (!m.fine) return;
  for (const [lo, hi] of [[2.77, 3.01], [6.61, 6.82]]) {
    m.slab(f, 0, length, lo, hi, -.02, .117, s.russet, 'ftu');
  }
  for (const x of [7.02, 11.97, 16.75, 26.14, 30.93, 38.96]) {
    const u = (x - f.ox) / f.tx;
    if (u > 0 && u < length) drain(m, f, u, y - .62, x === 16.75 ? 2.67 : -.39);
  }
  // 동쪽 낮은 날개 지붕으로 나가는 작은 출입구.
  if (tall.length) m.slab(f, .28, 2.94, 8.76, 8.92, -.02, 1.1, s.curb, 'flrtu');
}

export function side(m, e, y, s, east) {
  const { f, length } = e, u = z => (z - f.oz) / f.tz;
  const holes = east ?
    [...list([-16.65, -13.81].map(u), topArch), ...list([-16.14, -13.81].map(u), shortArch),
      ...list([-15.87, -11.26].map(u), { ...low, w: 1.47 })] :
    list([-10.46, -13.51].map(u), topArch);
  wall(m, f, 0, length, -1.67, y, s.tile, holes, { glass, frame, trim: s.russet, sill: false });
  if (east) {
    drain(m, f, u(-15.49), 11.36);
    m.slab(f, 0, length, 2.75, 2.94, -.015, .108, s.russet, 'ftu');
  } else {
    m.slab(f, u(-9.06), u(-16.98), 10.88, 11.19, -.13, 1.83, s.curb, 'flrtu');
    for (const z of [-10.36, -15.42]) {
      m.slab(f, u(z) - .067, u(z) + .067, 6.94, 10.96, 1.45, 1.6, s.plaster, 'flr');
      m.sheet(f, [[u(z) - .067, 6.94, 1.45], [u(z) + .067, 6.94, 1.45],
        [u(z) + .067, 10.96, 1.45], [u(z) - .067, 10.96, 1.45]], s.plaster, [0, 0, -1]);
    }
  }
}

export function ends(m, east, west, s) {
  for (const ring of [east, west]) {
    const right = ring === west, h = right ? 6.94 : 6.9;
    for (const { i, f, length } of edges(ring)) {
      let holes = [];
      const at = (c, row) => list(c, row);
      if (!right && i === 0) {
        holes = [...at([1.51, 3.84], shortArch), ...at([1.62, 3.86], low)];
        drain(m, f, .37, h - .63);
      }
      if (!right && i === 1) holes = at([1.42, 3.69], shortArch);
      if (!right && i === 2) {
        holes = [...at([2.31], shortArch), ...at([2.36], door)];
        canopy(m, f, 2.36, 1.89, s);
      }
      if (right && i === 2) {
        holes = [...at([1.32, 3.24, 5.16], shortArch), ...at([1.32, 5.16], low), ...at([3.24], door)];
        canopy(m, f, 3.24, 1.63, s, true);
        drain(m, f, .47, 6.36);
      }
      if (right && i === 4) {
        holes = [...at([2.24, 4.88, 7.52], shortArch), ...at([2.19, 7.52], { ...door, w: 1.07 })];
        canopy(m, f, 2.19, 1.32, s);
      }
      if (right && i === 5) {
        holes = [...at([1.74], shortArch), ...at([1.79], { ...low, w: 1.87, y0: .46, y1: 2.31, pane: 'west' })];
        drain(m, f, 5.12, 6.41);
      }
      wall(m, f, 0, length, -1.68, h, s.tile, holes, { glass, frame, depth: .25, trim: s.russet, sill: false });
      if (m.fine) m.slab(f, 0, length, 2.74, 2.94, -.01, .106, s.russet, 'ftu');
    }
    cover(m, ring, h, right ? '#6e6c61' : '#a7a594');
    belt(m, ring, h - .07, h + .21, .11, s.curb, undefined, h, e => right ? e.i <= 1 : e.i === 3);
    belt(m, ring, -1.67, .23, .1, s.curb);
  }
}

// 동쪽은 곧게, 서쪽은 주차장을 돌아 꺾여 올라간다.
export function ramps(m, s) {
  for (const sign of [-1, 1]) {
    const run = sign < 0 ? 8.65 : 9.17, start = 20.74 + sign * 4.331;
    const point = (t, d, h = 0) => [start + sign * run * t, .019 + (1 - t) * 2.011 + h,
      -2.26 + d + (sign > 0 ? 1.17 : .83) * t * t];
    const n = m.fine ? 5 : 2;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      m.poly([point(a, -1.5), point(a, 1.5), point(b, 1.5), point(b, -1.5)], s.asphalt, [0, 1, 0]);
      for (const side of [-1, 1]) {
        const inner = side * 1.5, outer = side * 1.95;
        const low = p => [p[0], -1.37, p[2]];
        const left = point(a, outer), right = point(b, outer);
        if (!m.fine) m.poly([low(left), low(right), right, left], s.brown, [0, 0, side]);
        if (!m.fine && b === 1) {
          const last = point(b, inner);
          m.poly([low(last), low(right), right, last], s.brown, [sign, 0, 0]);
        }
        if (!m.fine) continue;
        const base = point(a, inner)[1], high = base + .42;
        const upr = (p, y) => [p[0], y, p[2]];
        for (const d of [inner, outer]) {
          const x = point(a, d), z = point(b, d), hit = [0, 0, d === inner ? -side : side];
          m.poly([low(x), low(z), upr(z, high - .18), upr(x, high - .18)], s.brown, hit);
          m.poly([upr(x, high - .18), upr(z, high - .18), upr(z, high), upr(x, high)], s.curb, hit);
        }
        for (const t of [a, b]) {
          const x = point(t, inner), z = point(t, outer);
          if (t === 1) m.poly([low(x), low(z), upr(z, high - .59), upr(x, high - .59)], s.brown, [sign, 0, 0]);
          m.poly([upr(x, high - .59), upr(z, high - .59), upr(z, high), upr(x, high)], s.curb, [sign * (t === b ? 1 : -1), 0, 0]);
        }
        m.poly([point(a, inner, .42), point(a, outer, .42), upr(right, high), upr(point(b, inner), high)], s.curb, [0, 1, 0]);
      }
    }
  }
}
