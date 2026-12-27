// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#길상사)
// 길상사의 극락전, 지장전, 일주문, 설법전. 앞뒤와 옆에서 찍은 사진의 카메라를 함께 풀어 치수를 재었다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { bay, brush, hall, room } from './temple-hall.js';
import { bars } from './temple-paint.js';

const none = { eaves: null }, paint = { rough: .7, metal: 0 };
// 단청을 하지 않은 나무
const bare = { green: '#6a4128', beam: '#6f452b', red: '#7a4a2e', arm: '#5c3823', blue: '#5c3823', yellow: '#8a5a38', white: '#6f452b', inlay: '#5c3823', post: '#5e3824', board: '#5c3622', rafter: '#8a5a36', rafterEnd: '#a87848', eave: '#4a2e1e', soffit: '#6b452c', panel: '#6a4128', purlin: '#6a4128' };

/** 난간: 네모 동자기둥 사이에 둥근 난간대 하나와 가로대 둘을 건넨 화강석 난간 */
function railing(m, ax, az, bx, bz, y, stone, { tall = .95, step = 1.25, ends = [0, 0] } = {}) {
  const L = Math.hypot(bx - ax, bz - az), f = face((ax + bx) / 2, (az + bz) / 2, (bz - az) / L, -(bx - ax) / L), n = Math.max(1, Math.round(L / step)), full = m.fine ? 'fbtu' : 'f';
  for (const [h, t] of m.fine ? [[.86, .07], [.52, .045], [.2, .045]] : [[.86, .07], [.36, .06]]) m.slab(f, -L / 2, L / 2, y + tall * h - t, y + tall * h + t, -.08, .06, stone, full, none);
  if (m.fine) for (let i = 0; i <= n; i++) { const u = -L / 2 + L * i / n, high = (i === 0 && ends[0]) || (i === n && ends[1]) ? 1.28 : .82; m.slab(f, u - .1, u + .1, y, y + tall * high, -.13, .11, stone, high > 1 ? 'fblrt' : 'fblr', none); }
}

/** 극락전: 옛 음식점의 한옥. 합각을 앞으로 둔 두 날개 사이에 다섯 칸 몸채가 물러나 선 ㄷ자 집이다. 0은 기단 윗면이다. */
export function gilsangsaGeukrak(lib, options) {
  const m = new Mason(lib, options), { fine } = m, tile = '#54575a', crest = '#5f6264', white = '#e9e6de', paper = '#8d7c62', rails = bars(4, 7, '#6f5a42', .02);
  const roof = { tile, crest, edge: '#45484a', rafter: .4, slim: .8, belly: true }, common = { base: { h: 0 }, bracket: { steps: 0, step: .4, rise: .3 }, color: bare };
  /** 회벽 사이에 두 짝 창을 낸 칸: 아래부터 흰 고막이, 나무 머름, 창, 광창 */
  const wing = { type: 'panels', rows: [{ y: [.13, .36], hue: white }, { y: [.42, .78], hue: '#5a3724', frame: '#6a452e' }, { x: [.02, .24], y: [.84, 2.5], hue: white }, { x: [.76, .98], y: [.84, 2.5], hue: white }, { x: [.27, .73], y: [.84, 2.5], n: 2, hue: paper, frame: '#54321f', mark: rails }, { y: [2.62, 2.84], n: 2, hue: '#8c8a6a', frame: '#5a3724', mark: bars(9, 0, '#54452f', .03) }] };
  const open = { type: 'panels', rows: [{ y: [.13, .36], hue: white }, { x: [.02, .6], y: [.42, 2.5], n: 3, hue: '#6b4630', frame: '#54321f', mark: bars(3, 9, '#8a6846', .018) }, { x: [.66, .98], y: [.84, 2.5], hue: white }, { x: [.66, .98], y: [.42, .78], hue: '#5a3724' }, { y: [2.62, 2.84], hue: '#8c8a6a', frame: '#5a3724', mark: bars(12, 0, '#54452f', .03) }] };
  if (!fine) { wing.rows.splice(5, 1); wing.rows.splice(1, 1); wing.rows.pop(); wing.rows.shift(); open.rows.splice(2); }
  const plain = { type: 'panels', rows: [{ y: [.13, .36], hue: white }, { y: [.84, 2.5], n: fine ? 2 : 1, hue: white }].slice(fine ? 0 : 1) }, blank = fine ? plain : 0;
  // 몸채: 문짝을 양옆으로 젖혀 안이 들여다보인다.
  const door = (n, ends) => ({ type: 'panels', rows: [{ y: [.02, .2], hue: '#6a452e' }, ...Array.from({ length: n }, (_, i) => { const a = i / n, w = 1 / n; return [{ x: [a + w * .3, a + w * .7], y: [.26, 2.46], hue: '#1f1511' }, ...[[a + w * .04, a + w * .29], [a + w * .71, a + w * .96]].flatMap(x => [{ x, y: [.8, 2.46], hue: '#e2dccb', frame: '#6f4a30' }, { x, y: [.26, .76], hue: '#7a5236', frame: '#5e3c27' }])]; }).flat()] });
  hall(room(m, [0, 0, -.25]), { ...common, front: [3.1, 5.3, 3.1], side: [3.85, 3.85], post: { tall: 2.62, r: .15, stone: .12 }, tie: .5, roof: { ...roof, kind: 'matbae', out: 1.95, over: 2.25, rise: 2.65, drop: .35, curl: .25, crestTall: .42, saddle: .45, gable: { color: '#b9762f', open: true } }, doors: [[door(1), door(2)], [0, 0], [plain, blank, plain], [0, 0]], sign: { text: '殿樂極', y: 2.98, w: .5, width: 2.15, height: .56, lean: .12, size: .42, pitch: .28, thick: .17, edge: .07, frame: '#4a2a1c', board: '#33211a', ink: '#dcc99a' } });
  // 뒤로 내민 채
  if (fine) hall(room(m, [.4, 0, -6.2], Math.PI), { ...common, front: [2.9, 2.9], side: [2.2, 2.2], post: { tall: 2.5, r: .14, stone: .12 }, tie: .45, roof: { ...roof, kind: 'paljak', out: 1.3, rise: 2.3, drop: .25, ridge: 2.3, hip: .5, curl: .4, crestTall: .32, saddle: .15, gable: { color: '#b9762f' } }, doors: [plain, plain, 0, plain] });
  // 날개 둘: 앞면은 두 칸, 옆은 앞마당을 보는 두 칸과 뒤로 이어진 세 칸
  for (const s of [-1, 1]) { const deep = [2.1, 2.1, 3.85, 3.85, 3.6], along = s > 0 ? deep.toReversed() : deep;
    hall(room(m, [s * 8.63, 0, .05], s * Math.PI / 2), { ...common, front: along, side: [2.85, 2.85], post: { tall: 2.92, r: .16, stone: .16 }, tie: .52, roof: { ...roof, kind: 'paljak', out: 1.85, rise: 2.5, drop: .25, ridge: 7.95, hip: .52, curl: .8, crestTall: .42, saddle: .25, gable: { color: '#c47e34' } }, doors: [along.map((_, i) => (s > 0 ? i > 2 : i < 2) ? wing : plain), s > 0 ? plain : wing, along.map((_, i) => { const front = s > 0 ? i < 2 : i > 2; return front ? open : i === 2 ? 0 : plain; }), s > 0 ? wing : plain] }); }
  // 기단: 앞마당에서 1.5m, 날개 앞은 벽처럼 서고 몸채 앞은 여덟 단 계단이 너비를 다 채운다.
  const stone = m.finish('stone', '#cabd9f', .3, .4), cap = m.finish('stone', '#d3c8ae', .25, .3), low = -3.2, front = 10.25, edge = 5.2;
  for (const s of [-1, 1]) { const [a, b] = s < 0 ? [-12.2, -4.05] : [4.05, 12.2]; m.box(a, b, low, 0, -9.2, front, stone, 'flr', none); m.floor([[a, -9.2], [b, -9.2], [b, front], [a, front]], .005, cap); }
  m.floor([[-4.05, -9.2], [4.05, -9.2], [4.05, edge], [-4.05, edge]], .005, cap); m.box(-12.2, 12.2, low, 0, -9.2, 0, stone, 'b', none);
  const f = face(0, edge, 0, 1), n = fine ? 9 : 1; if (fine) for (let i = 0; i < n; i++) m.slab(f, -4.05, 4.05, i ? -1.5 + 1.5 * i / n : low, -1.5 + 1.5 * (i + 1) / n, 0, .32 * (n - i), cap, 'ft', none); else m.sheet(f, [[-4.05, -1.5, 2.9], [4.05, -1.5, 2.9], [4.05, 0, 0], [-4.05, 0, 0]], cap, [0, 1, 1], none);
  return m.build('길상사 극락전');
}

/** 지장전: 화강석 두 층 위에 맞배 기와집을 얹었다. 층마다 난간을 두른 바닥이 앞으로 나온다. 0은 앞뜰 높이다. */
export function gilsangsaJijang(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, top = 7.75, mid = 3.8, wood = '#8a4a30', white = '#e6e4dc', L = 8.29, W = 5.02;
  const color = { post: '#7d3a28', board: '#5b2f22', green: '#6f3a28', beam: '#7a4230', red: '#5a3022', arm: '#3b2a26', blue: '#3b2a26', yellow: '#4a332a', white: '#6f3a28', rafter: '#7a4a34', rafterEnd: '#8a5a40', eave: '#4a2c20', soffit: '#5a3626', panel: '#6b3828', purlin: '#6f3a28', inlay: '#5a3022', door: '#8f5338', paper: '#4d3a30', lattice: '#8a6248', transom: '#4d3a30', transomBar: '#7a5640', lowTall: .16 };
  const wall = n => ({ type: 'panels', rows: [{ y: [.32, 1.92], n, hue: white }, { y: [2.18, 3.36], n, hue: white }] }), doors = leaves => ({ type: 'cross', leaves, over: .92 });
  hall(room(m, [0, top, 0]), { front: [2.83, 3.64, 3.64, 3.64, 2.83], side: [2.83, 4.38, 2.83], base: { h: 0 }, post: { tall: 3.45, r: .27, stone: .14 }, tie: .55, bracket: { steps: 1, step: .55, rise: .2, between: [0, 0, 0], sides: [0, 0], arm: [.5, .5], tongue: .14 },
    roof: { kind: 'matbae', out: 2.4, over: 1.7, rise: 4.3, drop: .3, curl: .22, crestTall: .55, saddle: .35, rafter: .4, belly: true, tile: '#565c62', crest: '#666b70', edge: '#484d52', gable: { kind: 'stucco', color: white, open: true } }, doors: [[doors(2), doors(4), doors(4), doors(4), doors(2)], [wall(1), wall(2)], { type: 'plank' }, [wall(1), wall(2)]], color,
    sign: { text: '殿藏地', y: 4, w: 1.05, width: 3.2, height: 1.02, lean: .3, size: .72, pitch: .3, thick: .16, edge: .1, frame: '#2a2422', board: '#201d1f', ink: '#e4d28c' } });
  // 합각의 나무 틀: 가운데 두 기둥이 대들보까지 올라가고 그 사이에 가는 기둥이 선다.
  for (const s of [-1, 1]) { const g = face(s * L, 0, s, 0), y = v => top + v; for (const u of [-2.19, 2.19]) box(g, u - .22, u + .22, y(3.4), y(6.1), -.05, .16, color.post, 'flr', paint); box(g, -.09, .09, y(.1), y(5.6), -.06, .07, color.board, 'flr', paint); box(g, -2.6, 2.6, y(5.62), y(6.15), -.05, .2, color.board, 'fltru', paint); for (const [u, a, b] of [[-3.55, 4.5, 4.75], [3.55, 4.5, 4.75]]) box(g, u - 1.4, u + 1.4, y(a), y(b), -.05, .1, color.board, 'fu', paint); for (const [a, b, h] of [[-4.75, -2.41, 4.72], [-1.97, -.09, 5.62], [.09, 1.97, 5.62], [2.41, 4.75, 4.72]]) box(g, a, b, y(4.06), y(h), .02, .05, white, 'f', paint); if (fine) box(g, -.3, .3, y(6.15), y(8.3), -.04, .1, color.board, 'flr', paint); }
  // 돌로 붙인 두 층: 네 칸 창, 앞으로 나온 바닥판
  const granite = m.finish('stone', '#c9c5bc', .25, .35), slab = m.finish('stone', '#cfccc4', .2, .4), dark = m.finish('stone', '#b7b2a8', .3, .5), z = 4.75, pier = [-11.05, -5.65, -.1, 5.4, 10.75], back = -7.4, plaster = m.finish('stucco', '#cfc4ac', .2, .3), deck = m.finish('concrete', '#b9b5ac', .3, .4);
  m.box(-11.5, 11.2, -1.6, top - .9, back, z, granite, 'lrb', none); m.box(-11.5, 11.2, -1.6, .35, back, z + .02, dark, 'f', none); m.box(-11.5, 11.2, .35, top - .9, back, z, plaster, 'f', none);
  for (const x of pier) m.box(x - .47, x + .47, -1.6, top - .9, z, z + .5, granite, 'flr', none);
  const grid = bars(6, 9, '#66786c', .02); for (let i = 0; i < 4; i++) for (const [y0, y1, frame] of [[1.35, 2.75, '#8b8f8c'], [mid + .2, mid + 2.45, '#a8743e']]) { const a = pier[i] + .75, b = pier[i + 1] - .75, w = (b - a) / 4, f = face(0, z, 0, 1); box(f, a - .07, b + .07, y0 - .07, y1 + .07, 0, .1, frame, 'flrtu', paint); for (let k = 0; k < 4; k++) { const u0 = a + k * w + .04, u1 = u0 + w - .08, screen = (k + i) % 4 !== 0; box(f, u0, u1, y0, y1, .1, .11, screen ? '#b7c6b8' : '#2f3a38', 'f', screen ? paint : { rough: .2, metal: .1 }); if (screen && fine) grid(at, m, f, u0, u1, y0, y1, .12); } }
  if (fine) for (let i = 0; i < 4; i++) for (const y of [2.98, mid + 2.62]) box(face((pier[i] + pier[i + 1]) / 2 - 1.1, z, 0, 1), -.09, .09, y, y + .3, .02, .2, '#26231f', 'flrtu', paint);
  const plate = (x0, x1, z0, z1, y, t) => { m.box(x0, x1, y - t, y, z0, z1, slab, 'flrb', none); m.box(x0, x1, y - t, y, z0, z1, deck, 'tu', none); m.box(x0 - .05, x1 + .05, y - .02, y + .1, z1 - .28, z1 + .05, slab, 'flrt', none); };
  plate(-12.15, 11.85, back, 6.95, top - .02, .88); plate(-11, 9.7, z, 7.8, mid, .62); plate(9.7, 14.2, 2, 8.6, mid, .98);
  if (fine) for (let i = 0; i < 40; i++) box(face(-11.8 + i * .6, 5, 0, 1), -.05, .05, top - 1.06, top - .94, 0, 1.7, '#a8743e', 'flru', paint);
  m.box(13.3, 14.1, -1.6, mid - .98, 7.6, 8.4, granite, 'flrb', none);
  railing(m, 11.65, 6.75, -11.95, 6.75, top + .08, slab, { ends: [1, 1] }); railing(m, 11.65, -7.2, 11.65, 6.75, top + .08, slab); railing(m, -11.95, 6.75, -11.95, -7.2, top + .08, slab);
  railing(m, 9.7, 7.62, -10.85, 7.62, mid + .08, slab, { ends: [1, 1] }); railing(m, -10.85, 7.62, -10.85, 5.2, mid + .08, slab); railing(m, 14, 8.42, 9.9, 8.42, mid + .08, slab, { ends: [1, 1] }); railing(m, 14, 2, 14, 8.42, mid + .08, slab);
  at.flush(); return m.build('길상사 지장전');
}

/** 일주문: 옛 음식점의 대문. 가운데 세 칸이 한 층 높이 솟고 양옆 낮은 지붕이 그 밑을 두른다. */
export function gilsangsaGate(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, red = '#a3261f';
  const color = { green: '#3f8f74', beam: '#c9bd6a', red: '#4a9a7e', arm: '#2f7f68', blue: '#3a7f8a', yellow: '#cdbf6a', white: '#c9cf9a', post: red, board: '#a3261f', rafter: '#3f8a6a', rafterEnd: '#cfc6a0', eave: '#2a5a4a', soffit: '#2f6a54', panel: '#5a9a7c', inlay: '#2f6a66', purlin: '#3f8f74' };
  const roof = { tile: '#4d5257', crest: '#5a5f63', edge: '#3f4448', slim: .85, rafter: .36 }, gold = { type: 'panels', rows: [{ x: [.02, .98], y: [.06, 2.16], hue: '#dca62c' }] }, lined = { type: 'panels', rows: [{ x: [.02, .98], y: [.06, 2.16], hue: '#dca62c' }, { x: [.1, .9], y: [.16, 2.05], hue: '#dca62c', frame: '#7d4a1c' }] }, side = fine ? lined : gold;
  for (const s of [-1, 1]) hall(room(m, [0, 0, 0], 0, s < 0 ? [-20, -2.3] : [2.3, 20]), { front: [1.42, 1.88, 4.6, 1.88, 1.42], side: [2.8], base: { h: 0 }, post: { tall: 2.24, r: .16, stone: .1 }, tie: .62, bracket: { steps: 2, step: .4, rise: .16, between: [1, 1, 0], sides: [2], arm: [.26, .34], tongue: .07, motif: ['#a8553c', '#3f8f74'] }, roof: { ...roof, kind: 'hip', out: 1.95, rise: 1.2, drop: .22, ridge: 4.1, curl: .3, crestTall: .3, saddle: 0 }, doors: [[side, side, 0, side, side], side, [side, side, 0, side, side], side], color });
  hall(room(m, [0, 4, 0]), { front: [1.88, 4.6, 1.88], side: [2.8], base: { h: 0 }, post: { tall: .6, r: .17, stone: .02 }, tie: .64, bracket: { steps: 3, step: .38, rise: .17, between: [1, 3, 1], sides: [2], arm: [.26, .34], tongue: .07, motif: ['#a8553c', '#3f8f74'] }, roof: { ...roof, kind: 'paljak', out: 1.88, rise: 1.3, drop: .18, ridge: 4.2, hip: .42, curl: .6, crestTall: .5, saddle: .42, gable: { color: '#9c2a22' } }, doors: [[0], [0], [0], [0]], color,
    sign: { text: '寺祥吉山角三', y: .98, w: .62, width: 3.85, height: .5, lean: .1, size: .37, pitch: .42, thick: .15, edge: .1, frame: '#b0382a', board: '#2a2422', ink: '#d5d3c6' } });
  // 아래 지붕이 위채의 벽에 닿는 자리와 문 위의 천장
  for (const [f, h] of [[face(0, 1.36, 0, 1), 4.1], [face(0, -1.36, 0, -1), 4.1], [face(4.14, 0, 1, 0), 1.36], [face(-4.14, 0, -1, 0), 1.36]]) if (h > 2) for (const [a, b] of [[-h, -2.3], [2.3, h]]) box(f, a, b, 3.7, 4.62, -.1, 0, '#cfc7a6', 'f', paint); else box(f, -h, h, 3.7, 4.62, -.1, 0, '#cfc7a6', 'f', paint);
  m.box(-2.3, 2.3, 4.5, 4.52, -1.4, 1.4, m.finish('wood', '#2f5a4a', .2, .3), 'u', none);
  // 문설주와 인방: 붉은 네모 기둥, 단청한 띳장, 붉은 인방
  for (const s of [-1, 1]) { for (const z of [-1.4, 1.4]) { const f = face(s * 2.08, z, 0, Math.sign(z)); box(f, -.2, .2, -.1, 4.55, -.3, .14, red, 'fblr', paint); if (fine) box(f, s * Math.sign(z) * .3 - .13, s * Math.sign(z) * .3 + .13, .5, 1.86, .16, .2, '#1d1b1b', 'flrtu', paint); } const f = face(s * 2.24, 0, -s, 0); box(f, -1.2, 1.2, .05, 3.72, 0, .04, '#7d2a22', 'f', paint); if (fine) bars(9, 16, '#4f9a80', .05)(at, m, f, -1.1, 1.1, .3, 3.5, .06);
    // 옆채의 지붕이 문 쪽에서 끊긴 자리를 막는 붉은 널
    for (const k of [-1, 1]) { const g = face(s * 2.29, 0, -s, 0); at.quad(m.on(g, k * 1.3, 2.9, .02), m.on(g, k * 3.36, 3.32, .02), m.on(g, k * 3.36, 3.66, .02), m.on(g, k * 1.3, 4.2, .02), red, paint); } }
  for (const [y0, y1, w, hue] of [[3.74, 4.06, .1, '#6fae8c'], [4.06, 4.5, .2, red]]) for (const z of [-1, 1]) box(face(0, z * 1.25, 0, z), -1.9, 1.9, y0, y1, -w, w, hue, 'fbu', paint); if (fine) for (const z of [-1, 1]) for (let i = 0; i < 12; i++) box(face(0, z * 1.25, 0, z), -1.3 + i * .22, -1.18 + i * .22, 3.8, 4, .1, .11, i % 2 ? '#c9bd6a' : '#2f6a66', 'f', paint);
  const base = m.finish('stone', '#a8a49a', .4, .6); for (const s of [-1, 1]) m.box(s > 0 ? 1.85 : -5.95, s > 0 ? 5.95 : -1.85, -1.2, .03, -1.75, 1.75, base, 'fblrt', none);
  at.flush(); return m.build('길상사 일주문');
}

/** 설법전: 여덟 칸이 한 줄로 이어진 맞배집. 땅이 낮은 오른쪽 끝에 아래층으로 드는 콘크리트 어귀가 붙었다. 0은 마루 높이다. */
export function gilsangsaSeolbeop(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { box } = at, cream = '#e6e0cd', frame = '#a4643a', post = '#8a4226';
  const color = { ...bare, green: '#6b3422', beam: '#5e2e20', red: '#6b3422', post, board: post, rafter: '#7a4630', rafterEnd: '#94603f', eave: '#3f241a', soffit: '#54301f', panel: '#6b3422', purlin: '#6b3422', yellow: '#6b3422', white: '#6b3422', inlay: '#5e2e20' };
  const plaster = x => [[.1, .74], [.84, 1.9], [2.04, 2.56]].map(y => ({ x, y, hue: cream })), opened = { type: 'panels', rows: [...plaster([.035, .15]), ...plaster([.85, .965]), { x: [.17, .83], y: [.08, 1.94], n: 4, hue: '#3c5a52', frame, mark: bars(5, 10, '#6f8a7c', .018) }, { x: [.17, .83], y: [2.04, 2.56], n: 4, hue: '#56706c', frame }] }, solid = { type: 'panels', rows: [{ y: [.1, .74], n: 2, hue: cream }, { y: [.84, 1.9], n: 2, hue: cream }, { y: [2.04, 2.56], n: 2, hue: cream }] };
  hall(m, { front: Array(8).fill(4.9), side: [4.15, 4.15], base: { h: 0 }, post: { tall: 2.66, r: .17, stone: .02 }, tie: .5, bracket: { steps: 0, step: .4, rise: .3 }, roof: { kind: 'matbae', out: 1.6, over: 1.15, rise: 2.35, drop: .12, curl: .14, crestTall: .42, saddle: .2, rafter: .46, belly: true, tile: '#5b6268', crest: '#666c70', edge: '#474c50', gable: { kind: 'stucco', color: cream, open: true } }, doors: [opened, solid, solid, solid], color,
    signs: [{ text: '殿法說', u: 2.45, y: 3.02, w: .5, width: 2.2, height: .58, lean: .12, size: .43, pitch: .3, thick: .15, edge: .05, frame: '#2a211e', board: '#1f1a19', ink: '#ece9df' }] });
  // 콘크리트 기단과 불교대학 어귀
  const concrete = m.finish('concrete', '#bcb9b0', .4, .5), pale = m.finish('concrete', '#c9c6bd', .25, .4), front = 4.75; m.box(-20.2, 20.2, -4.6, 0, -4.7, front, concrete, 'fblr', none); m.box(-20.3, 20.3, -.72, 0, -4.8, front + .3, pale, 'fblrtu', none);
  const x0 = 14.6, x1 = 18.7, z1 = 7.6, f = face((x0 + x1) / 2, z1, 0, 1), h = (x1 - x0) / 2; m.box(x0, x1, -4.6, .12, front, z1, pale, 'lrt', none); m.slab(f, -h, h, -.62, .12, -1, 0, pale, 'f', none); m.slab(f, -h, -h + .95, -4.6, -.62, -1, 0, pale, 'fr', none); m.slab(f, h - .12, h, -4.6, -.62, -1, 0, pale, 'fl', none); m.slab(f, -h, h, -4.6, -3.46, -1, 0, pale, 'ft', none);
  const metal = '#93a9bf', a = -h + .95, b = h - .12; box(f, a, b, -3.46, -.62, -.42, -.4, '#1c2426', 'f', { rough: .15, metal: .2 }); for (const k of [0, .17, .5, .83, 1]) { const u = a + (b - a) * k; box(f, Math.max(a, u - .06), Math.min(b, u + .06), -3.46, k % 1 && k !== .5 ? -.62 : -1.02, -.4, -.34, metal, 'flr', paint); } box(f, a, b, -1.14, -1.02, -.4, -.34, metal, 'fu', paint);
  box(f, -h + .14, -h + .8, -3.05, -.72, 0, .06, '#1d1816', 'flrtu', paint); if (fine) [...'길상사불교대학'].forEach((char, i) => letters(m, f, char, -h + .33, -1.06 - i * .285, .075, .2, '#e6e1d0', { thick: .16, gap: .1, finish: { rough: .5, metal: 0, glow: 0 } }));
  at.flush(); return m.build('길상사 설법전');
}
