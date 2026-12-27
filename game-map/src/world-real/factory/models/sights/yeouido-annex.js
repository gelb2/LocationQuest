// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#여의도순복음교회-교육관)
// 여의도순복음교회의 교육관 둘. 제1교육관은 붉은 세로 살 사이로 띠창이 지나는 10층, 제2교육관은 네모난 창이 줄지은 13층이다. 두 건물 모두 십자가와 종탑이 없다.
// 원점은 저마다 지도 윤곽의 가운데이고 정문이 선 쪽이 +z다. 교회 누리집의 360도 사진 세 곳에서 카메라를 풀어 쟀고 높이 0은 정문 앞 길이다.
import { Mason, face } from '../mason.js';
import { letters, strokesOf } from '../letters.js';
import { spun } from './round-parts.js';
import { brush } from './temple-hall.js';

const plain = { eaves: null }, metal = { rough: .35, metal: .6 }, pane = { rough: .12, metal: .3 }, dull = { rough: .8, metal: 0 }, gold = { rough: .35, metal: .7 };
const range = (n, at) => Array.from({ length: n }, (_, k) => at(k));
/** 획을 옆으로 k배 늘린 글자. */
const wide = k => ({ strokes: char => strokesOf(char).map(line => line.map(([x, y]) => [x * k, y])), gap: .12 + k - 1 });

/** 창이 뚫린 벽: 층마다 가로 띠와 창 사이 벽을 따로 쌓고 창은 depth만큼 들인다. glass(u0, u1, y0, y1, w)가 창 하나를 그린다. */
export function pierced(m, f, u0, u1, y0, y1, columns, rows, half, wall, depth, glass) {
  let low = y0; const band = (a, b) => m.sheet(f, [[u0, a, 0], [u1, a, 0], [u1, b, 0], [u0, b, 0]], wall, [0, 0, 1], plain);
  for (const [a, b] of rows) {
    band(low, a); low = b;
    [...columns, null].forEach((c, i) => { const l = i ? columns[i - 1] + half : u0, r = c === null ? u1 : c - half; m.sheet(f, [[l, a, 0], [r, a, 0], [r, b, 0], [l, b, 0]], wall, [0, 0, 1], plain); });
    for (const c of columns) { if (m.fine) m.edge(f, [[c - half, a], [c + half, a], [c + half, b], [c - half, b]], 0, -depth, wall); glass(c - half, c + half, a, b, m.fine ? -depth : -.01); }
  }
  band(low, y1);
}

/** 제2교육관: 13층 벽돌 타일 건물. 양 끝에 창 없는 계단탑이 벽보다 3m 나오고 지붕보다 5m 높다. */
const HALF = 22.5, DEEP = 17.36, UNDER = 7.25, TOP = 49.8, CORE = 54.6, IN = 1.25;
const ROWS = [[8.92, 11.45], [13.07, 15.6], [17.25, 19.78], [21.42, 23], [24.64, 26.18], [27.83, 29.36], [31.02, 32.55], [34.2, 35.72], [37.35, 38.85], [41.15, 42.6], [44.4, 46.78]];
const JOINTS = [8.1, 12.26, 16.45, 20.6, 23.82, 27, 30.2, 33.38, 36.55, 40.2, 43.55, 47.8];

export function yeouidoEducationTwo(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { quad, box, flush } = brush(m);
  const tiles = m.finish('brick', '#ae5b3f', .25, .2), granite = m.finish('stone', '#6d443e', .2, .2), green = m.finish('concrete', '#6f9478', .3, .4), pale = m.finish('concrete', '#b7b8a4', .3, .4), panel = m.finish('panel', '#dfe3e2', .1, .1);
  const front = face(0, DEEP, 0, 1), back = face(0, -DEEP, 0, -1), ends = [face(HALF, 0, 1, 0), face(-HALF, 0, -1, 0)];
  const window = f => (a, b, y0, y1, w) => {
    box(f, a, b, y0, y1, w, w, '#2c2b2c', 'f', dull);
    if (!fine) { box(f, a + .06, b - .06, y0 + .1, y1 - .06, w + .02, w + .02, '#9fb4bb', 'f', pane); return; }
    box(f, a + .07, b - .07, y0 + .42, y1 - .07, w + .02, w + .02, '#a9bfc5', 'f', pane); box(f, a + .07, b - .07, y0 + .06, y0 + .33, w + .02, w + .02, '#c3cfd0', 'f', pane);
  };
  // 먼 모형은 창을 가로줄 하나로 합친다.
  const wall = (f, a, b, columns) => {
    if (fine) pierced(m, f, a, b, UNDER, TOP, columns, ROWS, .43, tiles, .14, window(f));
    else { m.sheet(f, [[a, UNDER, 0], [b, UNDER, 0], [b, TOP, 0], [a, TOP, 0]], tiles, [0, 0, 1], plain); const group = columns.length > 6 ? 2 : 1; for (const [y0, y1] of ROWS) for (let i = 0; i < columns.length; i += group) { const c = (columns[i] + columns[Math.min(columns.length - 1, i + group - 1)]) / 2; box(f, c - .43 * group, c + .43 * group, y0, y1, .02, .02, '#7f8f95', 'f', pane); } }
    if (!fine) return;
    for (const y of JOINTS) box(f, a, b, y - .03, y + .03, .012, .012, '#4c2c22', 'f', dull);
    const step = columns[1] - columns[0]; for (let u = columns[0] - step / 2; u < columns.at(-1) + step; u += step) if (u > a + .1 && u < b - .1) box(f, u - .025, u + .025, UNDER, TOP, .012, .012, '#4c2c22', 'f', dull);
  };
  const long = range(24, k => (k - 11.5) * 1.77), short = range(4, k => 10 + 1.78 * k);
  wall(front, -HALF, HALF, long); wall(back, -HALF, HALF, long);
  for (const [f, s] of [[ends[0], -1], [ends[1], 1]]) { wall(f, ...[8.2 * s, DEEP * s].sort((p, q) => p - q), short.map(u => u * s).sort((p, q) => p - q)); wall(f, ...[-DEEP * s, -8.05 * s].sort((p, q) => p - q), short.map(u => -u * s).sort((p, q) => p - q)); }
  m.poly([[-HALF, UNDER, -DEEP], [HALF, UNDER, -DEEP], [HALF, UNDER, DEEP], [-HALF, UNDER, DEEP]], tiles, [0, -1, 0], { shade: .8 });
  // 계단탑: 가운데 덩어리가 .8m 더 나온다. 앞쪽 덩어리와 만나는 자리에 어두운 골이 있다.
  for (const s of [-1, 1]) {
    const x = (a, b) => [a * s, b * s].sort((p, q) => p - q);
    for (const [from, out, z0, z1, sides] of [[14.2, 25.3, 2.1, 8.2, 'f'], [25.3, 26.1, -2.1, 2.1, 'fb'], [14.2, 25.3, -8.05, -2.1, 'b']]) m.box(...x(from, out), 0, CORE, z0, z1, tiles, sides + (s < 0 ? 'l' : 'r'), plain);
    m.box(...x(14.2, 14.21), TOP - .9, CORE, -8.05, 8.2, tiles, s < 0 ? 'r' : 'l', plain); m.floor([[14.2 * s, -8.05], [25.3 * s, -8.05], [25.3 * s, 8.2], [14.2 * s, 8.2]], CORE - .5, pale);
    m.box(...x(25.3, 26.1), CORE - .5, CORE - .49, -2.1, 2.1, pale, 't', plain);
    if (!fine) continue;
    const f = ends[s < 0 ? 1 : 0]; for (const z of [2.1, -2.1]) box(f, -z * s - .06, -z * s + .06, 0, CORE, 2.81, 2.81, '#33201b', 'f', dull);
    // 옥상 담의 안쪽과 밝은 두겁돌
    const [near, far] = s < 0 ? 'rl' : 'lr'; for (const [a, b, c, d, inside, outside] of [[14.2, 25.3, 7.95, 8.2, 'b', 'flr'], [14.2, 25.3, -8.05, -7.8, 'f', 'blr'], [14.2, 14.45, -7.8, 7.95, far, near], [25.05, 25.3, 2.1, 7.95, near + 'b', far], [25.05, 25.3, -7.8, -2.1, near + 'f', far], [25.85, 26.1, -2.1, 2.1, near, far + 'fb']]) { m.box(...x(a, b), CORE - .5, CORE + .06, c, d, pale, inside + 't', plain); m.box(...x(a, b), CORE, CORE + .06, c, d, pale, outside, plain); }
  }
  // 옥상: 두 계단탑을 잇는 낮은 지붕방, 냉각탑, 태양광판, 접시 안테나
  m.floor([[-HALF, -DEEP], [HALF, -DEEP], [HALF, DEEP], [-HALF, DEEP]], TOP - .9, green);
  if (fine) for (const [f, a, b] of [[front, -HALF, HALF], [back, -HALF, HALF], ...ends.flatMap(f => [[f, 8.2, DEEP], [f, -DEEP, -8.2]])]) { m.sheet(f, [[a, TOP - .9, -.3], [b, TOP - .9, -.3], [b, TOP, -.3], [a, TOP, -.3]], tiles, [0, 0, -1], plain); m.sheet(f, [[a, TOP, -.3], [b, TOP, -.3], [b, TOP, 0], [a, TOP, 0]], pale, [0, 1, 0]); }
  m.box(-14.2, 14.2, TOP - .9, 53.2, -7.3, .2, pale, 'fbt', plain); box(back, -5.5, 6, TOP - .4, 52.4, -7.4, -1.4, '#d9dbd6', fine ? 'fblrt' : 'ft', dull);
  if (fine) for (const u of [-4, -1.2, 1.7, 4.5]) spun(m, [-u, -DEEP + 4.4], [[1.15, 52.4], [1.15, 52.75], [.95, 52.75], [.95, 52.45], [0, 52.45]], 12, '#4a4e50', dull);
  for (const [i, z] of range(6, k => [k, 1.9 + k * 1.95])) { if (!fine && i % 2) continue; const d = fine ? 1.75 : 3.6; quad([-13, 49.7, z + d], [7.4, 49.7, z + d], [7.4, 50.3, z], [-13, 50.3, z], '#27374a', { rough: .25, metal: .4 }); }
  if (fine) spun(m, [-15.6, 13.6], [[.12, 48.9], [.12, 50.1], [1.7, 50.9], [1.6, 50.95], [0, 50.3]], 14, '#dcdedb', dull);
  ground(m, { front, back, ends, tiles, granite, quad, box });
  entrance(m, { front, panel, granite, quad, box });
  flush(); return m.build('yeouido-education-2');
}

/** 제2교육관의 1층과 2층: 벽보다 1.25m 들어간 유리벽과 화강석 기둥. 길 뒤쪽은 아래가 벽돌, 위가 창이다. */
function ground(m, { front, back, ends, tiles, granite, box }) {
  const { fine } = m, posts = [-21.5, -14.5, -7.25, 0, 7.25, 14.5, 21.5], dark = '#232427', glass = '#7d9a9c';
  for (const f of [front, back]) {
    const low = f === back ? 4.6 : 0;
    if (low) m.sheet(f, [[-21.25, 0, -IN], [21.25, 0, -IN], [21.25, low, -IN], [-21.25, low, -IN]], tiles, [0, 0, 1], plain);
    box(f, -21.25, 21.25, low, UNDER, -IN, -IN, low ? '#a59f8a' : glass, 'f', pane);
    for (const u of posts) m.slab(f, u - .55, u + .55, f === front && !u ? 5.5 : 0, UNDER, -IN, -.78, granite, 'flr', plain);
    if (!fine) continue;
    for (const [i, u] of posts.slice(1).entries()) { const a = posts[i]; for (let k = 1; k < 4; k++) box(f, a + (u - a) * k / 4 - .06, a + (u - a) * k / 4 + .06, low, UNDER, -IN, -IN + .07, dark, 'flr', dull); }
    for (const y of low ? [low, UNDER - .15] : [.8, 3.23, 5.27, UNDER - .15]) box(f, -21.25, 21.25, y - .06, y + .06, -IN, -IN + .08, dark, 'ftu', dull);
    // 뒤쪽 기둥 사이의 실외기와 받침
    if (low) for (const [i, u] of posts.slice(1).entries()) { const a = posts[i] + .75; box(f, a, u - .75, 4.42, 4.52, -IN, -.35, '#8d9294', 'flru', metal); for (let k = 0; k < 3; k++) box(f, a + .1 + k * 1.9, a + 1.1 + k * 1.9, 4.52, k % 3 === 1 ? 5.3 : 6.15, -IN + .1, -.45, '#d6d7d2', 'flrt', dull); }
  }
  for (const [f, s] of [[ends[0], 1], [ends[1], -1]]) for (const k of [1, -1]) {
    const [a, b] = [8.1 * s * k, 16.11 * s * k].sort((p, q) => p - q); box(f, a, b, 0, UNDER, -IN, -IN, glass, 'f', pane);
    m.slab(f, ...[15.1 * s * k, 16.11 * s * k].sort((p, q) => p - q), 0, UNDER, -IN, -.78, granite, 'flr', plain);
    if (fine) { for (const t of [.25, .5, .75]) box(f, a + (b - a) * t - .06, a + (b - a) * t + .06, 0, UNDER, -IN, -IN + .07, dark, 'flr', dull); for (const y of [.8, 3.23, 5.27]) box(f, a, b, y - .06, y + .06, -IN, -IN + .08, dark, 'ftu', dull); }
  }
}

/** 제2교육관 정문: 흰 금속판 문틀, 둥글게 내민 차양과 그 위에 선 파란 글자. */
function entrance(m, { front, panel, granite, quad, box }) {
  const { fine } = m, L = -9.24, R = 6.77, a = -5.7, b = 5.5, head = 4.4, top = 5.62, p = (u, y, w) => m.on(front, u, y, w);
  m.slab(front, -9.6, 9.6, 0, .18, -IN, .7, m.finish('stone', '#b5aaa0', .3, .35), 'flrt', plain);
  m.slab(front, L, a, .18, top, -IN, .04, panel, 'flrt', plain); m.slab(front, b, R, .18, top, -IN, .04, panel, 'flrt', plain); m.slab(front, a, b, head, top, -IN, .04, panel, 'ftu', plain);
  box(front, a, b, .18, head, -IN + .1, -IN + .1, '#2b3235', 'f', pane); box(front, a, b, 2.95, head, -IN + .2, -IN + .2, '#35373a', 'f', dull);
  if (fine) { for (let u = L + 1.12; u < R; u += 1.12) { const low = u > a && u < b ? head : .18; box(front, u - .03, u + .03, low, top, .045, .045, '#767c7e', 'f', dull); } box(front, L, R, top - .06, top + .03, .04, .09, '#767c7e', 'ftu', dull); for (const u of [-4.2, -1.4, 0, 1.4, 4.2]) box(front, u - .05, u + .05, .18, 2.95, -IN + .1, -IN + .2, '#c3c9ca', 'flr', metal); }
  const n = fine ? 10 : 4, bow = t => .45 + .95 * Math.sqrt(Math.max(0, 1 - (t * .82) ** 2)), at = k => -1 + 2 * k / n, cream = '#e4e2d4';
  for (let k = 0; k < n; k++) { const [s, t] = [at(k), at(k + 1)], [u, v] = [s * 5, t * 5], [g, h] = [bow(s), bow(t)]; quad(p(u, 3.6, g), p(v, 3.6, h), p(v, 4.12, h), p(u, 4.12, g), cream, dull); quad(p(u, 4.12, g), p(v, 4.12, h), p(v, 4.12, -.6), p(u, 4.12, -.6), cream, dull); quad(p(u, 3.6, -.6), p(v, 3.6, -.6), p(v, 3.6, h), p(u, 3.6, g), '#f4efda', { rough: .8, metal: 0, glow: .25 }); }
  for (const s of [-1, 1]) quad(p(5 * s, 3.6, s > 0 ? bow(1) : -.6), p(5 * s, 3.6, s > 0 ? -.6 : bow(1)), p(5 * s, 4.12, s > 0 ? -.6 : bow(1)), p(5 * s, 4.12, s > 0 ? bow(1) : -.6), cream, dull);
  if (!fine) return;
  const blue = '#1559b4', ink = { thick: .2, finish: { rough: .5, metal: .1 } }, line = (text, u, size, k, thick = .2) => letters(m, front, text, u, 4.52, .5, size, blue, { ...ink, thick, ...wide(k), gap: .06 + k - 1 });
  line('여의도', -2.82, .38, 1.4); line('순복음', -1.2, .62, .68, .15); line('교회', .12, .42, 1.36); line('제2교육관', 1.44, .42, .84);
  // 교회 표: 주황빛 달걀꼴 안의 십자가와 흰 줄
  const oval = (r, w, color) => { const c = p(-3.13, 4.85, w), dot = k => { const t = k * Math.PI / 8; return p(-3.13 + Math.cos(t) * .235 * r, 4.85 + Math.sin(t) * .345 * r, w); }; for (let k = 0; k < 16; k += 2) quad(c, dot(k), dot(k + 1), dot(k + 2), color, dull); };
  oval(1, .5, '#e8801f'); oval(.86, .51, '#f3efe4'); box(front, -3.19, -3.07, 4.57, 5.13, .52, .52, '#e8801f', 'f', dull); box(front, -3.31, -2.95, 4.8, 4.9, .52, .52, '#e8801f', 'f', dull);
  for (const u of [-3.25, -3.01]) box(front, u - .015, u + .015, 4.64, 5.06, .515, .515, '#e8801f', 'f', dull);
}

/** 제1교육관: 3.53m마다 붉은 세로 살이 선 10층. 앞면 가운데에 계단탑, 그 왼쪽에 화강석 정문. */
const BAY = 3.53, OUT = 8.85, SKIN = 8.15, SIDE = 21.75, RIM = 39, SILL = 2.95, FLOOR = 3.34, PANE = 1.32, WALL = 36.2;
/** 계단탑의 왼쪽, 오른쪽, 앞면, 꼭대기. 옥상의 지붕방은 그 뒤로 물러나 2m 더 높다. */
const TOWER = [-3.15, 3.33, 10.45, 37.4], ROOM = [-4.7, 2.85, -3.3, 7, 41], GATE = [-11, -3.15, 10.6, 6];

export function yeouidoEducationOne(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { quad, box, flush } = brush(m);
  const brick = m.finish('brick', '#93403a', .25, .2), paint = m.finish('brick', '#a04a40', .2, .15), stone = m.finish('stone-large', '#bcaea2', .15, .2), green = m.finish('concrete', '#7fa183', .3, .4), dark = m.finish('concrete', '#5c6058', .3, .4), pale = m.finish('concrete', '#c9c8bd', .2, .3);
  const front = face(0, 0, 0, 1), back = face(0, 0, 0, -1), glass = '#5c727c', frame = '#241d1e';
  for (const f of [front, back]) {
    const road = f === front, fins = range(13, k => (k - 6) * BAY).filter(u => !road || Math.abs(u) > 1);
    const skin = (a, b, y0, y1) => m.sheet(f, [[a, y0, SKIN], [b, y0, SKIN], [b, y1, SKIN], [a, y1, SKIN]], brick, [0, 0, 1], plain), edge = 6 * BAY, [door, jamb, head] = [-10.35, -3.83, 4.73];
    for (let k = 0; k <= 10; k++) {
      const y = SILL + FLOOR * k, low = k ? y - FLOOR + PANE : 0, high = k > 9 ? WALL : y;
      if (road && k < 2) { skin(-SIDE, door, low, high); skin(jamb, SIDE, low, high); if (k) skin(door, jamb, head, high); } else skin(-SIDE, SIDE, low, high);
      if (k < 10) { skin(-SIDE, -edge, y, y + PANE); skin(edge, SIDE, y, y + PANE); }
    }
    for (let k = 0; k < 10; k++) {
      const y = SILL + FLOOR * k, runs = road && !k ? [[-edge, door], [jamb, edge]] : [[-edge, edge]]; for (const [a, b] of runs) box(f, a, b, y, y + PANE, SKIN - .2, SKIN - .2, fine ? frame : glass, 'f', fine ? dull : pane);
      if (!fine) continue;
      for (const [a, b] of runs) { m.sheet(f, [[a, y, SKIN - .2], [b, y, SKIN - .2], [b, y, SKIN], [a, y, SKIN]], brick, [0, 1, 0]); m.sheet(f, [[a, y + PANE, SKIN - .2], [b, y + PANE, SKIN - .2], [b, y + PANE, SKIN], [a, y + PANE, SKIN]], brick, [0, -1, 0], { shade: .6 }); }
      for (let i = -6; i < 6; i++) { if (road && (i === -1 || i === 0 || !k && (i === -2 || i === -3))) continue; const u = i * BAY + .24, w = SKIN - .18; box(f, u, u + .8, y + .07, y + 1.25, w, w, '#3d4448', 'f', pane); box(f, u + .87, u + 2.1, y + .07, y + 1.25, w, w, '#768d99', 'f', pane); box(f, u + 2.17, u + BAY - .48, y + .07, y + 1.25, w, w, glass, 'f', pane); }
    }
    for (const u of fins) m.slab(f, u - .17, u + .17, road && Math.abs(u + 7.06) < .1 ? GATE[3] : 0, 36.65, SKIN, OUT, paint, 'flr', plain);
    // 지붕 테두리 보와 그 아래 앞으로 나온 벽판. 둘 사이 .3m가 비고, 길 쪽 오른쪽 절반은 그 틈으로 하늘이 보인다.
    for (const [a, b] of road ? [[-SIDE, TOWER[0]], [TOWER[1], SIDE]] : [[-SIDE, SIDE]]) {
      const open = road && a > 0, back = OUT - .35;
      m.slab(f, a, b, 36.65, RIM, open ? back : SKIN, OUT, paint, 'ftulr', plain); m.slab(f, a, b, 34.15, 36.35, SKIN, OUT - .25, paint, fine ? 'fulr' : 'f', plain);
      if (open) m.sheet(f, [[a, 36.65, back], [b, 36.65, back], [b, RIM, back], [a, RIM, back]], paint, [0, 0, -1], plain); else m.sheet(f, [[a, 38.2, SKIN], [b, 38.2, SKIN], [b, RIM, SKIN], [a, RIM, SKIN]], paint, [0, 0, -1], plain);
    }
  }
  // 양 끝 벽: 가운데가 1m 나온다. 가까이에서 찍은 사진이 없어 창을 두지 않는다.
  for (const [s, z0, z1] of [[1, -1.1, 2.78], [-1, -.94, 1.08]]) {
    const f = face(SIDE * s, 0, s, 0), [a, b] = s > 0 ? [-z1, -z0] : [z0, z1];
    m.sheet(f, [[-SKIN, 0, 0], [SKIN, 0, 0], [SKIN, s > 0 ? 36.65 : RIM, 0], [-SKIN, s > 0 ? 36.65 : RIM, 0]], brick, [0, 0, 1], plain); m.slab(f, a, b, 0, 36, 0, 1.08, brick, 'flrt', plain);
  }
  const [l, r, z, high] = TOWER, [r0, r1, r2, r3, peak] = ROOM, tower = face(0, z, 0, 1), flank = face(l, 0, -1, 0), rows = range(10, k => [k ? 2.86 + 3.4 * k : 2.6, 4.5 + 3.4 * k]);
  m.floor([[-SIDE, -SKIN], [r, -SKIN], [r, SKIN], [-SIDE, SKIN]], 38.2, green); m.floor([[r, -SKIN], [SIDE, -SKIN], [SIDE, SKIN], [r, SKIN]], WALL, dark); m.box(r - .01, r, WALL, 38.2, -SKIN, SKIN, brick, 'r', plain);
  const lone = f => (a, b, y0, y1, w) => { box(f, a, b, y0, y1, w, w, frame, 'f', dull); box(f, a + .08, b - .08, y0 + .08, y1 - .08, w + .02, w + .02, '#8198a3', 'f', pane); };
  pierced(m, tower, l, r, 0, high, [-1.21], rows, 1.45, paint, .3, lone(tower));
  pierced(m, flank, SKIN - .2, z, 0, high, [9.35], fine ? range(9, k => [6.46 + 3.4 * k, 7.87 + 3.4 * k]) : [], .45, paint, .15, lone(flank));
  m.sheet(face(r, 0, 1, 0), [[-z, 0, 0], [-SKIN + .2, 0, 0], [-SKIN + .2, high, 0], [-z, high, 0]], paint, [0, 0, 1], plain);
  m.floor([[l, SKIN], [r, SKIN], [r, z], [l, z]], high, pale); m.box(r0, r1, WALL, peak, r2, r3, paint, 'fblr', plain); m.floor([[r0, r2], [r1, r2], [r1, r3], [r0, r3]], peak, green);
  // 오른쪽 옥상의 실외기와 지붕방
  box(front, 13.4, 16.6, 36.5, 38.8, 1.4, 6.4, '#d9dbd6', 'fblrt', dull); if (fine) for (const w of [2.7, 5.1]) spun(m, [15, w], [[1, 38.8], [1, 39.1], [.8, 39.1], [.8, 38.85], [0, 38.85]], 12, '#4a4e50', dull);
  gate(m, { stone, quad, box }); flush(); return m.build('yeouido-education-1');
}

/** 제1교육관 정문: 화강석 문틀과 두 번에 나뉜 계단, 유리문 둘. */
function gate(m, { stone, quad, box }) {
  const { fine } = m, [l, r, z, top] = GATE, f = face(0, z, 0, 1), a = -10.35, b = -3.83, head = 4.73, step = m.finish('stone', '#b3aca2', .3, .35);
  m.slab(f, l, a, 0, top, SKIN - z, 0, stone, 'flrt', plain); m.slab(f, b, r, 0, top, SKIN - z, 0, stone, 'flrt', plain); m.slab(f, a, b, head, top, SKIN - z, 0, stone, 'ft', plain);
  const deep = 5.5 - z; m.sheet(f, [[a, head, deep], [b, head, deep], [b, head, 0], [a, head, 0]], m.finish('wood', '#6a5044', .2, .2), [0, -1, 0], { shade: .8 });
  for (const [u, s] of [[a, 1], [b, -1]]) m.sheet(f, [[u, 1.84, deep], [u, 1.84, SKIN - z], [u, head, SKIN - z], [u, head, deep]], stone, [s, 0, 0], plain);
  box(f, a, b, 1.84, head, deep, deep, '#2c3336', 'f', pane); m.slab(f, -7.3, -6.62, 1.84, head, deep, 7.75 - z, stone, 'flr', plain);
  // 위 다섯 단은 문틀 안, 아래 여섯 단은 바깥이다.
  const rise = 1.84 / 11, flight = [...range(5, k => [a, b, 1.84 - rise * k, 9.4 + .3 * k]), ...range(6, k => [l, r, 1.84 - rise * (k + 5), 11.3 + .3 * k])];
  if (fine) { let from = 5.5; for (const [u0, u1, y, end] of flight) { m.slab(f, u0, u1, y - rise, y, from - z, end - z, step, 'ft' + (u0 === l ? 'lr' : ''), plain); from = end; } } else m.sheet(f, [[a, 1.84, 9 - z], [b, 1.84, 9 - z], [b, 0, 12.8 - z], [a, 0, 12.8 - z]], step, [0, 1, 1]);
  if (!fine) return;
  for (const s of [-10.2, -7.32, -6.6, -4.05]) box(f, s - .05, s + .05, 1.84, head, deep, deep + .08, '#b9b6ae', 'flr', metal);
  for (const y of [4.02, 3.72]) box(f, a, b, y - .04, y + .04, deep, deep + .07, '#b9b6ae', 'ftu', metal);
  for (const u of [-9.2, -8, -5.9, -4.8]) box(f, u - .03, u + .03, 1.84, 3.72, deep, deep + .06, '#b9b6ae', 'flr', metal);
  const slope = (u, w0, y0, w1, y1) => { const p = (du, y, w) => m.on(f, u + du, y, w - z); for (const t of [0, .45]) { quad(p(-.03, y0 + .9 - t, w0), p(.03, y0 + .9 - t, w0), p(.03, y1 + .9 - t, w1), p(-.03, y1 + .9 - t, w1), '#9a9da0', metal); quad(p(-.03, y0 + .84 - t, w0), p(-.03, y0 + .9 - t, w0), p(-.03, y1 + .9 - t, w1), p(-.03, y1 + .84 - t, w1), '#9a9da0', metal); quad(p(.03, y0 + .9 - t, w0), p(.03, y0 + .84 - t, w0), p(.03, y1 + .84 - t, w1), p(.03, y1 + .9 - t, w1), '#9a9da0', metal); } for (const [w, y] of [[w0, y0], [w1, y1]]) box(f, u - .03, u + .03, y, y + .9, w - z - .03, w - z + .03, '#9a9da0', 'fblr', metal); };
  for (const u of [-10.2, -7.1, -6.82, -4.03]) { slope(u, 9.2, 1.84, 10.9, 1); slope(u, 11.2, 1, 13, 0); }
  // 금빛 글자: "교육관(Ⅰ)"과 "EDUCATION BUILDING Ⅰ"
  const roman = [[[.5, 0], [.5, 1]], [[.2, 0], [.8, 0]], [[.2, 1], [.8, 1]]], own = char => char === '[' ? [[[.66, -.06], [.46, .22], [.46, .78], [.66, 1.06]]] : char === ']' ? [[[.34, -.06], [.54, .22], [.54, .78], [.34, 1.06]]] : char === 'Ⅰ' ? roman : strokesOf(char);
  for (const [char, u] of [['교', -8.97], ['육', -7.86], ['관', -6.72], ['[', -5.83], ['Ⅰ', -5.6], [']', -5.37]]) letters(m, f, char, u, 5.45, .04, .38, '#8f6a22', { thick: .15, finish: gold, strokes: own });
  for (const [text, u] of [['EDUCATION', -8.78], ['BUILDING', -6.83], ['Ⅰ', -5.6]]) letters(m, f, text, u, 5.13, .04, .14, '#8f6a22', { thick: .2, gap: .43, finish: gold, strokes: own });
}
