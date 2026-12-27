// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#구세군중앙회관)
// 구세군중앙회관(1928): 2층 붉은 벽돌집. 가운데에 돌기둥 넷과 박공을 얹은 현관이 서고, 양옆으로 앞뒤로 긴 날개채가 붙어 山자 평면을 이룬다.
// 원점은 대조표 윤곽(가운데 채)의 가운데이고 길을 보는 정면이 +z다. 높이 0은 현관 앞 길바닥이다. 정면 사진 석 장과 남서쪽 길에서 찍은 사진의 카메라를 함께 풀어 높이와 자리를 쟀다.
import { Mason, face } from '../mason.js';
import { circle } from '../gothic.js';
import { letters } from '../letters.js';
import { plaque } from './plaque.js';
import { turned } from './round-parts.js';

const S = [-1, 1], wall = 6.62, half = 9.45, rear = -8.3, ridge = 15.42, beam = 8.42, deck = .48, under = -2.2, wing = 7.2;
const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], sort = (a, b) => a < b ? [a, b] : [b, a];

export function salvationArmyHall(lib, options) {
  const m = new Mason(lib, options), { fine } = m, full = fine ? 'flrtu' : 'f', none = { eaves: null };
  const brick = m.finish('brick', '#a05242', .25, .35), stone = m.finish('stone-large', '#a8a499', .35, .5), pale = m.finish('stone-large', '#bdb8ac', .3, .4), white = m.finish('stucco', '#e9e6df', .25, .35), roof = m.finish('metal-roof', '#7f898c', .25, .35), trim = m.finish('concrete', '#403f41', .25, .3), coping = m.finish('concrete', '#6f7072', .35, .5);
  const matte = { rough: .9, metal: 0 }, glass = { rough: .2, metal: .3, glow: .1 }, dark = '#29211f', pane = '#4b575b', joint = '#706a60';
  const leaf = (f, path, w, color = pane, finish = glass) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), bar = (f, a, b, c, d, w, color = dark) => leaf(f, rect(a, b, c, d), w, color, { rough: .7, metal: .1 }), slab = (f, a, b, c, d, w0, w1, finish, sides = full) => m.slab(f, a, b, c, d, w0, w1, finish, sides, none);

  /** 오르내리창. 짝마다 위아래 두 장이고 한 장이 네 칸이다. pair면 두 짝을 굵은 기둥으로 나눈다. */
  const sash = (f, u, h, y0, y1, pair) => {
    const w = fine ? -.2 : .05, mid = (y0 + y1) / 2; leaf(f, rect(u - h, u + h, y0, y1), w); if (!fine) return;
    for (const [a, b, c, d] of [[-h, .1 - h, y0, y1], [h - .1, h, y0, y1], [-h, h, y0, y0 + .1], [-h, h, y1 - .1, y1], [-h, h, mid - .045, mid + .045], ...pair ? [[-.13, .13, y0, y1]] : []]) bar(f, u + a, u + b, c, d, w + .05);
    for (const y of [(y0 + mid) / 2, (y1 + mid) / 2]) bar(f, u - h, u + h, y - .018, y + .018, w + .03); for (const c of pair ? [-(h + .03) / 2, (h + .03) / 2] : [0]) bar(f, u + c - .018, u + c + .018, y0, y1, w + .03);
  };
  /** 벽 한 장과 창 줄. 위층 창에는 창턱, 아래층 창에는 인방과 창턱을 붙이고 가운데 아래는 문 구멍으로 비운다. */
  const storeys = (f, a, b, top, list, { h, up, low, door, pair }) => {
    const holes = fine ? [...list.map(u => rect(u - h, u + h, ...up).toReversed()), ...list.filter(Boolean).map(u => rect(u - h, u + h, ...low).toReversed()), rect(-door[0], door[0], deck, door[1]).toReversed()] : []; m.plate(f, rect(a, b, .3, top), holes, 0, brick, { depth: .22, eaves: top });
    for (const u of list) { sash(f, u, h, ...up, pair); slab(f, u - h - .17, u + h + .17, up[0] - .18, up[0], 0, .1, pale, fine ? 'flrt' : 'f'); if (!u) continue; sash(f, u, h, ...low, pair); slab(f, u - h - .15, u + h + .15, low[1], low[1] + .25, 0, .08, pale); slab(f, u - h - .17, u + h + .17, low[0] - .2, low[0], 0, .1, pale, fine ? 'flrt' : 'f'); }
    slab(f, a, b, under, .58, 0, .1, stone, fine ? 'flrt' : 'f');
  };
  /** 처마 아래 흰 띠. 아래 가장자리에 턱이 있고, 양 끝이 foot까지 꺾여 내려온다. */
  const frieze = (f, a, b, y0, y1, foot) => { slab(f, a, b, y0, y1, 0, .07, white, 'fu'); if (!fine) return; slab(f, a + (foot ? .5 : 0), b - (foot ? .5 : 0), y0, y0 + .07, .07, .12, white, 'fu'); if (foot) for (const [p, q] of [[a, a + .5], [b - .5, b]]) { slab(f, p, q, foot, y0, 0, .07, white, 'flru'); slab(f, p, q, foot, foot + .07, .07, .12, white, 'flru'); } };
  /** 박공: 벽돌 삼각면, 두 단으로 물린 수평 처마와 비스듬한 처마, 뒤로 이어지는 지붕. hole이 있으면 둥근 창을 낸다. */
  const pediment = (f, h, y0, y1, back, hole) => {
    const out = .38, k = (y1 - y0) / h, t = .33, H = h + .36, tip = x => y1 + .04 - k * Math.abs(x);
    const e = H - .05; m.plate(f, [[-e, y0 - .1], [e, y0 - .1], [e, tip(e) + .12], [0, tip(0) + .12], [-e, tip(e) + .12]], hole && fine ? [hole.toReversed()] : [], 0, brick, { depth: .22, eaves: y1 }); slab(f, -H, H, y0 - .2, y0, -.1, out, trim, fine ? 'flrtu' : 'ft'); if (fine) slab(f, -H + .16, H - .16, y0 - .32, y0 - .2, -.1, out - .17, trim, 'flru');
    for (const s of S) {
      const run = (lo, hi, w) => m.sheet(f, [[s * H, tip(H) + lo, w], [0, tip(0) + lo, w], [0, tip(0) + hi, w], [s * H, tip(H) + hi, w]], trim, [0, 0, 1], none), soffit = (lo, w0, w1) => m.sheet(f, [[s * H, tip(H) + lo, w1], [0, tip(0) + lo, w1], [0, tip(0) + lo, w0], [s * H, tip(H) + lo, w0]], trim, [-s, -1, 0]);
      run(.1, t, out); if (fine) { run(-.03, .1, out - .17); soffit(.1, out - .17, out); soffit(-.03, 0, out - .17); } m.sheet(f, [[s * H, tip(H) + t, out], [0, tip(0) + t, out], [0, tip(0) + t, back], [s * H, tip(H) + t, back]], roof, [s * k, 1, 0]); m.sheet(f, [[s * H, y0 - .2, out], [s * H, y0 - .2, back], [s * H, tip(H) + t, back], [s * H, tip(H) + t, out]], trim, [s, 0, 0], none);
    }
  };

  const F = face(0, wall, 0, 1), P = face(0, beam, 0, 1);
  // ── 가운데 채: 창 다섯 줄, 가파른 박공지붕, 양 끝의 돌 덮개.
  storeys(F, -half, half, 8.8, [-7.28, -3.36, 0, 3.36, 7.28], { h: .89, up: [4.95, 7.3], low: [1.24, 3.43], door: [.88, 3.5], pair: true });
  for (const s of S) { frieze(F, ...sort(s * 5.4, s * 9.3), 8.3, 8.8, 7.63); slab(F, ...sort(s * 5.2, s * half), 8.8, 9.12, -.2, .43, trim); }
  frieze(F, -5.4, 5.4, 7.66, 8.24); if (fine) for (const [x, z] of [[-9.05, 6.72], [9.05, 6.72], [-5.27, 6.72]]) m.box(x - .06, x + .06, under, 8.9, z, z + .12, trim, 'flr', none);
  for (const [z, y, n] of [[wall + .43, 9.12, 1], [rear - .3, 9, -1]]) m.poly([[-half, y, z], [half, y, z], [half, ridge, 0], [-half, ridge, 0]], roof, [0, 1, n], { eaves: ridge });
  for (const s of S) {
    const E = face(s * (half + .45), 0, s, 0), U = z => -s * z, front = [U(wall + .3), 9.35], top = [U(0), ridge + .3], back = [U(rear - .1), 9.2], low = [[U(wall), 7.5], [U(rear), 7.5]]; m.plate(E, s > 0 ? [low[0], low[1], back, top, front] : [low[1], low[0], front, top, back], [], 0, brick, { eaves: ridge });
    for (const [a, b] of [[front, top], [back, top]]) { const q = (p, d, w) => [p[0], p[1] + d, w]; m.sheet(E, [q(a, .18, .06), q(b, .18, .06), q(b, .18, -.5), q(a, .18, -.5)], coping, [0, 1, 0]); m.sheet(E, [q(a, -.24, .06), q(b, -.24, .06), q(b, .18, .06), q(a, .18, .06)], trim, [0, 0, 1], none); if (fine) m.sheet(E, [q(a, -.5, -.5), q(b, -.5, -.5), q(b, .18, -.5), q(a, .18, -.5)], trim, [0, 0, -1], none); }
    m.box(...sort(s * (half - .06), s * (half + .52)), 8.8, 9.69, wall - .1, wall + .46, trim, fine ? 'fblrtu' : 'flrt', none);
  }
  m.sheet(face(0, rear, 0, -1), rect(-half, half, under, 9).map(([u, y]) => [u, y, 0]), brick, [0, 0, 1], { eaves: 9 });
  // 문: 돌 문틀, 위 광창과 유리문, 등, 나무색 간판.
  const w = fine ? -.22 : .05; leaf(F, rect(-.88, .88, deck, 3.5), w, '#3b3127', matte); for (const s of S) slab(F, ...sort(s * .88, s * 1.24), deck, 4.06, 0, .13, pale, fine ? 'flr' : 'f'); slab(F, -.88, .88, 3.5, 4.06, 0, .13, pale, 'fu'); slab(F, -1.24, 1.24, 4.06, 4.15, 0, .18, pale);
  const copper = '#b06a3a'; if (fine) {
    for (const s of S) { bar(F, ...sort(s * .8, s * .88), deck, 3.5, w + .1); bar(F, 0, s * .8, 2.9, 2.98, w + .1); leaf(F, rect(...sort(s * .06, s * .78), 3, 3.42), w + .08, '#8d7550'); leaf(F, rect(...sort(s * .04, s * .78), .6, 2.86), w + .08, '#5c5546'); } bar(F, -.88, .88, 3.42, 3.5, w + .1); bar(F, -.05, .05, 2.98, 3.42, w + .1); bar(F, -.03, .03, deck, 2.9, w + .1);
    for (const [y, d, c] of [[3.82, [.04, .2, .04], dark], [3.76, [.22, .05, .22], dark], [3.63, [.14, .2, .14], '#c5bfa8'], [3.5, [.06, .07, .06], dark]]) m.bar(F, 0, y, .25, d, c, { rough: .5, metal: .4 });
    m.bar(F, 0, 4.44, .17, [2.58, .56, .1], copper, { rough: .6, metal: .2 }); write(F, 'Jeongdong1928', 4.48, .155, .225, 1.22); write(F, 'Art Center', 4.26, .155, .225, .79);
  } else leaf(F, rect(-1.29, 1.29, 4.15, 4.73), .2, copper, matte);

  // ── 현관: 돌기둥 넷, 큰 돌 들보와 두 켜의 다듬은 돌, 박공과 머릿돌, 단과 계단.
  for (const x of [-4.5, -1.89, 1.89, 4.5]) {
    const c = [x, beam - .42], n = fine ? 16 : 6; m.box(x - .5, x + .5, deck, .82, c[1] - .5, c[1] + .5, stone, 'fblrt', none);
    turned(m, c, fine ? [[.46, .82], [.49, .89], [.46, .97], [.4, 1], [.38, 1.05], [.365, 3], [.285, 7.22], [.325, 7.25], [.325, 7.33], [.285, 7.36], [.285, 7.62], [.31, 7.66], [.44, 7.93]] : [[.42, .82], [.38, 1.05], [.285, 7.4], [.44, 7.93]], n, stone, { eaves: null, smooth: true });
    if (fine) m.box(x - .47, x + .47, 7.93, 8.02, c[1] - .47, c[1] + .47, stone, 'fblru', none); m.box(x - .52, x + .52, fine ? 8.02 : 7.93, 8.22, c[1] - .52, c[1] + .52, stone, fine ? 'fblru' : 'fblr', none);
  }
  m.box(-4.86, 4.86, 8.22, 9.36, wall, beam, stone, 'flr', none); m.poly([[-4.86, 8.22, wall], [4.86, 8.22, wall], [4.86, 8.22, beam], [-4.86, 8.22, beam]], m.finish('stucco', '#fff8e4', .2, .3), [0, -1, 0]);
  if (fine) for (const [f, a, b] of [[P, -4.86, 4.86], ...S.map(s => [face(s * 4.86, (wall + beam) / 2, s, 0), -.9, .9])]) { for (const y of [8.64, 8.98]) bar(f, a, b, y - .008, y + .008, .008, joint); for (let i = 0; i < 2; i++) for (let u = a + (i ? .4 : .8); u < b - .2; u += .81) bar(f, u - .008, u + .008, 8.64 + i * .34, 8.98 + i * .34, .008, joint); }
  pediment(P, 4.86, 9.6, 12.3, -(beam - 2.2)); slab(P, -1.01, 1.01, 10.04, 11.02, -.05, .07, pale);
  if (fine) { write(P, '校學官士軍世救', 10.46, .235, .08, 1.9); write(P, '1928', 10.16, .2, .08, .56); m.bar(P, 0, 14.95, -.2, [.07, 4.6, .07], '#565a5a', { rough: .4, metal: .6 }); }
  m.box(-4.97, 4.97, under, deck, wall, 9, stone, 'flrt', none); for (let i = 0; i < 4; i++) m.box(-2.38, 2.38, under, deck - .17 * (i + 1), 9, 9.3 + i * .3, stone, fine ? 'ft' : 'f', none); for (const s of S) { const x = s * 2.38, X = s * 2.98; m.poly([[x, deck, 9], [X, deck, 9], [X, -.12, 10.2], [x, -.12, 10.2]], stone, [0, 1, .5]); m.poly([[x, under, 10.2], [X, under, 10.2], [X, -.12, 10.2], [x, -.12, 10.2]], stone, [0, 0, 1]); for (const e of fine ? [x, X] : [X]) m.poly([[e, under, 9], [e, under, 10.2], [e, -.12, 10.2], [e, deck, 9]], stone, [e === X ? s : -s, 0, 0]); }

  // ── 날개채 둘: 길 쪽 박공에 둥근 창, 위층 창 셋, 작은 박공을 얹은 문. 옆벽과 뒷벽은 사진이 없어 벽돌 벽만 둔다.
  for (const s of S) {
    const x = s * 14.02, h = 4.6, z0 = -16.6, f = face(x, wing, 0, 1), eye = circle(0, 9.6, .46, fine ? 20 : 8); storeys(f, -h, h, 7.55, [-2.95, 0, 2.95], { h: .59, up: [4.9, 7.25], low: [1.1, 3.41], door: [.58, 3.36] }); frieze(f, -h, h, 7.48, 8.04); m.sheet(f, rect(-h, h, 7.55, 8.35).map(([u, y]) => [u, y, 0]), brick); pediment(f, h, 8.36, 10.75, z0 - wing, eye);
    leaf(f, eye, fine ? -.16 : .05); if (fine) { leaf(f, [...circle(0, 9.6, .47, 20), ...[...circle(0, 9.6, .47, 20)].slice(0, 1)], -.17); bar(f, -.47, .47, 9.58, 9.62, -.12); bar(f, -.02, .02, 9.13, 10.07, -.12); }
    // 문과 까치발 위의 작은 박공.
    const v = fine ? -.18 : .05; leaf(f, rect(-.58, .58, deck, 3.36), v, '#3d322d', matte); for (const t of S) slab(f, ...sort(t * .58, t * .84), .3, 3.62, 0, .15, pale, fine ? 'flr' : 'f'); slab(f, -.58, .58, 3.36, 3.62, 0, .15, pale, 'fu');
    if (fine) { leaf(f, rect(-.5, .5, 2.72, 3.28), v + .05, '#8b8f88'); bar(f, -.02, .02, 2.72, 3.28, v + .07); for (const [a, b] of [[.75, 1.5], [1.65, 2.5]]) for (const t of S) leaf(f, rect(...sort(t * .08, t * .46), a, b), v + .04, '#4c403a', matte); for (const t of S) { slab(f, ...sort(t * .86, t * 1.06), 3.36, 3.62, 0, .42, pale, 'flru'); slab(f, ...sort(t * .88, t * 1.04), 3.16, 3.36, 0, .24, pale, 'flru'); } }
    slab(f, -1.3, 1.3, 3.62, 3.72, 0, .5, pale, fine ? 'flru' : 'f'); slab(f, -1.38, 1.38, 3.72, 3.84, 0, .58, pale); m.sheet(f, [[-1.36, 3.82, .3], [1.36, 3.82, .3], [0, 4.48, .3]], pale, [0, 0, 1], none);
    for (const t of S) { const q = (u, y, z) => [t * u, y, z]; m.sheet(f, [q(1.38, 3.84, .58), q(0, 4.44, .58), q(0, 4.6, .58), q(1.38, 4, .58)], pale, [0, 0, 1], none); m.sheet(f, [q(1.38, 4, .58), q(0, 4.6, .58), q(0, 4.6, 0), q(1.38, 4, 0)], pale, [t * .4, 1, 0]); if (fine) { m.sheet(f, [q(1.38, 3.84, .58), q(0, 4.44, .58), q(0, 4.44, .3), q(1.38, 3.84, .3)], pale, [-t * .4, -1, 0]); m.sheet(f, [q(1.38, 3.84, 0), q(1.38, 3.84, .58), q(1.38, 4, .58), q(1.38, 4, 0)], pale, [t, 0, 0], none); } }
    if (fine) for (const [y, d, c] of [[3.52, [.2, .05, .2], dark], [3.4, [.13, .18, .13], '#c5bfa8'], [3.62, [.04, .16, .04], dark]]) m.bar(f, .12, y, .34, d, c, { rough: .5, metal: .4 });
    m.box(x - h, x + h, .3, 8.35, z0, wing, brick, 'lr', { eaves: 8.3 }); m.box(x - h - .1, x + h + .1, under, .58, z0 - .1, wing, stone, 'blrt', none); const B = face(x, z0, 0, -1); m.sheet(B, [[-h, .3, 0], [h, .3, 0], [h, 8.73, 0], [0, 11.12, 0], [-h, 8.73, 0]], brick, [0, 0, 1], { eaves: 10 }); for (const t of S) m.sheet(B, [[t * h, 8.16, 0], [t * 4.96, 8.16, 0], [t * 4.96, 8.54, 0], [t * h, 8.73, 0]], trim, [0, 0, 1], none); for (const t of S) m.box(...sort(x + t * h, x + t * (h + .07)), 7.48, 8.04, z0, wing, white, 'lru', none); m.box(x - 1, x + 1, under, deck - .1, wing, wing + .7, stone, 'flrt', none);
  }
  // 뒤쪽의 낮은 채.
  m.box(-4.1, 4.5, under, 5, -14.7, rear, brick, 'blr', { eaves: 5 }); m.floor([[-4.2, -14.8], [4.6, -14.8], [4.6, rear], [-4.2, rear]], 5.05, roof);
  return m.build('구세군중앙회관');

  /** 글자 한 줄을 너비 wide에 맞춰 가운데에 새긴다. */
  function write(f, text, y, size, w, wide) {
    const probe = { parts: { texts: undefined, flat() {} }, leaf() {}, place: p => p, on: () => [0, 0, 0] }, set = gap => ({ thick: .13, gap, finish: matte, strokes: plaque }), bare = letters(probe, f, text, 0, 0, 0, size, dark, set(0)), gap = (wide - bare) / (text.length - 1) / size; letters(m, f, text, -wide / 2, y, w + .01, size, '#3a3531', set(gap));
  }
}
