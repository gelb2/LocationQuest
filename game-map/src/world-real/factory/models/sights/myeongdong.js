// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#명동대성당)
// 명동대성당(1898): 라틴 십자 평면의 삼랑식 벽돌 성당. 붉은 벽돌 벽에 회색 벽돌로 부벽과 창 둘레를 쌓았다.
// 원점은 대조표 윤곽의 가운데이고 정면(종탑)이 +z다. 평면은 항공 사진, 높이와 창 자리는 정면·옆면 사진에서 푼 카메라로 쟀다. 높이 0은 광장 바닥이다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening, quatrefoil } from '../gothic.js';
import { churchParts } from './church-parts.js';
import { ball, spun, turned } from './round-parts.js';

const axis = .4, ridge = 24.4, eave = 20.1, nave = 5.3, aisle = 11.3, aisleEave = 10.9, roofTop = 14.45, floor = .9;
const bays = [27.2, 22.1, 17.04, 11.95, 6.85, 1.8, -3.2], cross = { zc: -8.25, h: 5.15, x: 14.5 }, west = 28.4, choir = -21.3;
const S = [-1, 1], pane = '#4e5a62', shine = { rough: .22, metal: .3, glow: .1 }, green = '#8ea68f', bud = { rough: .6, metal: .3 };

export function myeongdongCathedral(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 5 : 2;
  m.slide = axis;
  const brick = m.finish('brick', '#a27a68', .25, .3), grey = m.finish('long-brick', '#979388', .3, .35), dim = m.finish('long-brick', '#6f6d68', .3, .35), granite = m.finish('stone', '#b8b1a4', .35, .5), copper = m.finish('metal-roof', '#bcc4ab', .25, .3), spire = m.finish('metal-roof', '#8fae97', .3, .35);
  const part = churchParts(m, { body: brick, trim: grey }), { wall, corbel, plane } = part;
  const dark = (f, path, w, color = pane, finish = shine) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);

  /** 벽 한 장에 뚫은 창들. 창 하나 = { u, h, y0, spring, rise, lights: [[du, half, spring]], roses: [[du, y, r]] }. 회색 벽돌의 둘레와 창살 바탕 위에 유리를 놓는다. */
  const windows = (f, outline, list, { finish = brick, eaves, deep = .32, w = 0 } = {}) => {
    if (!fine) { m.plate(f, outline, [], w, finish, { eaves }); for (const q of list) dark(f, opening(q.u, q.h, q.y0, q.spring, q.rise, 2), w + .04); return; }
    const paths = list.map(q => opening(q.u, q.h, q.y0, q.spring, q.rise, n)); m.plate(f, outline, paths, w, finish, { depth: deep, eaves });
    list.forEach((q, i) => {
      const back = w - deep + .02, rim = q.rim ?? .32; m.band(f, paths[i], w + .06, opening(q.u, q.h, q.y0, q.spring, q.rise, n, rim), w + .06, grey, { eaves: null }); m.slab(f, q.u - q.h - rim, q.u + q.h + rim, q.y0 - .28, q.y0, w, w + .16, grey, 'fu', { eaves: null });
      m.sheet(f, paths[i].map(([u, y]) => [u, y, back]), grey, [0, 0, 1], { eaves: null });
      for (const [du, half, spring] of q.lights) { dark(f, opening(q.u + du, half, q.y0 + .08, spring, half * 1.5, 3), back + .03); for (let y = q.y0 + .9; y < spring; y += q.pitch ?? .95) m.leaf(f, [[q.u + du - half, y, back + .05], [q.u + du + half, y, back + .05], [q.u + du + half, y + .06, back + .05], [q.u + du - half, y + .06, back + .05]], '#2b3034', { rough: .6, metal: .2 }); }
      for (const [du, y, r, petals] of q.roses ?? []) { dark(f, circle(q.u + du, y, r, 12), back + .03); if (petals) rosette(f, q.u + du, y, r, back + .05); else for (const k of [-1, 1]) m.leaf(f, [[q.u + du - r * .7, y - k * r * .7 - .03, back + .05], [q.u + du + r * .7, y + k * r * .7 - .03, back + .05], [q.u + du + r * .7, y + k * r * .7 + .03, back + .05], [q.u + du - r * .7, y - k * r * .7 + .03, back + .05]], '#a9aaa4', { rough: .7, metal: .1 }); }
    });
  };
  /** 둥근 창의 돌 살: 가운데 구멍과 둘레의 여섯 잎. */
  const rosette = (f, u, y, r, w) => { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6, c = Math.cos(a), k = Math.sin(a), q = r * .09; m.leaf(f, [[u + c * r * .3 - k * q, y + k * r * .3 + c * q, w], [u + c * r * .3 + k * q, y + k * r * .3 - c * q, w], [u + c * r + k * q, y + k * r - c * q, w], [u + c * r - k * q, y + k * r + c * q, w]], '#8b8982', { rough: .8, metal: 0 }); } };
  const twin = (u, h, y0, spring, extra = {}) => ({ u, h, y0, spring, rise: h * 1.72, lights: [[-h * .5, h * .4, spring - h * .28], [h * .5, h * .4, spring - h * .28]], roses: [[0, spring + h * .82, h * .4]], ...extra });
  /** 위로 갈수록 물러나는 회색 벽돌 부벽. levels = [[위 높이, 깊이, 반폭], ...]. */
  const pier = (f, u, levels, y0 = -1.2, w = 0) => levels.forEach(([y, deep, half], i) => { const from = i ? levels[i - 1][0] : y0, next = levels[i + 1]?.[1] ?? 0, slope = Math.max(.25, (deep - next) * 1.4), top = y - slope; m.slab(f, u - half, u + half, from, top, w, w + deep, grey, 'flr', { eaves: null }); m.sheet(f, [[u - half, top, w + deep], [u + half, top, w + deep], [u + half, y, w + next], [u - half, y, w + next]], dim, [0, 1, 1]); if (fine) for (const k of S) m.sheet(f, [[u + k * half, top, w], [u + k * half, top, w + deep], [u + k * half, y, w + next], ...next ? [[u + k * half, y, w]] : []], grey, [k, 0, 0]); });
  /** 부벽 위의 작은 첨탑: 회색 벽돌 기둥과 초록 동판 모자. */
  const pinnacle = (x, z, y0, y1, h) => { m.box(x - h, x + h, y0, y1 - h * 2.6, z - h, z + h, grey, 'fblr', { eaves: null }); if (fine) m.box(x - h * 1.25, x + h * 1.25, y1 - h * 2.6, y1 - h * 2.2, z - h * 1.25, z + h * 1.25, dim, 'fblrt', { eaves: null }); m.spire([x, y1 - h * 2.2, z], h, h * 2.2, spire, { crockets: 0, finial: fine }); };

  // ── 측랑과 중앙 벽: 여섯 칸. 칸마다 두 짝 뾰족창과 둥근 창, 칸 사이에 회색 벽돌.
  for (const s of S) {
    const out = face(s * aisle, 0, s, 0), up = face(s * nave, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q), rect = (a, b, y0, y1) => { const [p, q] = span(a, b); return [[p, y0], [q, y0], [q, y1], [p, y1]]; }, mids = bays.slice(1).map((z, i) => (z + bays[i]) / 2);
    windows(out, rect(28, 2, -1.2, aisleEave), mids.slice(0, 5).map(z => twin(U(z), 1.12, 4, 8)), { eaves: aisleEave });
    windows(up, rect(west, -3.2, 13.6, eave), mids.map(z => twin(U(z), 1.12, 15.1, 17.1, { pitch: 1.1 })), { eaves: eave });
    for (const z of bays.slice(1, 5)) pier(out, U(z), [[3.9, .85, .5], [10.4, .55, .46]]); if (fine) { const [p, q] = span(28, 2); m.slab(out, p, q, 3.45, 3.72, 0, .14, grey, 'ftu', { eaves: null }); m.slab(out, p, q, -1.2, floor, 0, .25, granite, 'ft'); }
    for (const z of bays.slice(1, 6)) m.slab(up, U(z) - .3, U(z) + .3, 14.2, eave - .4, 0, .3, grey, fine ? 'flr' : 'f', { eaves: null });
    if (fine) { const [p, q] = span(28, 2), [a, b] = span(west, -3); corbel(out, p, q, aisleEave - .12, 0, { pitch: .9 }); corbel(up, a, b, eave - .12, 0, { pitch: .9 }); }
    plane([[s * 11.85, aisleEave - .08, 28.2], [s * 11.85, aisleEave - .08, 2.1], [s * nave, roofTop, 2.1], [s * nave, roofTop, 28.2]], copper, [s, 1, 0]);
    // 측랑 지붕의 세모 지붕창 셋: 붉은 나무 문살에 초록 지붕.
    for (const z of [24.65, 14.55, 4.35]) { const f = face(s * 9.9, z, s, 0), tip = 13.75, low = 11.95, back = s * 5.9; m.poly([[s * 9.9, low - .15, z - 1.3], [s * 9.9, low - .15, z + 1.3], [s * 9.9, tip, z]], dim, [s, 0, 0]); if (fine) m.leaf(f, [[-.8, low + .1, .04], [.8, low + .1, .04], [0, tip - .45, .04]], '#7a4336', { rough: .8, metal: 0 }); for (const k of S) m.poly([[s * 10.05, low - .25, z + k * 1.45], [s * 10.05, tip + .05, z], [back, tip + .05, z], [s * 7.2, low + 1.2, z + k * 1.45]], copper, [0, 1, k]); if (fine) m.bar(f, 0, tip + .3, .1, [.1, .5, .1], green, bud); }
    // 익랑 옆의 낮은 부속 칸: 둥근 창과 옆문.
    const low = face(s * 14.9, -.38, s, 0), slope = x => roofTop - (x - nave) * (roofTop - 9.2) / 9.7;
    for (const [z, k] of [[2, 1], [-2.75, -1]]) { const f = face(0, z, 0, k), pts = [[nave, -1.2], [14.9, -1.2], [14.9, 9.2], [nave, roofTop]].map(([x, y]) => [x * s * k, y]); m.plate(f, s * k > 0 ? pts : pts.toReversed(), [], 0, brick, { eaves: 9.2 }); }
    if (fine) { const rose = circle(0, 7.5, .95, 16); m.plate(low, [[-2.38, -1.2], [2.38, -1.2], [2.38, 9.2], [-2.38, 9.2]], [rose, opening(0, .72, 1.5, 3.4, 1.1, 4)], 0, brick, { depth: .35, eaves: 9.2 }); m.band(low, [...rose, rose[0]], .06, [...circle(0, 7.5, 1.32, 16), circle(0, 7.5, 1.32, 16)[0]], .06, grey, { eaves: null }); dark(low, circle(0, 7.5, .97, 16), -.33); rosette(low, 0, 7.5, .95, -.28); m.band(low, opening(0, .72, 1.5, 3.4, 1.1, 4), .06, opening(0, .72, 1.5, 3.4, 1.1, 4, .3), .06, grey, { eaves: null }); dark(low, opening(0, .72, 1.5, 3.4, 1.1, 4), -.33, '#4a2f26', { rough: .7, metal: 0 }); for (let i = 0; i < 4; i++) m.slab(low, -1.6 - i * .3, 1.6 + i * .3, i ? 1.5 - .32 * (i + 1) : 1.18, 1.5 - .32 * i, 0, 1 + i * .34, granite, 'flrt'); }
    else { m.plate(low, [[-2.38, -1.2], [2.38, -1.2], [2.38, 9.2], [-2.38, 9.2]], [], 0, brick); dark(low, circle(0, 7.5, .95, 6), .04); }
    for (const u of [-2, 2]) pier(low, u, [[4.2, .7, .42], [8.8, .45, .4]]);
    plane([[s * 15.3, 9, 2.15], [s * 15.3, 9, -3], [s * nave, roofTop, -3], [s * nave, roofTop, 2.15]], copper, [s, 1, 0]);
  }
  for (const s of S) m.poly([[s * (nave + .45), eave - .15, west], [s * (nave + .45), eave - .15, choir], [0, ridge, choir], [0, ridge, west]], copper, [s, 1, 0]);
  if (fine) for (const s of S) m.poly([[s * (nave + .45), eave - .42, west], [s * (nave + .45), eave - .42, choir], [s * (nave + .45), eave - .15, choir], [s * (nave + .45), eave - .15, west]], dim, [s, 0, 0], { eaves: null });
  m.plate(face(0, west, 0, 1), [[-nave, 13], [nave, 13], [nave, eave], [0, ridge - .1], [-nave, eave]], [], 0, brick);

  // ── 익랑: 세 줄 큰 창, 모서리마다 두 겹 부벽과 작은 첨탑 둘.
  const { zc, h, x: ex } = cross;
  for (const s of S) {
    const end = face(s * ex, zc, s, 0);
    windows(end, [[-h, -1.2], [h, -1.2], [h, eave + .5], [0, ridge + .55], [-h, eave + .5]], [{ u: 0, h: 2.15, y0: 7.6, spring: 13, rise: 3.45, rim: .42, lights: [[-1.38, .5, 12.6], [0, .5, 12.6], [1.38, .5, 12.6]], roses: [[0, 15.15, .68, 1], [-.72, 13.95, .42], [.72, 13.95, .42]] }], { eaves: eave });
    m.slab(end, -h, h, -1.2, floor, 0, .25, granite, 'flrt');
    if (fine) { for (const k of S) { m.sheet(end, [[0, ridge + .6, .2], [0, ridge - .05, .2], [k * (h + .1), eave - .1, .2], [k * (h + .1), eave + .55, .2]], grey, [0, 0, 1], { eaves: null }); m.sheet(end, [[0, ridge + .6, .2], [k * (h + .1), eave + .55, .2], [k * (h + .1), eave + .55, -.4], [0, ridge + .6, -.4]], dim, [k, 1, 0]); } part.cross(m.on(end, 0, ridge + .55, 0), 1, '#6d7a70', [s, 0], bud); }
    for (const k of S) {
      const side = face(0, zc + k * h, 0, k), [a, b] = [s * nave * k, s * ex * k].sort((p, q) => p - q); m.plate(side, [[a, 9], [b, 9], [b, eave], [a, eave]], [], 0, brick, { eaves: eave }); if (fine) corbel(side, a, b, eave - .12, 0, { pitch: .9 });
      pier(end, k * (h - .1), [[7.4, 1.1, .62], [14.6, .75, .56], [20.3, .45, .5]]); pier(side, s * k * (ex - .55), [[7.4, 1, .55], [14.6, .7, .55], [20.3, .45, .5]]);
      pinnacle(s * (ex + .1), zc + k * (h - .1), 19.8, 22.75, .33); if (fine) pinnacle(s * (ex - .62), zc + k * (h + .12), 19.8, 22.75, .33);
      m.poly([[0, ridge, zc], [s * (ex - .15), ridge, zc], [s * (ex - .15), eave - .15, zc + k * (h + .4)], [s * (nave + .45), eave - .15, zc + k * (h + .4)]], copper, [0, 1, k]);
    }
  }

  // ── 성단: 창 한 칸과 낮은 옆 회랑, 끝은 다섯 면으로 접힌다.
  const line = (a, b, k) => Array.from({ length: k + 1 }, (_, i) => a + (b - a) * i / k), ring = (r, squash = 1) => line(0, Math.PI, 5).map(a => [Math.cos(a) * r, choir - Math.sin(a) * r * squash]), inner = ring(nave), outer = ring(14, .73);
  for (const s of S) {
    const up = face(s * nave, 0, s, 0), g = face(s * 14, 0, s, 0), U = z => -s * z, box = (a, b, y0, y1) => { const [p, q] = [U(a), U(b)].sort((x, y) => x - y); return [[p, y0], [q, y0], [q, y1], [p, y1]]; };
    windows(up, box(zc - h, choir, 13.6, eave), [twin(U(-19.2), 1, 15.1, 17.1, { pitch: 1.1 })], { eaves: eave }); m.slab(up, U(-17.2) - .3, U(-17.2) + .3, 14.2, eave - .4, 0, .3, grey, fine ? 'flr' : 'f', { eaves: null }); if (fine) pinnacle(s * (nave + .2), choir, 13, 22.7, .36);
    windows(g, box(zc - h, choir, -1.2, 11.4), [-14.9, -18.2].map(z => twin(U(z), .78, 7.3, 9.2, { pitch: 1.1 })), { eaves: 11.4 }); pier(g, U(-16.5), [[4.2, .8, .4], [11.8, .5, .38]]); if (fine) pinnacle(s * 14.2, -16.5, 11, 14.7, .28);
    plane([[s * 14.5, 11.3, zc - h], [s * 14.5, 11.3, choir - .2], [s * nave, roofTop, choir - .2], [s * nave, roofTop, zc - h]], copper, [s, 1, 0]);
    const f = face(0, choir - .02, 0, -1), pts = [[nave, 7], [14, 7], [14, 11.3], [nave, roofTop]].map(([x, y]) => [-x * s, y]); m.plate(f, s < 0 ? pts : pts.toReversed(), [], 0, brick, { eaves: 11.4 });
  }
  for (let i = 1; i < inner.length; i++) {
    const seg = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], k = d[0] * c[0] + d[1] * (c[1] - choir) < 0 ? -1 : 1; return [face(c[0], c[1], d[0] * k, d[1] * k), L]; };
    const [f, L] = seg(inner[i - 1], inner[i]), [g, G] = seg(outer[i - 1], outer[i]);
    windows(f, [[-L / 2, 10.5], [L / 2, 10.5], [L / 2, eave], [-L / 2, eave]], [twin(0, .8, 12.4, 17.4)], { eaves: eave }); if (fine) m.slab(f, -L / 2 - .22, -L / 2 + .22, 10.5, eave - .3, -.05, .3, grey, 'flr', { eaves: null });
    m.slab(g, -G / 2, G / 2, -1.2, 8.2, 0, 0, brick, 'f'); m.slab(g, -G / 2, G / 2, -1.2, floor, 0, .25, granite, 'ft'); pier(g, -G / 2, [[4.4, .8, .42], [7.8, .5, .4]]); if (fine) corbel(g, -G / 2, G / 2, 8.1, 0, { pitch: .9 });
    const [a, b, c, d] = [outer[i - 1], outer[i], inner[i], inner[i - 1]], o = p => [p[0] * 1.03, 8.1, choir + (p[1] - choir) * 1.04];
    m.poly([o(a), o(b), [c[0], 11.7, c[1]], [d[0], 11.7, d[1]]], copper, [a[0] + b[0], 14, a[1] + b[1] - 2 * choir]); const q = p => [p[0] * 1.08, eave - .15, choir + (p[1] - choir) * 1.08]; m.poly([q(d), q(c), [0, ridge, choir]], copper, [d[0] + c[0], 6, d[1] + c[1] - 2 * choir]);
  }

  // ── 정면 좌우: 옆문, 비스듬한 돌난간, 모서리의 두 겹 부벽과 작은 첨탑.
  const front = face(0, west, 0, 1);
  for (const s of S) {
    const lo = Math.min(s * 4.8, s * aisle), hi = Math.max(s * 4.8, s * aisle), rail = x => 11.95 + (10.84 - x) * .772, wallPts = s > 0 ? [[lo, -1.2], [hi, -1.2], [hi, rail(aisle) - .75], [lo, rail(4.8) - .75]] : [[lo, -1.2], [hi, -1.2], [hi, rail(4.8) - .75], [lo, rail(aisle) - .75]], at = s * 8.45;
    if (fine) { const p = opening(at, .98, floor, 3.4, 1.35, n); m.plate(front, wallPts, [opening(at, .98, floor - .02, 3.4, 1.35, n)], 0, brick, { depth: .5, eaves: 12 }); m.band(front, p, .05, opening(at, .98, floor, 3.4, 1.35, n, .42), .05, grey, { eaves: null }); m.sheet(front, p.map(([u, y]) => [u, y, -.48]), brick, [0, 0, 1]); m.slab(front, at - .98, at + .98, 3.35, 3.62, -.48, -.3, grey, 'ftu', { eaves: null }); dark(front, [[at - .86, floor], [at + .86, floor], [at + .86, 3.35], [at - .86, 3.35]], -.44, '#4c2620', { rough: .65, metal: 0 }); m.bar(front, at, 2.1, -.42, [.05, 2.4, .04], '#2a1512', { rough: .8 }); m.slab(front, lo, hi, 10.9, 11.12, 0, .12, grey, 'ftu', { eaves: null }); }
    else { m.plate(front, wallPts, [], 0, brick); dark(front, opening(at, .98, floor, 3.4, 1.35, 2), .04, '#4c2620', { rough: .65, metal: 0 }); }
    const a = 6.6, b = 11, p = (x, dy, w) => [s * x, rail(x) + dy, w]; m.sheet(front, [p(a, -.8, .12), p(b, -.8, .12), p(b, 0, .12), p(a, 0, .12)], grey, [0, 0, 1], { eaves: null }); m.sheet(front, [p(a, 0, .12), p(b, 0, .12), p(b, 0, -.25), p(a, 0, -.25)], dim, [0, 1, 0]); m.sheet(front, [p(a, -.8, -.25), p(b, -.8, -.25), p(b, 0, -.25), p(a, 0, -.25)], grey, [0, 0, -1], { eaves: null });
    if (fine) for (let i = 0; i < 7; i++) { const x = a + .45 + i * .6; m.leaf(front, quatrefoil(s * x, rail(x) - .4, .23, 2).map(([u, y]) => [u, y, .15]), '#2f3436', { rough: .9, metal: 0 }); }
    pier(front, s * 11.2, [[4.3, 1.1, .68], [9.6, .85, .64], [11.4, .6, .6]]); pier(face(s * aisle, 27.7, s, 0), 0, [[4.3, .8, .68], [9.6, .65, .64], [11.4, .5, .6]]); pinnacle(s * 11.2, west + .3, 11, 14.3, .48); if (fine) pinnacle(s * 11.6, 27.6, 11, 14.3, .42);
    // 팔각 계단탑: 회색 벽돌, 두 번 좁아지고 초록 고깔을 쓴다.
    const c = [s * 5.55, 28.75], k = fine ? 8 : 6, turn = Math.PI / k; turned(m, c, fine ? [[1.5, -1.2], [1.5, 7], [1.42, 7.35], [1.42, 16.9], [1.32, 17.3], [1.32, 21.4], [1.62, 21.75]] : [[1.45, -1.2], [1.35, 21.4], [1.62, 21.75]], k, grey, { turn, eaves: null }); spun(m, c, [[1.66, 21.75], [.08, 25.1]], k, green, bud, { turn });
    if (fine) { m.bar(face(...c, 0, 1), 0, 25.45, 0, [.09, .8, .09], '#59645d', bud); m.bar(face(...c, 0, 1), 0, 25.55, 0, [.4, .09, .09], '#59645d', bud); for (let i = 0; i < 8; i++) { const q = i * Math.PI / 4, f = face(c[0] + Math.cos(q) * 1.23, c[1] + Math.sin(q) * 1.23, Math.cos(q), Math.sin(q)); for (const [y, r] of i % 2 ? [[20.3, 0]] : [[20.3, 0], [14.6, .1], [9.7, .1], [4, .18]]) dark(f, [[-.13, y - .55], [.13, y - .55], [.13, y + .55], [-.13, y + .55]], r + .03, '#25292b', { rough: .9, metal: 0 }); } }
  }

  tower();
  steps();
  return m.build('명동대성당');

  /** 정면 계단: 화강석 다섯 단이 종탑 둘레를 감싼다. */
  function steps() { const count = fine ? 5 : 1, rise = floor / count; for (let i = 0; i < count; i++) { const d = (count - 1 - i) * .42; m.box(-12.4 - d, 12.4 + d, i ? rise * i : -.8, rise * (i + 1), west - .5, 38.6 + d, granite, 'flrt', { eaves: null }); } }

  /** 종탑: 아래층 문, 긴 두 짝 창, 시계, 종 층, 네 모서리의 작은 닫집과 박공창, 팔각 첨탑. */
  function tower() {
    const zt = 32.2, half = 3.5, inner = 2.72, top = 31.4, faces = [face(0, zt + half, 0, 1), face(half, zt, 1, 0), face(-half, zt, -1, 0), face(0, zt - half, 0, -1)];
    faces.forEach((f, i) => {
      const back = i === 3, low = back ? 19 : -1.2, rect = (y0, y1) => [[-inner - .1, y0], [inner + .1, y0], [inner + .1, y1], [-inner - .1, y1]];
      if (!back) {
        // 아래층: 정면은 깊은 현관, 옆은 뾰족 아치 문.
        const h = i ? 1.2 : 1.6, p = opening(0, h, floor, 3.3, i ? 1.9 : 2.2, n); if (fine) { m.plate(f, rect(low, 7.3), [opening(0, h, floor - .02, 3.3, i ? 1.9 : 2.2, n)], 0, brick, { depth: 1.2, eaves: 7.3 }); if (i) m.band(f, p, .06, opening(0, h, floor, 3.3, 1.9, n, .5), .06, grey, { eaves: null }); dark(f, p, -1.18, '#231c1a', { rough: .8, metal: 0 }); if (!i) dark(f, [[-1.05, floor], [1.05, floor], [1.05, 3.1], [-1.05, 3.1]], -1.12, '#54443c', { rough: .45, metal: .5 }); } else { m.plate(f, rect(low, 7.3), [], 0, brick); dark(f, opening(0, h, floor, 3.3, 1.9, 2), .05, '#231c1a', { rough: .8, metal: 0 }); }
        windows(f, rect(7.3, 21), [{ u: 0, h: 1.36, y0: 8.6, spring: 16.4, rise: 2.35, rim: .4, lights: [[-.7, .52, 16.2], [.7, .52, 16.2]], roses: [[0, 17.6, .48]] }], { eaves: 21, deep: .4 });
        m.slab(f, -inner, inner, 7.05, 7.35, 0, .2, grey, fine ? 'ftu' : 'f', { eaves: null }); if (fine) m.slab(f, -3.2, 3.2, -1.2, floor, 0, .2, granite, 'f');
      }
      m.slab(f, -inner - .1, inner + .1, back ? low : 21, 25.3, 0, 0, brick, 'f', { eaves: 25 });
      if (fine) { m.plate(f, [[-half, 25.3], [half, 25.3], [half, top], [-half, top]], S.map(k => opening(k * .76, .53, 25.85, 28.8, .95, n)), 0, brick, { depth: .4, eaves: top }); for (const k of S) { const p = opening(k * .76, .53, 25.85, 28.8, .95, n); m.band(f, p, .05, opening(k * .76, .53, 25.85, 28.8, .95, n, .22), .05, grey, { eaves: null }); dark(f, p, -.38, '#1d2022', { rough: .9, metal: 0 }); for (let y = 26.1; y < 29.2; y += .42) m.slab(f, k * .76 - .5, k * .76 + .5, y, y + .1, -.36, -.04, dim, 'fu', { eaves: null }); } }
      else { m.plate(f, [[-half, 25.3], [half, 25.3], [half, top], [-half, top]], [], 0, brick); dark(f, opening(0, 1.3, 25.85, 28.8, .95, 2), .04, '#1d2022', { rough: .9, metal: 0 }); }
      if (fine) { for (const y of [21, 25.3]) { m.slab(f, -inner, inner, y - .22, y, 0, .16, grey, 'ftu', { eaves: null }); } corbel(f, -half, half, top, 0, { drop: .5, pitch: .6 }); for (const k of S) m.slab(f, k * 3.25 - .3, k * 3.25 + .3, 25, top - .3, 0, .16, grey, 'flr', { eaves: null }); }
      // 시계: 흰 테와 옅은 푸른 판, 둘레는 회색 벽돌 고리. 세 면에 있다.
      if (!back) { const y = 22.9, k = fine ? 24 : 8, disc = (r, w, c) => m.leaf(f, circle(0, y, r, k).map(([u, v]) => [u, v, w]), c, { rough: .45, metal: .1, glow: .05 }); if (fine) m.band(f, [...circle(0, y, 1.05, k), circle(0, y, 1.05, k)[0]], .1, [...circle(0, y, 1.5, k), circle(0, y, 1.5, k)[0]], .06, grey, { eaves: null }); disc(1.08, .12, '#eceae2'); disc(.88, .15, '#a9bfc9'); if (fine) { for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6, c = Math.cos(a), q = Math.sin(a); m.leaf(f, [[q * .66 - c * .03, y + c * .66 + q * .03, .17], [q * .66 + c * .03, y + c * .66 - q * .03, .17], [q * .82 + c * .03, y + c * .82 - q * .03, .17], [q * .82 - c * .03, y + c * .82 + q * .03, .17]], '#26282a', bud); } for (const [a, r, t] of [[2.1, .72, .04], [4.05, .5, .05]]) { const c = Math.cos(a), q = Math.sin(a); m.leaf(f, [[-c * t, y + q * t, .19], [c * t, y - q * t, .19], [q * r + c * t * .4, y + c * r - q * t * .4, .19], [q * r - c * t * .4, y + c * r + q * t * .4, .19]], '#26282a', bud); } } }
      // 첨탑 밑의 박공창.
      if (fine) m.plate(f, [[-1, 32], [1, 32], [1, 35.1], [0, 37.2], [-1, 35.1]], [opening(0, .5, 32.4, 34, .9, 3)], -.1, grey, { depth: .4, eaves: null }); else m.plate(f, [[-1, 32], [1, 32], [1, 35.1], [0, 37.2], [-1, 35.1]], [], -.1, grey); dark(f, opening(0, .5, 32.4, 34, .9, fine ? 3 : 1), fine ? -.45 : -.06, '#5b2f28', { rough: .8, metal: 0 });
      for (const k of S) { m.sheet(f, [[k * 1.15, 34.95, 0], [0, 37.35, 0], [0, 37.35, -1.9], [k * 1.15, 34.95, -1.4]], spire, [k, 1, 0]); if (fine) m.slab(f, k > 0 ? 1 : -1, k > 0 ? 1 : -1, 32, 35.1, -1.4, -.1, grey, k > 0 ? 'r' : 'l', { eaves: null }); }
    });
    m.box(-3.72, 3.72, top, 32, zt - 3.72, zt + 3.72, grey, fine ? 'fblrtu' : 'fblrt', { eaves: null });

    // 모서리의 회색 벽돌 부벽: 위로 네 번 물러난다.
    for (const x of S) for (const z of S) {
      const reach = z > 0 ? [[-1.2, floor + .1, 5.15, granite], [floor + .1, 7.3, 4.95], [7.3, 13.9, 4.7], [13.9, 24.2, 4.25]] : [[-1.2, 24.2, 3.85]], box = r => [x > 0 ? inner : -r, x > 0 ? r : -inner, z > 0 ? zt + inner : zt - r, z > 0 ? zt + r : zt - inner];
      reach.forEach(([y0, y1, r, f = grey], i) => { const next = reach[i + 1]?.[2] ?? 3.62, d = Math.max(.25, (r - next) * 1.5), hi = i + 1 < reach.length ? y1 + d : y1 + .9; m.block(box(r), i ? y0 + Math.max(.25, (reach[i - 1][2] - r) * 1.5) : y0, box(r), y1, f, 'fblr', { eaves: null }); m.block(box(r), y1, box(next), hi, i ? dim : granite, 'fblr', { eaves: null }); });
      // 닫집: 네 기둥 위의 작은 박공과 첨탑.
      const cx = x * 2.62, cz = zt + z * 2.62, q = .88; m.box(cx - q, cx + q, 34.7, 35.4, cz - q, cz + q, grey, fine ? 'fblrtu' : 'fblrt', { eaves: null });
      if (fine) { for (const a of S) for (const b of S) { m.box(cx + a * .7 - .16, cx + a * .7 + .16, 32, 34.7, cz + b * .7 - .16, cz + b * .7 + .16, grey, 'fblr', { eaves: null }); m.spire([cx + a * .74, 35.4, cz + b * .74], .15, .75, spire, { crockets: 0, finial: false }); } m.box(cx - .42, cx + .42, 32, 34.7, cz - .42, cz + .42, m.finish('brick', '#3d3633', .3, .3), 'fblr', { eaves: null }); for (const [f, u] of [[faces[z > 0 ? 0 : 3], x * z * 2.62], [faces[x > 0 ? 1 : 2], -x * z * 2.62]]) m.sheet(f, [[u - .54, 34.7, 0], [u + .54, 34.7, 0], [u + .54, 34.05, 0], [u, 34.62, 0], [u - .54, 34.05, 0]].toReversed(), grey, [0, 0, 1], { eaves: null }); } else m.box(cx - q, cx + q, 32, 34.7, cz - q, cz + q, dim, 'fblr', { eaves: null });
      spun(m, [cx, cz], [[.62, 35.4], [.05, 37.7]], 4, green, bud, { turn: Math.PI / 4 }); if (fine) { m.bar(face(cx, cz, 0, 1), 0, 37.95, 0, [.08, .7, .08], '#59645d', bud); m.bar(face(cx, cz, 0, 1), 0, 38, 0, [.36, .08, .08], '#59645d', bud); }
      // 첨탑 중턱의 뾰족 지붕창 넷.
      const d = Math.SQRT1_2, f = face(x * d * 1.15, zt + z * d * 1.15, x * d, z * d); m.sheet(f, [[-.36, 39.3, .3], [.36, 39.3, .3], [.36, 40.4, .3], [0, 41.1, .3], [-.36, 40.4, .3]], dim, [0, 0, 1], { eaves: null }); if (fine) { dark(f, [[-.2, 39.45], [.2, 39.45], [.2, 40.35], [0, 40.75], [-.2, 40.35]], .33, '#1d2022', bud); for (const k of S) { m.sheet(f, [[k * .5, 40.2, .45], [0, 41.35, .45], [0, 41.35, -.4], [k * .5, 40.2, -.3]], spire, [k, 1, 0]); m.slab(f, k * .36, k * .36, 39.1, 40.4, -.3, .3, spire, k > 0 ? 'r' : 'l', { eaves: null }); } }
    }
    // 팔각 첨탑과 쇠 십자가.
    turned(m, [0, zt], [[3.1, 32], [2.15, 36.6], [.08, 46.9]], fine ? 8 : 6, spire, { turn: Math.PI / 8, eaves: 47 }); if (fine) spun(m, [0, zt], ball(46.9, .24, -90, 90, 4), 8, '#b59a56', { rough: .35, metal: .7 });
    const f = face(0, zt, 0, 1), iron = '#2f2c29', rod = (u, y, a, b) => m.bar(f, u, y, 0, [a, b, .1], iron, { rough: .5, metal: .6 }); rod(0, 48.6, .11, 3.4); rod(0, 49.55, 1.65, .11); if (fine) { const r = .45; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, o = (t, q) => [Math.cos(t) * q, 49.55 + Math.sin(t) * q, .04]; m.leaf(f, [o(a, r - .05), o(b, r - .05), o(b, r + .05), o(a, r + .05)], iron, { rough: .5, metal: .6 }); } for (const u of [-.82, .82]) rod(u, 49.55, .1, .34); rod(0, 50.3, .34, .1); }

    // 정면 현관: 층층이 물러나는 뾰족 아치와 박공, 꼭대기의 돌 십자가.
    const f0 = faces[0], out = 1.7, rows = fine ? 5 : 1, at = (i, k = n) => { const t = i / rows; return opening(0, 2.35 - t * .75, floor, 3.3, 2.95 - t * .75, k); };
    if (fine) { m.plate(f0, [[-2.72, -1.2], [2.72, -1.2], [2.72, 5.6], [0, 8.2], [-2.72, 5.6]], [at(0)], out, grey, { eaves: null }); for (let i = 0; i < rows; i++) { const w0 = out - i * .34, tone = i % 2 ? brick : grey; m.band(f0, at(i), w0, at(i), w0 - .34, tone, { eaves: null }); m.band(f0, at(i + 1), w0 - .34, at(i), w0 - .34, i % 2 ? grey : brick, { eaves: null }); } } else { m.plate(f0, [[-2.72, -1.2], [2.72, -1.2], [2.72, 5.6], [0, 8.2], [-2.72, 5.6]], [], out, grey); dark(f0, opening(0, 1.6, floor, 3.3, 2.2, 2), out + .05, '#2a2220', { rough: .8, metal: 0 }); }
    for (const k of S) { m.sheet(f0, [[k * 2.95, 5.5, out + .1], [0, 8.35, out + .1], [0, 8.35, 0], [k * 2.95, 5.5, 0]], granite, [k, 1, 0]); if (fine) { m.sheet(f0, [[k * 2.95, 5.5, out + .1], [0, 8.35, out + .1], [0, 7.95, out + .1], [k * 2.72, 5.35, out + .1]], granite, [0, 0, 1], { eaves: null }); for (const u of [1.35, 1.95, 2.55]) { m.box(k * u - .16, k * u + .16, 7.35, 7.75, zt + half + .45, zt + half + .75, granite, 'fblr', { eaves: null }); m.spire([k * u, 7.75, zt + half + .6], .22, .42, granite, { crockets: 0, finial: false }); } } }
    if (fine) { m.leaf(f0, circle(0, 7.05, .3, 10).map(([u, y]) => [u, y, out + .04]), '#5d5a55', { rough: .9, metal: 0 }); m.slab(f0, -inner, inner, 6.4, 7.35, 0, .75, grey, 'ft', { eaves: null }); part.cross(m.on(f0, 0, 8.3, out - .1), 1.05, '#c9c3b6', [0, 1], { rough: .9, metal: 0 }); }
  }
}
