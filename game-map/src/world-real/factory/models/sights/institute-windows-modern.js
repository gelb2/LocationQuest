// 정본: [구 공업전습소 본관](../../../../../../design/landmarks/MODERN-CANON.md#구-공업전습소-본관)
import { face } from '../mason.js';
import { holesAt, opening, painted, wall } from './parts-modern.js';
import { voussoirs } from './relief-modern.js';

// 창과 문이 있는 칸마다 비늘판 한 장의 끝을 자른다. 직사광을 받는 이음새와 그늘을 함께 남긴다.
export function siding(m, f, a, b, holes, style) {
  wall(m, f, a, b, -1.62, 10.82, style.siding, holes, { depth: .183, frame: '#f6f7f4', glass: '#869196', seed: Math.round(a + b) });
  if (!m.fine) return;
  const cuts = holes.slice().sort((p, q) => p.u0 - q.u0);
  for (let y = .864; y < 10.72; y += .262) {
    let start = a;
    const run = end => {
      if (end > start + .04) {
        m.leaf(f, [[start, y, .006], [end, y, .006], [end, y + .014, .009], [start, y + .014, .009]], '#898d8c', painted);
        m.slab(f, start, end, y + .014, y + .033, 0, .018, style.trim, 'f');
      }
    };
    for (const h of cuts) {
      if (h.y1 < y || h.y0 > y + .034) continue;
      const k = h.arch && y > h.y1 - h.arch ? .5 * (h.u1 - h.u0) * (1 - Math.sqrt(1 - ((y - h.y1 + h.arch) / h.arch) ** 2)) : 0;
      run(h.u0 + k);
      start = Math.max(start, h.u1 - k);
    }
    run(b);
  }
  for (const h of holes) {
    if (h.door || h.arch) continue;
    for (const u of [h.u0, h.u1]) m.slab(f, u - .046, u + .046, h.y0, h.y1, -.16, .071, style.trim, 'flr');
    m.slab(f, h.u0 - .106, h.u1 + .106, h.y0 - .099, h.y0 + .018, -.175, .135, style.trim, 'flrtu');
    m.slab(f, h.u0 - .083, h.u1 + .083, h.y1 - .017, h.y1 + .089, -.18, .085, style.trim, 'flru');
  }
}

function fan(m, f, u, y, r, h, top, style) {
  const { trim, siding } = style;
  if (top) {
    const left = u - r - .046, right = u + r + .046;
    m.plate(f, [[left, y - .04], [right, y - .04], [right, y + h + .09], [left, y + h + .09]],
      [opening(u - r, u + r, y - .022, y + h, h, m.fine ? 12 : 6)], 0, siding, { depth: .16 });
    m.leaf(f, [[left, y - .465], [right, y - .465], [right, y + h + .201], [left, y + h + .201]].map(p => [...p, -.144]), '#828e94', { rough: .14, metal: .3 });
  }
  if (!m.fine) return;
  voussoirs(m, f, u, y, .025, r, h, .247, .07, trim, { key: .198 });
  m.slab(f, u - r - .57, u + r + .57, y - .11, y, 0, .265, trim, 'flrtu');
  for (let i = -3; i <= 3; i++) {
    const x = r * i / 4, width = Math.abs(i) === 2 ? .084 : .023;
    m.slab(f, u + x - width, u + x + width, y, y + h * Math.sqrt(1 - (x / r) ** 2), -.12, -.063, trim, 'flr');
  }
  for (let i = 1; i <= 3; i++) {
    const w = r * Math.sqrt(1 - (i / 4) ** 2), v = y + h * i / 4;
    m.slab(f, u - w, u + w, v - .021, v + .021, -.128, -.087, trim, 'f');
  }
}

// 2층의 사선 격자. 양옆의 작은 한 칸과 가운데 두 칸을 따로 묶는다.
function lattice(m, f, x, width, y, trim) {
  for (let i = 0; i < 3; i++) {
    const low = y + i * .325;
    for (const s of [-1, 1]) {
      const a = x - width * s / 2, b = x + width * s / 2;
      m.sheet(f, [[a, low, -.069], [b, low + .291, -.069], [b, low + .347, -.069], [a, low + .052, -.069]], trim);
    }
  }
}

export function instituteEnd(m, a, b, style) {
  const f = face(0, 0, 0, 1), u = (a + b) / 2;
  const { trim, siding: cladding, base } = style;
  const holes = [];
  for (const s of [-1, 1]) {
    holes.push(...holesAt([u + 1.08 * s], [
      { w: .433, y0: 1.89, y1: 3.26, bars: [0, 1] }, { w: .552, y0: 6.36, y1: 9.57, bars: [1, 3] },
    ]));
    holes.push(...holesAt([s > 0 ? b - 1.05 : a + 1.05], [
      { w: .57, y0: 1.87, y1: 4.45, bars: [0, 1] }, { w: .59, y0: 6.44, y1: 8.98, bars: [0, 1] },
    ]));
  }
  holes.push(...holesAt([u], [
    { w: .896, y0: 1.89, y1: 3.26, bars: [1, 3] }, { w: 3.02, y0: 3.697, y1: 4.97, arch: 1.247, bars: [0, 0] },
    { w: .98, y0: 6.36, y1: 9.57, bars: [1, 3] },
  ]));
  for (const h of holes) if (h.y0 < 4) h.pane = 'lower';
  siding(m, f, a, b, holes, style);
  fan(m, f, u, 3.72, 1.51, 1.247, false, style);
  // 박공의 반원창 위와 양옆은 계단 모양으로 끊는다. 뒤에서 보이는 면도 닫는다.
  const profile = [[a, 10.82], [b, 10.82], [b, 12.36], [u + 2.15, 12.36], [u + 2.15, 12.97],
    [u + 1.48, 12.97], [u, 13.77], [u - 1.48, 12.97], [u - 2.15, 12.97], [u - 2.15, 12.36], [a, 12.36]];
  const cut = [[u - 1.716, 11.05], [u + 1.716, 11.05], [u + 1.716, 12.521], [u - 1.716, 12.521]];
  m.plate(f, profile, [cut], -.019, cladding, { rim: .624, depth: .624, back: true });
  fan(m, f, u, 11.08, 1.67, 1.37, true, style);
  m.slab(f, u - 2.11, u + 2.11, 12.758, 12.978, -.68, .216, trim, 'flrtu');
  if (!m.fine) return;
  for (const x of [u - 1.08, u - .234, u + .234, u + 1.08]) lattice(m, f, x, .45, 8.52, trim);
  m.slab(f, u - 1.72, u + 1.72, 8.47, 8.56, -.19, .043, trim, 'flru');
  for (const [y0, y1, width] of [[1.63, 1.83, 1.91], [5.54, 5.68, 1.925], [6.19, 6.34, 1.9], [9.67, 9.8, 1.83]]) {
    m.slab(f, u - width, u + width, y0, y1, 0, .167, trim, 'flrtu');
  }
  for (const x of [a + 1.05, b - 1.05]) {
    for (const dx of [-.17, .17]) m.slab(f, x + dx - .098, x + dx + .098, 9.47, 10.31, 0, .047, base, 'f');
    m.slab(f, x - .445, x + .445, 9.32, 9.46, 0, .191, trim, 'flrtu');
  }
  for (const d of [-1.4, -1.09, -.78, -.316, 0, .316, .78, 1.09, 1.4]) {
    m.slab(f, u + d - .081, u + d + .081, 5.67, 6.22, -.018, .176, trim, 'flr');
  }
  for (const s of [-1, 1]) {
    const x = s > 0 ? b : a, end = u + s * 1.9;
    m.slab(f, Math.min(x, end), Math.max(x, end), 12.21, 12.42, -.69, .128, trim, 'flrtu');
    m.slab(f, end - .144, end + .144, 5.66, 10.62, -.03, .152, trim, 'flr');
    m.slab(f, end - .183, end + .183, 10.69, 12.36, -.04, .17, trim, 'flr');
    const [l, h] = [Math.min(x, end), Math.max(x, end)];
    for (const y of [11.25, 11.78]) m.slab(f, l, h, y, y + .029, -.058, .016, base, 'f');
  }
}

const house = [{ y0: 1.8, y1: 4.21, w: .9, bars: [1, 3] }, { y0: 6.34, y1: 8.87, w: .87, bars: [1, 3] }];
export function instituteCentre(m, c, style) {
  const { trim, siding: cladding, base } = style;
  const f = face(0, -3.91, 0, 1);
  const holes = holesAt([9.29, 11.46, 12.79, 15.16, 21.28, 23.65, 24.98, 27.15], house);
  holes.push(...holesAt([c], [
    { w: 1.626, y0: .98, y1: 4.21, bars: [0, 0], door: true, pane: 'entrance' },
    { w: 1.64, y0: 6.31, y1: 8.63, bars: [3, 3] },
  ]));
  siding(m, f, 8.64, 27.8, holes, style);
  const gable = [[c - 2.14, 10.69], [c + 2.14, 10.69], [c + 2.14, 12.55], [c + 1.39, 12.55],
    [c + 1.39, 12.12], [c, 12.78], [c - 1.39, 12.12], [c - 1.39, 12.55], [c - 2.14, 12.55]];
  const slots = [-.26, .26].map(x => opening(c + x - .181, c + x + .181, 10.95, 11.74));
  m.plate(f, gable, slots, .14, cladding, { depth: .56, rim: .56, back: true });
  m.leaf(f, [[c - 1.23, 10.87], [c + 1.23, 10.87], [c + 1.23, 11.9], [c - 1.23, 11.9]].map(p => [...p, .026]), '#535c61', painted);
  for (const s of [-1, 1]) {
    const inner = face(s === 1 ? 8.64 : 27.8, s === 1 ? 0 : -3.91, s, 0);
    siding(m, inner, 0, 3.91, holesAt([s === 1 ? 1.05 : 2.86, s === 1 ? 2.95 : .96], house), style);
  }
  if (!m.fine) return;
  for (const x of [10.18, 13.98, 16.49, 19.95, 22.46, 26.26]) {
    for (const u of [x - .235, x + .235]) {
      m.slab(f, u - .142, u + .142, 6.24, 10.738, 0, .203, trim, 'flr');
      for (const [a, b] of [[5.82, 6.24], [9.48, 9.62], [10.19, 10.41]]) m.slab(f, u - .189, u + .189, a, b, 0, .28, trim, 'flrtu');
      const top = [[u - .14, 9.77], [u, 9.62], [u + .14, 9.77], [u, 10.182]];
      m.plate(f, top, [], .254, base, { rim: .078 });
    }
  }
  for (const s of [-1, 1]) {
    const p = c + s * 1.39;
    m.slab(f, c + s * 1.83 - .432, c + s * 1.83 + .432, 12.45, 12.614, -.48, .256, trim, 'flrtu');
    for (const y of [11.414, 11.91, 12.238]) m.slab(f, Math.min(p, p + s * .76), Math.max(p, p + s * .76), y, y + .049, .08, .188, trim, 'ftu');
    m.slab(f, c + s * .335 - .167, c + s * .335 + .167, 12.09, 12.19, .081, .155, base, 'f');
    m.slab(f, c + s * .276 - .236, c + s * .276 + .236, 10.81, 10.94, -.088, .32, trim, 'flrtu');
    const arc = [[0, 10.12], [.036, 10.34], [.12, 10.51], [.306, 10.643], [.589, 10.752]];
    m.band(f, arc.map(([t, y]) => [c + s * t, y]), .22, arc.map(([t, y]) => [c + s * (t + .078), y - .058]), .22, trim);
    m.band(f, [[p, 12.08], [c, 12.67]], .29, [[p, 12.22], [c, 12.81]], .29, trim);
  }
  m.slab(f, c - .537, c + .537, 11.719, 11.836, -.079, .335, trim, 'flrtu');
  m.slab(f, c - .924, c + .924, 9.407, 9.533, -.075, .274, trim, 'flrtu');
  for (const u of [c - .714, c, c + .714]) {
    m.slab(f, u - .084, u + .084, 8.965, 9.419, -.011, .144, trim, 'flr');
    m.slab(f, u - .122, u + .122, 9.273, 9.343, .09, .175, trim, 'flrtu');
  }
  for (const [a, b] of [[8.64, 16.08], [20.36, 27.8]]) {
    for (const y of [5.46, 6.19, 9.51, 10.51]) m.slab(f, a, b, y, y + .129, 0, .11, trim, 'ftu');
    for (let x = a + .08; x < b - .07; x += .267) m.slab(f, x - .068, x + .068, 10.21, 10.48, 0, .179, trim, 'flru');
  }
}
