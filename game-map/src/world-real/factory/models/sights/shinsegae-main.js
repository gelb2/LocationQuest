// 정본: [신세계백화점 본점 본관](../../../../../../design/landmarks/MODERN-CANON.md#신세계백화점-본점-본관)
// 분수대 쪽의 둥근 모서리에 시계와 현관을 맞춘다. 긴 쪽 여섯 칸, 짧은 쪽 다섯 칸이다.
import { Mason, face } from '../mason.js';
import { chillers } from '../curtain.js';
import { letters } from '../letters.js';
import { belt, column, cover, edges, metal, sheet, skylight, wall, wing } from './parts-modern.js';
import { entranceFascia } from './shinsegae-door-modern.js';
import { dial } from './clock-modern.js';
import { alleyWall, namePlate, soffit } from './shinsegae-detail-modern.js';

const left = Math.atan2(34.2, 16.9), right = Math.atan2(3.6, 33);
const mid = (left + right) / 2, radius = 8.4, arcLength = (left - right) * radius;
function at(u, offset = 0) {
  const a = mid - u / radius;
  return [24.351586 - Math.sin(a) * (radius + offset), -11.793299 + Math.cos(a) * (radius + offset)];
}
function tangent(u, offset = 0) {
  const [x, z] = at(u, offset), a = mid - u / radius;
  return face(x, z, -Math.sin(a), Math.cos(a));
}
const arc = Array.from({ length: 10 }, (_, i) => at((i / 9 - .5) * arcLength));
const ring = [[60.8, -41.3], [58.3, -18.1], [55.9, -.6], [55, 0], ...arc.slice().reverse(),
  [.5, -41.1], [.1, -43.5], [1.3, -45.1], [2.3, -52.2], [57.6, -45.5]];
const attic = [[58, -42], [53.5, -4], [30, -5], [22.5, -6.2], [20.2, -8], [3.8, -41.8], [5, -49], [55, -43.5]];
const rows = [[6.65, 8.64], [10.16, 12.97], [14.79, 17.08], [19.68, 21.63]];
const glow = { rough: .27, metal: .25, glow: .64 };

// 동쪽 거리에서 옆으로 돌아가는 네 줄의 유리. 보행자 높이의 벽은 나무에 가려 있다.
function returnWall(m, { f, length, i }, stone, trim) {
  const r = length * (i === 16 ? .33 : .38), c = length / 2;
  wall(m, f, 0, length, -1, 24.63, stone, rows.map(([y0, y1]) => ({
    u0: c - r, u1: c + r, y0, y1, pane: 'return', bars: [i === 16 ? 2 : 1, 0],
  })), { depth: .23, seed: i, glass: '#737a7a', frame: '#a6a49d', sill: trim, rooms: 'glass' });
  if (m.fine) for (const [y0, y1] of rows) {
    for (let y = y0 + .19; y < y1; y += .168) {
      m.leaf(f, [[c - r, y, -.18], [c + r, y, -.18], [c + r, y + .047, -.08], [c - r, y + .047, -.08]], '#959694', metal);
    }
  }
}

function shopWall(m, e, count, stone, base, trim) {
  const { f, length } = e, pitch = length / count;
  for (let i = 0; i < count; i++) {
    const a = i * pitch, b = a + pitch, u = (a + b) / 2, r = pitch * .35;
    const upper = rows.map(([y0, y1]) => ({ u0: u - r, u1: u + r, y0, y1, bars: [2, 0] }));
    const shop = { u0: a + .75, u1: b - .75, y0: .29, y1: 4.62, bars: [2, 0], tone: '#b5d6e3' };
    // 각 칸의 양 끝에 돌을 남긴다. 진열창에 옆 칸의 사선이 걸치지 않는다.
    wall(m, f, a, b, -1, 24.63, stone, [shop, ...upper], {
      depth: .36, frame: '#82898d', glass: '#7c8384', seed: e.i * 13 + i, rooms: 'glass',
    });
    if (m.fine) {
      for (const x of [shop.u0, shop.u1]) m.slab(f, x - .09, x + .09, .23, 4.72, -.34, .049, base, 'flr');
      m.slab(f, a + .61, b - .61, 4.59, 4.87, -.36, .17, base, 'flrtu');
      for (const [y0, y1] of rows) {
        for (const v of [u - r / 3, u + r / 3]) m.slab(f, v - .069, v + .069, y0, y1, -.34, -.02, trim, 'flr');
        m.slab(f, u - r - .09, u + r + .09, y0 - .13, y0, 0, .1, trim, 'flrtu');
        // 백화점의 창 안에는 수평 루버가 있다. 유리는 세로 창살 아래까지 이어진다.
        for (let y = y0 + .19; y < y1; y += .168) {
          m.leaf(f, [[u - r, y, -.33], [u + r, y, -.33], [u + r, y + .081, -.27], [u - r, y + .081, -.27]], '#808793', metal);
        }
      }
      for (const [y0, y1] of [[8.71, 10.04], [13, 14.62]]) {
        m.slab(f, u - r, u + r, y0, y1, 0, .055, base, 'f');
        for (const n of [-1, 0, 1]) {
          const x = u + n * r * 2 / 3;
          m.slab(f, x - r / 3 + .065, x + r / 3 - .065, y0 + .086, y1 - .084, .03, .11, stone, 'flrtu');
        }
      }
      const t = i ? .31 : .24;
      m.slab(f, i ? a - t : a, a + t, 5.58, 17.47, 0, .12, trim, 'flr');
      m.slab(f, i ? a - t - .09 : a, a + t + .09, 16.89, 17.3, .12, .22, trim, 'flru');
    }
  }
  for (const y of [17.81, 22.01]) m.leaf(f, [[0, y, .055], [length, y, .055], [length, y + .07, .055], [0, y + .07, .055]], '#dcbd73', glow);
  if (m.fine) {
    for (const [lo, hi, w] of [[17.56, 17.65, .11], [21.92, 22.12, .137], [24.27, 24.46, .27]]) {
      m.slab(f, 0, length, lo, hi, 0, w, trim, 'flrtu');
    }
  }
  // 모서리 난간은 두 벽의 첫 칸까지 감싼다.
  const from = e.i === 3 ? 0 : length - pitch, to = from + pitch;
  m.slab(f, from, to, 13.27, 14.11, 0, 1.26, trim, 'flrtu');
  m.slab(f, from, to, 14.94, 15.11, 1.04, 1.26, trim, 'flrtu');
  if (m.fine) {
    m.sheet(f, [[from, 14.94], [to, 14.94], [to, 15.11], [from, 15.11]].map(p => [...p, 1.04]), trim, [0, 0, -1]);
    for (let u = from + .21; u < to; u += .34) {
      m.slab(f, u - .066, u + .066, 14.1, 14.97, 1.09, 1.23, trim, 'flr');
      m.sheet(f, [[u - .066, 14.1], [u + .066, 14.1], [u + .066, 14.97], [u - .066, 14.97]].map(p => [...p, 1.09]), trim, [0, 0, -1]);
    }
    soffit(m, f, (from + to) / 2, pitch);
    for (const v of [from + .71, to - .71]) m.slab(f, v - .14, v + .14, 12.04, 13.28, 0, .82, trim, 'flru');
  }
  const [start, end] = e.i === 3 ? [0, 4.31] : [length - 4.31, length];
  m.slab(f, start, end, 24.48, 26.26, -.12, .025, stone, 'flr');
  m.sheet(f, [[start, 24.61], [end, 24.61], [end, 26.26], [start, 26.26]].map(p => [...p, -.12]), stone, [0, 0, -1]);
  m.slab(f, start, end, 26.26, 26.7, -.12, .56, trim, 'flrtu');
}

// 아홉 칸의 창틀 뒤에서 유리를 잇는다. 끝점은 같은 원 위에 두어 두 장 사이가 벌어지지 않는다.
function cornerPanels(m, low, high, cuts) {
  for (let i = 1; i < cuts.length; i++) {
    const [a, b] = [cuts[i - 1], cuts[i]].map(t => at((t / 9 - .5) * arcLength, -.049));
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const f = face(a[0], a[1], (a[1] - b[1]) / d, (b[0] - a[0]) / d);
    m.leaf(f, [[0, low, 0], [d, low, 0], [d, high, 0], [0, high, 0]], low < 1 ? '#7b939e' : '#758080', { rough: .18, metal: .31, glow: .21 });
  }
}

function turn(m, stone, trim, base) {
  cornerPanels(m, -1, 5.5, [2, 4.5, 7]);
  for (const [lo, hi] of [[6.64, 8.64], [10.15, 13], [14.5, 17.05], [19.65, 21.65]]) {
    cornerPanels(m, lo, hi, [0, 3, 6, 9]);
  }
  for (let i = 1; i < arc.length; i++) {
    const [x, z] = arc[i - 1], [X, Z] = arc[i];
    const len = Math.hypot(X - x, Z - z), f = face(x, z, (z - Z) / len, (X - x) / len);
    const gap = (lo, hi) => m.slab(f, 0, len, lo, hi, 0, 0, stone, 'f');
    const light = (lo, hi) => {
      // 유리와 둥근 돌벽 사이의 수평 틈을 창턱과 인방으로 닫는다.
      if (lo > 1) m.slab(f, -.011, len + .011, lo - .05, lo, -.204, -.004, stone, 't');
      m.slab(f, -.011, len + .011, hi, hi + .05, -.204, -.004, stone, 'u');
      if (m.fine && lo > 1) for (let y = lo + .21; y < hi - .08; y += .168) {
        m.leaf(f, [[0, y, -.038], [len, y, -.038], [len, y + .073, .02], [0, y + .073, .02]], '#95958d', metal);
      }
    };
    if (i <= 2 || i >= 8) gap(-1, 5.5);
    else {
      light(-1, 5.5);
      if (i === 3 || i === 7) m.slab(f, i === 3 ? -.03 : len - .04, i === 3 ? .04 : len + .03, -1, 5.5, -.185, .018, stone, 'flr');
    }
    gap(5.5, 6.64);
    light(6.64, 8.64);
    gap(8.64, 10.15);
    light(10.15, 13);
    gap(13, 14.5);
    light(14.5, 17.05);
    gap(17.05, 19.65);
    light(19.65, 21.65);
    gap(21.65, 26.42);
    const [x0, z0] = at(((i - 1) / 9 - .5) * arcLength, -.12);
    const [x1, z1] = at((i / 9 - .5) * arcLength, -.12);
    m.poly([[x0, 24.6, z0], [x1, 24.6, z1], [x1, 26.26, z1], [x0, 26.26, z0]], stone, [-f.nx, 0, -f.nz]);
    if (m.fine) for (let k = 0; k < 4; k++) {
      const u = (i - 5.5) * arcLength / 9;
      if ((i > 3 && i < 8 && k === 1) || (i === 2 || i === 9)) continue;
      const [a, b] = rows[k];
      m.slab(tangent(u), -.082, .082, a - .16, b + .02, -.204, .11, trim, 'flr');
    }
  }
  const front = tangent(0);
  m.slab(front, -1.57, 1.57, 8.84, 13.34, -.37, .23, stone, 'flrtu');
  for (const s of [-1, 1]) {
    m.slab(tangent(s * 3.84), -.48, .48, -.6, 13.64, -.48, .29, stone, 'flrtu');
    m.slab(tangent(s * 1.65), -.15, .15, 6.54, 13.39, -.29, .17, trim, 'flrtu');
    if (m.fine) {
      const join = tangent(s * 1.65);
      for (const [h, b, d] of [[12.41, .154, .237], [12.56, .12, .276], [12.97, .19, .347], [13.1, .263, .412]]) {
        m.slab(join, -b, b, h, h + (h === 12.56 ? .411 : .184), .117, d, base, 'flrtu');
      }
      for (let j = -1; j <= 1; j++) m.slab(join, j * .084 - .017, j * .084 + .017, 12.61, 13.04, .26, .316, trim, 'flr');
    }
    m.slab(tangent(s * 3.72), -.41, .41, 12.1, 13.34, 0, .88, trim, 'flrtu');
  }
  dial(m, front, 0, 11.58, .37, .91, 585, { rim: '#544739', paper: '#262527', ink: '#f3d897', marks: 'roman', minuteTicks: true });
  m.slab(front, -1.26, 1.26, 8.96, 10.02, .17, .41, base, 'flrtu');
  m.slab(front, -1.012, 1.012, 9.105, 9.892, .39, .44, m.finish('metal-roof', '#282724', .12, .05), 'flrtu');
  if (m.fine) m.leaf(front, [[-1.012, 9.105], [1.012, 9.105], [1.012, 9.892], [-1.012, 9.892]].map(p => [...p, .45]), '#211f21', { rough: .6, metal: .18 });
  entranceFascia(m, at, tangent, stone, base, trim);
  for (const u of [-1.55, 1.55]) m.slab(tangent(u), -.228, .228, -.2, 3.46, -.27, .244, base, 'flrtu');
  if (!m.fine) return;
  for (const u of [-2.78, -.89, .89, 2.78]) {
    const [x, z] = at(u, .09);
    column(m, x, z, 14.09, 17.14, .195, trim, { sides: 12 });
  }
  // 이름판 아래의 쇠창살과 문 양쪽에 꺾인 받침이 달린 벽등.
  for (let k = -6; k <= 6; k++) {
    m.bar(front, .204 * k, 3.91, .14, [.044, .96, .084], '#745f47', metal);
  }
  for (const s of [-1, 1]) {
    const f = tangent(s * 3.84);
    m.bar(f, 0, 3.5, .35, [.21, .61, .23], '#342f28', metal);
    m.bar(f, 0, 3.72, .63, [.09, .09, .75], '#43362d', metal);
    m.bar(f, 0, 4.04, .94, [.27, .55, .28], '#cda965', glow);
    for (const y of [3.79, 4.36]) m.bar(f, 0, y, .94, [.38, .09, .38], '#342d22', metal);
    const q = tangent(s * 3.72);
    for (let j = 0; j < 3; j++) m.slab(q, -.38, .38, 12.02 + .42 * j, 12.44 + .42 * j, .3, .92 + .14 * j, base, 'flru');
  }
  namePlate(m, front, trim, base);
  for (const x of [-1.23, -.42, .42, 1.23]) m.slab(front, x - .045, x + .045, 0, 3.33, -.38, -.026, base, 'flr');
  m.slab(front, -1.94, 1.94, 3.3, 3.46, -.38, .085, base, 'flru');
  // SHINSEGAE의 각 글자를 곡면에 접하는 평면으로 돌린다. 뒤쪽으로 꺾인 끝 글자도 돌에 묻히지 않는다.
  for (const [i, ch] of [...'SHINSEGAE'].entries()) {
    const f = tangent((i - 4) * .933);
    letters(m, f, ch, -.339, 23.4, .092, 1.07, '#241f1a', { thick: .147, finish: { rough: .44, metal: .18, glow: .4 } });
    letters(m, f, ch, -.356, 23.431, .132, 1.07, '#ad8c51', { thick: .108, finish: { rough: .36, metal: .38, glow: .82 } });
  }
}

function roundLedges(m, rim) {
  // 난간은 직선 두 곳과 같은 폭을 쓰고, 위쪽 처마는 벽이 꺾이는 데까지 이어 간다.
  for (let i = 0; i < arc.length - 1; i++) {
    const u0 = (i / 9 - .5) * arcLength, u1 = ((i + 1) / 9 - .5) * arcLength;
    const p = (u, w, y) => { const [x, z] = at(u, w); return [x, y, z]; };
    const n = tangent((u0 + u1) / 2);
    if (m.fine) soffit(m, n, 0, u1 - u0);
    for (const [a, b, w, inner] of [[13.27, 14.11, 1.26, 0], [14.94, 15.11, 1.26, 1.04], [26.26, 26.7, .56, -.12]]) {
      for (const [y, s] of [[a, -1], [b, 1]]) m.poly([p(u0, inner, y), p(u1, inner, y), p(u1, w, y), p(u0, w, y)], rim, [0, s, 0]);
      m.poly([p(u0, w, a), p(u1, w, a), p(u1, w, b), p(u0, w, b)], rim, [n.nx, 0, n.nz]);
      if (inner) m.poly([p(u0, inner, a), p(u1, inner, a), p(u1, inner, b), p(u0, inner, b)], rim, [-n.nx, 0, -n.nz]);
    }
    if (m.fine) for (let j = 0; j < 3; j++) {
      m.slab(tangent(u0 + (u1 - u0) * (j + .5) / 3), -.067, .067, 14.1, 14.96, 1.06, 1.21, rim, 'flr');
    }
  }
}

// 녹색 설비의 직선과 둥근 굽이를 한 띠로 잇는다. 굽은 안팎의 반지름이 다르다.
function turnOnRoof(m, x, z, r, width, end, color) {
  const y = 27.48, k = m.fine ? 9 : 3, path = [];
  for (let i = 0; i <= k; i++) {
    const t = i / k * Math.PI / 2;
    path.push([r, r - width].map(l => [x + l * Math.cos(t), z + l * Math.sin(t)]));
  }
  path.push([[end, z + r], [end, z + r - width]]);
  for (let i = 1; i < path.length; i++) {
    const [a, b] = path[i - 1], [c, d] = path[i];
    const at = ([u, v], h = y) => [u, h, v];
    sheet(m, [at(a), at(c), at(d), at(b)], color, metal);
    for (const [p, q] of [[a, c], [d, b]]) {
      sheet(m, [at(p, 26.36), at(q, 26.36), at(q), at(p)], color, metal, [q[1] - p[1], 0, p[0] - q[0]]);
    }
    if (m.fine) m.parts.bar(m.place(at(a)), m.place(at(b)), .07, '#37665f', { ...metal, sides: 4 });
  }
  const [a, b] = path.at(-1);
  sheet(m, [[end, 26.36, a[1]], [end, y, a[1]], [end, y, b[1]], [end, 26.36, b[1]]], color, metal, [-1, 0, 0]);
}

function rooftop(m, base, trim) {
  const curb = m.finish('concrete', '#817e6c', .41, .4);
  const green = m.finish('panel', '#577774', .35, .43);
  const deck = m.finish('wood', '#af9578', .37, .48);
  wing(m, [[32, -17.4], [34, -40.5], [56.87, -37.87], [54.8, -15.8]], 26.32, 26.83, curb, '#3c5043', { cap: curb, lip: .25 });
  skylight(m, 48.57, 53.3, -16.06, -5.54, 26.33, 26.65, base, { nx: 2, nz: 5, color: '#494d42' });
  for (const [x, z, w, end] of [[39.25, -16, 3.36, 33.36], [43.13, -12.13, 3.8, 28.27]]) {
    const r = w + .85;
    m.box(x + .85, x + r, 26.32, 27.48, -39.45, z, green, 'blrt');
    turnOnRoof(m, x, z, r, w, end, '#537f73');
    if (m.fine) for (let t = z - 1; t > -39; t -= 1.13) {
      m.parts.bar(m.place([x + .85, 27.48, t]), m.place([x + r, 27.48, t]), .06, '#3c6861', { ...metal, sides: 4 });
    }
  }
  m.box(31.6, 44.15, 26.33, 27.3, -42.6, -38.68, green);
  // 옥상 동쪽의 통로와 작은 사각형 구획.
  m.floor([[17.9, -42.8], [22.6, -42.16], [21.8, -27.55], [24.1, -27.42], [23.31, -19.13], [19.64, -19.52], [20.21, -26.28], [16.12, -26.8]], 26.4, deck);
  m.floor([[9.6, -38.15], [31.14, -35.61], [30.96, -34.14], [9.4, -36.66]], 26.422, trim);
  if (!m.fine) return;
  m.box(24.23, 28.47, 26.31, 26.59, -24.6, -20.6, base);
  m.box(25.04, 27.58, 26.57, 26.65, -23.78, -21.4, trim);
  for (const [x, z, dx, dz] of [[11.8, -36.3, 4.44, 7.56], [19.3, -19.7, 5.37, 5.51], [48.42, -36.48, 4.31, 3.3]]) {
    m.box(x, x + dx, 26.28, 27.2, z, z + dz, trim);
    m.box(x + .3, x + dx - .3, 27.17, 27.24, z + .28, z + dz - .28, curb);
  }
  chillers(m, 25.6, 30.9, -15.7, -11.83, 26.35, 1.01);
  chillers(m, 28.9, 31.8, -34.1, -27.1, 26.35, 1.12);
}

export function shinsegaeMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#b4bdce', .2, .35);
  const base = m.finish('stone', '#818a98', .25, .4);
  const trim = m.finish('concrete', '#c1ccda', .2, .3);
  for (const e of edges(ring)) {
    if (e.i === 3 || e.i === 13) shopWall(m, e, e.i === 3 ? 5 : 6, stone, base, trim);
    else if (e.i >= 14 && e.i <= 16) returnWall(m, e, stone, trim);
    else if (e.i <= 1) alleyWall(m, e, stone, trim, base);
    else if (e.i === 2 || e.i > 16) m.slab(e.f, 0, e.length, -1, 24.63, 0, 0, stone, 'f');
  }
  turn(m, stone, trim, base);
  roundLedges(m, trim);
  const corner = e => e.i > 3 && e.i < 13;
  belt(m, ring, -1, .25, .13, base, corner);
  belt(m, ring, 5.46, 5.69, .17, trim);
  belt(m, ring, 17.18, 17.43, .18, trim);
  belt(m, ring, 21.68, 22.02, .26, trim);
  belt(m, ring, 24.49, 25.03, .59, trim, corner, 24.63);
  cover(m, ring, 24.63, '#82796a');
  wing(m, attic, 24.61, 26.35, stone, '#66695d', { cap: trim, lip: .21 });
  rooftop(m, base, trim);
  return m.build('Shinsegae Main Store');
}
