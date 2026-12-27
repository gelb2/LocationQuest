// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#당고개-순교성지-한옥)
// 당고개 순교성지의 한옥: 잔디 마당을 바라보는 ㄱ자 기와집. 성당은 마당 아래 땅속에 있다.
// 원점은 처마 윤곽의 가운데, 마당을 보는 서쪽이 +z, 남쪽이 +x다. 자리와 높이는 사진 여섯 장에서 함께 푼 카메라로 재었다. 높이 0은 잔디 마당이다.
import { Mason, face } from '../mason.js';
import { brush } from './temple-hall.js';

const lerp = (a, b, t) => a + (b - a) * t, S = [-1, 1], paint = { rough: .7, metal: 0 }, plain = { eaves: null };
const X = 6.595, WX = -3.425, WC = (WX - X) / 2, P2 = -.155, P3 = 3.215; // 본채의 양 끝 기둥, 날개채의 남쪽 기둥과 가운데, 본채 앞의 기둥
const ZW = 5.37, ZA = 2.53, ZM = -.15, ZS = -2.87, ZR = -2.76, ZB = -5.37; // 날개채 앞, 그 옆면의 가운데 기둥, 본채 앞, 남쪽 문 옆 기둥, 용마루, 뒷벽
const OUT = 1.5, EAVE = 3.06, HIP = 2, FULL = 4.11, SMALL = 3.085, OVER = .35, CURL = .56, V = WX + OUT; // 처마 길이, 처마 높이, 합각 자리, 본채와 날개채 지붕의 깊이, 박공이 나온 길이, 추녀가 들린 높이, 처마가 꺾이는 자리
const FLOOR = .29, BENCH = .78, SILL = 1.05, HEAD = 2.27, RAIL = 2.42, BAND = 2.91, BEAM = 3.2;
const hue = { wood: '#482e26', deep: '#33201a', bench: '#583529', plaster: '#eff0ef', cream: '#e6dac2', tile: '#6b6a68', gap: '#37383a', crest: '#3d3f42', line: '#8a8a88', cap: '#f1efe9', rafter: '#4a2d23', end: '#7a5a48', paper: '#8f8d86', iron: '#2a1c17', cross: '#8d4f35' };
const pitch = d => .5 * d + .0125 * d * d, run = (n, to) => Array.from({ length: n + 1 }, (_, i) => to(i / n));

export function danggogaeHouse(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { quad, box, tri } = at;
  const under = m.finish(fine ? 'slate' : 'roof-tile', fine ? hue.gap : '#5a5a59', .25, .35), white = m.finish('stucco', hue.plaster, .12, .2), cream = m.finish('stucco', hue.cream, .15, .25), rubble = m.finish('stone-rough', '#8f877a', .4, .5), slab = m.finish('stone', '#bdb5a6', .35, .45);

  ground(); walls(); benches(); roofs(); crests(); gables(); if (fine) corners();
  at.flush();
  return m.build('danggogae-house');

  /** 기단: ㄱ자로 쌓은 낮은 돌단과 디딤돌 */
  function ground() {
    const a = 1.25, L = [[-X - a, ZB - a], [X + a, ZB - a], [X + a, ZM + a], [WX + a, ZM + a], [WX + a, ZW + a], [-X - a, ZW + a]];
    L.forEach((p, i) => { const q = L[(i + 1) % L.length], nx = q[1] - p[1], nz = p[0] - q[0]; m.poly([[p[0], -.6, p[1]], [q[0], -.6, q[1]], [q[0], FLOOR, q[1]], [p[0], FLOOR, p[1]]], rubble, [nx, 0, nz], plain); });
    for (const [x0, x1, z0, z1] of [[-X - a, X + a, ZB - a, ZM + a], [-X - a, WX + a, ZM + a, ZW + a]]) m.poly([[x0, FLOOR, z0], [x1, FLOOR, z0], [x1, FLOOR, z1], [x0, FLOOR, z1]], slab, [0, 1, 0], plain);
    if (fine) for (const [x0, x1, z] of [[-6.3, -3.9, ZW + 1], [.45, 2.6, ZM + .95]]) m.box(x0, x1, FLOOR, FLOOR + .16, z - .2, z + .2, slab, 'fblrt', plain); if (fine) m.box(WX + .8, WX + 1.15, FLOOR, FLOOR + .16, 2.9, 4.5, slab, 'fblrt', plain);
  }

  /** 기둥과 벽: 아래부터 고막이, 머름, 흰 벽과 창, 크림색 벽, 도리 */
  function walls() {
    const sides = [[face(0, ZM, 0, 1), [WX, P2, P3, X], 'window', .62], [face(WX, 0, 1, 0), [-ZW, -ZA, -ZM], 'window', .53], [face(0, ZW, 0, 1), [-X, WX], 'window', .61], [face(X, 0, 1, 0), [-ZM, -ZS, -ZB], 'south'], [face(0, ZB, 0, -1), [-X, -P3, -P2, -WX, X], 'plain'], [face(-X, 0, -1, 0), [ZB, ZS, ZM, ZA, ZW], 'plain']];
    for (const [n, [f, marks, kind, side]] of sides.entries()) {
      const a = marks[0], b = marks.at(-1);
      box(f, a, b, BAND, BEAM, -.1, .09, hue.wood, fine ? 'fu' : 'f', paint); box(f, a, b, BEAM, 3.62, -.1, 0, hue.deep, 'f', paint);
      for (let i = 1; i < marks.length; i++) bay(f, marks[i - 1] + (n === 0 && i === 1 ? 0 : .14), marks[i] - (n === 1 && i === marks.length - 1 ? 0 : .14), kind === 'south' ? i === 1 ? 'door' : 'plain' : kind, side);
    }
    const posts = [[-X, ZW], [WX, ZW], [WX, ZA], [WX, ZM], [P2, ZM], [P3, ZM], [X, ZM], [X, ZS], [X, ZB], [P3, ZB], [P2, ZB], [WX, ZB], [-X, ZB], [-X, ZS], [-X, ZM], [-X, ZA]];
    for (const [x, z] of posts) { const r = .145, inner = x === WX && z === ZM; for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const f = face(x, z, nx, nz); if (inner) { if (nx + nz > 0) box(f, nx ? -.09 : .05, nx ? -.05 : .09, FLOOR, BAND, 0, .09, hue.wood, 'f', paint); continue; } box(f, -r, r, FLOOR + .2, BEAM, 0, r, hue.wood, 'f', paint); if (fine) box(f, -r - .03, r + .03, FLOOR, FLOOR + .23, 0, r + .03, '#aaa69c', 'ft', paint); } }
  }

  function bay(f, a, b, kind, side) {
    const w = -.04, pane = (u0, u1, y0, y1, finish) => m.sheet(f, [[u0, y0, w], [u1, y0, w], [u1, y1, w], [u0, y1, w]], finish), rail = (y0, y1, u0 = a, u1 = b, out = .06, tone = hue.wood) => box(f, u0, u1, y0, y1, w, out, tone, fine ? 'ftu' : 'f', paint);
    if (kind === 'door') { // 남쪽의 두 짝 널문
      const top = 2.59, d0 = a + .3, d1 = b - .34; pane(a, b, top + .1, BAND, cream); rail(top - .02, top + .12); pane(a, d0, .62, top, white); pane(d1, b, .62, top, white); rail(.5, .64); pane(a, b, FLOOR, .5, white);
      box(f, d0, d1, FLOOR, top, w, .02, hue.deep, 'flr', paint); if (!fine) return; for (const u of [d0, d1 - .14]) box(f, u, u + .14, FLOOR, top, .02, .1, hue.wood, 'flr', paint); box(f, d0, d1, top - .16, top, .02, .1, hue.wood, 'fu', paint); box(f, d0, d1, FLOOR, FLOOR + .1, .02, .14, hue.wood, 'ft', paint);
      const c = (d0 + d1) / 2; for (const [u0, u1] of [[d0 + .15, c - .01], [c + .01, d1 - .15]]) { box(f, u0, u1, FLOOR + .1, top - .16, .02, .05, hue.wood, 'flr', paint); for (const y of [.62, 1.4]) box(f, u0, u1, y, y + .13, .05, .1, hue.bench, 'ftu', paint); for (let i = 1; i < 4; i++) box(f, lerp(u0, u1, i / 4) - .006, lerp(u0, u1, i / 4) + .006, FLOOR + .1, top - .16, .05, .053, hue.iron, 'f', paint); }
      for (const u of [c - .16, c + .16]) box(f, u - .035, u + .035, 1.24, 1.72, .1, .15, hue.bench, 'flr', paint); box(f, c - .28, c + .28, 1.52, 1.57, .1, .14, hue.iron, 'ftu', paint); return;
    }
    pane(a, b, FLOOR, BENCH, white); pane(a, b, RAIL, BAND, cream); rail(HEAD, RAIL); rail(BENCH - .06, SILL);
    if (kind === 'plain') { pane(a, b, SILL, HEAD, white); return; }
    const u0 = a + side - .02, u1 = b - side + .02, c = (u0 + u1) / 2, half = .665; pane(a, u0, SILL, HEAD, white); pane(u1, b, SILL, HEAD, white);
    if (fine) { const n = Math.round((b - a) / .37), cell = (b - a) / n; for (let i = 0; i < n; i++) box(f, a + i * cell + .05, a + (i + 1) * cell - .05, BENCH + .03, SILL - .1, .06, .064, hue.deep, 'f', paint); }
    box(f, u0, u1, SILL - .02, HEAD + .02, w, .05, hue.wood, fine ? 'flr' : 'f', paint);
    for (const k of S) { // 세살창 한 짝: 위, 가운데, 아래에 가로살이 모인다.
      const [p, q] = [c + (k < 0 ? -half : .06), c + (k < 0 ? -.06 : half)], [y0, y1] = [1.09, 2.19]; box(f, p, q, y0, y1, .05, .055, fine ? hue.paper : '#6d5f55', 'f', paint); if (!fine) continue;
      for (const [d0, d1, e0, e1] of [[p - .055, p, y0 - .05, y1 + .05], [q, q + .055, y0 - .05, y1 + .05], [p, q, y0 - .05, y0], [p, q, y1, y1 + .05]]) box(f, d0, d1, e0, e1, .05, .085, hue.deep, 'flrtu', paint);
      for (let i = 1; i < 13; i++) { const u = lerp(p, q, i / 13); box(f, u - .011, u + .011, y0, y1, .055, .066, hue.wood, 'f', paint); } for (const g of [.03, .07, .11, .15, .45, .49, .53, .57, .85, .89, .93, .97]) { const y = lerp(y0, y1, g); box(f, p, q, y - .009, y + .009, .055, .069, hue.wood, 'f', paint); }
    }
  }

  /** 마당 쪽 벽을 따라 도는 툇마루 */
  function benches() {
    const D = .65, y0 = BENCH - .15, runs = [[-X - .65, WX + D, ZW, ZW + D], [WX, WX + D, ZM, ZW], [WX + D, X, ZM, ZM + D]]; for (const [x0, x1, z0, z1] of runs) quad([x0, BENCH, z0], [x0, BENCH, z1], [x1, BENCH, z1], [x1, BENCH, z0], hue.bench, paint);
    box(face(0, ZW + D, 0, 1), -X - .65, WX + D, y0, BENCH, -.1, 0, hue.bench, fine ? 'fblr' : 'f', paint); box(face(WX + D, 0, 1, 0), -ZW - D, -ZM - D, y0, BENCH, -.1, 0, hue.bench, fine ? 'fb' : 'f', paint); box(face(0, ZM + D, 0, 1), WX + D, X, y0, BENCH, -.1, 0, hue.bench, fine ? 'fbr' : 'f', paint);
    if (!fine) return; for (const [x, z] of [[-X - .5, ZW + D - .1], [(-X + WX) / 2, ZW + D - .1], [WX + D - .1, ZW + D - .1], [WX + D - .1, ZA], [WX + D - .1, ZM + D - .1], [P2, ZM + D - .1], [P3, ZM + D - .1], [X - .1, ZM + D - .1]]) m.box(x - .07, x + .07, FLOOR, y0, z - .07, z + .07, m.finish('wood', hue.bench, .3, .4), 'fblr', plain);
  }

  /** 지붕면 하나. f의 u = 0이 처마 가운데, w = 0이 처마 끝이다. hipL, hipR은 추녀가 있는 끝의 자리, strips는 깊이마다의 왼쪽과 오른쪽 끝, tall은 용마루 쪽으로 들리는 높이. */
  function slope({ f, hipL, hipR, deep, strips, start, flat = 0, tall = () => 0, eave }) {
    const swell = d => .2 * (1 - d / FULL) ** 2, right = d => hipR - d + swell(d), left = d => hipL + d - swell(d), bend = (u, d) => { const k = hipR !== undefined && u > flat ? (u - flat) / (right(d) - flat) : hipL !== undefined && u < flat ? (flat - u) / (flat - left(d)) : 0; return Math.min(1, Math.max(0, k)) ** 3.2; };
    const put = (u, d, dy = 0) => { const b = bend(u, d); return m.on(f, u, EAVE + pitch(d) + CURL * b * (1 - d / FULL) ** 2 + tall(u) * Math.max(0, (d - HIP) / (deep - HIP)) ** 1.5 + dy, -d + b * swell(d)); }, up = [f.nx, 1, f.nz];
    for (const [d0, d1, l0, l1, r0, r1] of strips({ left, right })) { const n = fine ? 12 : 4; for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n]; m.poly([put(lerp(l0, r0, a), d0), put(lerp(l0, r0, b), d0), put(lerp(l1, r1, b), d1), put(lerp(l1, r1, a), d1)], under, up, plain); } }
    // 처마 밑: 평고대, 개판, 서까래
    const [e0, e1] = eave({ left, right }), [q0, q1] = [Math.max(e0, e0 + (hipL === undefined ? 0 : OUT)), e1 - (hipR === undefined ? 0 : OUT)], n = fine ? 12 : 4, root = u => m.on(f, Math.max(q0, Math.min(q1, u)), 3.56, -OUT);
    for (let i = 0; i < n; i++) { const a = lerp(e0, e1, i / n), b = lerp(e0, e1, (i + 1) / n); quad(put(a, 0, -.17), put(b, 0, -.17), put(b, 0, .02), put(a, 0, .02), hue.deep, paint); const [ra, rb] = [root(a), root(b)]; tri(hue.deep, paint, put(a, 0, -.17), put(b, 0, -.17), rb); if (Math.hypot(ra[0] - rb[0], ra[2] - rb[2]) > .01) tri(hue.deep, paint, put(a, 0, -.17), rb, ra); }
    if (!fine) return;
    const count = Math.round((e1 - e0) / .315); for (let i = 0; i < count; i++) { const u = e0 + (i + .5) * (e1 - e0) / count, p = put(u, .1, -.17), q = root(u), g = (c, v, y) => [c[0] + f.tx * v, c[1] + y, c[2] + f.tz * v]; for (const k of S) quad(g(p, .075 * k, 0), g(q, .075 * k, 0), g(q, .03 * k, -.12), g(p, .03 * k, -.12), hue.rafter, paint); quad(g(p, -.03, -.12), g(q, -.03, -.12), g(q, .03, -.12), g(p, .03, -.12), hue.rafter, paint); quad(g(p, -.075, 0), g(p, -.03, -.12), g(p, .03, -.12), g(p, .075, 0), hue.end, paint); }
    // 수키와 줄과 처마 끝의 흰 와구토
    for (let i = 0; i < count; i++) {
      const u = e0 + (i + .5) * (e1 - e0) / count; tileRow(put, f, u, start(u));
    }
    for (const u of eave.extra ?? []) tileRow(put, f, u, start(u));
  }

  function tileRow(put, f, u, [d0, d1]) {
    if (d1 - d0 < .12) return; const n = Math.max(1, Math.round((d1 - d0) / .95)), g = (d, v, y) => { const p = put(u, d, y); return [p[0] + f.tx * v, p[1], p[2] + f.tz * v]; }, r = .078, h = .1;
    for (let i = 0; i < n; i++) { const a = lerp(d0, d1, i / n), b = lerp(d0, d1, (i + 1) / n); for (const k of S) quad(g(a, r * k, 0), g(b, r * k, 0), g(b, .035 * k, h), g(a, .035 * k, h), hue.tile, paint); quad(g(a, -.035, h), g(b, -.035, h), g(b, .035, h), g(a, .035, h), hue.tile, paint); }
    if (d0 < .05) { const p = [[-r, -.02], [r, -.02], [r, .03], [.035, h + .01], [-.035, h + .01], [-r, .03]].map(([v, y]) => { const q = g(d0, v, y); return [q[0] + f.nx * .02, q[1], q[2] + f.nz * .02]; }); for (let i = 2; i < p.length; i++) tri(hue.cap, paint, p[0], p[i - 1], p[i]); }
  }

  function roofs() {
    const mids = fine ? [0, .65, 1.3, HIP] : [0, HIP], high = D => fine ? [HIP - .35, 2.6, ...(D > 3.5 ? [3.3] : []), D] : [HIP - .35, D], pairs = list => list.slice(1).map((d, i) => [list[i], d]), G = X + OUT - HIP + OVER, W = ZW + OUT - HIP + OVER, edgeMain = x => .3 * (Math.abs(x) / 6.3) ** 4, edgeWing = z => .42 * Math.max(0, (z - 1) / 4.2) ** 2.6;
    const hipD = (u, right) => { let d = 0; for (let i = 0; i < 6; i++) d = right + .2 * (1 - d / FULL) ** 2 - u; return Math.max(0, d); };
    const end = (u, edge, full) => u <= edge ? full : Math.min(HIP - .05, hipD(u, edge + HIP - OVER) - .08), e = X + OUT;
    // 본채 앞: 왼쪽은 날개채 지붕과 만나는 골
    slope({ f: face(0, ZM + OUT, 0, 1), hipR: e, flat: 2.5, deep: FULL, tall: edgeMain, strips: ({ right }) => [...pairs(mids).map(([a, b]) => [a, b, V - a, V - b, right(a), right(b)]), ...pairs(high(FULL)).map(([a, b]) => [a, b, -G, -G, G, G])], eave: Object.assign(({ right }) => [V, right(0)], { extra: fine ? Array.from({ length: 14 }, (_, i) => V - .16 - i * .315).filter(u => u > -G) : [] }), start: u => [Math.max(0, u > WC ? V - u : u + e), end(u, G, FULL - .1)] });
    // 본채 뒤
    slope({ f: face(0, ZB - OUT, 0, -1), hipL: -e, hipR: e, deep: FULL, tall: edgeMain, strips: ({ left, right }) => [...pairs(mids).map(([a, b]) => [a, b, left(a), left(b), right(a), right(b)]), ...pairs(high(FULL)).map(([a, b]) => [a, b, -G, -G, G, G])], eave: ({ left, right }) => [left(0), right(0)], start: u => [0, end(Math.abs(u), G, FULL - .1)] });
    // 본채 남쪽 끝
    slope({ f: face(e, ZR, 1, 0), hipL: -FULL, hipR: FULL, deep: FULL, strips: ({ left, right }) => pairs([...mids, HIP + .3]).map(([a, b]) => [a, b, left(a), left(b), right(a), right(b)]), eave: ({ left, right }) => [left(0), right(0)], start: u => [0, Math.min(HIP + .1, hipD(Math.abs(u), FULL) - .08)] });
    // 북쪽: 본채의 끝과 날개채의 뒤가 한 면으로 이어진다.
    const z1 = ZW + OUT, joint = d => ZM + OUT - d;
    slope({ f: face(-e, 0, -1, 0), hipL: -z1, hipR: z1, deep: SMALL, tall: edgeWing, strips: ({ left, right }) => [...pairs(mids).map(([a, b]) => [a, b, left(a), left(b), right(a), right(b)]), [HIP, HIP + .3, left(HIP), left(HIP + .3), joint(HIP), joint(HIP)], ...pairs(high(SMALL)).map(([a, b]) => [a, b, joint(a) - .4, joint(b) - .4, W, W])], eave: ({ left, right }) => [left(0), right(0)], start: u => [0, u > W ? end(u, W, SMALL) : u > joint(HIP) ? SMALL - .1 : Math.min(HIP + .1, hipD(-u, z1) - .08)] });
    // 날개채 남쪽: 오른쪽이 골
    slope({ f: face(V, 0, 1, 0), hipL: -z1, flat: -2, deep: SMALL, tall: u => edgeWing(-u), strips: ({ left }) => [...pairs(mids).map(([a, b]) => [a, b, left(a), left(b), a - joint(0) + .25, b - joint(0) + .25]), ...pairs(high(SMALL)).map(([a, b]) => [a, b, -W, -W, a - joint(0) + .25, b - joint(0) + .25])], eave: Object.assign(({ left }) => [left(0), -joint(0)], { extra: fine ? Array.from({ length: 9 }, (_, i) => -joint(0) + .16 + i * .315) : [] }), start: u => [Math.max(0, u + joint(0)), u < -W ? end(-u, W, SMALL) : SMALL - .1] });
    // 날개채 서쪽 끝
    slope({ f: face(WC, z1, 0, 1), hipL: -SMALL, hipR: SMALL, deep: SMALL, strips: ({ left, right }) => pairs([...mids, HIP + .3]).map(([a, b]) => [a, b, left(a), left(b), right(a), right(b)]), eave: ({ left, right }) => [left(0), right(0)], start: u => [0, Math.min(HIP + .1, hipD(Math.abs(u), SMALL) - .08)] });
  }

  /** 기와를 겹쳐 쌓은 마루. foot은 지붕면에 묻는 깊이. ends는 흰 회를 바른 끝. */
  function crest(points, thick, tall, { foot = .25, ends = [0, 1] } = {}) {
    const side = (a, b) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / L * thick / 2, (b[0] - a[0]) / L * thick / 2]; };
    for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], [nx, nz] = side(a, b), p = (q, k, y) => [q[0] + nx * k, q[1] + y, q[2] + nz * k];
      for (const k of S) { quad(p(a, k, -foot), p(b, k, -foot), p(b, k, tall), p(a, k, tall), hue.crest, paint); quad(p(a, k * 1.25, tall), p(b, k * 1.25, tall), p(b, k * .45, tall + .1), p(a, k * .45, tall + .1), hue.tile, paint); if (fine) for (const y of [.36, .7]) quad(p(a, k * 1.08, tall * y), p(b, k * 1.08, tall * y), p(b, k * 1.08, tall * y + .035), p(a, k * 1.08, tall * y + .035), hue.line, paint); }
      quad(p(a, -.45, tall + .1), p(b, -.45, tall + .1), p(b, .45, tall + .1), p(a, .45, tall + .1), hue.tile, paint); }
    for (const e of ends) { const q = points.at(e ? -1 : 0), o = points.at(e ? -2 : 1), [nx, nz] = side(q, o), L = Math.hypot(q[0] - o[0], q[2] - o[2]) || 1, d = [(q[0] - o[0]) / L * .02, (q[2] - o[2]) / L * .02], p = (k, y) => [q[0] + nx * k + d[0], q[1] + y, q[2] + nz * k + d[1]]; quad(p(-1, -foot), p(1, -foot), p(1, 0), p(-1, 0), hue.crest, paint); quad(p(-1, 0), p(1, 0), p(1.15, tall * .55), p(-1.15, tall * .55), hue.cap, paint); quad(p(-1.25, tall * .55), p(1.25, tall * .55), p(.75, tall + .12), p(-.75, tall + .12), hue.crest, paint); }
  }

  function crests() {
    const top = EAVE + pitch(FULL) - .06, low = EAVE + pitch(SMALL) - .06, n = fine ? 12 : 4, G = X + OUT - HIP + .28, W = ZW + OUT - HIP + .31;
    crest(run(n, t => { const x = lerp(-G, G, t); return [x, top + .52 * (Math.abs(x) / 6.3) ** 4, ZR]; }), .3, .42);
    crest(run(fine ? 8 : 3, t => { const z = lerp(ZR + .9, W, t); return [WC, low + .6 * Math.max(0, (z - 1) / 4.18) ** 2.6, z]; }), .28, .4, { ends: [1] });
    const swell = d => .2 * (1 - d / FULL) ** 2, lift = d => CURL * (1 - d / FULL) ** 2, hip = (x, z, sx, sz) => crest(run(fine ? 5 : 2, t => { const d = lerp(HIP - .1, .12, t); return [x + sx * (OUT - d + swell(d)), EAVE + pitch(d) + lift(d) + .02, z + sz * (OUT - d + swell(d))]; }), .22, .2, { foot: .1, ends: [1] });
    hip(X, ZM, 1, 1); hip(X, ZB, 1, -1); hip(-X, ZB, -1, -1); hip(-X, ZW, -1, 1); hip(WX, ZW, 1, 1);
    // 합각 가장자리를 타고 내려오는 내림마루
    const fall = (point, D, edge) => crest(run(fine ? 5 : 2, t => { const d = lerp(D - .25, HIP - .55, t), [x, z] = point(d); return [x, EAVE + pitch(d) + edge * Math.max(0, (d - HIP) / (D - HIP)) ** 1.5 + .06 + (fine ? .1 * t ** 4 : 0), z]; }), .24, .24, { foot: .16, ends: [1] });
    for (const s of S) { fall(d => [s * (G - .1), ZB - OUT + d], FULL, .3); if (s > 0) fall(d => [G - .1, ZM + OUT - d], FULL, .3); else crest(run(fine ? 3 : 1, t => { const d = lerp(FULL - .25, 2.1, t); return [-G + .1, EAVE + pitch(d) + .3 * Math.max(0, (d - HIP) / (FULL - HIP)) ** 1.5 + .06, ZM + OUT - d]; }), .24, .24, { foot: .16, ends: [] }); fall(d => [WC + s * (SMALL - d), W - .1], SMALL, .42); }
    if (fine) { // 골을 타고 내려오는 수키와 한 줄
      const line = run(4, t => { const d = lerp(0, SMALL - .3, t); return [V - d, EAVE + pitch(d) + .07, ZM + OUT - d]; }); for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], p = (q, k, y) => [q[0] + .07 * k, q[1] + y, q[2] - .07 * k]; for (const k of S) quad(p(a, k, 0), p(b, k, 0), p(b, 0, .1), p(a, 0, .1), hue.tile, paint); }
    }
  }

  /** 추녀: 모서리 기둥 위에서 처마 끝까지 비스듬히 나온 굵은 나무 */
  function corners() {
    for (const [x, z, sx, sz] of [[X, ZM, 1, 1], [X, ZB, 1, -1], [-X, ZB, -1, -1], [-X, ZW, -1, 1], [WX, ZW, 1, 1]]) {
      const f = face(x, z, sx * Math.SQRT1_2, sz * Math.SQRT1_2), b = (OUT + .13) * Math.SQRT2, p = (v, y, w) => m.on(f, v, y, w), [y0, y1] = [3.42, EAVE + CURL - .22];
      for (const k of S) quad(p(.1 * k, y0 - .3, 0), p(.1 * k, y1 - .24, b), p(.1 * k, y1, b), p(.1 * k, y0, 0), hue.wood, paint); quad(p(-.1, y0 - .3, 0), p(.1, y0 - .3, 0), p(.1, y1 - .24, b), p(-.1, y1 - .24, b), hue.deep, paint); quad(p(-.1, y1 - .24, b), p(.1, y1 - .24, b), p(.1, y1, b), p(-.1, y1, b), hue.end, paint);
    }
  }

  /** 합각: 넓은 박공널이 거의 다 덮고 가운데 아래에 작은 세모 벽이 드러난다. */
  function gables() {
    const gable = (f, D, edge, near) => {
      const foot = EAVE + pitch(HIP) - .12, y = u => { const d = D - Math.abs(u); return EAVE + pitch(d) + edge * Math.max(0, (d - HIP) / (D - HIP)) ** 1.5 - .08; }, half = D - HIP + .12, n = fine ? 5 : 2;
      for (const k of S) for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n].map(t => k * half * t); quad(m.on(f, a, foot, 0), m.on(f, b, foot, 0), m.on(f, b, y(b), 0), m.on(f, a, y(a), 0), hue.wood, paint); if (fine) quad(m.on(f, a, y(a), 0), m.on(f, b, y(b), 0), m.on(f, b, y(b) + .02, OVER), m.on(f, a, y(a) + .02, OVER), hue.deep, paint); quad(m.on(f, a, y(a) - .16, .2), m.on(f, b, y(b) - .16, .2), m.on(f, b, y(b) + .06, .24), m.on(f, a, y(a) + .06, .24), hue.deep, paint); }
      if (!fine) return; const count = Math.round(half / .3); for (const k of S) for (let i = 0; i < count; i++) { const u = k * (i + .55) * half / count, h = y(u) + .1, r = .075; tri(hue.cap, paint, m.on(f, u - r, h - .05, OVER + .03), m.on(f, u + r, h - .05, OVER + .03), m.on(f, u, h + .09, OVER + .03)); for (const s of S) quad(m.on(f, u + s * r, h - .05, OVER - .2), m.on(f, u + s * r, h - .05, OVER + .03), m.on(f, u, h + .09, OVER + .03), m.on(f, u, h + .09, OVER - .2), hue.tile, paint); }
      near?.(f);
    };
    const pane = (f, half, y0, y1, tone) => tri(tone, paint, m.on(f, -half, y0, .012), m.on(f, half, y0, .012), m.on(f, 0, y1, .012));
    // 서쪽: 흰 세모 벽에 나무 십자가, 박공널을 잇는 쇠띠 둘
    gable(face(WC, ZW + OUT - HIP, 0, 1), SMALL, .42, f => { pane(f, .46, 4.21, 4.55, hue.plaster); box(f, -.026, .026, 4.26, 4.48, .012, .05, hue.cross, 'flrtu', paint); box(f, -.09, .09, 4.37, 4.42, .012, .05, hue.cross, 'flrtu', paint); for (const y of [4.72, 4.84]) box(f, -.12, .12, y, y + .03, 0, .02, hue.iron, 'ftu', paint); });
    // 남쪽: 황토색 세모 벽에 둥근 흰 판. 판의 무늬는 사진에서 읽히지 않아 비운다.
    gable(face(X + OUT - HIP, ZR, 1, 0), FULL, .3, f => { pane(f, .98, 4.21, 4.98, '#b98261'); const ring = run(10, t => m.on(f, Math.cos(t * 2 * Math.PI) * .17, 4.56 + Math.sin(t * 2 * Math.PI) * .22, .03)); for (let i = 2; i < 10; i++) tri(hue.cap, paint, ring[0], ring[i - 1], ring[i]); });
    gable(face(-X - OUT + HIP, ZR, -1, 0), FULL, .3);
  }
}
