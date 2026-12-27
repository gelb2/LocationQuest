// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#원불교-소태산기념관)
// 원불교소태산기념관: 기둥 위에 뜬 10층 업무동, 마름모 금속판을 두른 둥근 종교동, 둘 사이를 오르는 붉은 테라코타 비탈길. 업무동의 두 면에 황금빛 일원상이 걸려 있다.
// 원점은 지도 윤곽(way 615435700)의 가운데이고 업무동 정문이 선 남서쪽이 +z, 비탈길과 종교동 현관이 있는 남동쪽이 +x다. 사진 네 장에서 푼 카메라와 항공 사진으로 쟀고 높이 0은 종교동 현관 앞 땅이다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { spun, turned } from './round-parts.js';
import { brush } from './temple-hall.js';

const TAU = Math.PI * 2, rad = Math.PI / 180, plain = { eaves: null };
/** 업무동: 동남쪽 벽 E, 서북쪽 벽 W, 정문 벽 S, 뒷벽 N과 층마다 도는 밝은 띠의 위아래 높이. */
const E = 17.41, W = -13.95, S = 42.21, N = 7.26, TOP = 47.3, ROOF = 48.2;
const BANDS = [[42.3, 44.5], [38.1, 39.9], [33.7, 35.4], [29.4, 31.1], [25.3, 26.9], [21.2, 22.8], [17.2, 18.7], [13.5, 14.9], [9.5, 11]];
/** 뒤쪽 테라스 위로 들린 업무동 밑면의 높이. */
const under = z => z >= 21.5 ? 8.55 : z <= 11.5 ? 12.45 : 8.55 + (21.5 - z) * .39;
const columns = n => Array.from({ length: n }, (_, k) => 40.765 - 32.48 / n * (k + .5));
/** 종교동: 가운데, 테두리 반지름, 높이. 솥처럼 아래로 갈수록 오므라든다. 마름모는 한 바퀴에 56개, 반 칸의 높이 .8235m. */
const HALL = [12.68, -21.61], R1 = 16.73, RIM = 14, CELL = TAU / 56, STEP = RIM / 17, wide = y => R1 - .0092 * (RIM - y) ** 2;
/** 업무동 아래의 둥근 유리 벽과 그 둘레를 오르는 비탈길. RISE = [각, 바깥 난간 위, 바닥]. */
const CORE = [3.18, 25.33], GLASS = 13.3, OUT = 22, IN = 17.7, REAR = 15.2;
const RISE = [[17, .75, .05], [11, 1.8, .8], [5, 3.2, 2.2], [2, 3.7, 2.7], [-3, 4.3, 3.3], [-12, 5.8, 4.8], [-18, 6.7, 5.7], [-26, 6.6, 5.9], [-34, 7.6, 6.2], [-40, 8, 6.6], [-49, 7.5, 7.3], [-58, 8.6, 8.4], [-66.5, 9.6, 9.4]];
const DECK = 9.4, EDGE = [[11.4, -39.6], [8.9, -45.9], [-1.25, -42.3], [-20, -34.5], [-12.8, -9.3], [-9.1, 6.3], [-7.6, 15.6]];
/** 북동쪽 크림색 덩어리의 네 귀. */
const WING = [[25.2, -33.6], [21, -50.8], [7.8, -46.7], [11.4, -39.6]];
const matt = { rough: .85, metal: 0 }, paint = { rough: .55, metal: .1 }, glass = { rough: .16, metal: .3, glow: .05 }, sheet = { rough: .34, metal: .62 }, gold = { rough: .42, metal: .5 };
const tone = { pane: '#3f474d', dark: '#38302f', far: '#4a3633', lit: '#ecebcb', green: '#a8b796', bar: '#8b4a43', slat: '#64564f', mullion: '#3c4043', deep: '#4a3b37', groove: '#6b2c25', steel: '#aeb0b0', disc: '#8a8783', joint: '#4b4a48', ring: '#a97f43', white: '#f2f4f2', letter: '#3b3835', canopy: '#b3ada4', grey: '#a6a29a', slot: '#2a3a35' };

const at = (deg, r, y) => [CORE[0] + Math.cos(deg * rad) * r, y, CORE[1] + Math.sin(deg * rad) * r];
const rise = (deg, k) => { const i = Math.max(1, RISE.findIndex(p => p[0] <= deg)), [a, b] = [RISE[i - 1], RISE[i]], t = (deg - a[0]) / (b[0] - a[0]); return a[k] + (b[k] - a[k]) * t; };

export function sotaesanHall(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { tri, quad, box, flush } = brush(m);
  const red = m.finish('terracotta', '#b04c40', .2, .3), cream = m.finish('stone-large', '#dcc79c', .25, .35), shell = m.finish('panel', fine ? '#b0948f' : '#a5827b', .2, .3), post = m.finish('panel', '#b7b1a7', .2, .3), coping = m.finish('panel', '#d3d0c8', .25, .4), paving = m.finish('stone-large', '#bfbbb1', .3, .4), court = m.finish('panel', '#9b9ea0', .25, .4), roof = m.finish('panel', '#b9b7b0', .3, .45), soffit = m.finish('metal-rib', '#8a786c', .2, .3), wood = m.finish('wood', '#8b7a68', .35, .45);

  /** 테라코타 살을 두른 벽(남동쪽과 북서쪽). 창은 세로줄 열여섯이고 층마다 밝은 칸과 어두운 칸이 번갈아 온다. */
  const COLUMN = columns(fine ? 16 : 8), HALF = fine ? .56 : 1.12;
  const louvred = (f, u) => {
    /** z0~z1, y0~y1 네모에서 밑면의 기울기 아래를 잘라 낸 꼭짓점. */
    const cut = (z0, z1, y0, y1, w) => { const [a, b] = [Math.max(y0, under(z0)), Math.max(y0, under(z1))]; return a < y1 - .02 && b < y1 - .02 ? [[u(z0), a, w], [u(z1), b, w], [u(z1), y1, w], [u(z0), y1, w]] : null; };
    const stops = [N, ...COLUMN.flatMap(z => [z + HALF, z - HALF]).reverse(), S];
    for (let i = 0; i < stops.length; i += 2) for (const [a, b] of stops[i] < 21.5 && stops[i + 1] > 21.5 ? [[stops[i], 21.5], [21.5, stops[i + 1]]] : [[stops[i], stops[i + 1]]]) m.sheet(f, cut(a, b, 0, TOP, 0), shell, [0, 0, 1], plain);
    COLUMN.forEach((z, k) => {
      const floors = z < 14.5 ? BANDS.slice(1) : BANDS, rows = [];
      let top = TOP;
      for (const [y0, y1] of floors) { rows.push([y1, top, 0], [y0, y1, 1]); top = y0; }
      rows.push([0, top, 0]);
      for (const [y0, y1, lit] of rows) { const p = cut(z - HALF, z + HALF, y0, y1, fine ? -.14 : .02)?.map(q => m.on(f, ...q)); if (p) quad(...(u(1) > u(0) ? p : [p[1], p[0], p[3], p[2]]), lit ? tone.lit : fine ? tone.dark : tone.far, lit ? paint : glass); }
      if (fine) for (const s of [-1, 1]) { const e = z + s * HALF, y = under(e); m.sheet(f, [[u(e), y, 0], [u(e), y, -.14], [u(e), TOP, -.14], [u(e), TOP, 0]], shell, [(u(0) - u(1)) * s, 0, 0], plain); }
    });
    if (fine) for (let y = 9; y < 47.1; y += .6) { const z = y > 12.45 ? N - .07 : 21.5 - (y - 8.55) / .39, [a, b] = [u(z), u(S + .07)].sort((p, q) => p - q); box(f, a, b, y, y + .14, 0, .18, tone.bar, 'flrtu', paint); }
  };
  const east = face(E, 0, 1, 0), west = face(W, 0, -1, 0), south = face(0, S, 0, 1), north = face(0, N, 0, -1);
  louvred(east, z => -z); louvred(west, z => z);

  /** 가로 살을 단 유리벽(정문 쪽과 뒤쪽). hi부터 위는 바깥으로 트인 층이다. */
  const curtain = (f, bands, low, hi, slats, inner) => {
    const [a, b] = f === south ? [W + .45, E - .45] : [-E + .45, -W - .45], w = -.45;
    let top = hi;
    for (const [y0, y1] of bands) { if (top > y1) box(f, a, b, y1, top, 0, w, tone.pane, 'f', glass); box(f, a, b, Math.max(low, y0), y1, 0, w, tone.green, 'f', glass); top = y0; }
    if (top > low) box(f, a, b, low, top, 0, w, tone.pane, 'f', glass);
    // 두 옆벽의 두께와 트인 층의 안쪽
    for (const [u0, u1] of [[a - .45, a], [b, b + .45]]) m.slab(f, u0, u1, low, TOP, w, 0, shell, 'flr', plain);
    box(f, a, b, hi, TOP, -inner - 1, -inner, tone.deep, 'f', matt);
    for (const [e, side] of [[a, 'r'], [b, 'l']]) box(f, e - .01, e + .01, hi, TOP, -inner, w, tone.slat, side, matt);
    box(f, a, b, hi - .02, hi, -inner, w, tone.grey, 't', matt);
    if (!fine) return;
    const [left, right] = slats.span, n = 24;
    for (let k = 1; k < n; k++) { const e = a + (b - a) * k / n; box(f, e - .03, e + .03, low, hi, w, w + .07, tone.mullion, 'flr', paint); }
    for (let y = slats.from; y < slats.to; y += .6) box(f, left, right, y, y + .13, w + .3, w + .52, tone.slat, 'flrtu', paint);
    for (let k = 0; k <= 11; k++) { const e = left + (right - left) * k / 11; box(f, e - .035, e + .035, slats.from, slats.to, w + .22, w + .3, tone.slat, 'flr', paint); }
  };
  curtain(south, [[42.3, 45], ...BANDS.slice(1, 8), [8.55, 10.3]], 8.55, 45.9, { span: [-11.2, 14.6], from: 13.2, to: 46 }, 3);
  for (const x of [-7, 0, 7, 13]) m.box(x - .35, x + .35, 45.9, TOP, S - 1.9, S - 1.2, post, 'flr', plain);
  curtain(north, BANDS.slice(1, 8), 12.45, 40, { span: [-14.5, 11.1], from: 12.8, to: 47 }, 4.2);

  /** 일원상: 벽 앞에 세운 둥근 고리. */
  const circle = (f, u, y) => {
    const n = fine ? 36 : 12, k = fine ? 8 : 3, p = (i, j) => { const a = i / n * TAU, b = (j + .5) / k * TAU, r = 1.86 + Math.cos(b) * .29; return m.on(f, u + Math.cos(a) * r, y + Math.sin(a) * r, .55 + Math.sin(b) * .29); };
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), tone.ring, gold);
  };
  circle(south, 9.55, 40.3); circle(north, 6.45, 40.4);

  // 옥상: 얇은 테두리와 태양광판 열세 줄
  const [z0, z1] = [N + 4.2, S - 3];
  m.box(W - .3, E + .3, TOP, ROOF, N - .3, S + .3, coping, 'fblr'); m.box(W - .3, E + .3, TOP, ROOF, z0, z1, coping, 't');
  for (const [a, b] of [[N - .3, z0], [z1, S + .3]]) for (let k = 0; k < (fine ? 22 : 1); k++) { const x = W + .1 + k * 1.44; m.box(x, fine ? x + .85 : E, TOP + .02, ROOF - .04, a, b, coping, fine ? 'lrtu' : 'tu', plain); }
  for (let k = 0; k < (fine ? 13 : 0); k++) { const z = z0 + .5 + k * 2.12; box(south, W + .5, E - .5, ROOF, ROOF + .22, z - S, z - S + 1.8, '#8b9595', 'fblrt', { rough: .3, metal: .3 }); }
  // 들린 밑면
  for (const [z0, z1] of [[N, 11.5], [11.5, 21.5], [21.5, S]]) m.poly([[W, under(z0), z0], [E, under(z0), z0], [E, under(z1), z1], [W, under(z1), z1]], soffit, [0, -1, 0]);

  // 기둥: 정문 줄 넷, 옆줄, 테라스에 선 것
  const stand = [[15.8, 40.8, -.6], [7.5, 40.8, -.6], [-.9, 40.8, -.6], [-11.2, 40.8, -.6], [15.8, 35.36, -.6], [-11.2, 35.36, -.6], [15.8, 16.9, -.6], [15.8, 10.7, 6], [-11.2, 16.9, -.6], [-11.2, 10.7, -.6]];
  for (const [x, z, y] of stand) turned(m, [x, z], [[.66, y], [.66, under(z + .7) + .3]], fine ? 14 : 5, post, { smooth: true });

  // 업무동 아래의 둥근 유리 벽. 1층과 2층 사이에 밝은 띠가 돈다.
  const spans = fine ? 40 : 14, ring = [[-.6, 5.5, tone.pane], [5.5, 6.7, tone.green], [6.7, 8.7, tone.pane]];
  for (const [y0, y1, c] of ring) spun(m, CORE, [[GLASS, y0], [GLASS, y1]], spans, c, glass);
  if (fine) {
    for (const y of [2.9, 5.46, 6.7, 7.7]) spun(m, CORE, [[GLASS + .05, y], [GLASS + .05, y + .09]], spans, tone.mullion, paint);
    for (let i = 0; i < spans; i++) { const a = i / spans * TAU, f = face(CORE[0] + Math.cos(a) * GLASS, CORE[1] + Math.sin(a) * GLASS, Math.cos(a), Math.sin(a)); box(f, -.04, .04, -.6, 8.7, -.02, .08, tone.mullion, 'flr', paint); }
  }
  // 들린 밑면 아래의 옥상 테라스: 둥근 처마 띠와 안쪽 벽
  turned(m, CORE, [[GLASS, 8.2], [14.1, 8.2], [14.1, 9.35], [.01, 9.36]], fine ? 24 : 8, post, { from: 200 * rad, to: 340 * rad, eaves: null });
  m.box(-3.5, 9.5, 9.3, 12.6, 9.5, 19, m.finish('panel', '#5f5a57', .2, .3), 'fblr', plain);

  // 비탈길
  const cuts = RISE.map(p => p[0]), arcs = [];
  for (let i = 1; i < cuts.length; i++) { const n = fine ? Math.ceil((cuts[i - 1] - cuts[i]) / 4.5) : 1; for (let k = 0; k < n; k++) arcs.push([cuts[i - 1] + (cuts[i] - cuts[i - 1]) * k / n, cuts[i - 1] + (cuts[i] - cuts[i - 1]) * (k + 1) / n]); }
  for (const [a, b] of arcs) {
    const c = (a + b) / 2, out = [Math.cos(c * rad), 0, Math.sin(c * rad)], back = out.map(v => -v), [ta, tb] = [rise(a, 1), rise(b, 1)], [fa, fb] = [rise(a, 2), rise(b, 2)];
    const strip = (r, y0, y1, Y0, Y1, finish, hint) => m.poly([at(a, r, y0), at(b, r, Y0), at(b, r, Y1), at(a, r, y1)], finish, hint, plain);
    strip(OUT, -.7, ta, -.7, tb, red, out);
    m.poly([at(a, OUT, ta), at(b, OUT, tb), at(b, OUT - .3, tb), at(a, OUT - .3, ta)], red, [0, 1, 0]);
    if (tb > fb) strip(OUT - .3, fa, Math.max(ta, fa + .01), fb, Math.max(tb, fb + .01), red, back);
    m.poly([at(a, OUT - .05, fa), at(b, OUT - .05, fb), at(b, IN, fb), at(a, IN, fa)], paving, [0, 1, 0]);
    if (a > -18) {
      strip(IN, -.7, fa + .95, -.7, fb + .95, red, back); strip(IN + .28, fa, fa + .95, fb, fb + .95, red, out);
      m.poly([at(a, IN, fa + .95), at(b, IN, fb + .95), at(b, IN + .28, fb + .95), at(a, IN + .28, fa + .95)], red, [0, 1, 0]);
    } else m.poly([at(a, IN, 6.1), at(b, IN, 6.1), at(b, REAR, 6.1), at(a, REAR, 6.1)], paving, [0, 1, 0]);
    // 바깥벽을 따라 도는 테라코타 골
    if (fine) for (const [y, from, to] of [[1.9, 8, -20], [2.35, 8, -20], [4.6, -14, -41], [5.05, -14, -41], [3.1, -38, -62], [3.5, -38, -62], [5.7, -44, -62], [6.1, -44, -62]]) if (a <= from && b >= to) quad(at(a, OUT + .02, y), at(b, OUT + .02, y), at(b, OUT + .02, y + .12), at(a, OUT + .02, y + .12), tone.groove, matt);
  }
  for (let d = -66.5; d > -73; d -= 6.5) { const c = (d - 3.25) * rad, [a, b] = [d, d - 6.5]; m.poly([at(a, OUT, -.7), at(b, OUT, -.7), at(b, OUT, 9.6), at(a, OUT, 9.6)], red, [Math.cos(c), 0, Math.sin(c)], plain); m.poly([at(a, OUT, 9.6), at(b, OUT, 9.6), at(b, OUT - .3, 9.6), at(a, OUT - .3, 9.6)], red, [0, 1, 0]); }
  // 테라스 앞의 붉은 벽과 비탈길 위쪽의 난간
  { const p = [at(-18, IN + .28, 0), at(-18, REAR, 0)], f = [Math.sin(18 * rad), 0, Math.cos(18 * rad)], up = (q, y) => [q[0], y, q[2]]; m.poly([up(p[0], -.6), up(p[1], -.6), up(p[1], 7.6), up(p[0], 7.6)], red, f, plain); m.poly([up(p[0], 6.1), up(p[1], 6.1), up(p[1], 7.6), up(p[0], 7.6)], red, f.map(v => -v), plain); }
  if (fine) for (let d = -40; d > -64; d -= 5) for (const y of [.55, 1.05]) { const e = Math.max(-66, d - 5), h = q => Math.max(rise(q, 1), rise(q, 2)) + y; quad(at(d, OUT - .15, h(d)), at(e, OUT - .15, h(e)), at(e, OUT - .15, h(e) + .06), at(d, OUT - .15, h(d) + .06), tone.mullion, paint); if (y > 1) quad(at(d, OUT - .15, h(d) - 1.05), at(d - .25, OUT - .15, h(d) - 1.05), at(d - .25, OUT - .15, h(d)), at(d, OUT - .15, h(d)), tone.mullion, paint); }

  // 두 건물을 잇는 낮은 덩어리와 그 지붕
  m.floor([[11.9, 2.75], [11.9, -5.3], [9, -9], [6, -34], ...EDGE, [0, 11], [8, 11], [11.7, 5.4], [9, 4.35], [5.2, 3.45]], DECK, wood);
  EDGE.forEach((p, i) => {
    const q = EDGE[i + 1]; if (!q) return;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), f = face(...p, -(q[1] - p[1]) / L, (q[0] - p[0]) / L), s = f.nx * (p[0] + 4) + f.nz * (p[1] + 18) > 0 ? 1 : -1, g = s > 0 ? f : face(...q, -f.nx, -f.nz);
    m.slab(g, 0, L, -4, 10.3, -.3, 0, cream, 'f'); m.slab(g, 0, L, DECK, 10.3, -.3, 0, coping, 't'); m.sheet(g, [[0, DECK, -.3], [L, DECK, -.3], [L, 10.3, -.3], [0, 10.3, -.3]], coping, [0, 0, -1], plain);
  });
  const hut = [[-6.1, -11], [-12.35, -9.1], [-15.4, -18.1], [-8.8, -20]];
  hut.forEach((p, i) => { const q = hut[(i + 1) % 4]; m.poly([[p[0], DECK, p[1]], [q[0], DECK, q[1]], [q[0], 12.6, q[1]], [p[0], 12.6, p[1]]], cream, [(p[0] + q[0]) / 2 + 10.7, 0, (p[1] + q[1]) / 2 + 14.5]); }); m.floor(hut, 12.6, roof);

  // 종교동 현관: 붉은 보, 유리벽, 차양
  const door = face(11.9, 0, 1, 0);
  m.slab(door, -1.95, 5.6, 8.72, 10.3, -.4, .18, red, 'flrtu'); m.slab(door, -2.75, -1.95, -.7, 10.3, -8, .18, red, 'flrt', plain);
  box(door, -1.95, 5.3, -.4, 8.72, -.4, -.1, tone.pane, 'f', glass); box(door, 5.1, 5.75, -.4, 8.75, -.4, .12, tone.deep, 'flr', matt);
  if (fine) {
    for (const z of [1.9, .16, -1.6, -3.38, -5.08]) box(door, -z - .05, -z + .05, 3.1, 8.72, -.1, .06, tone.mullion, 'flr', paint);
    for (const z of [1.35, .65, -.37, -1.27, -2.17, -3.04, -3.91, -4.68]) box(door, -z - .04, -z + .04, -.4, 2.7, -.1, .04, tone.mullion, 'flr', paint);
    box(door, -1.95, 5.1, 5.9, 6, -.1, .05, tone.mullion, 'ftu', paint);
    for (let z = 1.9; z > -5.4; z -= 1.2) box(door, -z - .025, -z + .025, 10.3, 11.3, -.1, -.05, tone.steel, 'flrb', paint);
    box(door, -1.95, 5.3, 11.25, 11.31, -.1, -.05, tone.steel, 'fbtu', paint);
  }
  m.box(11.8, 16.2, 2.62, 3.1, -6.6, 1.8, post, 'fbrtu', plain);
  for (const [x, z] of [[14.5, 1.55], [15.8, -2.8]]) m.box(x - .16, x + .16, -.5, 2.62, z - .16, z + .16, post, 'fblr', plain);
  if (fine) letters(m, face(16.2, 0, 1, 0), '원불교 서울교구청', -1.05, 2.71, .05, .27, tone.white, { gap: .06, thick: .15 });

  // 업무동 정문: 차양, 유리 방, 글자, 차양 위의 쇠막대
  m.box(-.6, 7.8, 3.2, 3.75, 40.9, 44.2, post, 'fblrtu', plain); m.box(.6, 6.4, 3.2, 3.6, 37.5, 40.9, post, 'lrtu', plain);
  box(face(0, 41.4, 0, 1), .6, 6.4, -.4, 3.2, -3.4, 0, tone.pane, 'flr', glass);
  if (fine) {
    for (let k = 0; k <= 6; k++) box(face(0, 41.4, 0, 1), .6 + k * .95, .7 + k * .95, -.4, 3.2, 0, .07, tone.steel, 'flr', sheet);
    letters(m, face(0, 44.2, 0, 1), '원불교소태산기념관', 1.35, 3.3, .05, .35, tone.letter, { gap: .33, thick: .14, finish: paint });
    for (const [x, n] of [[2, 2], [3.35, 3], [4.76, 3]]) for (let k = 0; k < n; k++) { const e = x + (k - (n - 1) / 2) * .13; box(face(0, 43.7, 0, 1), e - .03, e + .03, 3.75, 4.75, 0, .06, tone.steel, 'fblrt', sheet); }
  }

  // 종교동의 둥근 벽: 짙은 골 위에 마름모 금속판을 한 장씩 붙인다.
  const hall = (r, y, a) => [HALL[0] + Math.cos(a) * r, y, HALL[1] + Math.sin(a) * r];
  if (fine) {
    spun(m, HALL, [-2, 3, 8, RIM].map(y => [wide(y) - .12, y]), 56, tone.joint, paint);
    for (let i = -2; i <= 17; i++) for (let k = 0; k < 56; k++) {
      const a = (53.8 + (i % 2 ? 3.214 : 0)) * rad + k * CELL, deg = ((a / rad) % 360 + 360) % 360;
      if (deg > 97 && deg < 303 && (i + 1) * STEP < (deg < 262 ? DECK : 3.7)) continue;
      const g = .955, y0 = Math.max(-2, (i - g) * STEP), y1 = Math.min(RIM - .02, (i + g) * STEP), p = (t, y) => hall(wide(y), y, a + t * CELL / 2 * g), mid = Math.min(RIM - .02, i * STEP), shade = [tone.disc, '#8d8a86', '#878480'][(i * 7 + k * 5 + 21) % 3];
      const [l, r] = [p(1, mid), p(-1, mid)];
      if (i > -2) tri(shade, sheet, l, r, p(0, y0)); if (i < 17) tri(shade, sheet, r, l, p(0, y1));
    }
  } else spun(m, HALL, [-2, 5, RIM].map(y => [wide(y), y]), 24, tone.disc, sheet);
  // 옥상: 테두리, 두 벽 사이의 통로, 안쪽 벽, 가운데 둥근 마당
  const n = fine ? 56 : 16, floor = 11.4;
  turned(m, HALL, [[R1, RIM - .02], [R1, RIM + .12], [16.2, RIM + .12]], n, coping, { eaves: null });
  turned(m, HALL, [[16.2, RIM + .12], [16.2, floor], [14.6, floor], [14.6, 13.8], [14.25, 13.8], [14.25, floor + .3]], n, court, { eaves: null }); turned(m, HALL, [[14.25, floor + .3], [7.05, floor + .3]], n, paving, { eaves: null });
  if (fine) spun(m, HALL, [[7.05, floor + .31], [6.8, floor + .31]], n, tone.joint, matt);
  turned(m, HALL, [[fine ? 6.8 : 7.05, floor + .3], [.01, floor + .31]], n, paving, { eaves: null });

  // 북동쪽 크림색 덩어리
  const [A, B, C, D] = WING, LONG = Math.hypot(B[0] - A[0], B[1] - A[1]), side = face(...A, -(B[1] - A[1]) / LONG, (B[0] - A[0]) / LONG), skin = { eaves: 4 };
  const holes = [[4.3, 6.1, -1.1, 1.35], [9.9, 17.5, -1.35, 1.45]];
  m.plate(side, [[0, -4.5], [LONG, -4.5], [LONG, 4], [0, 4]], fine ? holes.map(([a, b, c, d]) => [[a, c], [a, d], [b, d], [b, c]]) : [], 0, cream, { depth: .25, eaves: 4 });
  for (const [a, b, c, d] of holes) box(side, a, b, c, d, 0, fine ? -.25 : .03, tone.slot, 'f', glass);
  m.slab(side, 9.7, LONG, -4.5, -1.55, 0, .04, red, 'fltr');
  const skins = [[B, C], [C, D]].map(([p, q]) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [face(...p, -(q[1] - p[1]) / L, (q[0] - p[0]) / L), L]; });
  for (const [f, L] of skins) m.slab(f, 0, L, -4.5, 4, 0, 0, cream, 'f', skin);
  m.poly([[A[0], -4.5, A[1]], [19, -4.5, A[1] + 1.55], [19, 4, A[1] + 1.55], [A[0], 4, A[1]]], m.finish('stone-large', '#c99a5e', .25, .35), [.2, 0, 1], skin);
  m.floor([A, B, C, D, [19, A[1] + 1.55]], 3.72, roof);
  for (const [f, L] of [[side, LONG], ...skins]) { m.slab(f, 0, L, 3.7, 4.05, -.35, .04, coping, 'ftu'); m.sheet(f, [[0, 3.7, -.35], [L, 3.7, -.35], [L, 4.05, -.35], [0, 4.05, -.35]], coping, [0, 0, -1], plain); }
  for (const d of [2, 3.9, 5.8]) { m.slab(side, .8, LONG - 1.2, 3.7, 4.55, -d - .5, -d + .5, coping, 'fblrt'); m.sheet(side, [[.8, 3.7, -d - .5], [LONG - 1.2, 3.7, -d - .5], [LONG - 1.2, 4.55, -d - .5], [.8, 4.55, -d - .5]], coping, [0, 0, -1], plain); if (d < 5) box(side, 1, LONG - 1.4, 3.7, 3.85, -d - 1.4, -d - .5, tone.slot, 't', glass); }

  flush();
  return m.build('sotaesan-hall');
}
