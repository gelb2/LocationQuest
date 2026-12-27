// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#대한성공회-서울주교좌성당)
// 대한성공회 서울주교좌성당(아서 딕슨 설계, 1926년과 1996년): 십자 평면의 로마네스크 성당. 화강석 벽에 붉은 벽돌 아치를 메워 넣고 주황색 기와를 얹었다. 소탑과 반원 제단은 검은 기와다.
// 원점은 대조표 윤곽의 가운데이고 서쪽 정면이 +z다. 높이 0은 서쪽 마당이다. 북서쪽·남서쪽·동쪽 사진 석 장에서 푼 카메라로 높이를 쟀다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening } from '../gothic.js';
import { churchParts } from './church-parts.js';
import { turned } from './round-parts.js';

const cz = -7.5, half = 4.1, nave = 4.6, aisle = 8.55, armEnd = 19.4, deep = -6.5;

export function anglicanCathedral(lib, options) {
  const m = new Mason(lib, options), { fine } = m, S = [-1, 1], n = fine ? 4 : 2;
  m.slide = .15;
  const granite = m.finish('stone-large', '#c3b9ab', .35, .45), brick = m.finish('brick', '#a4553b', .3, .35), tile = m.finish('roof-tile', '#a9533c', .25, .35), gutter = m.finish('stone', '#4a3f39', .2, .3), slate = m.finish('roof-tile', '#4d5152', .3, .4), coping = m.finish('stone', '#b9b0a2', .35, .45);
  const { corbel, cross } = churchParts(m, { body: granite, trim: granite }), dark = '#2b3338', glass = { rough: .25, metal: .3, glow: .1 }, matte = { rough: .9, metal: 0 };
  const round = (u, h, y0, spring, k = n) => opening(u, h, y0, spring, h, k), leaf = (f, path, w, color = dark, finish = glass) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  /** 벽 한 장과 그 안의 반원 아치. 아치 = { u, h, y0, top, fill 메운 마감, lights: [[du, half, y0, top]], ring, wood }. */
  const wall = (f, outline, arches = [], w = 0, { finish = granite, eaves, depth = .28 } = {}) => {
    m.plate(f, outline, fine ? arches.map(q => round(q.u, q.h, q.y0, q.top - q.h)) : [], w, finish, { depth, eaves });
    for (const q of arches) {
      const back = fine ? w - depth + .02 : w + .03, path = round(q.u, q.h, q.y0, q.top - q.h);
      if (q.fill) { if (fine) m.sheet(f, path.toReversed().map(([u, y]) => [u, y, back]), q.fill, [0, 0, 1], { eaves: q.top }); else leaf(f, path, back, '#9c523c', matte); } else leaf(f, path, back, q.wood ?? dark, q.wood ? { rough: .7, metal: 0 } : glass);
      if (fine && q.ring) m.band(f, path, w + .05, opening(q.u, q.h, q.y0, q.top - q.h, q.h, n, q.ring), w + .05, coping, { eaves: null });
      if (fine || q.keep) for (const [du, h, y0, top] of q.lights ?? []) leaf(f, round(q.u + du, h, y0, top - h, 2), back + .04);
      if (fine && q.lights?.length > 1) for (let i = 1; i < q.lights.length; i++) { const u = q.u + (q.lights[i - 1][0] + q.lights[i][0]) / 2, y = q.lights[i][3] - q.lights[i][1]; m.slab(f, u - .07, u + .07, q.lights[i][2], y, back, back + .14, coping, 'flr', { eaves: null }); m.slab(f, u - .13, u + .13, y - .12, y + .04, back, back + .18, coping, 'flru', { eaves: null }); }
    }
  };
  const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], sheets = (pts, finish, hint) => m.poly(pts, finish, hint, { eaves: null });
  /** 네모 지붕. */
  const hip = (x0, x1, z0, z1, eave, top, out, finish) => { const c = [(x0 + x1) / 2, top, (z0 + z1) / 2], p = [[x0 - out, eave, z1 + out], [x1 + out, eave, z1 + out], [x1 + out, eave, z0 - out], [x0 - out, eave, z0 - out]], d = [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]]; for (let i = 0; i < 4; i++) sheets([p[i], p[(i + 1) % 4], c], finish, d[i]); if (fine) { sheets(p, granite, [0, -1, 0]); for (const [x, , z] of p) { const L = Math.hypot(c[0] - x, c[2] - z), f = face(x, z, -(c[2] - z) / L, (c[0] - x) / L); m.sheet(f, [[0, eave, 0], [0, eave + .16, 0], [L, top + .16, 0], [L, top, 0]], finish, [0, 0, 1]); m.sheet(f, [[0, eave, 0], [0, eave + .16, 0], [L, top + .16, 0], [L, top, 0]], finish, [0, 0, -1]); } } };
  /** 종탑 모양 소탑: 두툼한 아래몸, 문턱 띠, 네 면의 반원 아치, 검은 기와. */
  const turret = (x0, x1, z0, z1, y0, sill, eave, top, foot, out) => {
    const cx = (x0 + x1) / 2, c = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, h = Math.min(hx, hz) * .5; m.box(x0 - .28, x1 + .28, y0, foot, z0 - .28, z1 + .28, granite, 'fblr'); if (fine) m.block([x0 - .28, x1 + .28, z0 - .28, z1 + .28], foot, [x0, x1, z0, z1], foot + .4, coping, 'fblr', { eaves: null });
    for (const [f, r, side] of [[face(cx, z1, 0, 1), hx, 'f'], [face(cx, z0, 0, -1), hx, 'b'], [face(x1, c, 1, 0), hz, 'r'], [face(x0, c, -1, 0), hz, 'l']]) { if (!out.includes(side)) { m.slab(f, -r, r, sill - 1.5, eave, 0, 0, granite, 'f', { eaves: eave }); continue; } m.slab(f, -r, r, foot, sill, 0, 0, granite, 'f', { eaves: sill }); wall(f, rect(-r, r, sill, eave), [{ u: 0, h, y0: sill + .12, top: eave - .4 }], 0, { eaves: eave, depth: .3 }); if (fine) { m.slab(f, -r - .06, r + .06, sill - .16, sill, 0, .1, coping, 'flrtu', { eaves: null }); m.slab(f, -r - .04, r + .04, eave - .4 - h - .08, eave - .4 - h + .06, 0, .07, coping, 'ft', { eaves: null }); leaf(f, rect(-h * .8, h * .8, sill + .3, eave - .7 - h), -.27, '#1f2426', matte); } }
    hip(x0, x1, z0, z1, eave, top, .22, slate);
  };
  /** 반원으로 나온 제단: 벽돌을 메운 아치가 줄지어 서고 검은 고깔 지붕을 쓴다. dir은 나오는 쪽. */
  const apse = (x, z, r, dir, { y0, sill, top, eave, tip, count, low }) => {
    const k = fine ? 10 : 5, from = dir > 0 ? 0 : Math.PI, to = from + Math.PI; turned(m, [x, z], [[r + .12, y0], [r + .12, sill - .15], [r, sill]], k, granite, { from, to }); turned(m, [x, z], [[r, sill], [r, eave - .25]], k, granite, { from, to, eaves: eave });
    const step = Math.PI / count, flat = r * Math.cos(step / 2), h = r * Math.sin(step / 2) * .78;
    for (let i = 0; i < count; i++) { const a = from + step * (i + .5), f = face(x + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)), p = round(0, h, sill + .06, top - h, n - 1); if (fine) { m.sheet(f, p.toReversed().map(([u, y]) => [u, y, .05]), brick, [0, 0, 1], { eaves: top }); const b = from + step * i, g = face(x + Math.cos(b) * flat, z + Math.sin(b) * flat, Math.cos(b), Math.sin(b)); if (i) { m.slab(g, -.09, .09, sill, top - h - .1, 0, r - flat + .16, coping, 'flr', { eaves: null }); m.slab(g, -.16, .16, top - h - .1, top - h + .08, 0, r - flat + .2, coping, 'flru', { eaves: null }); } } else leaf(f, p, .06, '#9c523c', matte); }
    if (low && fine) for (const q of low) { const a = from + Math.PI * q, f = face(x + Math.cos(a) * (r + .12), z + Math.sin(a) * (r + .12), Math.cos(a), Math.sin(a)); m.band(f, round(0, .5, -3.2, -2.1), .06, opening(0, .5, -3.2, -2.1, .5, n, .16), .06, coping, { eaves: null }); leaf(f, round(0, .5, -3.2, -2.1), .07); }
    if (fine) { turned(m, [x, z], [[r + .05, sill - .16], [r + .16, sill - .1], [r + .16, sill], [r, sill + .02]], k, coping, { from, to, eaves: null }); for (let i = 0; i < count * 2; i++) { const a = from + Math.PI * (i + .5) / (count * 2), f = face(x + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)); m.slab(f, -.11, .11, eave - .7, eave - .28, 0, .22, granite, 'flru', { eaves: null }); } }
    turned(m, [x, z], [[r + .3, eave - .28], [r + .38, eave]], k, granite, { from, to, eaves: null }); turned(m, [x, z], [[r + .4, eave], [.02, tip]], k, slate, { from, to, eaves: null });
  };
  /** 박공 위의 빗면 갓돌: 벽 앞으로 나온 앞면, 지붕 위로 솟은 윗면, 지붕 쪽을 보는 뒷면. */
  const cope = (f, h, tip, low, w = .2, thick = .35) => { if (!fine) return; for (const k of S) { const a = [0, tip], b = [k * h, low]; m.sheet(f, [[...a, w], [a[0], a[1] - thick, w], [b[0], b[1] - thick, w], [...b, w]], coping, [0, 0, 1], { eaves: null }); m.sheet(f, [[...a, w], [...b, w], [...b, -.45], [...a, -.45]], coping, [k, 1.5, 0], { eaves: null }); m.sheet(f, [[a[0], a[1] - thick, w], [b[0], b[1] - thick, w], [b[0], b[1] - thick, -.02], [a[0], a[1] - thick, -.02]], coping, [k, -1.5, 0], { eaves: null }); m.sheet(f, [[...a, -.45], [a[0], a[1] - thick - .8, -.45], [b[0], b[1] - thick - .8, -.45], [...b, -.45]], coping, [0, 0, -1], { eaves: null }); m.sheet(f, [[...b, w], [b[0], b[1] - thick, w], [b[0], b[1] - thick, -.45], [...b, -.45]], coping, [k, 0, 0], { eaves: null }); } };
  const pair = (h, gap, y0, top) => [[-gap, h, y0, top], [gap, h, y0, top]];

  // ── 회중석: 낮은 측랑의 벽돌 아치 다섯과 높은 창 일곱, 창 사이의 벽돌 띠.
  for (const s of S) {
    const low = face(s * aisle, 0, s, 0), high = face(s * nave, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q), [a, b] = span(.2, 22.9), [c, d] = span(-3.4, 27.6);
    wall(low, rect(a, b, deep, 4.9), [17.9, 14.15, 10.4, 6.6, 2.85].map(z => ({ u: U(z), h: 1.28, y0: .25, top: 4.36, fill: brick, lights: pair(.3, .37, 2.65, 3.83) })), 0, { eaves: 4.9 }); corbel(low, a, b, 4.9, 0, { drop: .4, pitch: .8 });
    const at = [-1.95, 1.9, 5.75, 9.6, 13.4, 17.2, 21.1]; wall(high, rect(c, d, 7.6, 10.4), at.map(z => ({ u: U(z), h: .43, y0: 8.15, top: 9.7, ring: .1 })), 0, { eaves: 10.4 }); corbel(high, c, d, 10.4, 0, { drop: .38, pitch: .8 });
    for (let i = 1; i < at.length; i++) { const [p, q] = span(at[i - 1] + .6, at[i] - .6), w = (q - p) / 6, top = [2, 1, 0].flatMap(j => arc(p + w * (2 * j + 1), w * .94, 9.35, w * .94, fine ? 3 : 1).toReversed()); if (fine) m.plate(high, [[p, 8.15], [q, 8.15], ...top], [], .025, brick, { eaves: 10.4 }); else leaf(high, rect(p, q, 8.15, 9.75), .03, '#9c523c', matte); }
    if (fine) m.slab(high, c, d, 8, 8.14, 0, .1, coping, 'ft', { eaves: null });
    sheets([[s * (aisle + .45), 4.9, 22.9], [s * nave, 7.9, 22.9], [s * nave, 7.9, -3.4], [s * (aisle + .45), 4.9, -3.4]], tile, [s, 1, 0]);
    sheets([[s * (nave + .5), 10.6, -3.4], [s * (nave + .5), 10.6, 27.5], [0, 13.95, 27.5], [0, 13.95, -3.4]], tile, [s, 1, 0]); if (fine) sheets([[s * (nave + .5), 10.38, -3.4], [s * (nave + .5), 10.38, 27.5], [s * (nave + .5), 10.6, 27.5], [s * (nave + .5), 10.6, -3.4]], tile, [s, 0, 0]);
  }
  if (fine) m.box(-.16, .16, 13.8, 14.15, -3.4, 27.4, tile, 'lrt', { eaves: null });

  // ── 서쪽 정면: 가운데 박공, 소탑 둘, 반원 세례당, 양옆의 박공집.
  const west = face(.35, 27.6, 0, 1);
  wall(west, [[-5, 0], [5, 0], [5, 11.6], [0, 14.75], [-5, 11.6]], [-2.2, 0, 2.2].map(u => ({ u, h: .85, y0: 9.8, top: 11.6, fill: brick, lights: pair(.26, .33, 10, 11.2) })), 0, { eaves: 14 });
  if (fine) { m.leaf(west, circle(0, 13, .6, 14).map(([u, y]) => [u, y, .05]), dark, glass); m.band(west, [...circle(0, 13, .6, 14), circle(0, 13, .6, 14)[0]], .06, [...circle(0, 13, .78, 14), circle(0, 13, .78, 14)[0]], .06, coping, { eaves: null }); }
  cope(west, 5, 14.95, 11.8);
  apse(.35, 28, 3.05, 1, { y0: -2, sill: 4.2, top: 6.25, eave: 7.4, tip: 8.9, count: 6 });
  for (const s of S) {
    const x = .35 + s * 4.35; turret(x - 1.1, x + 1.1, 26.75, 28.95, -2, 11.2, 13.25, 14.75, 3, 'fbrl');
    const out = s > 0 ? 10.8 : 9.6, side = face(s * out, 25.45, s, 0), front = face(0, 28.1, 0, 1), [p, q] = s > 0 ? [5.4, out] : [-out, -4.6], u0 = s > 0 ? 7.15 : -6.9;
    wall(front, rect(p, q, -2, 9), [{ u: u0, h: .8, y0: 1.5, top: 6.66, fill: brick, lights: pair(.27, .34, 4.5, 6) }, { u: s * (out - 1.2), h: .22, y0: 4.6, top: 6.1, ring: .08 }], 0, { eaves: 9 });
    wall(side, [[-2.65, -2], [2.65, -2], [2.65, 8.9], [0, 10.57], [-2.65, 8.9]], [...[-.88, 0, .88].map(u => ({ u, h: .32, y0: 6.65, top: 8.5 })), ...s > 0 ? [{ u: -.4, h: .74, y0: .1, top: 2.95, wood: '#241d19', ring: .32 }] : []], 0, { eaves: 10 }); m.slab(face(0, 22.8, 0, -1), Math.min(-s * out, -s * nave), Math.max(-s * out, -s * nave), 4, 9, 0, 0, granite, 'f');
    if (fine) { m.slab(front, p, q, 1.85, 2, 0, .1, coping, 'ft', { eaves: null }); m.slab(side, -1.4, 1.4, 6.48, 6.64, 0, .12, coping, 'flrtu', { eaves: null }); cope(side, 2.8, 10.8, 9.08, .14, .3); m.slab(front, p, q, 8.62, 8.8, 0, .42, gutter, 'ftu', { eaves: null }); if (s > 0) crucifix(side); }
    for (const k of S) sheets([[s * nave, 10.5, 25.45], [s * (out - .1), 10.5, 25.45], [s * (out - .1), 8.75, 25.45 + k * 3.05], [s * nave, 8.75, 25.45 + k * 3.05]], tile, [0, 1, k]);
  }

  // ── 가운데 탑: 아래층 창 둘, 두 짝 종 아치 둘과 그 사이의 좁은 벽감, 처마 받침, 네모 기와지붕.
  for (const [f, w] of [[face(0, cz + half, 0, 1)], [face(half, cz, 1, 0)], [face(0, cz - half, 0, -1)], [face(-half, cz, -1, 0)]]) {
    wall(f, rect(-half, half, 8, 15.2), [-1.5, 1.5].map(u => ({ u, h: .95, y0: 11.3, top: 13.5, fill: granite, lights: [[0, .33, 11.5, 13.15]] })), 0, { eaves: 15.2, depth: .2 });
    wall(f, rect(-half, half, 15.2, 19.2), [...[-1.5, 1.5].map(u => ({ u, h: .9, y0: 15.35, top: 18.35, fill: brick, keep: 1, lights: pair(.36, .44, 15.4, 17.6) })), ...fine ? [-3.05, 0, 3.05].map(u => ({ u, h: .34, y0: 15.35, top: 17.85, fill: granite })) : []], 0, { eaves: 19.2, depth: .35 });
    if (fine) { m.slab(f, -half - .1, half + .1, 15.02, 15.2, 0, .14, coping, 'flrtu', { eaves: null }); corbel(f, -half, half, 19.3, 0, { drop: .55, pitch: .62, out: .4 }); }
  }
  hip(-half, half, cz - half, cz + half, 19.35, 23, .8, tile); m.bar(face(0, cz, 0, 1), 0, 24.05, 0, [.09, 2.2, .09], '#4b5052', { rough: .5, metal: .6 }); m.bar(face(0, cz, 0, 1), 0, 24.6, 0, [.75, .09, .09], '#4b5052', { rough: .5, metal: .6 });

  // ── 익랑과 그 서쪽의 낮은 측랑, 끝의 박공집과 소탑 둘, 동쪽의 반원 제단.
  for (const s of S) {
    const [p, q] = s > 0 ? [half, armEnd] : [-armEnd, -half], f = face(0, cz + half, 0, 1), b = face(0, cz - half, 0, -1), end = face(s * armEnd, cz, s, 0), mid = s * 11.85;
    wall(f, rect(Math.max(p, -18.7), Math.min(q, 18.7), 7.4, 9), fine ? Array.from({ length: 12 }, (_, i) => ({ u: s * (5.6 + i * 1.12), h: .23, y0: 8.05, top: 8.85 })) : [], 0, { finish: brick, eaves: 9, depth: .2 }); corbel(f, p, q, 9.1, 0, { drop: .3, pitch: .5, finish: brick });
    wall(b, [[-q, deep], [-p, deep], [-p, 9], [-q, 9]], [9.6, 17.5].map(u => ({ u: -s * u, h: 1.05, y0: -5, top: 5.65, fill: brick, lights: u > 10 ? [[0, .5, -3.1, -1.7]] : [] })), 0, { eaves: 9 }); corbel(b, -q, -p, 9.1, 0, { drop: .5, pitch: .9 });
    if (fine) for (let i = 0; i < 15; i++) { const u = -s * (4.9 + i * 1); m.band(b, arc(u, .36, 8.15, .36, 3), .02, arc(u, .36, 8.15, .36, 3, .12), .1, coping, { eaves: null }); }
    for (const k of S) sheets([[s * half, 12.25, cz], [s * (armEnd - .1), 12.25, cz], [s * (armEnd - .1), 9.1, cz + k * (half + .5)], [s * half, 9.1, cz + k * (half + .5)]], tile, [0, 1, k]); if (fine) m.box(Math.min(s * half, s * (armEnd - .2)), Math.max(s * half, s * (armEnd - .2)), 12.1, 12.45, cz - .16, cz + .16, tile, 'fbt', { eaves: null });
    wall(end, [[-half, deep], [half, deep], [half, 9.3], [0, 12.65], [-half, 9.3]], [-1.85, 1.85].map(u => ({ u, h: 1.05, y0: 2.4, top: 7.9, fill: brick })), 0, { eaves: 12 });
    leaf(end, circle(0, 10.35, .65, fine ? 14 : 6), .05); if (fine) { m.band(end, [...circle(0, 10.35, .65, 14), circle(0, 10.35, .65, 14)[0]], .06, [...circle(0, 10.35, .84, 14), circle(0, 10.35, .84, 14)[0]], .06, coping, { eaves: null }); cope(end, 3, 12.95, 10.5, .15); }
    for (const c of [-11.55, -4.5]) { const [x0, x1] = s > 0 ? [18.7, 20.85] : [-20.85, -18.7]; turret(x0, x1, c - 1.1, c + 1.1, deep, 8.86, 11.25, 12.75, c < -9 ? -2.4 : 1.6, 'fbrl'); }
    // 낮은 측랑: 벽돌 아치 둘.
    const [lo, hi] = s > 0 ? [aisle, 15.4] : [-15.4, -aisle], low = face(0, .2, 0, 1); wall(low, rect(lo, hi, deep, 4.9), [10.1, 13.6].map(u => ({ u: s * u, h: 1.42, y0: .25, top: 4.3, fill: brick, lights: pair(.36, .43, 2.3, 3.7) })), 0, { eaves: 4.9 }); corbel(low, lo, hi, 4.9, 0, { drop: .4, pitch: .8 }); sheets([[s * aisle, 4.9, .7], [s * 15.4, 4.9, .7], [s * 15.4, 7.8, cz + half], [s * nave, 7.8, cz + half]], tile, [0, 1, 1]);
    // 끝의 박공집: 아치문과 두 짝 창.
    const gable = face(s * 17.45, 1.9, 0, 1), flank = face(s * armEnd, -.75, s, 0), inside = face(s * 15.4, -.75, -s, 0); wall(gable, [[-2.05, deep], [2.05, deep], [2.05, 6.5], [0, 8.55], [-2.05, 6.5]], [{ u: 0, h: .83, y0: 0, top: 2.75, wood: '#3a2b22', ring: .3 }, ...[-.38, .38].map(u => ({ u, h: .3, y0: 4.3, top: 6.05 }))], 0, { eaves: 8 });
    wall(flank, rect(-2.65, 2.65, deep, 6.5), [{ u: -s * 1.9, h: .24, y0: 2.55, top: 4.25, ring: .08 }], 0, { eaves: 6.5 }); m.slab(inside, -2.65, 2.65, deep, 6.5, 0, 0, granite, 'f'); for (const k of S) sheets([[s * 17.45, 8.45, 1.85], [s * 17.45, 8.45, -3.4], [s * 17.45 + k * 2.4, 6.2, -3.4], [s * 17.45 + k * 2.4, 6.2, 1.85]], tile, [k, 1, 0]);
    if (fine) { cope(gable, 2.2, 8.8, 6.6, .12, .3); m.slab(gable, -.95, .95, 4.12, 4.28, 0, .1, coping, 'flrtu', { eaves: null }); for (let i = 0; i < 6; i++) m.slab(gable, -1.25, 1.25, -.2 * (i + 1), -.2 * i, 0, .5 + i * .3, coping, 'flrt', { eaves: null }); }
    apse(s * 13.1, cz - half - 1, 2.9, -1, { y0: deep, sill: .15, top: 2.5, eave: 4.15, tip: 6.7, count: 8, low: [.3, .7] }); m.box(s * 13.1 - 2.9, s * 13.1 + 2.9, deep, 4.1, cz - half - 1, cz - half, granite, 'lr'); for (const k of S) sheets([[s * 13.1 + k * 3.3, 4.15, cz - half - 1], [s * 13.1 + k * 3.3, 4.15, cz - half], [s * 13.1, 6.7, cz - half], [s * 13.1, 6.7, cz - half - 1]], slate, [k, 1, 0]);
    // 성단 옆의 낮은 칸과 곁탑.
    const nook = face(s * 9.3, -14.6, 0, -1); wall(nook, rect(-1.05, 1.05, deep, 1.35), [-.66, 0, .66].map(u => ({ u, h: .27, y0: -1.05, top: .6, fill: brick })), 0, { eaves: 1.35 }); m.box(s * 9.3 - 1.05, s * 9.3 + 1.05, deep, 1.35, -14.6, cz - half, granite, 'lr'); sheets([[s * 9.3 - 1.2, 1.3, -14.9], [s * 9.3 + 1.2, 1.3, -14.9], [s * 9.3 + 1.2, 3.5, cz - half], [s * 9.3 - 1.2, 3.5, cz - half]], tile, [0, 1, -1]);
    const [t0, t1] = s > 0 ? [4.2, 8.3] : [-8.3, -4.2]; m.box(t0, t1, deep, 12.3, -17.1, cz - half, granite, 'fblr'); if (fine) for (const [g, u] of [[face(s * 8.3, 0, s, 0), s * 14.4]]) for (const y of [2.2, 6, 9.8]) leaf(g, round(u, .2, y, y + 1.3, 2), .04); hip(t0, t1, -17.1, cz - half, 12.3, 14, .5, tile);
  }

  // ── 성단: 위층 벽돌 아치 셋, 기와 띠, 아래층의 막힌 아치 일곱, 다각형 끝과 소탑 둘.
  const z0 = -26.1;
  for (const s of S) {
    const f = face(s * 4.4, 0, s, 0), low = face(s * 5.1, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q), [a, b] = span(z0, -17.1);
    wall(f, rect(a, b, 6.9, 10.4), [-18.8, -21.5, -24.2].map(z => ({ u: U(z), h: 1, y0: 7.9, top: 10, fill: brick, lights: pair(.28, .35, 8.55, 9.6) })), 0, { eaves: 10.4 }); corbel(f, a, b, 10.45, 0, { drop: .35, pitch: .8 });
    wall(low, rect(a, b, deep, 6.7), Array.from({ length: 7 }, (_, i) => ({ u: a + (b - a) * (i + .5) / 7, h: .5, y0: 3.4, top: 6.1, fill: brick })), 0, { eaves: 6.7 }); if (fine) m.slab(low, a, b, 3.2, 3.36, 0, .12, coping, 'ftu', { eaves: null }); sheets([[s * 5.5, 6.65, z0], [s * 5.5, 6.65, -17.1], [s * 4.4, 7.45, -17.1], [s * 4.4, 7.45, z0]], tile, [s, 1, 0]);
    sheets([[s * 4.9, 10.6, z0], [s * 4.9, 10.6, cz - half], [0, 13.2, cz - half], [0, 13.2, z0]], tile, [s, 1, 0]);
    const c = s * 5.2; turret(c - 1.05, c + 1.05, -28.45, -26.05, deep, 7.7, 10.4, 11.6, -1.9, 'fbrl');
  }
  const back = face(0, z0, 0, -1); m.plate(back, [[-4.4, 6], [4.4, 6], [4.4, 10.4], [0, 13.35], [-4.4, 10.4]], [], 0, granite, { eaves: 13 }); cope(back, 4.7, 13.6, 10.6, .3); if (fine) for (const s of S) { for (let i = 0; i < 8; i++) { const u = s * (.4 + i * .52), y = 13 - Math.abs(u) * .64; m.slab(back, u - .12, u + .12, y - .3, y, 0, .22, granite, 'flru', { eaves: null }); } }
  cross([0, 13.4, z0 - .1], .95, '#b9b0a2', [0, -1], matte);
  const ends = [[4.2, -28.5], [1.8, -31], [-1.8, -31], [-4.2, -28.5]];
  for (let i = 1; i < ends.length; i++) {
    const [a, b] = [ends[i - 1], ends[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[1] - a[1]) / L, (a[0] - b[0]) / L), g = f.nz > 0 ? face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -(b[1] - a[1]) / L, -(a[0] - b[0]) / L) : f, w = L / 2;
    wall(g, rect(-w, w, deep, 6.2), [-1, 0, 1].map(k => ({ u: k * w * .56, h: w * .245, y0: 1.95, top: 4.2, fill: brick })), 0, { eaves: 6.2, depth: .5 }); m.slab(g, -w - .1, w + .1, deep, -3.4, 0, .25, coping, 'ft'); if (fine) { m.slab(g, -w - .05, w + .05, 1.75, 1.93, 0, .14, coping, 'ftu', { eaves: null }); for (const k of [-.28, .28]) m.slab(g, k * L * .5 - .08, k * L * .5 + .08, 1.95, 3.55, -.12, .04, coping, 'flr', { eaves: null }); corbel(g, -w, w, 6.2, 0, { drop: .6, pitch: .5, out: .3 }); for (const k of S) m.slab(g, k * w - .14, k * w + .14, -3.4, 6, 0, .16, coping, 'flr', { eaves: null }); }
    const o = q => [q[0] * 1.1, 6.35, -28.5 + (q[1] + 28.5) * 1.18 - .1]; sheets([o(a), o(b), [b[0] * .45, 7.7, z0], [a[0] * .45, 7.7, z0]], slate, [0, 1, -.4]);
  }
  return m.build('대한성공회 서울주교좌성당');

  /** 남쪽 문 위의 십자고상: 나무 십자가와 흰 그리스도상, 작은 나무 지붕. */
  function crucifix(f) {
    const wood = '#3b2a20', skin = '#d9d4c8', b = (u, y, w, h, t, c, d = .1) => m.bar(f, u, y, w, [h, t, d], c, matte), u = -.08;
b(u, 4.88, .12, .15, 1.86, wood); b(u, 5.28, .12, 1.05, .15, wood);
    // 흰 그리스도상: 머리, 몸통, 두 다리, 위로 벌린 두 팔.
    b(u, 5.28, .24, .13, .15, skin, .12); b(u, 5.04, .23, .19, .3, skin, .1); b(u, 4.7, .23, .13, .42, skin, .1);
    for (const s of S) m.leaf(f, [[u + s * .07, 5.16, .25], [u + s * .4, 5.31, .22], [u + s * .4, 5.36, .22], [u + s * .07, 5.24, .25]], skin, matte);
    // 십자고상 바로 위의 작은 맞배지붕: 양쪽 경사의 윗면과 밑면, 앞 마구리, 처마 끝.
    const [top, eave, t, out, half] = [6.2, 5.66, .16, .55, .9], dark = m.finish('wood', '#33291f', .2, .3), sheet = (pts, finish, n) => m.sheet(f, pts, finish, n, { eaves: null });
    for (const s of S) {
      const q = (y, w) => [u, y, w], e = (y, w) => [u + s * half, y, w];
      sheet([q(top, out), q(top, 0), e(eave, 0), e(eave, out)], slate, [s * .6, 1, 0]); sheet([q(top - t, out), q(top - t, 0), e(eave - t, 0), e(eave - t, out)], dark, [-s * .6, -1, 0]); sheet([q(top, out), e(eave, out), e(eave - t, out), q(top - t, out)], dark, [0, 0, 1]); sheet([e(eave, 0), e(eave, out), e(eave - t, out), e(eave - t, 0)], dark, [s, 0, 0]);
    }
  }
}
