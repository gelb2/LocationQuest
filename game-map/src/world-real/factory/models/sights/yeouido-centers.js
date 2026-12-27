// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#여의도순복음교회-선교센터와-비전센터)
// 여의도순복음교회의 세계선교센터와 영산복지센터(지도에서 한 윤곽), 그리고 비전센터. 세 건물 모두 지붕 위 십자가와 종탑이 없다.
// 원점은 지도 윤곽의 가운데이고 큰길 쪽이 +z다. 교회 누리집의 360도 사진 여섯 곳에서 카메라를 풀어 쟀고 높이 0은 정문 앞마당이다.
import { Mason, face } from '../mason.js';
import { letters, strokesOf } from '../letters.js';
import { spun } from './round-parts.js';
import { brush } from './temple-hall.js';
import { pierced } from './yeouido-annex.js';

const plain = { eaves: null }, metal = { rough: .35, metal: .6 }, pane = { rough: .12, metal: .3 }, dull = { rough: .8, metal: 0 }, gold = { rough: .35, metal: .7 };
const range = (n, at) => Array.from({ length: n }, (_, k) => at(k));

const AND = [[[1, 0], [.25, .75], [.4, 1], [.65, .8], [.1, .3], [.3, 0], [.6, .05], [1, .45]]];
/** 글자 줄을 사진에서 잰 자리 a~b, y0~y1에 꼭 맞춘다. */
function fitted(m, f, text, [a, b], [y0, y1], w, color, thick, finish) {
  const size = y1 - y0, step = (b - a) / (text.length - .18), base = text === '&' || text.charCodeAt(0) > 0x7f ? 1 : .72;
  letters(m, f, text, a, y0, w, size, color, { thick, finish, gap: step / size - base, strokes: char => (char === '&' ? AND : strokesOf(char)).map(line => line.map(([x, y]) => [x * step * .82 / (size * base * .9), y])) });
}

/** 벽에 붙은 반원 돌띠. e0, e1은 양 끝 모서리: 1 바깥 모서리, -1 안쪽 모서리, 0 막힌 끝. */
function roll(m, f, u0, u1, [y0, y1], finish, e0 = 1, e1 = 1, out = .42) {
  const h = y1 - y0, line = m.fine ? [[0, y0], [out * .75, y0 + h * .12], [out, y0 + h * .5], [out * .75, y0 + h * .88], [0, y1]] : [[0, y0], [out, y0 + h / 2], [0, y1]];
  for (let i = 1; i < line.length; i++) { const [a, p] = line[i - 1], [b, q] = line[i]; m.sheet(f, [[u0 - e0 * a, p, a], [u1 + e1 * a, p, a], [u1 + e1 * b, q, b], [u0 - e0 * b, q, b]], finish, [0, (a - b) * 2, q - p], plain); }
}

/** 세계선교센터: 분홍빛 화강석 11층. 층마다 네모난 창, 앞면 가운데에 이어진 유리, 반원 돌띠 여섯 줄. */
const BANDS = [[4.16, 4.55], [5.45, 5.81], [8.65, 9.09], [36.86, 37.2], [40.35, 40.74], [42.63, 43.05]], PEAK = 43.05, ROOF = 42.2;
const HIGH = 2.27, FLOORS = [[5.84, 7.78], ...range(9, k => [9.36 + 3.49 * k, 9.36 + 3.49 * k + HIGH])], GRANITE = '#c0a5a0';
/** 벽: [자리, 왼쪽 끝, 오른쪽 끝, 창 가운데들, 돌띠의 왼쪽 모서리, 오른쪽 모서리]. */
const WALLS = [
  [face(0, 24.55, 0, 1), -11.41, 8.1, [-8.43, -5.43, 3.02, 6.06], 1, 1], [face(8.1, 0, 1, 0), -24.55, -9.4, [-21.15, -18.2, -13.9, -10.95], 1, -1], [face(0, 9.4, 0, 1), 8.1, 12.56, [10.8], -1, 0],
  [face(-11.41, 0, -1, 0), .15, 24.55, range(6, k => 2.85 + 3.75 * k), 1, 1], [face(0, .15, 0, -1), 10.5, 11.41, [], -1, 1], [face(-10.5, 0, -1, 0), -4.88, .15, [-2.1], -1, -1],
  [face(0, -4.88, 0, 1), -37.47, -10.5, range(8, k => -35.2 + 2.97 * k), 1, -1], [face(-37.47, 0, -1, 0), -24.55, -4.88, range(5, k => -20.95 + 2.97 * k), 1, 1],
  [face(0, -24.55, 0, -1), -8.1, 37.47, range(14, k => -4.6 + 2.97 * k), 1, 1], [face(8.1, 0, 1, 0), 7.1, 24.55, range(5, k => 9.9 + 2.97 * k), -1, 1], [face(10.44, 0, 1, 0), -2.35, 7.1, [], 0, 1], [face(0, -7.1, 0, -1), -10.44, -8.1, [], 1, -1],
];

export function yeouidoMissionCenter(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { tri, quad, box, flush } = brush(m);
  const granite = m.finish('stone-large', GRANITE, .15, .2), smooth = m.finish('stone', '#c4aaa4', .15, .2), carved = m.finish('stone-rough', '#9c877b', .3, .4), green = m.finish('concrete', '#6f9c7f', .3, .4), pale = m.finish('concrete', '#b9b7ac', .3, .4);
  const frame = '#2a3640', glass = '#6f93b3', low = '#4f6e88';
  const window = f => (a, b, y0, y1, w) => {
    box(f, a, b, y0, y1, w, w, fine ? frame : glass, 'f', fine ? dull : pane); if (!fine) return;
    box(f, a + .08, b - .08, y0 + .46, y1 - .34, w + .02, w + .02, glass, 'f', pane);
    for (const [p, q] of [[a + .08, (a + b) / 2 - .03], [(a + b) / 2 + .03, b - .08]]) box(f, p, q, y0 + .09, y0 + .38, w + .02, w + .02, low, 'f', pane);
  };
  for (const [index, [f, u0, u1, columns, e0, e1]] of WALLS.entries()) {
    const main = !index, base = [0, 1, 7, 8].includes(index) ? 4.16 : 0, half = 1.07;
    if (fine) {
      // 앞면 가운데의 넓은 유리는 3층부터 11층까지 이어진다.
      if (main) { for (const [a, b, list] of [[u0, -3.46, columns.slice(0, 2)], [1.04, u1, columns.slice(2)]]) pierced(m, f, a, b, base, PEAK, list, FLOORS, half, granite, .14, window(f)); curtain(m, f, { granite, box, frame, glass, low }); }
      else pierced(m, f, u0, u1, base, PEAK, columns, columns.length ? FLOORS : [], half, granite, .14, window(f));
      const piers = columns.length > 1 ? [...columns.slice(1).map((u, i) => (u + columns[i]) / 2), columns[0] - 1.5, columns.at(-1) + 1.5].filter(u => u > u0 + .4 && u < u1 - .4) : [];
      for (const u of piers) { m.slab(f, u - .22, u + .22, 40.8, 42.6, 0, .06, carved, 'flr', plain); m.slab(f, u - .2, u + .2, 39.72, 40.16, 0, .06, carved, 'flrt', plain); if (!main) m.slab(f, u - .2, u + .2, 7.96, 8.45, 0, .06, carved, 'flrt', plain); }
      if (main) { for (const u of [-6.94, -3.95, -1.21, 1.46, 4.5]) m.slab(f, u - .2, u + .2, 7.96, 8.45, 0, .06, carved, 'flrt', plain); for (const u of [-6.97, 4.55]) m.slab(f, u - .22, u + .22, 4.7, 5.24, 0, .06, carved, 'flrt', plain); }
      m.sheet(f, [[u0, ROOF, -.35], [u1, ROOF, -.35], [u1, PEAK, -.35], [u0, PEAK, -.35]], smooth, [0, 0, -1], plain); m.sheet(f, [[u0, PEAK, -.35], [u1, PEAK, -.35], [u1, PEAK, 0], [u0, PEAK, 0]], smooth, [0, 1, 0]);
    } else {
      m.sheet(f, [[u0, base, 0], [u1, base, 0], [u1, PEAK, 0], [u0, PEAK, 0]], granite, [0, 0, 1], plain);
      const list = main ? [-6.93, 4.54] : columns.length > 3 ? range(Math.ceil(columns.length / 2), k => (columns[2 * k] + (columns[2 * k + 1] ?? columns[2 * k])) / 2) : columns, wideness = main || columns.length > 3 ? 2 : half;
      for (const [y0, y1] of FLOORS) for (const u of list) box(f, Math.max(u0 + .3, u - wideness), Math.min(u1 - .3, u + wideness), y0 + .1, y1 - .1, .02, .02, '#5b7893', 'f', pane);
      if (main) box(f, -3.46, 1.04, 5.84, 39.55, .025, .025, '#5f83a3', 'f', pane);
    }
    for (const [i, y] of BANDS.entries()) if (fine || i % 5 === 0 || i === 2 || i === 4) roll(m, f, u0, u1, y, smooth, e0, e1);
  }
  for (const path of [[[-11.41, .15], [-11.41, 24.55], [8.1, 24.55], [8.1, -24.55], [-10.5, -24.55], [-10.5, .15]], [[-37.47, -24.55], [-37.47, -4.88], [-10.5, -4.88], [-10.5, -24.55]], [[8.1, -7.1], [8.1, 9.4], [12.56, 9.4], [12.56, 2.35], [10.44, 2.35], [10.44, -7.1]]]) m.floor(path, ROOF, green);
  undercroft(m, { granite, smooth, box });
  // 이음 몸이 영산복지센터의 지붕보다 높이 솟은 자리
  for (const [g, a, b] of [[face(12.56, 0, 1, 0), -9.4, -2.35], [face(0, 2.35, 0, -1), -12.56, -10.44]]) { m.sheet(g, [[a, CROWN - 1, 0], [b, CROWN - 1, 0], [b, PEAK, 0], [a, PEAK, 0]], granite, [0, 0, 1], plain); m.sheet(g, [[a, ROOF, -.35], [b, ROOF, -.35], [b, PEAK, -.35], [a, PEAK, -.35]], smooth, [0, 0, -1], plain); m.sheet(g, [[a, PEAK, -.35], [b, PEAK, -.35], [b, PEAK, 0], [a, PEAK, 0]], smooth, [0, 1, 0]); }
  // 옥상: 회색 지붕방과 냉각탑 두 무리
  m.box(-7.6, 5.8, ROOF, 45.5, -4, 15, pale, 'fblr', plain); m.floor([[-7.6, -4], [5.8, -4], [5.8, 15], [-7.6, 15]], 45.5, green);
  const deck = face(0, 0, 0, 1); for (const u of [-9, .8]) { box(deck, u - 2.4, u + 2.4, ROOF, ROOF + 2.6, -23, -17.6, '#d5d6d0', 'fblrt', dull); if (fine) for (const a of [-1.2, 1.2]) for (const w of [-21.6, -19]) spun(m, [u + a, w], [[.95, ROOF + 2.6], [.95, ROOF + 2.9], [.75, ROOF + 2.9], [.75, ROOF + 2.65], [0, ROOF + 2.65]], 10, '#4a4e50', dull); }
  porch(m, { granite, smooth, quad, box }); if (fine) { name(m); yard(m, { smooth, quad, box, tri }); }
  welfare(m, { box, green, quad }); flush(); return m.build('yeouido-mission-center');
}

/** 뒤 날개 끝의 1층: 화강석 기둥 둘 뒤로 뒷마당까지 트인 자리. */
function undercroft(m, { granite, smooth, box }) {
  const end = face(-37.47, 0, -1, 0), back = face(0, -24.55, 0, -1), head = 4.16, tile = m.finish('stone-large', '#b98f78', .2, .3), wall = (f, a, b, w = 0, finish = granite, side = [0, 0, 1]) => m.sheet(f, [[a, 0, w], [b, 0, w], [b, head, w], [a, head, w]], finish, side, plain);
  wall(back, -8.1, 33); m.slab(end, -24.55, -22.6, 0, head, -1.2, 0, granite, 'fr', plain); wall(back, 36.27, 37.47); wall(face(-36.27, 0, 1, 0), 22.6, 24.55); m.slab(end, -16.8, -15.8, 0, head, -1.2, 0, granite, 'flr', plain);
  wall(end, -16.8, -4.88, -2.1, tile); wall(face(0, -16.8, 0, -1), 33, 35.37, 0, tile); wall(face(-33, 0, -1, 0), -24.55, -16.8, 0, tile); wall(face(0, -4.88, 0, -1), 35.37, 37.47, .02, tile);
  m.sheet(end, [[-24.55, head, 0], [-4.88, head, 0], [-4.88, head, -4.47], [-24.55, head, -4.47]], smooth, [0, -1, 0], { shade: .55 }); m.sheet(end, [[-24.55, .02, 0], [-4.88, .02, 0], [-4.88, .02, -4.47], [-24.55, .02, -4.47]], smooth, [0, 1, 0], { shade: .8 });
}

/** 앞면 가운데의 이어진 유리: 세 쪽으로 나뉘고 층마다 여닫이 창과 층간 판이 있다. */
function curtain(m, f, { granite, box, frame, glass, low }) {
  const [a, b] = [-3.46, 1.04], [bottom, top] = [9.36, 39.55], wall = (y0, y1) => m.sheet(f, [[a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0]], granite, [0, 0, 1], plain), w = -.14;
  wall(4.16, 5.84); wall(7.78, bottom); wall(top, PEAK);
  for (const [y0, y1] of [[5.84, 7.78], [bottom, top]]) { m.edge(f, [[a, y0], [b, y0], [b, y1], [a, y1]], 0, w, granite); box(f, a, b, y0, y1, w, w, frame, 'f', dull); }
  const bays = [[a + .08, -1.65], [-1.57, -.87], [-.79, b - .08]], cell = (y0, y1, color) => { for (const [p, q] of bays) box(f, p, q, y0, y1, w + .02, w + .02, color, 'f', pane); };
  cell(5.92, 6.24, '#26415a'); cell(6.32, 7.7, '#33536e');
  for (let k = 0; k < 9; k++) { const y = bottom + 3.49 * k; cell(y + .08, y + .4, low); cell(y + .48, y + 2.02, glass); cell(y + 2.1, Math.min(top - .06, y + 3.43), '#5f86aa'); }
}

/** 정문: 화강석 기둥 셋 사이로 들어간 현관과 유리문, 앞 계단 네 단. */
function porch(m, { granite, smooth, box }) {
  const { fine } = m, f = face(0, 24.55, 0, 1), head = 4.16, base = .64, deep = 20.6 - 24.55, stair = m.finish('stone', '#c4b6aa', .3, .35);
  for (const [a, b, w] of [[-11.41, -9.57, -1.65], [-1.7, -.71, -.95], [6.7, 8.1, -1.65]]) m.slab(f, a, b, 0, head, w, 0, granite, 'flr', plain);
  m.sheet(f, [[-11.41, head, 0], [8.1, head, 0], [8.1, head, -1.1], [-11.41, head, -1.1]], smooth, [0, -1, 0], { shade: .75 }); m.slab(f, -9.57, 6.7, 3.9, head, -1.1, -1.05, smooth, 'f', plain);
  box(f, -11.2, 8.1, 3.9, 3.9, deep, -1.1, '#2b2c2e', 'u', dull); box(f, -9.57, 5.9, base, 3.9, deep, deep, '#1d2429', 'f', pane); m.sheet(f, [[-9.57, base, deep], [6.7, base, deep], [6.7, base, -.4], [-9.57, base, -.4]], stair, [0, 1, 0]);
  // 오른쪽 옆면의 1층도 모서리 기둥 뒤에서 열려 있다.
  const g = face(8.1, 0, 1, 0), far = -13.6; m.slab(g, far, -9.4, 0, head, 0, 0, granite, 'f', plain); m.sheet(g, [[-22.9, 0, 0], [far, 0, 0], [far, base, 0], [-22.9, base, 0]], granite, [0, 0, 1], plain); m.sheet(g, [[-22.9, base, -2.2], [far, base, -2.2], [far, base, 0], [-22.9, base, 0]], stair, [0, 1, 0]); m.sheet(g, [[-22.9, 3.9, 0], [far, 3.9, 0], [far, head, 0], [-22.9, head, 0]], granite, [0, 0, 1], plain);
  box(g, -20.6, far, base, 3.9, -2.2, -2.2, '#1d2429', 'f', pane); box(g, -20.6, far, 3.9, 3.9, -2.2, 0, '#2b2c2e', 'u', dull); m.sheet(g, [[far, base, -2.2], [far, base, 0], [far, 3.9, 0], [far, 3.9, -2.2]], granite, [-1, 0, 0], { shade: .8 });
  m.sheet(f, [[-9.57, base, deep], [-9.57, base, -1.65], [-9.57, 3.9, -1.65], [-9.57, 3.9, deep]], granite, [1, 0, 0], { shade: .8 });
  if (!fine) { m.sheet(f, [[-9.9, .64, -.4], [2.3, .64, -.4], [2.3, 0, 1.6], [-9.9, 0, 1.6]], stair, [0, 1, 1]); return; }
  for (const u of [-8.2, -6.9, -5.6, -4.3, -3, .6, 1.9, 3.2, 4.5]) box(f, u - .04, u + .04, base, 3.1, deep, deep + .08, '#a9adaf', 'flr', metal); box(f, -9.57, 5.9, 3.06, 3.14, deep, deep + .09, '#a9adaf', 'fu', metal);
  // 계단: 왼쪽 끝과 오른쪽 끝이 한 단마다 조금씩 물러난다.
  for (let k = 0; k < 4; k++) { const y = base - .16 * k, w = -.4 + .5 * k; m.slab(f, -9.95 + .3 * k, 2.4 - .13 * k, y - .16, y, w - .5, w, stair, 'flrt', plain); }
}

/** 문틀 위의 금빛 글자 두 줄. */
function name(m) {
  const f = face(0, 24.55, 0, 1), tone = '#a98f56';
  for (const [char, u] of [['여', -5.73], ['의', -4.93], ['도', -4.2], ['교', -1.53], ['회', -.8], ['세', -.04], ['계', .68], ['선', 1.45], ['교', 2.17], ['센', 2.86], ['터', 3.56]]) fitted(m, f, char, [u - .25, u + .25], [4.85, 5.17], .05, tone, .24, gold);
  for (const [char, u] of [['순', -3.46], ['복', -2.79], ['음', -2.21]]) fitted(m, f, char, [u - .25, u + .25], [4.85, 5.38], .05, tone, .17, gold);
  for (const [text, a, b] of [['YOIDO', -5.98, -5.34], ['FULL', -5.03, -4.49], ['GOSPEL', -4.2, -3.33], ['CHURCH', -3.03, -2.17], ['ADMINISTRATION', -1.89, -.16], ['&', .16, .32], ['WORLD', .59, 1.32], ['MISSION', 1.61, 2.5], ['CENTER', 2.78, 3.65]]) fitted(m, f, text, [a, b], [4.64, 4.78], .05, tone, .17, gold);
}

/** 앞마당: 양옆의 화강석 화단, 청동 조형물, 깃대 셋. */
function yard(m, { smooth, quad, box, tri }) {
  const stone = m.finish('stone', '#a08474', .2, .3), leaf = '#4f7038', bed = (path, y) => { for (let i = 0; i < path.length; i++) { const [a, b] = [path[i], path[(i + 1) % path.length]], n = [a[1] - b[1], 0, b[0] - a[0]]; m.poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], y, b[1]], [a[0], y, a[1]]], stone, n, plain); } m.floor(path, y, smooth); };
  bed([[2.05, 24.6], [2, 27.6], [2.4, 28.3], [3.3, 28.6], [12.2, 28.6], [12.2, 25.6], [8.2, 24.6]], .76); bed([[-11.3, 24.6], [-10.55, 28.2], [-9.5, 28.4], [-8.8, 28], [-8.6, 26.5], [-8.6, 24.6]], .8);
  const f = face(0, 0, 0, 1); box(f, 3, 11.8, .76, 1.18, 27.2, 28.2, leaf, 'fblrt', dull); box(f, -10.4, -8.85, .8, .98, 26.3, 27.85, '#8f8a7c', 'fblrt', dull);
  m.tree([10.2, .72, 26.3], 4.2, 0);
  for (const [x, y] of [[3.83, 10.85], [5.34, 11.75], [6.92, 10.8]]) { box(f, x - .45, x + .45, .76, 1.5, 26.2, 27.1, '#a08474', 'fblrt', dull); spun(m, [x, 26.95], [[.09, 1.5], [.05, y], [.09, y + .02], [.09, y + .16], [0, y + .2]], 8, '#c3c7ca', metal); }
  // 조형물: 옆구리가 뚫린 배 모양의 검푸른 몸체, 활처럼 파인 발 셋, 위에 흰 모자와 초승달
  const c = [-9.62, 27.1], N = 24, ring = [[.72, 1.24], [.78, 1.44], [.8, 1.6], [.82, 1.8], [.8, 2], [.77, 2.24], [.7, 2.5], [.62, 2.7], [.52, 2.9], [.34, 3.1], [.2, 3.18], [0, 3.2]], body = '#39414f', dark = '#14161a';
  spun(m, c, ring, N, body, metal);
  const skin = y => { const k = ring.findIndex(q => q[1] >= y), [p, q] = [ring[k - 1], ring[k]]; return p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + .012; }, hole = (r, k) => { const t = k * Math.PI / 8, a = (66 - 27 * r * Math.cos(t)) * Math.PI / 180, y = 2.2 + .52 * r * Math.sin(t), d = skin(y); return [c[0] + Math.cos(a) * d, y, c[1] + Math.sin(a) * d]; };
  for (let k = 0; k < 16; k++) { tri(dark, dull, hole(0, 0), hole(.55, k), hole(.55, k + 1)); quad(hole(.55, k), hole(1, k), hole(1, k + 1), hole(.55, k + 1), dark, dull); }
  const foot = i => { const a = i * 2 * Math.PI / N, up = .26 * Math.sqrt(Math.abs(Math.sin(1.5 * (a - .57 - Math.PI / 3)))); return [[c[0] + Math.cos(a) * .62, .98 + Math.max(0, up - .04), c[1] + Math.sin(a) * .62], [c[0] + Math.cos(a) * .72, 1.24, c[1] + Math.sin(a) * .72]]; };
  for (let i = 0; i < N; i++) { const [p, q] = foot(i), [t, v] = foot(i + 1); quad(t, p, q, v, body, metal); quad(p, t, v, q, dark, dull); }
  spun(m, [c[0] + .06, c[1] - .09], [[.22, 3.2], [.21, 3.28], [.15, 3.4], [0, 3.45]], 10, '#aab2c2', metal);
  const moon = [[-.25, 2.95], [-.5, 3.12], [-.42, 3.3], [-.12, 3.44], [-.1, 3.14]], at = ([u, y], w) => [c[0] - u * -.54 - w * .84, y, c[1] - u * .84 - w * .54]; for (const w of [.1, .28]) for (let i = 2; i < moon.length; i++) tri('#4a5a73', metal, at(moon[0], w), at(moon[i - 1], w), at(moon[i], w)), tri('#4a5a73', metal, at(moon[i], w), at(moon[i - 1], w), at(moon[0], w));
}

/** 영산복지센터: 크림색 타일 벽에 세로 유리 열한 줄이 2층부터 10층까지 이어진다. */
const WEST = 12.56, EAST = 37.1, ROAD = 16.07, REAR = 2.35, FACIA = 3.3, CROWN = 38.6, STEP = 3.37, JOINT = 4.51, HEAD = 35.2, CUT = .45;
function welfare(m, { box, green, quad }) {
  const { fine } = m, tile = m.finish('tile', '#e2ded3', .15, .2), cement = m.finish('concrete', '#a9a69d', .3, .4), f = face(0, ROAD, 0, 1), left = WEST + CUT, right = EAST - CUT, dark = '#39424c', line = '#3b3834';
  const columns = range(11, k => 15.7 + 1.82 * k), half = .62;
  if (fine) pierced(m, f, left, right, FACIA, CROWN, columns, [[4.56, HEAD]], half, tile, .14, (a, b, y0, y1, w) => { box(f, a, b, y0, y1, w, w, dark, 'f', pane); for (let k = 0; k < 9; k++) { const y = JOINT + STEP * k; box(f, a + .07, b - .07, y + .92, y + 1.28, w + .02, w + .02, '#8ba0aa', 'f', pane); box(f, a + .07, b - .07, y + 1.42, y + 2.88, w + .02, w + .02, '#a9bec7', 'f', pane); } });
  else { m.sheet(f, [[left, FACIA, 0], [right, FACIA, 0], [right, CROWN, 0], [left, CROWN, 0]], tile, [0, 0, 1], plain); for (const u of columns) box(f, u - half, u + half, 4.56, HEAD, .02, .02, '#6b7a85', 'f', pane); }
  // 깎인 모서리와 옆면, 뒷면. 옆면과 뒷면은 사진이 없어 벽만 둔다.
  const wall = (a, b, y0, n, y1 = CROWN) => m.poly([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], tile, n, plain);
  wall([WEST, ROAD - CUT], [left, ROAD], 0, [-1, 0, 1]); wall([EAST, ROAD - CUT], [right, ROAD], FACIA, [1, 0, 1]); wall([WEST, 9.4], [WEST, ROAD - CUT], 0, [-1, 0, 0]); wall([EAST, REAR], [EAST, 13.4], 0, [1, 0, 0]); wall([EAST, 13.4], [EAST, ROAD - CUT], FACIA, [1, 0, 0]); wall([10.44, REAR], [WEST, REAR], 0, [0, 0, -1], CROWN - 1); wall([WEST, REAR], [EAST, REAR], 0, [0, 0, -1]);
  const cap = [[WEST, REAR], [WEST, ROAD - CUT], [left, ROAD], [right, ROAD], [EAST, ROAD - CUT], [EAST, REAR]]; m.floor(cap, CROWN - 1, green);
  if (fine) {
    for (const [g, a, b] of [[f, WEST, EAST], [face(WEST, 0, -1, 0), REAR, ROAD], [face(EAST, 0, 1, 0), -ROAD, -REAR], [face(0, REAR, 0, -1), -EAST, -WEST]]) { m.sheet(g, [[a, CROWN - 1, -.3 - CUT], [b, CROWN - 1, -.3 - CUT], [b, CROWN, -.3 - CUT], [a, CROWN, -.3 - CUT]], tile, [0, 0, -1], plain); }
    for (const y of [4.26, ...range(8, k => JOINT + STEP * (k + 1)), HEAD]) for (const [a, b] of y === HEAD || y < 4.3 ? [[left, right]] : [[left, columns[0] - half], ...columns.map((u, i) => [u + half, (columns[i + 1] ?? right + half) - half])]) box(f, a, b, y - .035, y + .035, .012, .012, line, 'f', dull); for (const u of [13.37, 14.72, 34.85, 36.2]) box(f, u - .03, u + .03, u < 14 || u > 35 ? FACIA : JOINT, CROWN, .014, .014, line, 'f', dull);
    for (let u = 16.61; u < 34; u += 1.82) box(f, u - .02, u + .02, HEAD, CROWN, .012, .012, line, 'f', dull);
  }
  // 1층: 안으로 들어간 유리벽, 콘크리트 기둥, 왼쪽의 정문
  const deep = 14.6 - ROAD; m.sheet(f, [[WEST, FACIA, 0], [EAST, FACIA, 0], [EAST, FACIA, -2.67], [WEST, FACIA, -2.67]], tile, [0, -1, 0], { shade: .75 });
  m.slab(f, left, 13.45, 0, FACIA, -.5, 0, tile, 'fr', plain); m.sheet(f, [[13.45, 0, deep], [16.4, 0, deep], [16.4, FACIA, deep], [13.45, FACIA, deep]], cement, [0, 0, 1], plain); m.slab(f, 33.4, EAST, 0, FACIA, -2.67, -2.67, cement, 'f', plain); m.sheet(face(33.4, 0, 1, 0), [[-14.6, 0, 0], [-13.4, 0, 0], [-13.4, FACIA, 0], [-14.6, FACIA, 0]], cement, [0, 0, 1], plain);
  for (const u of [16.15, 19.87, 33]) m.slab(f, u, u + .3, 0, FACIA, deep, -.47, cement, 'flr', plain);
  box(f, 20.1, 33.4, .5, FACIA, deep, deep, '#2e2a26', 'f', pane); box(f, 20.1, 33.4, .62, 1.67, deep + .03, deep + .03, '#0f6f7e', 'f', dull); m.slab(f, 20.1, 33.4, 0, .5, deep, -.47, cement, 'ft', plain); m.slab(f, 14, 20.1, 0, .32, deep, 0, cement, 'ftlr', plain);
  box(f, 16.45, 19.87, .32, FACIA, deep, deep, '#23282b', 'f', pane); if (!fine) return;
  box(f, 20.1, 33.4, 2.7, 2.79, deep, deep + .06, '#b5b2a8', 'ftu', metal); for (const u of [22.25, 23.99, 25.73, 27.46, 29.2, 30.95, 32.7]) box(f, u - .04, u + .04, .5, FACIA, deep, deep + .07, '#8d8a80', 'flr', metal);
  box(f, 16.45, 19.87, 2.62, 2.74, deep, deep + .07, '#b9bdbe', 'ftu', metal); for (const u of [16.6, 17.4, 18.2, 19, 19.7]) box(f, u - .04, u + .04, .32, 2.7, deep, deep + .07, '#b9bdbe', 'flr', metal);
  // 금빛 글자와 교회 표
  const tone = '#a88640';
  for (const [char, u] of [['여', 21.49], ['의', 22.19], ['도', 22.89], ['교', 25.44], ['회', 26.19]]) fitted(m, f, char, [u - .26, u + .26], [3.68, 4.1], .07, tone, .22, gold);
  for (const [char, u] of [['순', 23.6], ['복', 24.21], ['음', 24.79]]) fitted(m, f, char, [u - .25, u + .25], [3.68, 4.38], .07, tone, .17, gold);
  for (const [char, u] of [['영', 26.9], ['산', 27.56], ['복', 28.18], ['지', 28.79], ['센', 29.41], ['터', 30.07]]) fitted(m, f, char, [u - .26, u + .26], [3.68, 4.16], .07, tone, .2, gold);
  for (const [text, a, b] of [['YOIDO', 21.18, 22.1], ['FULL', 22.4, 23.1], ['GOSPEL', 23.4, 24.7], ['CHURCH', 25, 26.5], ['YOUNGSAN', 26.72, 28.08], ['WELFARE', 28.2, 29.28], ['CENTER', 29.4, 30.3]]) fitted(m, f, text, [a, b], [3.42, 3.59], .06, tone, .18, gold);
  const o = [20.7, 3.88], dot = (r, k, w) => { const t = k * Math.PI / 8; return m.on(f, o[0] + Math.cos(t) * .31 * r, o[1] + Math.sin(t) * .42 * r, w); }, oval = (r, w, color) => { const c = m.on(f, o[0], o[1], w); for (let k = 0; k < 16; k += 2) quad(c, dot(r, k, w), dot(r, k + 1, w), dot(r, k + 2, w), color, gold); };
  oval(1, .07, tone); oval(.84, .075, '#e2ded3'); box(f, o[0] - .05, o[0] + .05, o[1] - .36, o[1] + .36, .085, .085, tone, 'f', gold); box(f, o[0] - .27, o[0] + .27, o[1] - .07, o[1] + .04, .085, .085, tone, 'f', gold); for (const u of [-.15, .15]) box(f, o[0] + u - .025, o[0] + u + .025, o[1] - .3, o[1] + .3, .08, .08, tone, 'f', gold);
}

/** 비전센터: 붉은 벽돌 8층. 앞면의 창 가운데 열넷에 밝은 벽돌 테를 둘러 십자가 모양을 이룬다. */
const L = -16.64, R = 10.92, FRONT = 12.27, BACK = -12.15, LEAN = -18.24, BRIM = 3.57, EAVE = 24.5, DECK = 33.4, EDGE = 34.2, SEATS = range(6, k => 6.31 - 3.75 * k), LINES = range(5, k => [5.85 + 3.71 * k, 7.47 + 3.71 * k]);
const CROSS = [[2, 0], [3, 0], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [4, 2], [1, 3], [2, 3], [3, 3], [4, 3], [2, 4], [3, 4]];

export function yeouidoVisionCenter(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { quad, box, tri, flush } = brush(m);
  const brick = m.finish('brick', '#9f6455', .25, .2), light = m.finish('brick', '#c08d66', .2, .2), inner = m.finish('brick', '#a9603c', .2, .2), granite = m.finish('stone', '#a08474', .2, .3), pale = m.finish('metal-rib', '#d3cbbb', .1, .2), stair = m.finish('stone', '#c4b6aa', .3, .35);
  const f = face(0, FRONT, 0, 1), side = face(L, 0, -1, 0), half = .765, lane = [-9.07, -4.84, -.52, 3.56, 7.43];
  const window = g => (a, b, y0, y1, w) => {
    box(g, a, b, y0, y1, w, w, fine ? '#3b2f2b' : '#5d7680', 'f', fine ? dull : pane); if (!fine) return;
    box(g, a + .05, b - .05, y0 + .5, y1 - .05, w + .02, w + .02, '#64808a', 'f', pane); for (const [p, q] of [[a + .05, (a + b) / 2 - .03], [(a + b) / 2 + .03, b - .05]]) box(g, p, q, y0 + .05, y0 + .43, w + .02, w + .02, '#4f6a72', 'f', pane);
  };
  if (fine) { pierced(m, f, L, R, BRIM, EAVE, SEATS.toReversed(), LINES, half, brick, .2, window(f)); pierced(m, f, L, R, EAVE, EDGE, SEATS.map(u => u + .37).toReversed(), [[25.5, 31.1]], .4, brick, .2, (a, b, y0, y1, w) => { box(f, a, b, y0, y1, w, w, '#3b2f2b', 'f', dull); box(f, a + .05, b - .05, y0 + .05, y1 - .05, w + .02, w + .02, '#56707a', 'f', pane); }); pierced(m, side, BACK, 11.5, BRIM, EAVE, lane, LINES, half, brick, .2, window(side)); }
  else {
    m.sheet(f, [[L, BRIM, 0], [R, BRIM, 0], [R, EDGE, 0], [L, EDGE, 0]], brick, [0, 0, 1], plain); m.sheet(side, [[BACK, BRIM, 0], [11.5, BRIM, 0], [11.5, EAVE, 0], [BACK, EAVE, 0]], brick, [0, 0, 1], plain);
    for (const [g, list] of [[f, SEATS], [side, lane]]) for (const [y0, y1] of LINES) for (const u of list) window(g)(u - half, u + half, y0, y1, .03); for (const u of SEATS) box(f, u - .03, u + .77, 25.5, 31.1, .03, .03, '#56707a', 'f', pane);
  }
  for (const [c, r] of CROSS) { const u = SEATS[c], [y0, y1] = LINES[r], a = half + .24; if (!fine) { m.slab(f, u - a, u + a, y0 - .22, y1 + .24, 0, .02, light, 'f', plain); continue; } for (const [p, q, s, t] of [[-a, -half, -.22, 1.86], [half, a, -.22, 1.86], [-half, half, 1.62, 1.86], [-half, half, -.22, 0]]) m.slab(f, u + p, u + q, y0 + s, y0 + t, 0, .1, light, 'flrtu', plain); }
  // 왼쪽 끝은 위로 갈수록 바깥으로 벌어지고, 옆길 쪽 위 두 층은 그만큼 내민다.
  const low = L - .2; m.sheet(f, [[low, BRIM, 0], [L, BRIM, 0], [L, EDGE, 0], [LEAN, EDGE, 0], [LEAN, EAVE, 0]], brick, [0, 0, 1], plain); m.sheet(face(0, 11.5, 0, -1), [[-low, BRIM, 0], [-L, BRIM, 0], [-L, EAVE, 0], [-LEAN, EAVE, 0]], brick, [0, 0, 1], plain); m.poly([[low, BRIM, 11.5], [low, BRIM, FRONT], [LEAN, EAVE, FRONT], [LEAN, EAVE, 11.5]], brick, [-1, 0, 0], plain);
  m.poly([[LEAN, EAVE, BACK], [L, EAVE, BACK], [L, EAVE, 11.5], [LEAN, EAVE, 11.5]], pale, [0, -1, 0], { shade: .85 }); m.box(LEAN, R, EAVE, EDGE, BACK, FRONT, brick, 'bl', plain); m.box(L, R, 0, EAVE, BACK, FRONT, brick, 'b', plain); m.sheet(face(R, 0, 1, 0), [[-FRONT, 0, 0], [-BACK, 0, 0], [-BACK, EDGE, 0], [-FRONT, EDGE, 0]], brick, [0, 0, 1], plain);
  ground(m, { f, side, brick, inner, granite, stair, box }); terrace(m, { brick, quad, box, tri }); flush(); return m.build('yeouido-vision-center');
}

/** 비전센터 1층: 안으로 들어간 띠유리와 둥근 화강석 기둥. 오른쪽은 벽돌벽이 땅까지 내려온다. */
function ground(m, { f, side, brick, inner, granite, stair, box }) {
  const { fine } = m, deep = 10.8 - FRONT, sash = '#27302e', glass = '#48645d', soffit = '#7d8285', cut = L + 1.5, base = .66, far = 10.8;
  m.box(cut, R - 3.4, 0, base, BACK, 13.4, stair, 'ft', plain); m.sheet(side, [[-12.15, 0, 0], [-9.72, 0, 0], [-9.72, BRIM, 0], [-12.15, BRIM, 0]], brick, [0, 0, 1], plain); m.box(L, cut, 0, base, -9.72, 13.4, stair, 'ftl', plain);
  m.slab(f, 7.5, R, 0, BRIM, deep, 0, brick, 'fl', plain); box(f, L, 7.5, BRIM, BRIM, deep, 0, soffit, 'u', dull); box(side, -9.72, FRONT, BRIM, BRIM, -1.5, 0, soffit, 'u', dull);
  // 앞면: 왼쪽은 띠유리, 오른쪽 끝에 정문
  m.sheet(f, [[cut, base, deep], [5.2, base, deep], [5.2, 1.97, deep], [cut, 1.97, deep]], inner, [0, 0, 1], plain); box(f, cut, 5.2, 1.97, BRIM, deep, deep, glass, 'f', pane); box(f, 5.2, 7.5, base, BRIM, deep + .4, deep + .4, '#252d2c', 'f', pane); m.sheet(f, [[5.2, base, deep], [5.2, base, deep + .4], [5.2, BRIM, deep + .4], [5.2, BRIM, deep]], inner, [-1, 0, 0], plain);
  m.sheet(side, [[-9.72, base, -1.5], [far, base, -1.5], [far, 1.97, -1.5], [-9.72, 1.97, -1.5]], inner, [0, 0, 1], plain); box(side, -9.72, far, 1.97, BRIM, -1.5, -1.5, glass, 'f', pane);
  const n = fine ? 14 : 6; for (const [x, z] of [[.46, 11.6], [-7.6, 11.6], [-15.44, 11.6], [-15.44, -5.6], [-15.44, 2.5]]) round(m, x, z, .5, base, BRIM, n, granite);
  // 앞 계단 네 단, 오른쪽 화단, 왼쪽 환기함
  m.box(-.2, 7.8, 0, base, 13.4, 13.5, stair, 'ft', plain); if (fine) for (let k = 0; k < 4; k++) m.box(1.6, 7.8, base - .165 * (k + 1), base - .165 * k, 13.4 + .42 * k, 13.4 + .42 * (k + 1), stair, 'ftlr', plain); else m.poly([[1.6, base, 13.4], [7.8, base, 13.4], [7.8, 0, 15], [1.6, 0, 15]], stair, [0, 1, 1]);
  m.box(-2.28, 1.66, 0, 1.85, 13.1, 15, granite, 'ftlr', plain);
  const bed = [[7.8, FRONT], [7.8, 14.5], [8.15, 15.35], [9, 15.9], [12.6, 15.9], [12.6, FRONT]]; for (let i = 1; i < bed.length; i++) { const [a, b] = [bed[i - 1], bed[i]]; m.poly([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 1.14, b[1]], [a[0], 1.14, a[1]]], granite, [a[1] - b[1], 0, b[0] - a[0]], plain); } m.floor(bed, 1.14, granite);
  m.tree([9.3, 1.14, 14.2], 3.8, 0); m.tree([11.2, 1.14, 14.4], 4.3, 0); if (!fine) return;
  const g = face(0, 15, 0, 1); for (const [a, b] of [[-1.95, -.88], [-.82, .25], [.31, 1.38]]) { box(g, a, b, .35, 1.6, .01, .01, '#1f1d1c', 'f', dull); for (let k = 0; k < 8; k++) box(g, a, b, .39 + k * .14, .45 + k * .14, .01, .06, '#4a4644', 'ftu', dull); }
  box(face(0, 0, 0, 1), 8.1, 12.4, 1.14, 1.5, FRONT + .3, 15.2, '#557a3c', 'flrt', dull);
  for (let u = cut + .9; u < 5.2; u += .95) box(f, u - .04, u + .04, 1.97, BRIM, deep, deep + .07, sash, 'flr', dull); for (let u = -8.8; u < far; u += .95) box(side, u - .04, u + .04, 1.97, BRIM, -1.5, -1.43, sash, 'flr', dull); for (const [h, a, b, w] of [[f, cut, 5.2, deep], [side, -9.72, far, -1.5]]) box(h, a, b, 1.92, 2.02, w, w + .09, sash, 'ftu', dull);
  for (const u of [5.28, 6.35, 7.42]) box(f, u - .05, u + .05, base, 3.1, deep + .4, deep + .5, '#b1a79e', 'flr', metal); box(f, 5.2, 7.5, 3, 3.12, deep + .4, deep + .5, '#b1a79e', 'ftu', metal);
  // 앞 단 끝의 검은 쇠 난간
  const rail = face(0, 13.3, 0, 1), iron = '#262325'; for (const y of [.8, 1.85]) box(rail, L, -2.3, y, y + .05, -.05, 0, iron, 'fbt', dull); for (let u = L; u < -2.3; u += .32) box(rail, u - .02, u + .02, .8, 1.85, -.04, 0, iron, 'fb', dull); for (let k = 0; k < 7; k++) box(rail, L + 2.38 * k - .05, L + 2.38 * k + .05, base, 1.98, -.08, .02, iron, 'fblrt', dull);
  // 정문의 "VISION CENTER"와 옆길 문의 "여의도순복음어린이집"
  box(f, 5.26, 7.24, 3.62, 3.99, 0, .14, '#26272a', 'flrtu', dull); for (const [text, a, b] of [['VISION', 5.62, 6.15], ['CENTER', 6.23, 6.84]]) fitted(m, f, text, [a, b], [3.72, 3.87], .15, '#e9e8e4', .22);
  box(side, -9.88, -7.68, 3.66, 4.0, 0, .14, '#26272a', 'flrtu', dull); for (const [text, a, b, y0, y1, thick] of [['여의도', -9.68, -9.1, 3.75, 3.9, .2], ['순복음', -9.06, -8.55, 3.75, 3.98, .16], ['어린이집', -8.52, -7.85, 3.75, 3.92, .18]]) fitted(m, side, text, [a, b], [y0, y1], .15, '#e9e8e4', thick);
  box(side, -9.72, -6.88, base, BRIM, -.12, -.12, '#2a3032', 'f', pane); for (const u of [-9.67, -9.1, -8.3, -7.5, -6.93]) box(side, u - .05, u + .05, base, BRIM, -.12, 0, '#a59c94', 'flr', metal); for (const y of [base + .05, 2.95, BRIM - .05]) box(side, -9.72, -6.88, y - .05, y + .05, -.12, -.01, '#a59c94', 'ftu', metal);
}
function round(m, x, z, r, y0, y1, n, finish) { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, c = (a + b) / 2, p = t => [x + Math.cos(t) * r, z + Math.sin(t) * r]; m.poly([[p(a)[0], y0, p(a)[1]], [p(b)[0], y0, p(b)[1]], [p(b)[0], y1, p(b)[1]], [p(a)[0], y1, p(a)[1]]], finish, [Math.cos(c), 0, Math.sin(c)], plain); } }

/** 비전센터 옥상 놀이터: 세 쪽을 두른 붉은 세로 살, 뒤쪽의 벽돌 집, 색을 칠한 바닥과 둔덕 셋. */
function terrace(m, { brick, quad, box, tri }) {
  const { fine } = m, sky = face(0, 0, 0, 1), sand = m.finish('concrete', '#c9a071', .2, .3), sea = '#6fb6b6', soil = '#9a5e4b', fin = '#6d3a36', top = 36.75, shed = m.finish('brick', '#b8674a', .2, .2), [a, b, c, d] = [-17.7, 10.4, -11.6, 11.6];
  m.floor([[LEAN, BACK], [R, BACK], [R, FRONT], [LEAN, FRONT]], DECK, sand);
  for (const g of [face(0, FRONT - .3, 0, -1), face(0, BACK + .3, 0, 1), face(R - .3, 0, -1, 0), face(LEAN + .3, 0, 1, 0)]) { const across = g.nx === 0, [p, q] = across ? g.nz < 0 ? [-R, -LEAN] : [LEAN, R] : g.nx < 0 ? [BACK, FRONT] : [-FRONT, -BACK]; m.sheet(g, [[p, DECK, 0], [q, DECK, 0], [q, EDGE, 0], [p, EDGE, 0]], brick, [0, 0, 1], plain); m.sheet(g, [[p, EDGE, 0], [q, EDGE, 0], [q, EDGE, -.3], [p, EDGE, -.3]], brick, [0, 1, 0]); }
  // 색 바닥과 둔덕
  const patch = (list, color, y) => { const [x, z] = [list.reduce((s, p) => s + p[0], 0) / list.length, list.reduce((s, p) => s + p[1], 0) / list.length]; for (let i = 0; i < list.length; i++) { const p = list[i], q = list[(i + 1) % list.length]; tri(color, dull, [x, y, z], [q[0], y, q[1]], [p[0], y, p[1]]); } };
  const blob = (x, z, r, s = 1, n = 12) => range(n, k => [x + Math.cos(k * 2 * Math.PI / n) * r, z + Math.sin(k * 2 * Math.PI / n) * r * s]);
  if (fine) { patch(blob(-3, 5.6, 6.4, .72), soil, DECK + .03); patch(blob(-13.2, 6.8, 3.4, .95), sea, DECK + .05); patch(blob(6.2, 6, 3, 1.2), sea, DECK + .05); for (const [x, z, r, h] of [[-8.3, 5.3, 2.5, 1.2], [-4, 4.3, 1.7, .95], [1.7, 4.2, 2.3, 1]]) spun(m, [x, z], [[r, DECK + .06], [r * .85, DECK + h * .5], [r * .5, DECK + h * .88], [0, DECK + h]], 12, sea, dull); }
  // 뒤쪽 벽돌 집: 앞 벽이 이어지고 가운데는 지붕이 없는 통로다.
  const x0 = -10.5, x1 = 2.95, z0 = -10.7, z1 = -4, high = 38.45; m.box(x0, x1, DECK + 2.45, high, z1 - .3, z1, shed, 'fbtlru', plain); for (const [p, q] of [[x0, -5.6], [-1.1, x1]]) { m.box(p, q, DECK, high, z0, z1, shed, 'fblr', plain); m.box(p, q, high - .02, high - .01, z0, z1, m.finish('concrete', '#c9c4b6', .3, .4), 't', plain); } m.box(-3.9, -2.4, DECK, DECK + 2.45, z1 - .3, z1, shed, 'fblr', plain);
  if (fine) { for (const [p, q] of [[-9, -5.2], [-5.1, -1.2], [-1.1, 2.8]]) { quad([p, DECK + 2.5, z1], [q, DECK + 2.5, z1], [q, DECK + 2.1, z1 + 1.7], [p, DECK + 2.1, z1 + 1.7], '#6b4334', dull); box(sky, p, q, DECK + 1.95, DECK + 2.1, z1 + 1.68, z1 + 1.72, '#6b4334', 'fb', dull); } box(sky, -10, -8.7, DECK + .1, DECK + 2, z1 + .02, z1 + .02, '#e4e3df', 'f', dull); }
  // 화단 셋
  for (const [p, q, r, s] of [[-17.4, -11.2, -11.4, -4.6], [3.6, 10.2, -11.4, -4.6], [6.6, 10.2, -4.2, .6]]) { box(sky, p, q, DECK, DECK + .45, r, s, '#a9603c', 'fblr', dull); box(sky, p + .15, q - .15, DECK + .4, DECK + .62, r + .15, s - .15, '#6f8f45', 'fblrt', dull); }
  // 세로 살
  const rows = [[a, b, d, 0], [c, d, a, 1], [c, d, b, 1]], gap = fine ? .55 : 0;
  for (const [from, to, at, turn] of rows) {
    if (!fine) { const p = (u, y) => turn ? [at, y, u] : [u, y, at]; quad(p(from, DECK), p(to, DECK), p(to, top), p(from, top), fin, dull); quad(p(to, DECK), p(from, DECK), p(from, top), p(to, top), fin, dull); continue; }
    for (let u = from; u <= to; u += gap) turn ? box(sky, at - .05, at + .05, DECK + .25, top, u - .12, u + .12, fin, 'lr', dull) : box(sky, u - .12, u + .12, DECK + .25, top, at - .05, at + .05, fin, 'fb', dull);
    for (const y of [DECK + .5, DECK + 1.6]) turn ? box(sky, at - .04, at + .04, y, y + .1, from, to, fin, 'lrt', dull) : box(sky, from, to, y, y + .1, at - .04, at + .04, fin, 'fbt', dull);
  }
}
