// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울고등검찰청사-신관)
// 서울고등검찰청사 신관. 지붕은 본관보다 북서쪽에 있다.
import { Mason, face, front } from '../mason.js';
import { crate, chillers, parapet } from '../curtain.js';
import { glassDoors, panel, recesses, roofArray, stairs, storey } from './parts-large.js';

const plan = [[-33.3, -2.5], [-32.7, -19.3], [33.3, -16.8], [32.7, 0]];
const level = 74.65;

function top(m, stone, roof) {
  m.box(13.25, 31.48, level, 75.36, -16.25, -1.29, roof);
  m.box(13.35, 16.19, 75.36, 76.75, -16.23, -9.1, stone);
  roofArray(m, -31.96, 13.05, -16.61, -9.06, 74.98, 28, 5);
  roofArray(m, -5.3, .23, -9.03, -7.82, 74.94, 4, 1);
  if (!m.fine) return;
  chillers(m, 17.77, 29.74, -15.62, -12.11, 75.36, 1.04, 2.48);
  chillers(m, 23.83, 29.74, -8.46, -2.94, 75.36, 1.04, 2.48);
  for (const [l, r, a, b] of [[18.2, 22.67, -12, -9.3], [24.41, 29.73, -11.87, -8.75]]) {
    crate(m, l, r, 75.36, 76.4, a, b, '#898c89');
  }
  parapet(m, 13.23, 31.49, -16.25, -1.29, 75.36, 76.13, .37, '#ded7c8');
  crate(m, -32.37, -31.97, level, 75.3, -17.47, -2.58, '#d6d6cc');
  crate(m, -32.21, 13.24, level, 75.35, -17.92, -17.51, '#d8d5c9');
}

const steel = { rough: .4, metal: .54 };
const tones = ['#264553', '#395769', '#243c4d', '#35535a', '#193444'];
const south = face(-.3, -1.25, -.03785, .999283);
const west = face(-33, -10.9, -.999363, -.035691);

const rows = Array.from({ length: 7 }, (_, i) => [8.9 + i * 8.24, i === 6 ? 67.35 : 15.95 + i * 8.24]);
const glazing = { clear: 1.49, depth: .32, rail: 0, tones, frame: '#526371', lit: .33 };

function windows(m, f, stone, side) {
  const bays = side ? 5 : 21, w = bays * (side ? 1.38 : 1.42);
  recesses(m, f, -w, w, rows, bays, .51, stone, glazing);
  if (side) {
    recesses(m, f, -4.14, 4.14, [[68.47, 71.12]], 3, .51, stone, glazing);
    m.slab(f, -7.32, -6.9, 8.41, 67.99, -.11, .97, stone, 'flrtu');
    m.slab(f, 6.9, 7.32, 8.41, 67.99, -.11, .97, stone, 'flrtu');
  } else {
    for (let j = 0; j < 6; j++) {
      const x = (j - 2.5) * 8.52;
      recesses(m, f, x - 2.84, x + 2.84, [[68.47, 71.12]], 2, .51, stone, glazing);
    }
  }
  if (!m.fine) return;
  const mortar = m.finish('stone-large', '#b0b1aa', .14, .21);
  for (const [lo, hi] of rows) {
    if (side) m.slab(f, -7.18, 7.18, hi, hi + .34, .03, .95, stone, 'ftu');
    for (const y of [lo + .77, lo + 4.02, hi - 1.47]) {
      panel(m, f, -w, w, y, y + .118, .28, '#7b8b92', steel);
    }
    for (let i = 0; i < bays; i++) {
      const u = (i * 2 + 1 - bays) * w / bays;
      const opacity = ((i * 7 + Math.round(lo * 5)) % 11);
      if (opacity < 6) panel(m, f, u - .71, u + .71, hi - 1 - opacity * .38, hi - .08, .214, '#51606a', { metal: .17, rough: .34 });
      for (const s of [-1, 1]) panel(m, f, u + s * .68 - .044, u + s * .68 + .044, lo, hi, .27, '#73808a', steel);
    }
    m.slab(f, -w, w, lo - .56, lo - .515, .03, .54, mortar, 'f');
  }
  for (let j = 0; j <= bays; j++) {
    const u = (j * 2 - bays) * w / bays;
    m.slab(f, u - .021, u + .021, 8.84, level, .02, .56, mortar, 'f');
  }
}

function rear(m, stone) {
  // 누에다리에서 보아 왼쪽 세 칸과 오른쪽 열 칸의 간격이 다르다.
  const f = face(.3, -18.05, .03785, -.999283);
  const a = -30.27, b = -16.63, c = 1.26, d = 29.66;
  recesses(m, f, a, b, rows, 3, .51, stone, glazing);
  recesses(m, f, c, d, rows, 10, .51, stone, glazing);
  for (const u of [-23.22, -18.96, 5.43, 11.01, 13.99, 19.74, 22.56]) {
    recesses(m, f, u - 1.32, u + 1.32, [[68.47, 71.12]], 1, .51, stone, glazing);
  }
  const seam = m.finish('stone-large', '#b2b1aa', .18, .24);
  m.slab(f, .14, .46, 1.62, level, -.06, .63, seam, 'flrt');
  for (const [u, clear] of [[-14.94, 1.42], [-8.7, 2.92], [-2.2, 1.42]]) {
    const r = clear * .5;
    recesses(m, f, u - r - .39, u + r + .39, [[8.9, 67.35]], 1, .52, stone, {
      ...glazing, clear, lit: .1, panes: clear > 2 ? 2 : 1,
    });
    if (m.fine) for (let i = 1; i <= 13; i++) {
      const y = 8.89 + i * 4.12;
      panel(m, f, u - r, u + r, y - .071, y + .071, .29, '#445760', steel);
      panel(m, f, u - r, u + r, y - .69, y - .071, .24, '#38505a', steel);
    }
  }
  if (!m.fine) return;
  for (const [lo, hi] of rows) {
    for (const [left, right, n] of [[a, b, 3], [c, d, 10]]) {
      for (const y of [lo + .94, lo + 3.78, hi - 1.37]) {
        panel(m, f, left, right, y, y + .106, .29, '#6f7d84', steel);
      }
      for (let i = 0; i < n; i++) {
        const u = left + (i + .5) * (right - left) / n;
        const k = (Math.round(hi * 4) + i * 7) % 11;
        if (k < 5) panel(m, f, u - .69, u + .69, hi - 1.23 - k * .46, hi - .14, .23, '#536167', steel);
        for (const s of [-1, 1]) {
          panel(m, f, u + s * .69 - .04, u + s * .69 + .04, lo, hi, .28, '#66727b', steel);
        }
      }
      m.slab(f, left, right, lo - .49, lo - .444, .02, .536, seam, 'f');
    }
  }
}

function entrance(m, stone, sill) {
  recesses(m, west, -6.79, 6.79, [[.22, 7.95]], 8, .48, stone, {
    clear: 1.54, depth: .33, tones, lit: .47, rail: .55, panes: 2,
  });
  recesses(m, south, -29.82, -18.46, [[.45, 7.73]], 4, .51, stone, {
    clear: 1.52, depth: .34, tones, rail: .5,
  });
  recesses(m, south, -18.46, 29.6, [[.31, 4.24], [5.03, 7.71]], 6, .51, stone, {
    clear: 7.1, depth: .34, tones, panes: 5, rail: 0,
  });
  m.slab(south, -11.22, 4.37, 4.25, 5.03, -.2, 2.41, stone, 'flrtu');
  glassDoors(m, south, -10.13, 3.32, .36, 3.3, .59, 6, { tone: '#244150' });
  m.box(-11.68, 3.38, 3.51, 4.37, -1.99, 12.89, stone, 'fblrtu');
  for (const x of [-11.12, 2.81]) {
    m.box(x - .31, x + .31, -.43, 3.51, 11.6, 12.39, stone);
    m.box(x - .39, x + .39, -.48, .47, 11.54, 12.47, sill);
  }
  m.box(-11.76, 3.47, -.83, .36, -.71, 2.49, sill);
  stairs(m, -11.76, 3.47, 2.49, 1.02, .36, stone, 3);
  if (!m.fine) return;
  parapet(m, -11.68, 3.38, -1.99, 12.89, 4.37, 4.62, .27, '#c6c4b7');
  for (let j = 0; j < 9; j++) {
    const x = -11.26 + j * 1.77;
    m.box(x, x + .12, 4.37, 4.49, -1.57, 12.48, sill);
    panel(m, front, x, x + .036, 3.53, 4.34, 12.92, '#a0978d', steel);
  }
}

export function seoulProsecutorsAnnex(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#e0dfd6', .27, .22), roof = m.finish('concrete', '#969993', .39, .26);
  storey(m, plan, -1.28, level, stone, roof);
  windows(m, south, stone, false);
  windows(m, west, stone, true);
  rear(m, stone);
  entrance(m, stone, m.finish('stone-large', '#ada89d'));
  top(m, stone, roof);
  return m.build('Seoul High Prosecutors Office Annex');
}
