// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#천도교-중앙대교당)
// 천도교 중앙대교당(1921): 붉은 벽돌과 화강석으로 지은 예배당. 앞에는 양쪽 날개를 단 2층 앞채와 높은 탑이 서고, 뒤로 기둥 일곱이 늘어선 긴 예배당이 이어진다.
// 원점은 대조표 윤곽의 가운데이고 남쪽 정면이 +z다. 높이 0은 앞마당이다. 정면·남동쪽·동쪽·서쪽에서 찍은 사진 네 장의 카메라를 한꺼번에 풀어 높이와 자리를 쟀다.
import { Mason, face } from '../mason.js';
import { circle, opening } from '../gothic.js';
import { letters } from '../letters.js';
import { plaque } from './plaque.js';
import { ball, spun, turned } from './round-parts.js';

const S = [-1, 1], half = 10.42, front = 18.3, back = 11, mid = 14.65, cz = 15.03, shaft = 3.31, zt = cz + shaft, hall = 9, rear = -14, floor = .64;
const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]], loop = p => [...p, p[0]];

export function cheondogyoTemple(lib, options) {
  const m = new Mason(lib, options), { fine } = m, k = fine ? 6 : 2;
  const brick = m.finish('brick', '#a5705a', .25, .3), cream = m.finish('stucco', '#d6cbb4', .25, .3), stone = m.finish('stone-large', '#cfc4ae', .3, .45), roof = m.finish('metal-roof', '#b3b8ba', .2, .3), dome = m.finish('concrete', '#5f5149', .3, .4), gutter = m.finish('concrete', '#a3a5a3', .3, .35), lead = m.finish('concrete', '#7f8180', .3, .4);
  const matte = { rough: .9, metal: 0 }, glass = { rough: .2, metal: .3, glow: .1 }, white = '#e9e8e2', pane = '#59666b', tan = '#d3c8b1', red = '#96604c', iron = '#2b2a29';
  const leaf = (f, path, w, color = pane, finish = glass) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), sheet = (f, path, w, finish, eaves = 11) => m.sheet(f, path.map(([u, y]) => [u, y, w]), finish, [0, 0, 1], { eaves });
  const bar = (f, u0, u1, y0, y1, w, color = white) => leaf(f, rect(u0, u1, y0, y1), w, color, { rough: .7, metal: 0 }), ring = (f, u, y, r, t, w, color = white, n = 12) => { const a = loop(circle(u, y, r, n)), b = loop(circle(u, y, r - t, n)); for (let i = 1; i < a.length; i++) m.leaf(f, [[...a[i - 1], w], [...a[i], w], [...b[i], w], [...b[i - 1], w]], color, { rough: .7, metal: 0 }); };

  // ── 되풀이되는 부위.
  /** 홍예: 벽돌 사이에 흰 돌이 하나씩 끼인 아치 띠와 시작점의 가로돌. */
  const hood = (f, u, h, spring, w = .03, reach = .42) => {
    if (!fine) { sheet(f, opening(u, h + reach * .6, spring - .3, spring, h + reach * .6, 2).toReversed(), w - .02, cream); return; }
    const at = (a, r) => [u + Math.cos(a) * r, spring + Math.sin(a) * r, w]; for (let i = 0; i < 6; i++) { const a = Math.PI * (2 * i + .5) / 11, b = a + Math.PI / 11; m.sheet(f, [at(a, h), at(a, h + reach), at(b, h + reach), at(b, h)], cream); }
    for (const s of S) m.slab(f, ...[u + s * h, u + s * (h + reach + .02)].sort((p, q) => p - q), spring - .42, spring - .2, 0, w, cream, 'f');
  };
  /** 반원 머리 창: 둥근 살이 든 반달과 칸살. back은 유리의 깊이. */
  const arched = (f, u, h, y0, spring, deep, rows = [.36, .68], disc = true) => {
    const w = fine ? -deep : .05; leaf(f, opening(u, h, y0, spring, h, fine ? 5 : 2), w); if (!fine) return; const o = opening(u, h, y0, spring, h, 5), i = opening(u, h - .1, y0, spring, h - .1, 5);
    for (let j = 1; j < o.length; j++) m.leaf(f, [[...o[j - 1], w + .05], [...o[j], w + .05], [...i[j], w + .05], [...i[j - 1], w + .05]], white, { rough: .7, metal: 0 });
    bar(f, u - .035, u + .035, y0, spring + (disc ? 0 : h), w + .04); bar(f, u - h, u + h, spring - .06, spring + .05, w + .05); bar(f, u - h, u + h, y0, y0 + .08, w + .05); for (const t of rows) bar(f, u - h, u + h, y0 + (spring - y0) * t - .02, y0 + (spring - y0) * t + .02, w + .03);
    if (disc) { ring(f, u, spring + h * .42, h * .5, .055, w + .05); bar(f, u - .02, u + .02, spring, spring + h * .9, w + .03); bar(f, u - h * .5, u + h * .5, spring + h * .4, spring + h * .44, w + .03); }
  };
  /** 창턱 아래의 돌림띠와 잔 이빨. */
  const sill = (f, a, b, y, w = .2) => { m.slab(f, a, b, y - .27, y, 0, w, cream, fine ? 'flrtu' : 'f', { eaves: null }); if (fine) { m.slab(f, a + .05, b - .05, y - .4, y - .27, 0, w * .45, cream, 'fu', { eaves: null }); const n = Math.round((b - a) / .2); for (let i = 0; i < n; i++) leaf(f, rect(a + .08 + i * (b - a - .1) / n, a + .15 + i * (b - a - .1) / n, y - .39, y - .28), w * .45 + .01, '#6d6456', matte); } };
  /** 화강석 밑단: 위쪽 비탈 아래 두툼한 둥근 띠 둘이 겹친다. turn은 모서리에서 옆으로 더 나가는 쪽. */
  const base = (f, a, b, [l, r] = [1, 1]) => {
    const p = fine ? [[0, 1.92], [.1, 1.86], [.12, 1.72], [.3, 1.62], [.38, 1.38], [.32, 1.12], [.16, .98], [.18, .9], [.42, .8], [.5, .56], [.42, .33], [.26, .26], [.26, -1.2]] : [[0, 1.92], [.36, 1.4], [.36, -1.2]];
    for (let i = 1; i < p.length; i++) { const [w0, y0] = p[i], [w1, y1] = p[i - 1]; m.sheet(f, [[a - l * w0, y0, w0], [b + r * w0, y0, w0], [b + r * w1, y1, w1], [a - l * w1, y1, w1]], stone, [0, w1 < w0 ? .4 : -.4, 1], { eaves: null }); }
  };
  const rectWindow = (f, u, h, y0, y1, w) => { leaf(f, rect(u - h, u + h, y0, y1), fine ? w : .05); if (!fine) return; for (const [a, b, c, d] of [[-h, -h + .07, y0, y1], [h - .07, h, y0, y1], [-h, h, y0, y0 + .07], [-h, h, y1 - .07, y1], [-.04, .04, y0, y1], [-h, h, y1 - .55, y1 - .47], [-h, h, (y0 + y1 - .5) / 2 - .02, (y0 + y1 - .5) / 2 + .02]]) bar(f, u + a, u + b, c, d, w + .04); };

  const F = face(0, front, 0, 1), T = face(0, zt, 0, 1);
  wings(); shaftBody(); piers(); portal(); belfry(); prayerHall();
  return m.build('천도교 중앙대교당');

  /** 앞채의 양쪽 날개: 위층 반원창, 아래층 네모창, 처마의 아치 띠, 옆 박공벽. */
  function wings() {
    for (const s of S) {
      const X = (a, b) => [s * a, s * b].sort((p, q) => p - q), up = [5.5, 7.9], outline = [[2.6, .8], [half, .8], [half, 10.5], [9.24, 10.5], [9.24, 10], [2.6, 10]].map(([u, y]) => [s * u, y]); if (s < 0) outline.reverse();
      m.plate(F, outline, fine ? [...up.map(u => opening(s * u, .53, 5.88, 7.78, .53, 5)), ...up.map(u => rect(s * u - .56, s * u + .56, 2.05, 3.76).toReversed())] : [], 0, brick, { depth: .25, eaves: 10 });
      for (const u of up) { arched(F, s * u, .53, 5.88, 7.78, .25); hood(F, s * u, .53, 7.78); rectWindow(F, s * u, .56, 2.05, 3.76, -.25); if (fine) for (const [a, b] of [[-.62, -.36], [-.13, .13], [.36, .62]]) m.sheet(F, [[s * u + a, 3.78, .03], [s * u + b, 3.78, .03], [s * u + b * 1.22, 4.14, .03], [s * u + a * 1.22, 4.14, .03]], cream); }
      sill(F, ...X(4.07, 9.2), 5.88); base(F, ...X(4.2, half), s > 0 ? [0, 1] : [1, 0]);
      // 처마: 작은 아치가 잇닿은 흰 띠, 그 위의 돌림띠와 회색 물받이.
      if (fine) { const n = 11, [a, b] = X(4.07, 9.24), d = (b - a) / n, arches = Array.from({ length: n }, (_, i) => { const c = a + (i + .5) * d; return [[c - .14, 9.45], [c - .14, 9.62], [c - .08, 9.73], [c, 9.77], [c + .08, 9.73], [c + .14, 9.62], [c + .14, 9.45]]; }).flat(); m.plate(F, [[a, 9.45], ...arches, [b, 9.45], [b, 9.95], [a, 9.95]], [], .12, cream, { eaves: null }); m.slab(F, a, b, 9.45, 9.46, 0, .12, cream, 'u', { eaves: null }); }
      m.slab(F, ...X(4.07, 9.24), 9.92, 10.18, 0, .24, cream, 'fu', { eaves: null }); m.slab(F, ...X(4.07, 9.24), 10.18, 10.52, 0, .4, gutter, 'fut', { eaves: null });
      // 끝 기둥벽: 흰 띠 둘과 덮개돌.
      const P = X(9.24, half); m.slab(F, ...P, 10, 10.5, -.7, 0, brick, s > 0 ? 'l' : 'r'); m.slab(F, P[0] - .1, P[1] + .1, 10.48, 10.78, -.75, .12, cream, fine ? 'flrtu' : 'flrt', { eaves: null });
      const E = face(s * half, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q), gable = [[front, .8], [back, .8], [back, 10.5], [11.7, 10.5], [mid, 12.38], [17.6, 10.5], [front, 10.5]].map(([z, y]) => [U(z), y]); if (s > 0) ; else gable.reverse();
      m.plate(E, gable, fine ? [...[15.75, 13.55].map(z => opening(U(z), .53, 5.88, 7.93, .53, 5)), opening(U(13.2), .5, 2.05, 3.1, .5, 5), rect(U(mid) - .13, U(mid) + .13, 10.5, 11.9).toReversed()] : [], 0, brick, { depth: .25, eaves: 11 });
      for (const z of [15.75, 13.55]) { arched(E, U(z), .53, 5.88, 7.93, .25); hood(E, U(z), .53, 7.93); if (fine) sill(E, U(z) - .85, U(z) + .85, 5.88, .16); }
      arched(E, U(13.2), .5, 2.05, 3.1, .25, [.5]); hood(E, U(13.2), .5, 3.1); leaf(E, rect(U(mid) - .13, U(mid) + .13, 10.5, 11.9), fine ? -.2 : .04, '#3a3532', matte); base(E, ...span(back, front), [1, 1]);
      if (fine) for (const y of [9.95, 9.42]) { for (const [a, b] of [[17.72, front], [back, 11.58]]) m.slab(E, ...span(a, b), y, y + .18, 0, .03, cream, 'f'); m.slab(F, ...P, y, y + .18, 0, .03, cream, 'f'); }
      const cope = [[front + .12, 10.5], [17.55, 10.5], [mid, 12.38], [11.75, 10.5], [back - .12, 10.5]].map(([z, y]) => [z, y]); for (let i = 1; i < cope.length; i++) { const [[za, ya], [zb, yb]] = [cope[i - 1], cope[i]], t = .28, q = (z, y, w) => [U(z), y, w]; m.sheet(E, [q(za, ya, .1), q(zb, yb, .1), q(zb, yb + t, .1), q(za, ya + t, .1)], cream, [0, 0, 1], { eaves: null }); m.sheet(E, [q(za, ya + t, .1), q(zb, yb + t, .1), q(zb, yb + t, -.45), q(za, ya + t, -.45)], cream, [0, 1, 0]); if (fine) { m.sheet(E, [q(za, ya, .1), q(zb, yb, .1), q(zb, yb, 0), q(za, ya, 0)], cream, [0, -1, 0]); m.sheet(E, [q(za, ya - .5, -.45), q(zb, yb - .5, -.45), q(zb, yb + t, -.45), q(za, ya + t, -.45)], brick, [0, 0, -1]); } }
      const x0 = s * 2.6, x1 = s * (half - .4); m.poly([[x0, 10.52, front + .38], [x1, 10.52, front + .38], [x1, 12.42, mid], [x0, 12.42, mid]], roof, [0, 1, .6]); m.poly([[x0, 10.42, back - .3], [x1, 10.42, back - .3], [x1, 12.42, mid], [x0, 12.42, mid]], roof, [0, 1, -.6]);
      if (fine) for (const dx of [-.28, .28]) spun(m, [s * 9.75 + dx, 17.9], [[.1, 10.7], [.1, 11.5], [.14, 11.5], [.14, 11.66], [.02, 11.7]], 6, '#4a4b4a', matte);
    }
    m.sheet(face(0, back, 0, -1), rect(-half, half, .8, 10.5).map(([u, y]) => [u, y, 0]), brick, [0, 0, 1], { eaves: 10.5 }); for (const s of S) base(face(0, back, 0, -1), ...[s * hall, s * half].sort((a, b) => a - b), s > 0 ? [0, 1] : [1, 0]);
  }

  /** 탑 몸체: 네 면에 큰 반원 아치창, 어깨는 층층이 낮아졌다가 가운데에서 다시 올라온다. */
  function shaftBody() {
    const steps = [[2.58, 1.78, 19.6], [1.78, 1.17, 18.82], [1.17, .5, 18.08], [.5, -.5, 18.8]], crown = [[shaft, 17.25], [2.58, 17.25], ...steps.slice(0, 3).flatMap(([a, b, y]) => [[a, y], [b, y]]), [.5, 18.8]], top = [...crown, ...crown.toReversed().map(([u, y]) => [-u, y])];
    for (const [i, [nx, nz]] of [[0, 1], [1, 0], [0, -1], [-1, 0]].entries()) {
      const f = face(nx * shaft, cz + nz * shaft, nx, nz), y0 = i ? 10 : 5.9, hole = opening(0, 1.8, y0, 15.2, 1.8, k), path = fine ? [[-shaft, y0], ...hole, [shaft, y0], ...top] : [[-shaft, y0], [shaft, y0], [shaft, 17.25], [2.58, 17.25], [2.58, 19.3], [-2.58, 19.3], [-2.58, 17.25], [-shaft, 17.25]];
      m.plate(f, path, [], 0, brick, { eaves: 19.6 }); bigWindow(f); m.slab(f, -2.58, 2.58, 17.25, fine ? 18.08 : 19.3, -.82, 0, brick, 'lr'); m.slab(f, -2.58, 2.58, 17.3, fine ? 18.08 : 19.3, -.82, 0, cream, 't'); for (const s of S) m.slab(f, ...[s * 2.58, s * shaft].sort((a, b) => a - b), 17, 17.25, -.73, 0, cream, 't');
      if (!fine) continue;
      for (const s of S) { for (const [a, b, y] of steps.slice(0, 2)) { const [u, v] = [s * a, s * b].sort((p, q) => p - q); m.slab(f, u, v, 18.08, y, -.82, 0, brick, 'lr'); m.slab(f, u - .03, v + .03, y - .16, y, -.82, .05, cream, 'flrtu', { eaves: null }); } const [u, v] = [s * 1.17, s * .5].sort((p, q) => p - q); m.slab(f, u, v, 17.96, 18.08, -.82, .05, cream, 'ft', { eaves: null }); spun(m, ball0(f, s * 2.18), ball(19.76, .22, -35, 90, 4), 8, tan, matte); m.slab(f, ...[s * 2.55, s * (shaft + .05)].sort((p, q) => p - q), 17.12, 17.28, -.76, .05, cream, 'flrtu', { eaves: null }); m.slab(f, s * 3.01 - .1, s * 3.01 + .1, 16.66, 17.12, 0, .04, cream, 'flr', { eaves: null }); }
      m.slab(f, -.5, .5, 18.08, 18.8, -.82, 0, brick, 'lr'); m.slab(f, -.53, .53, 18.66, 18.8, -.82, .05, cream, 'flrtu', { eaves: null });
      // 큰 창 아래: 바둑판 띠, 앞면만 쌍창과 흰 띠, 네모난 큰 창까지 이어진다. 양옆 벽돌은 네 번 꺾여 들어간다.
      const deep = -.42, in0 = 1.26; for (const s of S) for (let j = 0; j < 4; j++) { const a = s * (1.8 - j * .135), b = s * (1.8 - (j + 1) * .135), w0 = -j * .105, w1 = w0 - .105; m.sheet(f, [[a, y0, w0], [a, 13.2, w0], [a, 13.2, w1], [a, y0, w1]], brick, [-s, 0, 0], { shade: .86 }); m.sheet(f, [[a, y0, w1], [b, y0, w1], [b, 13.2, w1], [a, 13.2, w1]], brick, [0, 0, 1]); }
      const holes = i ? [] : [...[-.55, .55].map(u => opening(u, .4, 10.56, 11.84, .4, 5)), rect(-1.24, 1.24, 5.95, 8.52).toReversed()]; m.plate(f, rect(-in0, in0, y0, 13), holes, deep, brick, { depth: .2, eaves: 13 });
      m.sheet(f, rect(-in0, in0, 12.3, 13).map(([u, y]) => [u, y, deep + .02]), cream); for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) { const u = -in0 + .126 + c * .252, y = 12.42 + r * .25; leaf(f, [[u - .12, y], [u, y - .12], [u + .12, y], [u, y + .12]], deep + .03, red, matte); }
    }
    if (!fine) { for (const u of [-.55, .55]) leaf(T, opening(u, .4, 10.56, 11.84, .4, 1), .04, '#4a5458'); leaf(T, rect(-1.24, 1.24, 5.95, 8.52), .04, '#7f888a'); for (const [a, b] of [[10.3, 10.56], [9.78, 10], [9.19, 9.41], [8.56, 8.82]]) leaf(T, rect(-1.26, 1.26, a, b), .04, tan, matte); return; }
    const D = -.42; for (const u of [-.55, .55]) { arched(T, u, .4, 10.56, 11.84, .62, [.5], false); hood(T, u, .4, 11.84, D + .03, .24); } for (const [a, b] of [[10.3, 10.56], [9.78, 10], [9.19, 9.41], [8.56, 8.82]]) m.slab(T, -1.26, 1.26, a, b, D, D + .05, cream, 'fut', { eaves: null });
    const w = D - .2; leaf(T, rect(-1.24, 1.24, 5.95, 8.52), w); for (const [a, b, c, d] of [[-1.24, -1.14, 5.95, 8.52], [1.14, 1.24, 5.95, 8.52], [-1.24, 1.24, 8.42, 8.52], [-1.24, 1.24, 7.52, 7.66], [-.08, .08, 5.95, 8.52], [-.67, -.6, 5.95, 7.55], [.6, .67, 5.95, 7.55], [-1.24, 1.24, 6.52, 6.56], [-1.24, 1.24, 7.02, 7.06], [-1.24, 1.24, 5.95, 6.02]]) bar(T, a, b, c, d, w + .05); for (const u of [-.87, -.5, .5, .87]) bar(T, u - .015, u + .015, 7.66, 8.42, w + .03);
  }
  /** 어깨 기둥 위 돌공의 자리. */
  function ball0(f, u) { const [x, , z] = m.on(f, u, 0, -.22); return [x, z]; }

  /** 큰 반원창: 돌 테 두 겹과 비스듬한 안벽, 고리와 작은 동그라미가 도는 흰 창살. */
  function bigWindow(f) {
    const w = fine ? -.5 : .05, y0 = 13.2, spring = 14.8, path = (h, y = y0) => opening(0, h, y, 15.2 - (1.8 - h) * .32, h, k);
    if (!fine) { sheet(f, opening(0, 1.8, 13.1, 15.2, 1.8, 3).toReversed(), .03, cream); leaf(f, opening(0, 1.2, 13.2, spring, 1.2, 3), .06, '#7c898c'); return; }
    m.band(f, path(1.8, 13.4), .05, path(1.52, 13.4), .05, cream, { eaves: null }); m.edge(f, path(1.8, 13.4), .05, 0, cream, false, false); m.edge(f, path(1.52, 13.4), .05, -.06, cream, false, true); m.band(f, path(1.52, 13.4), -.06, path(1.45, 13.4), -.06, lead, { eaves: null }); m.band(f, path(1.45), -.02, path(1.14), w + .02, cream, { eaves: null });
    for (const s of S) for (let i = 0; i < 4; i++) m.slab(f, ...[s * (1.2 + i * .15), s * (1.35 + i * .15)].sort((a, b) => a - b), 12.76 + i * .16, 13.42, -.45, .05, cream, 'flru', { eaves: null });
    m.slab(f, -1.22, 1.22, 13, 13.22, w, -.22, cream, 'fut', { eaves: null }); leaf(f, path(1.14), w); const y = 14.95, W = w + .04;
    if (f.nz < 0) return; // 뒷면 창은 사진이 없어 창살 무늬를 비워 둔다.
    ring(f, 0, y, .72, .06, W, white, 18); ring(f, 0, y, .22, .05, W, white, 10); for (const [a, b, c, d] of [[-.72, -.2, y - .03, y + .03], [.2, .72, y - .03, y + .03], [-.03, .03, y + .2, y + 1.1], [-.03, .03, y0, y - .2], [-1.13, 1.13, y - .78, y - .71], [-.75, -.69, y0, y], [.69, .75, y0, y]]) bar(f, a, b, c, d, W - .01);
    for (const [u, v] of [[-.94, 13.5], [-.94, 14.0], [-.94, 14.55], [-.92, 15.08], [-.67, 15.54], [-.24, 15.82]]) for (const s of S) ring(f, s * u, v, .19, .045, W, white, 8);
  }

  /** 문 양옆의 둥근 머리 기둥벽: 돌판에 동그라미를 세로로 겹쳐 새겼다. 아래는 화강석 기둥과 두 단의 받침돌, 쇠등. */
  function piers() {
    const f = face(0, 19.26, 0, 1);
    for (const s of S) {
      const c = s * 3.335, top = opening(c, .735, 5.86, 11.6, .735, fine ? 7 : 3); m.sheet(f, top.toReversed().map(([u, y]) => [u, y, 0]), brick, [0, 0, 1], { eaves: 12.3 }); for (let i = 1; i < top.length; i++) { const [a, b] = [top[i - 1], top[i]]; m.sheet(f, [[...a, 0], [...b, 0], [...b, -2.2], [...a, -2.2]], brick, [(a[0] + b[0]) / 2 - c, Math.max(0, (a[1] + b[1]) / 2 - 11.6), 0], { eaves: 12.3 }); }
      sheet(f, opening(c, .54, 6.06, 11.4, .54, fine ? 6 : 2).toReversed(), .03, cream); m.block([s * 3.37 - .87, s * 3.37 + .87, 17.4, 19.44], -1.2, [s * 3.37 - .78, s * 3.37 + .78, 17.4, 19.3], 5.9, stone, 'flrt', { eaves: 5.9 });
      m.box(c - .82, c + .82, -1.2, 2.2, 19.2, 20.32, stone, 'flrt', { eaves: null }); m.box(c - .82, c + .82, -1.2, 1.07, 20.32, 21.16, stone, 'flrt', { eaves: null });
      if (!fine) { m.bar(f, c, 4, .5, [.5, 1.7, .4], iron, { rough: .6, metal: .5 }); continue; }
      const a = opening(c, .43, 6.06, 11.4, .43, 6), b = opening(c, .4, 6.06, 11.4, .4, 6); for (let i = 1; i < a.length; i++) m.leaf(f, [[...a[i - 1], .04], [...a[i], .04], [...b[i], .04], [...b[i - 1], .04]], '#8f8571', matte);
      for (let i = 0; i < 13; i++) { const y = 11.42 - i * .418; leaf(f, circle(c, y - .035, .215, 10), .042 + i * .0004, '#8f8571', matte); leaf(f, circle(c, y, .21, 10), .05 + i * .0004, '#ddd3bd', matte); }
      for (let i = 0; i < 6; i++) leaf(f, opening(c - .6 + i * .24, .05, 5.45, 5.72, .05, 2), .06, '#8f8571', matte);
      // 쇠등: 네잎 받침판, 팔, 네모난 등통과 좁은 밑통.
      const g = face(0, 19.36, 0, 1), dark = { rough: .55, metal: .5 }; for (const [u, y] of [[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]]) leaf(g, circle(c + u, 5.02 + y, .18, 8), .06, iron, dark); m.bar(g, c, 5.02, .22, [.07, .07, .4], iron, dark);
      m.bar(g, c, 4.6, .4, [.42, .1, .42], iron, dark); m.bar(g, c, 4.24, .4, [.48, .64, .48], iron, dark); m.bar(g, c, 3.64, .4, [.33, .58, .33], iron, dark); m.bar(g, c, 3.18, .4, [.2, .36, .2], iron, dark); for (const [q, d] of [[[0, 1], 0]]) leaf(g, rect(c - .15, c + .15, 4.02, 4.46), .645, '#8c8570', { rough: .4, metal: .2 });
    }
  }

  /** 화강석 문벽: 네 겹으로 물러나는 반원 아치문, 위의 네모 돋을돌 넷, 왼쪽의 세로 현판, 돌계단. */
  function portal() {
    const f = face(0, 18.9, 0, 1), at = i => opening(0, 1.95 - i * .178, floor, 2.5, 1.95 - i * .178, fine ? 7 : 3), y = 5.92;
    m.plate(f, fine ? [[-2.6, floor], ...at(0), [2.6, floor], [2.6, y], [-2.6, y]] : rect(-2.6, 2.6, floor, y), [], 0, stone, { eaves: y }); m.slab(f, -2.6, 2.6, floor, y, -1.1, 0, stone, 't');
    const w = fine ? -.72 : .03; leaf(f, opening(0, 1.24, floor, 2.5, 1.24, fine ? 7 : 3), w, '#231d1a', matte);
    for (let i = 0; i < 3; i++) m.box(-2.52, 2.52, -1.2, floor - .213 * i, 18, 19.9 + .4 * i, stone, fine ? 'ft' : i ? 'f' : 'ft', { eaves: null });
    if (!fine) return;
    for (let i = 0; i < 4; i++) { m.edge(f, at(i), -.18 * i, -.18 * (i + 1), stone, false, true); m.band(f, at(i), -.18 * (i + 1), at(i + 1), -.18 * (i + 1), stone, { eaves: null }); }
    for (const s of S) { bar(f, ...[s * .06, s * 1.2].sort((a, b) => a - b), floor, 2.9, w + .03, '#3b2c23'); for (const [a, b] of [[.85, 1.7], [1.85, 2.75]]) bar(f, s * .63 - .4, s * .63 + .4, a, b, w + .06, '#4d3a2d'); }
    for (const u of [-1.04, -.34, .36, 1.07]) m.slab(f, u - .22, u + .22, 5.02, 5.45, 0, .07, cream, 'flrtu', { eaves: null });
    m.bar(f, -2.26, 2.61, .05, [.32, 1.74, .07], '#a9713f', { rough: .8, metal: 0 }); for (const [i, char] of [...'天道敎中央大敎堂'].entries()) letters(m, f, char, -2.35, 3.24 - i * .2, .092, .165, '#2c1c14', { thick: .13, finish: { rough: .9, metal: 0 }, strokes: plaque });
  }

  /** 종루: 모서리 기둥 넷과 면마다 반원창 셋, 흰 띠로 나눈 벽돌 칸, 네모난 구리 돔과 청동 장식탑. */
  function belfry() {
    const h = 2.52, inn = 1.74, y0 = 17.25;
    for (const [nx, nz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const f = face(nx * h, cz + nz * h, nx, nz), w = fine ? -.2 : 0, holes = [-1.06, 0, 1.06].map(u => opening(u, .34, 19.5, 20.5, .34, 4)); m.plate(f, rect(-inn, inn, 18, 22.75), fine ? holes : [], w, brick, { depth: .22, eaves: 22.7 });
      for (const s of S) m.slab(f, ...[s * inn, s * h].sort((a, b) => a - b), y0, 22.95, w, 0, brick, s > 0 ? 'fl' : 'fr'); for (const [a, b] of [[22.76, 22.95], [22, 22.16]]) for (const s of S) m.slab(f, ...[s * (inn - .02), s * (h + .04)].sort((p, q) => p - q), a, b, w, .04, cream, fine ? 'flrtu' : 'f', { eaves: null });
      if (!fine) { for (const u of [-1.06, 0, 1.06]) leaf(f, opening(u, .36, 19.4, 20.5, .36, 1), .04, '#4a5458'); m.slab(f, -inn, inn, 21.82, 21.97, 0, .03, cream, 'f'); continue; }
      const c = w + .03; m.slab(f, -inn, inn, 22.58, 22.76, w, w + .1, cream, 'fut', { eaves: null }); m.slab(f, -inn, inn, 21.82, 21.97, w, c, cream, 'f', { eaves: null }); for (const u of [-1.63, -.55, .55, 1.63]) m.slab(f, u - .1, u + .1, 21.97, 22.58, w, c, cream, 'f', { eaves: null });
      // 흰 돌로 감싼 창 셋: 기둥과 물결치는 아치 머리.
      const crown = []; for (const u of [1.06, 0, -1.06]) for (let j = 0; j <= 6; j++) { const a = Math.PI * (.16 + .68 * j / 6); crown.push([u + Math.cos(a) * .61, 20.5 + Math.sin(a) * .61 + .1]); }
      m.plate(f, [[-1.7, 19.2], [1.7, 19.2], [1.7, 20.6], ...crown, [-1.7, 20.6]], holes, c + .04, cream, { depth: .07, eaves: null }); for (const u of [-1.06, 0, 1.06]) arched(f, u, .34, 19.5, 20.5, .38, [.7], false);
    }
    m.floor([[-h, cz - h], [h, cz - h], [h, cz + h], [-h, cz + h]], 22.74, cream); const q = Math.SQRT2; turned(m, [0, cz], (fine ? [[2.12, 22.72], [2.12, 23.3], [2.06, 23.75], [1.92, 24.25], [1.64, 24.76], [1.25, 25.15], [.85, 25.38], [.3, 25.5]] : [[2.12, 22.72], [2.06, 23.75], [1.64, 24.76], [.3, 25.5]]).map(([r, y]) => [r * q, y]), 4, dome, { turn: Math.PI / 4, eaves: null });
    const green = '#83a592', dark = '#48544e', bronze = { rough: .6, metal: .35 }, n = fine ? 12 : 6, c = [0, cz]; spun(m, c, [[.62, 25.35], [.56, 25.6], [.52, 27.05]], n, fine ? i => i % 2 ? dark : '#5f776b' : dark, bronze); spun(m, c, [[.52, 27.05], [.74, 27.15], [.76, 27.35], [.62, 27.5]], n, dark, bronze); spun(m, c, [[.62, 27.5], [.58, 27.9], [.42, 28.35], [.24, 28.65], [.235, 29.95]], n, green, bronze);
    spun(m, c, fine ? Array.from({ length: 6 }, (_, i) => [[.24, 29.95 + i * .18], [.3, 30.0 + i * .18], [.3, 30.08 + i * .18], [.24, 30.12 + i * .18]]).flat() : [[.28, 29.95], [.28, 31]], fine ? 10 : 6, dark, bronze); spun(m, c, [[.24, 31.02], [.36, 31.4], [.2, 31.5], [.02, 31.45]], fine ? 8 : 6, dark, bronze); m.bar(face(0, cz, 0, 1), 0, 32.2, 0, [fine ? .06 : .1, 1.5, fine ? .06 : .1], '#c9ced1', { rough: .5, metal: .5 });
  }

  /** 뒤쪽의 긴 예배당: 기둥 일곱과 그 사이의 긴 반원창, 뚫은 무늬의 난간, 둥근 환기탑, 뒤의 낮은 무대채. */
  function prayerHall() {
    const columns = Array.from({ length: 7 }, (_, i) => 8.2 - i * 3.6), top = 8.9, ridge = 11.1;
    for (const s of S) {
      const f = face(s * hall, 0, s, 0), U = z => -s * z, span = (a, b) => [U(a), U(b)].sort((p, q) => p - q), bays = columns.slice(1).map((z, i) => (z + columns[i]) / 2); m.plate(f, rect(...span(rear, back), .8, 8.2), fine ? bays.map(z => opening(U(z), .58, 2.15, 5.1, .58, 5)) : [], 0, brick, { depth: .3, eaves: 8 }); base(f, ...span(rear, back), s > 0 ? [0, 1] : [1, 0]);
      for (const z of bays) { arched(f, U(z), .58, 2.15, 5.1, .3, [.2, .4, .6, .8]); hood(f, U(z), .58, 5.1); if (fine) m.slab(f, U(z) - .68, U(z) + .68, 1.95, 2.15, 0, .16, stone, 'flrtu', { eaves: null }); }
      m.slab(f, ...span(rear, back), 7.9, 8.2, 0, .24, cream, fine ? 'fut' : 'ft', { eaves: null }); m.slab(f, ...span(rear, back), 8.2, top, -.25, .06, cream, 'ft', { eaves: null });
      for (const [i, z] of columns.entries()) { m.slab(f, U(z) - .36, U(z) + .36, .8, 9.1, 0, .38, brick, 'flr', { eaves: 9 }); m.slab(f, U(z) - .44, U(z) + .44, 9.05, 9.26, -.4, .46, cream, fine ? 'flrtu' : 'flrt', { eaves: null }); if (!fine) continue; for (const y of [8.62, 7.92]) m.slab(f, U(z) - .38, U(z) + .38, y, y + .2, 0, .41, cream, 'flr', { eaves: null }); m.slab(f, U(z) - .4, U(z) + .4, -1.2, 1.9, .1, .62, stone, 'flrt', { eaves: null });
        // 난간의 뚫은 무늬: 세로 틈과 가로 틈이 번갈아 놓인다.
        if (i < 6) for (let j = 0; j < 7; j++) { const u = U(z - 1.8) + (j - 3) * .38; if (j % 2) for (const y of [8.36, 8.54, 8.72]) leaf(f, rect(u - .14, u + .14, y - .03, y + .03), .075, '#5f574b', matte); else for (const d of [-.09, .09]) leaf(f, rect(u + d - .03, u + d + .03, 8.32, 8.78), .075, '#5f574b', matte); } }
      m.poly([[s * (hall - .15), top - .02, back], [s * (hall - .15), top - .02, rear], [0, ridge, rear], [0, ridge, back]], roof, [s * .25, 1, 0]);
    }
    const B = face(0, rear, 0, -1); m.plate(B, [[-hall, .8], [hall, .8], [hall, 9.05], [0, ridge + .25], [-hall, 9.05]], [], 0, brick, { eaves: 10 }); base(B, -hall, hall);
    // 무대채: 사진이 없어 벽돌 벽과 밑단만 둔다.
    m.box(-6.4, 8.2, .8, 7.4, -18.45, rear, brick, 'blr', { eaves: 7.4 }); m.box(-6.55, 8.35, 7.4, 7.65, -18.6, rear, cream, 'blr', { eaves: null }); m.floor([[-6.55, -18.6], [8.35, -18.6], [8.35, rear], [-6.55, rear]], 7.65, roof); m.box(-6.75, 8.55, -1.2, 1.9, -18.8, rear, stone, 'blrt', { eaves: null });
    turned(m, [0, .3], [[1.2, 10.7], [1.2, 12.1]], fine ? 16 : 8, cream, { eaves: null }); turned(m, [0, .3], [[1.42, 12.02], [1.42, 12.2], [1.05, 12.5], [.55, 12.68], [.02, 12.75]], fine ? 16 : 8, roof, { eaves: null }); if (fine) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2; leaf(face(Math.sin(a) * 1.2, .3 + Math.cos(a) * 1.2, Math.sin(a), Math.cos(a)), rect(-.32, .32, 11.35, 11.95), .05, '#33393b'); }
    // 동쪽 옆문: 앞채와 첫 기둥 사이로 돌계단이 올라간다.
    const E = face(hall, 0, 1, 0); leaf(E, rect(-10.55, -9.05, 1.3, 3.6), .4, '#4a3528', matte); m.slab(E, -10.7, -8.9, 1.3, 3.85, 0, .38, brick, 'flrt', { eaves: null }); m.box(hall, 10.7, -1.2, 1.3, 8.7, 10.95, stone, 'rfbt', { eaves: null }); if (!fine) return; for (let i = 0; i < 6; i++) m.box(10.7, 11 + i * .3, -1.2, 1.08 - i * .2, 9, 10.65, stone, 'rt', { eaves: null });
    for (const z of [8.85, 10.8]) { const g = face(0, z + .17, 0, 1), b = face(0, z - .17, 0, -1), p = [[10.7, -1.2], [12.8, -1.2], [12.8, .55], [12.5, .55], [10.95, 1.6], [10.7, 1.6]]; m.plate(g, p, [], 0, stone); m.plate(b, p.map(([u, y]) => [-u, y]).toReversed(), [], 0, stone); for (let i = 2; i < p.length; i++) m.sheet(g, [[...p[i - 1], 0], [...p[i], 0], [...p[i], -.34], [...p[i - 1], -.34]], stone, i === 2 ? [1, 0, 0] : [.5, 1, 0]); }
  }
}
