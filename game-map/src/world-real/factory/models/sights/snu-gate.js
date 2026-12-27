// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#서울대학교-정문)
import { Mason, face } from '../mason.js';
import { panel, ribbon, solid, strut } from './parts-large.js';

const metal = { rough: .49, metal: .31 };
const coat = '#d0d3d4', edge = '#73716a', nut = '#73746e';
const light = glow => ({ ...metal, glow: -glow });
const span = 1.43, gap = 1.07;

// ㅅ은 같은 폭의 두 철판이다. 위에서 보면 가운데로 빛이 들고 꼭짓점과 중간에서만 이어진다.
function diagonal(m, s) {
  for (const t of [-1, 1]) {
    const out = [0, 0, t], z = span * t, inner = gap * t;
    const n = m.fine ? 11 : 1;
    const at = (f, k, v = z) => [s * (9.14 - k * .718) * f, (9.954 - k * 1.42) * (1 - f) + (.544 - k * .53) * f, v];
    const plate = (a, b, w, k) => [at(a, w, k), at(b, w, k)];
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      const pts = (k, l, v) => [...plate(a, b, k, v), at(b, l, v), at(a, l, v)];
      const color = i % 3 ? '#d0d4d5' : '#c9cdce';
      solid(m, pts(0, 1, z), color, light(.28 + 1.09 * b ** 4), out);
      solid(m, pts(0, 1, inner), '#aeafad', light(.46 + .77 * b ** 4), [0, 0, -t]);
      for (const k of [0, 1]) {
        const hint = k ? [-s, -1, 0] : [s, 1, 0];
        const skin = [...plate(a, b, k, z), at(b, k, inner), at(a, k, inner)];
        solid(m, skin, k ? '#bcb4a6' : '#888a87', light(k ? 1.14 : .23 + .82 * b ** 5), hint);
      }
      if (!m.fine) continue;
      const v = z + .012 * t;
      ribbon(m, at(a, 0, v), at(a, 1, v), .018, out, edge, metal);
      for (const k of [.063, .94]) {
        for (let j = 0; j < 11; j++) {
          const x = (i + (j + .5) / 11) / n;
          ribbon(m, at(x - .00165, k, v), at(x + .00165, k, v), .037, out, nut, metal);
        }
      }
    }
    solid(m, [at(1, 0, z), at(1, 0, inner), at(1, 1, inner), at(1, 1, z)], coat, metal, [s, -1, 0]);
    if (!m.fine) continue;
    for (const k of [0, 1]) {
      ribbon(m, at(0, k, z + t * .011), at(1, k, z + t * .011), .033, out, '#636464', light(k ? 1.28 : .26));
    }
    for (let i = 0; i < 27; i++) {
      const p = at((i + .5) / 27, .44, inner - t * .01);
      ribbon(m, [p[0] - .053, p[1] + s * .045, p[2]], [p[0] + .053, p[1] - s * .045, p[2]], .19, [0, 0, -t], '#777671', metal);
    }
  }
  const z = gap + .02;
  for (const a of [.06, .49, .94]) {
    const x = s * (8.91 * a), y = 9.56 - 9.24 * a;
    strut(m, [x, y, -z], [x, y, z], .194, coat, light(.27));
  }
}

function upright(m) {
  const x0 = 8.011, x1 = 9.136;
  for (const s of [-1, 1]) {
    const f = face(0, span * s, 0, s);
    const [a, b] = s > 0 ? [x0, x1] : [-x1, -x0];
    const n = m.fine ? 12 : 1;
    for (let j = 0; j < n; j++) {
      const base = 15.85 * j / n, top = 15.85 * (j + 1) / n;
      panel(m, f, a, b, base, top, -.015, j % 3 === 1 ? '#c7cbcd' : coat, light(.38 + 1.04 * (1 - j / n) ** 3));
      if (!m.fine) continue;
      panel(m, f, a, b, top - .011, top + .011, .006, '#82827c', metal);
      for (let i = 0; i < 11; i++) {
        const u = a + (i + .5) * (b - a) / 11;
        const y = base + (i + .5) * (top - base) / 11;
        for (const v of [a + .052, b - .052]) panel(m, f, v - .021, v + .021, y - .021, y + .021, .018, nut, metal);
        for (const h of [top - .052, base + .052]) panel(m, f, u - .021, u + .021, h - .021, h + .021, .022, nut, metal);
      }
    }
    const z = s * (span - .047);
    for (const x of [x0, x1]) {
      solid(m, [[x, 0, s * gap], [x, 0, z], [x, 15.85, z], [x, 15.85, s * gap]], coat, light(x === x0 ? .41 : .257), [x === x0 ? -1 : 1, 0, 0]);
    }
    const q = s * gap;
    solid(m, [[x0, 0, q], [x1, 0, q], [x1, 15.85, q], [x0, 15.85, q]], '#878682', light(.157), [0, 0, -s]);
  }
  // 옆의 두 획과 꼭대기 획을 한 바퀴 돌려서 각각 안쪽에 구멍을 남긴다.
  const corners = (a, b, v, h) => [[a, h, -v], [b, h, -v], [b, h, v], [a, h, v]];
  for (const [a, b, h, r] of [[5.918, x1, 15.85, 16.84], [x0, 10.214, 13.49, 14.41], [x0, 10.214, 11.53, 12.47]]) {
    const lower = corners(a, b, span, h), upper = corners(a, b, span, r);
    const low = corners(a + .34, b - .34, gap, h), high = corners(a + .34, b - .34, gap, r);
    for (let k = 0; k < 4; k++) {
      const p = (k + 1) % 4;
      const side = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]][k];
      solid(m, [lower[k], lower[p], upper[p], upper[k]], coat, light(.37), side);
      solid(m, [low[k], low[p], high[p], high[k]], '#91918e', light(.245), side.map(x => -x));
      solid(m, [upper[k], upper[p], high[p], high[k]], '#868784', light(.22), [0, 1, 0]);
      solid(m, [lower[k], lower[p], low[p], low[k]], '#d1c9b7', light(1.17), [0, -1, 0]);
      if (!m.fine) continue;
      for (const points of [lower, upper]) ribbon(m, points[k], points[p], .046, side, edge, light(points === upper ? .115 : .91));
    }
  }
  // 측면에서 보이는 세로 철판. 앞뒤로 둥근 머리의 리벳이 모서리를 따른다.
  for (const s of [-1, 1]) {
    const f = face(s < 0 ? x0 : x1, 0, s, 0);
    panel(m, f, -gap, gap, 0, 15.85, -.028, '#c0c3c2', light(s < 0 ? .63 : .38));
    if (!m.fine) continue;
    for (const k of [-1, 1]) {
      const u = (gap - .05) * k;
      panel(m, f, u - .022, u + .022, .06, 15.81, -.017, edge, light(.47));
      for (let i = 0; i < 156; i++) {
        const y = (i + .5) * 15.85 / 156;
        panel(m, f, u - .016, u + .016, y - .018, y + .018, -.008, nut, metal);
      }
    }
    for (let i = 1; i < 12; i++) {
      const v = i * 15.85 / 12;
      panel(m, f, -gap, gap, v - .01, v + .01, -.016, edge, metal);
    }
  }
}

export function snuGate(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('stone-large', '#a5a29e', .39, .23);
  for (const s of [-1, 1]) {
    diagonal(m, s);
    const x = 8.71 * s;
    m.box(x - 1.46, x + 1.46, s === 1 ? -1.32 : -.46, .021, -1.87, 1.87, granite);
    for (const z of [-2.28, 2.28]) {
      m.box(x - 1.49, x + 1.49, -.12, .058, z - .31, z + .31, granite, 'fblrt');
      for (const u of [x - 1.01, x + 1.01]) {
        m.box(u - .144, u + .144, -.16, .827, z - .149, z + .149, granite);
        if (!m.fine) continue;
        panel(m, face(u, z, 0, Math.sign(z)), -.12, .12, .56, .765, .164, '#a8a098', light(.91));
        const ring = (r, y) => Array.from({ length: 12 }, (_, k) => [u + r * Math.cos(k * Math.PI / 6), y, z + r * Math.sin(k * Math.PI / 6)]);
        solid(m, ring(.135, .838), '#636768', metal, [0, 1, 0]);
        solid(m, ring(.097, .854), '#f6e9c6', light(2.6), [0, 1, 0]);
      }
    }
  }
  upright(m);
  return m.build('SNU Main Gate');
}
