// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#언더우드가-기념관)
import { Mason, face, front } from '../mason.js';
import { panel, perimeter, ribbon, sash, storey, strut } from './parts-large.js';

const windowTrim = '#ded7c8', iron = { rough: .43, metal: .43 };
const down = '#393c3c', ridge = '#777269';

function casement(m, f, u, w, width, trim, n = 2, low = 2.38, top = 4.24) {
  const q = low < 1;
  sash(m, f, u, low, top, width, n, w + .05, trim, {
    metal: windowTrim, lip: .077, depth: .096, rows: q ? 2 : 6, across: q ? 2 : 4, bar: .025,
    tones: q ? ['#303939', '#3c4144'] : ['#747876', '#596364', '#787971'], glow: q ? -.053 : -.21,
  });
  if (m.fine) {
    m.slab(f, u - width / 2 - .14, u + width / 2 + .14, top + .07, top + .31, w, w + .172, m.finish('stone', '#978877'), 'flrtu');
    panel(m, f, u - width / 2, u + width / 2, top - .12, top, w + .124, '#706a61', iron);
  }
}

function dormers(m, roof, trim) {
  for (const x of [-5.87, 0, 5.87]) {
    m.box(x - 1.18, x + 1.18, 6.26, 7.71, -7.35, -2.46, trim, 'f');
    sash(m, front, x, 6.51, 7.28, 1.42, 2, -2.395, trim, {
      metal: windowTrim, depth: .083, lip: .094, rows: 2, across: 5, bar: .018,
      tones: ['#434841', '#303b3d'], glow: -.038,
    });
    const l = x - 1.62, r = x + 1.62;
    const tile = (u, z) => [u, 7.92 - .232 * (z + 1.85), z];
    const body = [tile(l, -1.85), tile(r, -1.85), tile(r, -7.57), tile(l, -7.57)];
    m.poly(body, roof, [0, 1, .2]);
    m.poly(body.map(([x, y, z]) => [x, y - .167, z]), trim, [0, -1, -.232]);
    m.box(l, r, 7.67, 7.92, -2.54, -1.85, trim, 'ftu');
    for (const u of [l, r]) {
      const s = u < x ? -1 : 1;
      const a = tile(u, -1.85), b = tile(u, -7.57);
      m.poly([a, b, [u, b[1] - .17, -7.57], [u, 7.75, -1.85]], trim, [s, 0, 0]);
      const v = x + 1.18 * s;
      m.poly([[v, 7.92, -2.46], [v, 9.13, -7.57], [v, 8.51, -7.57], [v, 6.26, -2.46]], trim, [s, 0, 0]);
      if (m.fine) strut(m, a, b, .091, ridge, iron);
    }
    if (!m.fine) continue;
    strut(m, [l, 7.91, -1.787], [r, 7.91, -1.787], .124, down, iron);
    strut(m, [x + 1.09, 7.85, -1.74], [x + 1.09, 6.33, -2.22], .093, down, iron);
    for (let k = 0; k < 13; k++) {
      const u = x + (k - 6) * .24;
      ribbon(m, [u, 7.956, -1.85], [u, 9.267, -7.53], .061, [0, 1, .2], '#aaa7a0', iron);
    }
  }
}

function ladder(m, f, width) {
  const mid = width / 2, material = { metal: .63, rough: .48 };
  for (const u of [mid - .47, mid + .47]) {
    strut(m, m.on(f, u, .17, .14), m.on(f, u, 4.67, .14), .049, '#685955', material);
  }
  for (let j = 0; j < 12; j++) {
    const h = .24 + .354 * j;
    strut(m, m.on(f, mid - .47, h, .151), m.on(f, mid + .47, h, .151), .05, '#87776c', material);
  }
}

function creeper(m, f, width) {
  const colors = ['#86523e', '#975340', '#783e2d', '#ad694c', '#665439', '#664637'];
  const leaf = { rough: .87 };
  const stem = (cx, low, n, across) => {
    for (let j = 0; j < n; j++) for (let i = 0; i < across; i++) {
      const t = i + across * j;
      const u = cx + .153 * (i - (across - 1) * .5) + .049 * Math.cos(t * 13.5);
      const h = low + j * .148 + .059 * Math.sin(t * 23.7);
      const z = .126 + .028 * Math.sin(i * 343 + j * 32);
      const w = .094 + .044 * Math.sin(t * 4.76);
      m.leaf(f, [[u - w, h, z], [u - .045, h + .113, z + .056], [u + w, h + .048, z], [u + .03, h - .13, z + .07]], colors[(t * 17 + j * j) % 6], leaf);
    }
  };
  for (const sign of [-1, 1]) {
    const u = width / 2 + sign * 1.071;
    stem(u, 1.1, 24, 2);
    stem(u - sign * .31, 1.53, 7, 3);
  }
  stem(width / 2, 1.58, 5, 8);
}

function bays(m, wall, roof, trim, edge) {
  for (const east of [false, true]) {
    // 동쪽은 정면과 옆면 사이에 사다리를 단 사선 돌벽이 하나 더 있다.
    const x = east ? 7.73 : -6.81;
    const ring = east
      ? [[5.27, -2.64], [5.59, -.99], [6.62, .01], [9.14, .01], [10.22, -.85], [10.22, -2.64]]
      : [[-9.01, -2.64], [-7.98, -1.28], [-5.64, -1.28], [-4.61, -2.64]];
    storey(m, ring, -2.09, 4.74, wall);
    perimeter(ring, (f, width, i) => {
      if (i === ring.length - 1) return;
      if (east && (i === 1 || i === 3)) {
        if (i === 3 && m.fine) ladder(m, f, width);
        return;
      }
      if (east && i === 0) return;
      const center = i === (east ? 2 : 1);
      casement(m, f, width / 2, 0, center ? 1.55 : east ? 1.21 : .88, trim, center ? 2 : 1, east ? 2.39 : 2.54, 4.29);
      if (center && !east) {
        casement(m, f, width / 2, 0, 1.69, trim, 2, .21, 1.18);
        if (m.fine) creeper(m, f, width);
      }
    });
    const eave = ring.map(([u, z]) => [x + (u - x) * 1.13, (z + 2.64) * 1.16 - 2.64]);
    storey(m, eave, 4.71, 4.91, trim);
    const apex = [x, east ? 5.94 : 5.49, -2.09];
    for (let j = 0; j + 1 < eave.length; j++) {
      const e = ([a, b]) => [a, 4.91, b], p = e(eave[j]), q = e(eave[j + 1]);
      m.poly([p, q, apex], roof, [0, 1, 0]);
      if (!m.fine) continue;
      strut(m, p, q, .125, down, iron);
      if (j) strut(m, p, apex, .15, ridge, iron);
      for (let k = 1; k < 10; k++) {
        const t = k / 10;
        ribbon(m, [p[0] + (q[0] - p[0]) * t, 4.948, p[2] + (q[2] - p[2]) * t],
          [x, apex[1] + .031, apex[2]], .044, [0, 1, 0], '#a49f93', iron);
      }
    }
    if (m.fine) {
      const [u, w] = eave[east ? 3 : 1];
      strut(m, [u, 4.9, w], [u, -.36, w], .088, down, iron);
      m.box(x - 1.153, x + 1.153, 1.21, 1.34, ring[east ? 2 : 1][1], ring[east ? 2 : 1][1] + .11, edge);
    }
  }
}

function entry(m, wall, trim, stone) {
  const f = face(0, -2.58, 0, 1);
  m.slab(f, 1.28, 3.53, 1.84, 4.84, -.01, .19, stone, 'flrt');
  m.slab(f, 1.45, 3.36, 1.89, 4.61, .18, .26, trim, 'flrt');
  panel(m, f, 1.5, 3.31, 4.21, 4.57, .294, '#302f2f', { metal: .19, rough: .22, glow: -.24 });
  if (m.fine) {
    for (let j = 0; j <= 5; j++) m.slab(f, 1.47 + j * .36, 1.52 + j * .36, 4.18, 4.59, .27, .327, trim, 'flr');
    for (const u of [1.47, 1.84, 2.98, 3.32]) panel(m, f, u - .016, u + .016, 1.92, 4.26, .29, '#8d867b', iron);
    for (const h of [3.07, 4.16]) panel(m, f, 1.53, 3.27, h, h + .048, .291, '#8d867b', iron);
    panel(m, f, 2.71, 2.84, 2.93, 3.23, .315, '#404142', iron);
    for (const x of [1.01, 3.86]) {
      m.slab(f, x - .079, x + .079, 3.43, 3.93, .04, .37, wall, 'flrtu');
      panel(m, f, x - .143, x + .143, 3.67, 4, .41, '#584438', { metal: .34, rough: .3, glow: -.49 });
      m.slab(f, x - .206, x + .206, 3.97, 4.092, .21, .48, wall, 'flrtu');
    }
  }
  m.box(-4.17, 5.23, -1.26, 1.91, -2.63, .04, wall, 'flrt');
  m.box(-4.26, 5.35, 1.89, 1.995, -2.44, .19, stone);
  for (const [a, b] of [[-4.17, .59], [4.29, 5.25]]) {
    m.box(a, b, 1.99, 2.24, -.16, .202, wall);
    m.box(a - .05, b + .05, 2.24, 2.38, -.21, .26, stone);
  }
  const n = m.fine ? 9 : 3;
  for (let k = 0; k < n; k++) {
    const ext = 1.587 + .99 * k / (n - 1);
    const z = .19 + k * 2.914 / n, y = 1.995 * (1 - k / n);
    m.box(2.46 - ext, 2.46 + ext, -.471, y, z, z + 2.914 / n, stone, 'flrt');
    if (m.fine) panel(m, front, 2.46 - ext, 2.46 + ext, y - .06, y - .02, z + 2.914 / n + .016, '#7a7065', iron);
  }
}

function eastDetails(m, f, trim, edge) {
  casement(m, f, 11.52, .07, 1.22, trim, 1, 6.13, 7.38);
  const metal = m.finish('metal-roof', '#c0b9ae', .29, .21);
  for (const u of [11.11, 14.1]) {
    m.slab(f, u - .68, u + .68, -.78, .29, .09, .82, edge, 'flrt');
    m.slab(f, u - .64, u + .64, .29, 1.44, .11, .76, metal, 'flrt');
    panel(m, f, u - .54, u + .34, .39, 1.34, .8, '#68645c', iron);
    if (!m.fine) continue;
    for (let j = 0; j < 13; j++) {
      const y = .45 + j * .07;
      panel(m, f, u - .54, u + .34, y, y + .019, .818, '#b1b4ae', iron);
    }
  }
  if (!m.fine) return;
  m.slab(f, 2.62, 14.79, 1.11, 1.33, -.08, .09, edge, 'ftu');
  for (let k = 0; k < 14; k++) {
    const v = 1.49 + .62 * k;
    for (let j = 0; j < 7; j++) {
      const h = .14 + j * .76;
      panel(m, f, v + 1.13, v + 1.64, h, h + .019, .021, '#746655', iron);
    }
  }
}

export function underwoodHouse(lib, place = {}) {
  const m = new Mason(lib, place);
  const wall = m.finish('stone-rough', '#776858', .49, .34), roof = m.finish('roof-tile', '#8b857a', .53, .19);
  const trim = m.finish('stucco', windowTrim, .33, .24), edge = m.finish('stone', '#897968', .44, .41);
  m.box(-10.84, 10.84, -2.17, 5.68, -14.87, -2.59, wall, 'flrb');
  // 박공의 돌벽은 굴뚝보다 안에 있다. 처마와 바람막이만 바깥으로 더 나간다.
  const hip = -8.31;
  for (const s of [-1, 1]) {
    const x = 10.84 * s, z = hip + 7.08 * s;
    const gable = [[x, 5.68, -14.87], [x, 5.68, -2.59], [x, 6.22, -2.59], [x, 8.85, hip], [x, 5.96, -14.87]];
    m.poly(gable, wall, [s, 0, 0]);
    const slope = [[-11.53, 5.97, z], [11.53, 5.97, z], [11.53, 9.07, hip], [-11.53, 9.07, hip]];
    m.poly(slope, roof, [0, 1, .5 * s]);
    m.poly(slope.map(([x, y, z]) => [x, y - .249, z]), trim, [0, -1, -.5 * s]);
    m.box(-11.53, 11.53, 5.59, 5.97, z - .05, z + .05, trim, 'flrbu');
    if (m.fine) for (let k = 1; k < 22; k++) {
      const h = 6.006 + k * 3.1 / 22, v = z + k * (hip - z) / 22;
      ribbon(m, [-11.53, h, v], [11.53, h, v], .033, [0, 1, s * .5], '#68635e', iron);
    }
  }
  for (const s of [-1, 1]) {
    const x = 10.77 * s, cap = s > 0 ? 10.42 : 9.86;
    m.box(x - .52, x + .52, -.51, cap, -9.43, -7.55, wall);
    m.box(x - .61, x + .61, cap - .45, cap - .09, -9.58, -7.39, edge, 'flrb');
    m.box(x - .71, x + .71, cap, cap + .15, -9.73, -7.26, wall);
    if (!m.fine) { m.box(x - .59, x + .59, 9.18, cap, -8.53, -8.22, edge); continue; }
    for (const z of [-15.39, -1.23]) {
      strut(m, [x + .779 * s, 5.81, z], [x + .779 * s, 8.91, -8.31], .25, windowTrim, iron);
      if (s > 0) strut(m, [-11.54, 5.991, z], [11.54, 5.991, z], .138, down, iron);
    }
    panel(m, front, x - .48, x + .48, cap - .22, cap - .049, -7.338, '#252321', iron);
  }
  const f = face(10.84, 0, 1, 0);
  if (m.fine) {
    for (const z of [7.56, 9.43]) m.slab(f, z - .088, z + .088, .08, 8.11, -.03, .59, edge, 'flrt');
    for (let j = 0; j < 19; j++) {
      const h = .55 + j * .493;
      panel(m, f, 7.56, 9.43, h, h + .04, .483, '#988a78', iron);
    }
  }
  eastDetails(m, f, trim, edge);
  for (const u of [5.57, 13.37]) {
    casement(m, f, u, 0, 1.38, trim, 1);
    casement(m, f, u, 0, 1.58, trim, 2, .15, 1.04);
  }
  casement(m, front, -1.87, -2.59, 1.87, trim);
  for (const x of [-10.26, -4.34, 3.87, 10.33]) {
    if (m.fine) {
      strut(m, [x, 6.02, -1.21], [x, 4.85, -2.26], .122, down, iron);
      strut(m, [x, 4.85, -2.26], [x, -.22, -2.38], .106, down, iron);
    }
  }
  dormers(m, roof, trim);
  bays(m, wall, roof, trim, edge);
  entry(m, wall, trim, m.finish('stone', '#c1ad95', .28, .27));
  return m.build('Underwood Family Memorial House');
}
