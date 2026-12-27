// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#국군중앙-주교좌성당)
// 국군중앙 주교좌성당(왜고개 성지): 모서리 여덟이 별처럼 나온 짙은 벽돌 성당. 북쪽에 둥근 벽돌 탑이 서고, 가운데 등탑 위에 흰 예수상이 있다.
// 원점은 대조표 윤곽의 가운데이고 탑이 선 북쪽이 +z다. 높이와 자리는 사진 두 장에서 함께 푼 카메라로 쟀고 높이 0은 탑 앞 마당이다.
import { Mason, face } from '../mason.js';
import { ball, spun, turned } from './round-parts.js';
import { brush } from './temple-hall.js';

/** 벽이 꺾이는 점 [x, z]. 홀수 번째가 튀어나온 모서리다. */
const P = [[10.3, 1.44], [11.92, 6.83], [6.34, 8.53], [3.31, 13.3], [-1.57, 10.39], [-7.06, 11.62], [-8.26, 6.23], [-13.19, 3.32], [-10.23, -1.66], [-11.44, -7.07], [-6.38, -8.2], [-3.25, -13.3], [1.69, -10.27], [7.15, -11.8], [8.19, -6.46], [13.19, -3.6]];
const FOOT = -.6, TOP = 9.55, DECK = 3.7, LANCETS = [2.09, 3.35, 4.62], tower = { x: -.83, z: 15.26, r: 1.74, top: 12.03 }, core = [-.36, .39];
const deck = [[-8.32, 15.95], [-3.73, 17.92], [-2.4, 16.02], [-2.5, 14.6], [-1.57, 10.39], [-7.06, 11.62], [-8.26, 6.23], [-12.42, 12.25], [-12.95, 13.1]];
const matt = { rough: .85, metal: 0 }, paint = { rough: .6, metal: .05 }, glass = { rough: .2, metal: .25, glow: .05 }, steel = { rough: .3, metal: .75 };
const tone = { pane: '#23282a', lead: '#4b5052', frosted: '#b9beb9', white: '#dfe1dd', disc: '#cdccc5', green: '#1d7f72', rib: '#23423d', steel: '#b8bcbd', bronze: '#5d574e', deep: '#3b3833', statue: '#f0f0ec', stone: '#a9a69d', door: '#5b3d2b', gap: '#5f3c2a', copper: '#7a4a35' };

export function waegogaeChurch(lib, options) {
  const m = new Mason(lib, options), { fine } = m, plain = { eaves: null }, { tri, quad, box, flush } = brush(m);
  const brick = m.finish('brick', '#786862', .3, .35), reveal = m.finish('brick', '#4f4541', .2, .4), red = m.finish('brick', '#9c5c49', .3, .35), band = m.finish('stucco', '#8c705f', .3, .4), roof = m.finish('slate', '#5b7a70', .3, .35), cap = m.finish('stucco', '#3b3634', .2, .3), granite = m.finish('stone', '#a3a8a8', .25, .3), stair = m.finish('stone', '#98988f', .35, .45), siding = m.finish('wood', '#a87352', .25, .3);
  const wall = i => { const a = P[i], b = P[(i + 15) % 16], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; return { f: face(...a, -tz, tx), L }; };
  const rect = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], leaf = (f, path, w, color, finish = matt) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  /** 뾰족한 아치. h는 반너비. */
  const pointed = (u, h, y0, spring, tip, n) => { const side = Array.from({ length: n }, (_, i) => { const t = i / n; return [Math.cos(t * Math.PI / 2 * .82) - .12 * t, Math.sin(t * Math.PI / 2 * .82) / Math.sin(Math.PI / 2 * .82)]; }).map(([a, b]) => [a * h, spring + b * (tip - spring) * .985]); return [[u - h, y0], ...side.map(([a, y]) => [u - a, y]), [u, tip], ...side.reverse().map(([a, y]) => [u + a, y]), [u + h, y0]]; };

  /** 굵기가 줄어드는 네모난 팔 한 마디. */
  const limb = (a, p, b, q, color = tone.statue) => { const c = (v, r, i) => [v[0] , v[1] + [r, r, -r, -r][i] * 1.1, v[2] + [r, -r, -r, r][i]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [k, l] = b[0] > a[0] ? [i, j] : [j, i]; quad(c(a, p, k), c(b, q, k), c(b, q, l), c(a, p, l), color, matt); } };

  walls(); roofs(); lantern(); bell(); terrace();
  flush(); return m.build('국군중앙 주교좌성당');

  function walls() {
    const slits = new Set([2, 8, 9, 11, 13]), arches = { 5: [1.92, 3.97], 6: [1.35, 3.5] };
    for (let i = 0; i < 16; i++) {
      const { f, L } = wall(i), tip = i % 2 === 1, at = slits.has(i) ? LANCETS.map(q => tip ? q : L - q) : [], doors = arches[i] ?? [];
      const slit = u => [[u - .35, 4.55], [u + .35, 4.55], [u + .35, 7.12], [u, 7.52], [u - .35, 7.12]], arch = u => pointed(u, .7, DECK + .02, 6.45, 7.64, fine ? 5 : 2), holes = [...at.map(slit), ...doors.map(arch)];
      m.plate(f, rect(0, L, FOOT, TOP), fine ? holes : [], 0, brick, { eaves: TOP }); if (fine) for (const hole of holes) m.edge(f, hole, 0, -.34, reveal); m.slab(f, -.03, L + .03, TOP - .1, TOP + .04, -.28, .04, cap, fine ? 'ftu' : 'ft', plain); if (fine) m.sheet(f, [[0, 9.2, -.28], [L, 9.2, -.28], [L, TOP, -.28], [0, TOP, -.28]], cap, [0, 0, -1], plain);
      for (const u of at) window(f, u, slit(u)); doors.forEach((u, k) => door(f, u, arch(u), i === 5 && !k));
      if (i === 2 || i === 3) lower(f, L); if ([9, 8].includes(i)) boards(f, 0, L, 2.5, 6.2, at); if ([12, 11, 10].includes(i)) boards(f, 0, L, 2.8, 4.52, []);
      if (fine && [3, 12, 10].includes(i)) box(f, i === 3 ? L - .2 : .12, i === 3 ? L - .08 : .24, i === 3 ? 0 : 4.5, 9, .03, .15, i === 3 ? tone.copper : '#8f989c', 'flr', paint);
    }
    entry(wall(4).f);
  }
  /** 좁은 뾰족창 한 칸: 깊이 들어간 유리, 돌 창턱, 위의 둥근 흰 판. */
  function window(f, u, path) {
    leaf(f, path, fine ? -.33 : .02, tone.pane, glass); if (!fine) return;
    box(f, u - .03, u + .03, 4.55, 7.3, -.33, -.29, tone.lead, 'flr', paint); for (const y of [5.4, 6.25, 7.05]) box(f, u - .35, u + .35, y - .02, y + .02, -.33, -.3, tone.lead, 'ftu', paint);
    box(f, u - .4, u + .4, 4.47, 4.56, -.3, .1, tone.disc, 'flrtu', matt); leaf(f, Array.from({ length: 10 }, (_, k) => [u + Math.cos(k * Math.PI / 5) * .115, 7.8 + Math.sin(k * Math.PI / 5) * .115]), .03, tone.disc);
  }
  /** 노대 위의 뾰족한 아치 문. 밝은 문에는 흰 둥근 틀과 부챗살이 있고, 그늘진 문은 유리와 살만 둔다. */
  function door(f, u, path, bright) {
    leaf(f, path, fine ? -.33 : .02, bright ? '#2f5a50' : '#22332f', glass); if (!fine) return; const w = -.3, arc = (r, y0 = 6.38) => Array.from({ length: 9 }, (_, k) => { const a = Math.PI * (1 - k / 8); return [u + Math.cos(a) * r, y0 + Math.sin(a) * r]; });
    if (bright) {
      const outer = arc(.47), inner = arc(.33); for (let k = 1; k < 9; k++) m.leaf(f, [[...outer[k - 1], w + .04], [...outer[k], w + .04], [...inner[k], w + .04], [...inner[k - 1], w + .04]], tone.white, paint);
      leaf(f, [...inner], w + .02, tone.door, paint); for (let k = 1; k < 8; k++) { const [a, y] = inner[k], q = .018; m.leaf(f, [[u - q, 6.4, w + .04], [u + q, 6.4, w + .04], [a + q, y, w + .04], [a - q, y, w + .04]], '#8d7357', paint); }
      for (const s of [-1, 1]) { box(f, u + s * .56 - .13, u + s * .56 + .13, DECK + .02, 6.66, w, w + .05, tone.white, 'flrt', paint); box(f, u + s * .215 - .205, u + s * .215 + .205, DECK + .02, 6.34, w, w + .03, tone.door, 'f', paint); for (const [a, b] of [[3.9, 4.75], [4.95, 6.15]]) leaf(f, rect(u + s * .215 - .13, u + s * .215 + .13, a, b), w + .045, '#6f4c36', paint); }
      box(f, u - .43, u + .43, 6.33, 6.42, w, w + .06, tone.white, 'ftu', paint);
    } else { box(f, u - .035, u + .035, DECK + .02, 7.45, w - .02, w + .03, tone.gap, 'flr', paint); for (const y of [4.7, 6.4]) box(f, u - .69, u + .69, y - .04, y + .04, w - .02, w + .03, tone.gap, 'ftu', paint); }
    leaf(f, Array.from({ length: 10 }, (_, k) => [u + Math.cos(k * Math.PI / 5) * .12, 7.83 + Math.sin(k * Math.PI / 5) * .12]), .03, tone.disc);
  }
  /** 북서쪽 아래층: 붉은 벽돌과 그 위의 밤색 띠. */
  function lower(f, L) { m.slab(f, 0, L, FOOT, 2.86, 0, .03, red, 'f', plain); m.slab(f, 0, L, 2.86, 3.46, 0, .05, band, fine ? 'ftu' : 'f', plain); }
  /** 벽 아래를 두른 나무 널. 창 자리는 비운다. */
  function boards(f, a, b, y0, y1, at) {
    if (!fine) { m.slab(f, a, b, y0, y1, 0, .05, siding, 'f', plain); for (const u of at) leaf(f, rect(u - .35, u + .35, 4.55, y1), .07, tone.pane, glass); return; }
    const us = [...at].sort((p, q) => p - q), spans = [[a, us[0] === undefined ? b : us[0] - .37], ...us.map((u, k) => [u + .37, us[k + 1] === undefined ? b : us[k + 1] - .37])], w = .09;
    const strip = (u0, u1, lo, hi) => { m.slab(f, u0 === a ? a - .05 : u0, u1 === b ? b + .05 : u1, lo, hi, 0, w, siding, 'flrt', plain); for (let y = Math.ceil((lo + .02) / .2) * .2; y < hi - .03; y += .2) leaf(f, rect(u0, u1, y - .012, y + .012), w + .006, tone.gap); };
    if (us.length) strip(a, b, y0, 4.46); for (const [u0, u1] of spans) { strip(u0, u1, us.length ? 4.46 : y0, y1); for (const [u, s] of [[u0, -1], [u1, 1]]) if (us.length && u > a && u < b) m.sheet(f, [[u, 4.56, -.33], [u, 4.56, w], [u, y1, w], [u, y1, -.33]], siding, [s, 0, 0], plain); }
  }
  /** 탑 옆의 아래층 문과 둥근 초록 차양. */
  function entry(f) {
    leaf(f, rect(3.8, 5.44, .06, 2.07), .02, '#1b1f1f', glass); const c = 4.62, h = 1.13, lift = t => 2.2 + .52 * Math.sin(Math.PI * t) ** .6, D = .9, n = fine ? 8 : 3;
    if (fine) { for (const [u0, u1] of [[3.76, 3.82], [4.59, 4.65], [5.42, 5.48]]) box(f, u0, u1, .06, 2.12, 0, .06, tone.white, 'flr', paint); box(f, 3.76, 5.48, 2.06, 2.13, 0, .06, tone.white, 'fu', paint); m.slab(f, 3.5, 5.6, FOOT, .05, 0, .9, stair, 'flrt', plain); }
    for (let k = 0; k < n; k++) { const [a, b] = [k / n, (k + 1) / n], q = (t, w, y = lift(t)) => m.on(f, c - h + 2 * h * t, y, w); quad(q(a, 0), q(b, 0), q(b, D), q(a, D), tone.green, paint); if (fine) { quad(q(a, D, lift(a) - .02), q(a, 0, lift(a) - .02), q(b, 0, lift(b) - .02), q(b, D, lift(b) - .02), tone.green, paint); quad(q(a, D + .01, lift(a) - .05), q(b, D + .01, lift(b) - .05), q(b, D + .01, lift(b) + .02), q(a, D + .01, lift(a) + .02), tone.white, paint); } }
    if (fine) { box(f, c - h, c + h, 2.16, 2.22, D - .04, D + .02, tone.white, 'ftu', paint); leaf(f, Array.from({ length: n + 1 }, (_, k) => [c + h - 2 * h * k / n, lift(1 - k / n)]), D, tone.green, paint); }
  }

  /** 별 모양 벽에서 가운데 등탑으로 모이는 초록 지붕 열여섯 면. */
  function roofs() {
    const ring = P.map(([x, z]) => { const a = Math.atan2(z - core[1], x - core[0]); return [core[0] + Math.cos(a) * 1.3, 13.45, core[1] + Math.sin(a) * 1.3]; }), edge = P.map(([x, z]) => [x * .985, TOP - .28, z * .985]);
    for (let i = 0; i < 16; i++) { const j = (i + 1) % 16, mid = [edge[i][0] + edge[j][0], 0, edge[i][2] + edge[j][2]], L = Math.hypot(mid[0], mid[2]); m.poly([edge[i], edge[j], ring[j]], roof, [mid[0] / L, 2, mid[2] / L], plain); m.poly([edge[i], ring[j], ring[i]], roof, [mid[0] / L, 2, mid[2] / L], plain); }
    if (fine) for (const [x, z] of [[-6.55, 11.25], [-1.75, 10.1]]) { spun(m, [x, z], [[.09, 9.25], [.09, 9.62]], 6, tone.steel, steel); spun(m, [x, z], ball(9.76, .17, -80, 90, 4), 8, tone.steel, steel); }
  }

  /** 여섯 모 등탑과 둥근 받침, 두 팔을 벌린 흰 예수상. */
  function lantern() {
    const [x, z] = core, R = 1.2, r = .99, y0 = 13.86, y1 = 15.95, turn = Math.PI / 6 + .1, at = (k, q, y) => { const a = turn + k * Math.PI / 3; return [x + Math.cos(a) * q, y, z + Math.sin(a) * q]; };
    for (let k = 0; k < 6; k++) {
      quad(at(k, 1.4, 13.38), at(k, R + .04, y0), at(k + 1, R + .04, y0), at(k + 1, 1.4, 13.38), tone.copper, paint); quad(at(k, R, y0), at(k, r, y1), at(k + 1, r, y1), at(k + 1, R, y0), tone.bronze, paint); quad(at(k, r, y1), at(k, .5, y1 + .02), at(k + 1, .5, y1 + .02), at(k + 1, r, y1), tone.bronze, paint);
      const point = (s, y, lift = .012) => { const t = (y - y0) / (y1 - y0), q = R + (r - R) * t, a = at(k, q, y), b = at(k + 1, q, y), g = turn + (k + .5) * Math.PI / 3; return [(a[0] + b[0]) / 2 + (b[0] - a[0]) * s + Math.cos(g) * lift, y, (a[2] + b[2]) / 2 + (b[2] - a[2]) * s + Math.sin(g) * lift]; };
      const pane = (h, lo, spring, tip, color, lift, finish) => { quad(point(-h, lo, lift), point(-h, spring, lift), point(h, spring, lift), point(h, lo, lift), color, finish); quad(point(-h, spring, lift), point(-h * .55, spring + (tip - spring) * .62, lift), point(h * .55, spring + (tip - spring) * .62, lift), point(h, spring, lift), color, finish); tri(color, finish, point(-h * .55, spring + (tip - spring) * .62, lift), point(0, tip, lift), point(h * .55, spring + (tip - spring) * .62, lift)); };
      pane(.27, 14.15, 15.1, 15.68, tone.deep, .012, paint); if (fine) pane(.17, 14.2, 15.05, 15.52, tone.frosted, .022, glass);
    }
    spun(m, core, [[.86, y1], [.8, y1 + .22], [.62, y1 + .46], [.44, y1 + .6], [.44, 16.65], [0, 16.66]], fine ? 14 : 6, '#6f6d62', paint); christ(x, z);
  }
  function christ(x, z) {
    const n = fine ? 10 : 5, y = 16.64; spun(m, [x, z], [[.37, y], [.33, y + .5], [.28, y + 1.05], [.31, y + 1.45], [.33, y + 1.68], [.24, y + 1.82], [.1, y + 1.9], [.09, y + 1.96]], n, tone.statue, matt, { squash: .78 }); spun(m, [x, z + .02], ball(y + 2.13, .165, -70, 90, fine ? 5 : 2, 1.15), fine ? 8 : 5, tone.statue, matt);
    for (const s of [-1, 1]) { const shoulder = [x + s * .24, y + 1.6, z], elbow = [x + s * .58, y + 1.22, z + .12], hand = [x + s * .92, y + 1.12, z + .3]; limb(shoulder, .13, elbow, .12); limb(elbow, .12, hand, .06); }
  }

  /** 둥근 벽돌 탑. 북북동쪽에 세로로 파인 홈이 있고 그 안에 유리가 층층이 든다. */
  function bell() {
    const { x, z, r, top } = tower, a = -33 * Math.PI / 180, half = 5.5 * Math.PI / 180, n = fine ? 30 : 10, from = Math.PI / 2 - a + half, to = from + Math.PI * 2 - half * 2;
    turned(m, [x, z], [[r, FOOT], [r, top]], n, brick, { from, to, eaves: top, smooth: true }); m.floor(Array.from({ length: n + 1 }, (_, k) => { const t = to + (from - to) * k / n; return [x + Math.cos(t) * r * .995, z + Math.sin(t) * r * .995]; }), top - .02, cap);
    const f = face(x, z, Math.sin(a), Math.cos(a)), h = r * Math.sin(half), w = r * Math.cos(half), back = w - (fine ? .14 : 0), slots = [[.55, 1.36], [1.8, 4.76], [5.3, top]]; let y = FOOT;
    for (const [lo, hi] of [...slots, [top, top]]) { if (lo > y) m.slab(f, -h, h, y, lo, 0, w, brick, 'f', { eaves: top }); y = hi; }
    const panes = [[.63, 1.31, tone.pane], [1.95, 2.84, tone.pane], [2.92, 3.8, tone.pane], [3.88, 4.72, tone.pane], [5.38, 6.28, tone.frosted], [6.36, 7.36, tone.frosted], [7.44, 8.46, tone.frosted], [9.2, 9.96, tone.frosted], [10.06, 10.9, tone.frosted]];
    for (const [lo, hi] of slots) { m.sheet(f, [[-h, lo, back], [h, lo, back], [h, hi, back], [-h, hi, back]], brick, [0, 0, 1], plain); if (fine) { for (const s of [-1, 1]) m.sheet(f, [[s * h, lo, w - .14], [s * h, lo, w], [s * h, hi, w], [s * h, hi, w - .14]], brick, [-s, 0, 0], plain); if (hi < top) m.sheet(f, [[-h, hi, w - .14], [h, hi, w - .14], [h, hi, w], [-h, hi, w]], cap, [0, -1, 0], plain); } }
    for (const [lo, hi, color] of panes) { leaf(f, rect(-h * .84, h * .84, lo, hi), back + .015, color, glass); if (fine && color === tone.pane) for (const u of [-h * .3, h * .3]) box(f, u - .012, u + .012, lo, hi, w - .125, w - .11, tone.lead, 'f', paint); }
    if (fine) { for (const [lo, hi, k] of [[9.02, 9.14, .03], [5.16, 5.32, .03], [1.58, 1.8, .06]]) box(f, -h - k, h + k, lo, hi, w - .12, w + .05, tone.disc, 'flrtu', matt); turned(m, [x, z], [[r + .03, top - .12], [r + .03, top + .03], [r - .1, top + .03]], n, cap, { from, to }); }
    // 탑과 성당 사이를 잇는 벽.
    for (const [u, s] of [[-1.75, -1], [.1, 1]]) m.sheet(face(0, 0, 0, 1), [[u, FOOT, 10], [u, FOOT, 14.2], [u, TOP, 14.2], [u, TOP, 10]], brick, [s, 0, 0], { eaves: TOP }); m.poly([[-1.75, TOP, 10], [.1, TOP, 10], [.1, TOP, 14.2], [-1.75, TOP, 14.2]], cap, [0, 1, 0]);
  }

  /** 화강석 노대와 난간, 성모자상 감실, 초록 차양, 앞 층계. */
  function terrace() {
    const n = deck.length; m.floor(deck, DECK, stair);
    const side = (i, holes = []) => { const a = deck[i], b = deck[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = face(...a, -(b[1] - a[1]) / L, (b[0] - a[0]) / L); m.plate(f, rect(0, L, FOOT, DECK), holes, 0, granite, { ...plain, depth: holes.length ? .62 : 0 }); return { f, L }; };
    const c = 3.25, niche = Array.from({ length: 11 }, (_, k) => { const t = Math.PI * (1 - k / 10); return [c + Math.cos(t) * .54, 2.12 + Math.sin(t) * .4]; }), hole = [[c - .54, .66], ...niche, [c + .54, .66]], { f, L } = side(0, fine ? [hole] : []); for (const i of [1, 6, 7, 8]) side(i);
    if (fine) {
      const joint = (u0, u1, y0, y1) => leaf(f, rect(u0, u1, y0, y1), .006, '#737878'); for (const y of [.44, .99, 1.53, 2.08, 2.61, 3.2]) { if (y > .6 && y < 2.55) { joint(0, c - .68, y - .012, y + .012); joint(c + .68, L, y - .012, y + .012); } else joint(0, L, y - .012, y + .012); } for (const u of [.5, 1.61, 2.73, 3.81]) joint(u - .012, u + .012, 2.61, DECK);
      m.leaf(f, hole.map(([u, y]) => [u, y, -.61]), '#6d7274', matt); const out = hole.map(([u, y], k) => k && k < 12 ? [c + (u - c) * 1.2, 2.12 + (y - 2.12) * 1.28] : [c + (u - c) * 1.2, y]); m.band(f, hole, .07, out, .07, granite, plain); m.edge(f, out, .07, 0, granite, false, false); m.edge(f, hole, .07, 0, granite, false, true);
      const s = m.on(f, 3.36, 0, -.12); spun(m, [s[0], s[2]], [[.26, .66], [.22, 1], [.18, 1.35], [.22, 1.66], [.215, 1.84], [.155, 1.97], [.14, 2.08], [.13, 2.2], [.075, 2.3], [0, 2.33]], 10, tone.stone, matt); const p = m.on(f, 3.36, 0, .1); spun(m, [p[0], p[2]], [[.05, 1.38], [.13, 1.5], [.11, 1.78], [.05, 1.88]], 8, '#b9b6ad', matt); spun(m, [p[0], p[2]], ball(1.96, .085, -80, 90, 4), 8, '#b9b6ad', matt); for (const e of [-1, 1]) limb([p[0] + e * .07, 1.79, p[2]], .055, [p[0] + e * .27, 1.8, p[2] + .07], .04, '#b9b6ad');
    } else leaf(f, rect(c - .54, c + .54, .66, 2.45), .03, '#5f6466');
    // 스테인리스 난간: 앞과 탑 쪽.
    const rail = (g, u0, u1, posts) => { for (const y of [3.93, 4.16, 4.39, 4.62]) box(g, u0, u1, y - .018, y + .018, -.1, -.064, tone.steel, fine ? 'fbtu' : 'f', steel); for (const u of posts) box(g, u - .022, u + .022, DECK, 4.64, -.104, -.06, tone.steel, fine ? 'fblr' : 'f', steel); };
    rail(f, .05, L, fine ? [.3, 1.21, 2.1, 3.02, 4.02, L - .03] : [2.1, L - .03]); if (fine) { const a = deck[1], b = deck[2], q = Math.hypot(b[0] - a[0], b[1] - a[1]); rail(face(...a, -(b[1] - a[1]) / q, (b[0] - a[0]) / q), 0, q - .1, [.8, q - .15]); }
    canopy(); const g = [[[-8.42, 15.98], [-4.75, 17.5], [-7.16, 18.35], [-9.3, 17.3]], [[-8.42, 15.98], [-5.15, 17.33], [-7.2, 18.05], [-9.05, 17.05]], [[-8.42, 15.98], [-5.55, 17.17], [-7.24, 17.75], [-8.8, 16.8]]];
    g.slice(0, fine ? 3 : 1).forEach((q, k) => { const y1 = .22 * (k + 1) - .02, y0 = k ? y1 - .24 : FOOT; m.floor(q, y1, stair); for (let i = 1; i < 3; i++) { const a = q[i], b = q[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), s = face(...b, (b[1] - a[1]) / L, -(b[0] - a[0]) / L); m.slab(s, 0, L, y0, y1, 0, 0, stair, 'f', plain); } });
  }
  /** 노대 문 앞의 초록 차양. 북쪽 벽에는 곧게 내려오는 차양이, 모서리를 돈 벽에는 바깥으로 둥글게 휘는 차양이 붙는다. */
  function canopy() {
    const { f: five } = wall(5), { f: six, L } = wall(6), straight = [[0, 7.98], [.6, 7.91], [1.15, 7.8], [1.68, 7.66]], curved = [[0, 7.76], [.8, 7.75], [1.25, 7.64], [1.75, 7.44], [2.15, 7.16], [2.4, 6.9]];
    const strip = (f, prof, u0, u1, ribs) => {
      const q = (u, k, d = 0) => m.on(f, u, prof[k][1] - d, prof[k][0]), last = prof.length - 1;
      for (let k = 1; k <= last; k++) { quad(q(u0, k - 1), q(u0, k), q(u1, k), q(u1, k - 1), tone.green, paint); quad(q(u0, k - 1, .02), q(u1, k - 1, .02), q(u1, k, .02), q(u0, k, .02), tone.green, paint); }
      if (!fine) return; box(f, u0, u1, prof[last][1] - .05, prof[last][1] + .025, prof[last][0] - .03, prof[last][0] + .03, tone.steel, 'fbtu', steel);
      for (const [u, t, d, color] of ribs) for (let k = 1; k <= last; k++) { quad(q(u - t, k - 1, d), q(u + t, k - 1, d), q(u + t, k, d), q(u - t, k, d), color, paint); for (const e of [-t, t]) { quad(q(u + e, k - 1, -.01), q(u + e, k - 1, d), q(u + e, k, d), q(u + e, k, -.01), color, paint); quad(q(u + e, k, -.01), q(u + e, k, d), q(u + e, k - 1, d), q(u + e, k - 1, -.01), color, paint); } }
    };
    strip(five, straight, 0, 5.1, [.7, 1.9, 3.1, 4.3].map(u => [u, .02, .07, tone.rib])); strip(six, curved, .1, L + 1.66, [...[.4, 1.55, 2.7, 3.85, 5].map(u => [u, .02, .07, tone.rib]), [L + 1.64, .025, .06, tone.steel], [6.1, .02, .07, tone.rib]]);
  }
}
