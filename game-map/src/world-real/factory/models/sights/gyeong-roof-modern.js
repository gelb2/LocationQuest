// 정본: [경교장](../../../../../../design/landmarks/MODERN-CANON.md#경교장)
// 동남쪽 모임지붕의 꼭짓점은 서남쪽보다 낮다. 북쪽에서는 두 날개가 병원 쪽으로 길게 이어진다.
import { face } from '../mason.js';
import { painted, sheet, wall } from './parts-modern.js';

function dormer(m, light, dark) {
  const f = face(0, -1.469, 0, 1), windows = [];
  for (let k = 0; k < 8; k++) {
    const u = 12.353 + k * .67;
    windows.push({ u0: u - .25, u1: u + .25, y0: 11.227, y1: 11.92, bars: [0, 0] });
  }
  wall(m, f, 11.879, 17.494, 10.425, 12.073, light, windows, { depth: .135, glass: '#535456' });
  m.slab(f, 11.906, 17.466, 10.49, 11.127, -.087, .026, dark, 'flru');
  m.slab(f, 11.84, 17.533, 11.115, 11.218, -.065, .092, light, 'ftu');
  const high = [14.687, 12.884, -5.464];
  for (const side of [-1, 1]) {
    const x = 14.687 + side * 2.809;
    m.poly([[x, 10.351, -1.469], [x, 12.073, -1.469], [x, 12.286, -4.894], [x, 11.482, -4.894]], dark, [side, 0, 0]);
    sheet(m, [[x, 12.113, -1.346], [x, 12.361, -4.894], high, [14.687, 12.232, -1.346]], '#615f62', painted);
    if (m.fine) {
      const rim = Array.from({ length: 6 }, (_, i) => {
        const a = i * Math.PI / 10;
        return [x + side * (.041 - .235 * (1 - Math.cos(a))), 11.89 + .215 * Math.sin(a)];
      });
      m.band(f, rim, .077, rim.map(([u, v]) => [u - side * .062, v - .055]), .077, light);
      m.parts.bar(m.place([x, 12.132, -1.346]), m.place(high), .051, '#756e6a', { sides: 4, ...painted });
    }
  }
  m.poly([[11.878, 12.059, -1.469], [17.496, 12.059, -1.469], [17.496, 12.115, -1.469], [14.687, 12.238, -1.469], [11.878, 12.115, -1.469]], light, [0, 0, 1]);
}

export function gyeongRoof(m, light, dark) {
  const tile = m.finish('roof-tile', '#56545b', .44, .35);
  const tip = (x, z, h = 9.954) => [x, h, z];
  const w = tip(-.426, .617), a = tip(10.59, .617), b = tip(10.59, .049);
  const c = tip(18.514, .049), d = tip(18.514, .617), e = tip(27.037, .617);
  const f = tip(27.037, -5.692), g = tip(28.6, -5.692), h = tip(28.6, -16.37);
  const i = tip(18.894, -16.37), j = tip(18.894, -12.19), k = tip(7.554, -12.19);
  const l = tip(7.554, -15.27), t = tip(-.426, -15.27);
  const l1 = tip(5.344, -5.527, 13.231), l2 = tip(3.514, -11.267, 12.086);
  const r1 = tip(20.455, -5.62, 13.231), r2 = tip(22.671, -4.44, 12.414), r3 = tip(23.59, -10.396, 12.353);
  const triangle = (a, b, c) => m.poly([a, b, c], tile, [0, 1, 0]);
  const four = (a, b, c, d) => { triangle(a, b, c); triangle(a, c, d); };
  triangle(w, a, l1); triangle(a, b, l1);
  four(b, c, r1, l1); four(c, d, r2, r1); triangle(d, e, r2);
  triangle(e, f, r2); four(r1, r2, f, r3); triangle(f, g, r3);
  triangle(g, h, r3); triangle(h, i, r3); triangle(i, j, r3); triangle(j, r1, r3);
  four(j, k, l1, r1); triangle(k, l2, l1); triangle(k, l, l2);
  triangle(l, t, l2); four(t, w, l1, l2);
  const path = [w, a, b, c, d, e, f, g, h, i, j, k, l, t, w];
  for (let u = 1; u < path.length; u++) {
    const [x, y, z] = path[u - 1], [x1, , z1] = path[u];
    const bound = [[x, y, z], [x1, y, z1], [x1, y - .247, z1], [x, y - .247, z]];
    m.poly(bound, light, [z - z1, 0, x1 - x]);
  }
  if (m.fine) {
    for (const [p, q] of [[w, l1], [a, l1], [b, l1], [l1, r1], [d, r2], [e, r2], [r2, r1], [r1, r3],
      [g, r3], [h, r3], [i, r3], [j, r3], [l1, l2], [k, l2], [l, l2], [t, l2]]) {
      m.parts.bar(m.place(p), m.place(q), .077, '#777475', { sides: 5, ...painted });
    }
    // 쪽기와의 줄은 두 빗면의 모서리를 잇되 평평한 천장을 뚫지 않는다.
    for (const [p, q, topA, topB, n] of [[w, a, l1, l1, 19], [b, c, l1, r1, 18], [d, e, r2, r2, 15], [g, h, r3, r3, 15]]) {
      const point = (s, t, k) => s.map((v, j) => v * (1 - k) + t[j] * k + (j === 1 ? .016 : 0));
      for (let u = 1; u < n; u++) {
        const k = u / n;
        sheet(m, [point(p, topA, k), point(q, topB, k), point(q, topB, k + .003), point(p, topA, k + .003)], '#373a40', painted);
      }
    }
  }
  dormer(m, light, dark);
}
