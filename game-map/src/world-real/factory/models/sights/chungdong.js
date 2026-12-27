// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#정동제일교회-벧엘예배당)
// 정동제일교회 벧엘예배당(1897): 붉은 벽돌 예배당. 남동쪽 모서리에 네모난 종탑이 서고 양옆으로 짧은 익랑이 나온다.
// 원점은 대조표 윤곽의 가운데이고 정동길을 보는 큰 박공이 +z다. 높이와 자리는 사진 다섯 장에서 함께 푼 카메라로 쟀고 높이 0은 마당이다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening } from '../gothic.js';
import { spun } from './round-parts.js';

const S = [-1, 1], mid = .56, foot = -1.3, base = .75;
// 큰 지붕: 가운데는 가파르고 양옆 곁칸 위에서 완만해진다.
const ridge = 12.68, steep = .849, bend = { x: 6.84, y: 6.87 }, low = .3, hall = { x: 11.1, eave: 12.25, front: 13.4, side: -2.95 }, over = .2;
const wing = { x: 11.26, z: -7.45, h: 4.5, ridge: 9.55, slope: .883, back: -11.95 }, apse = { x: 7.4, eave: 7.95, z: -13.5 };
const tower = { x: -10.17, z: 11.275, h: 2.19, belt: 9.73, top: 14.4 };
const roofAt = d => d <= bend.x ? ridge - steep * d : bend.y - low * (d - bend.x);
const dark = { rough: .75, metal: .1 }, shine = { rough: .25, metal: .3, glow: .06 }, paint = { rough: .7, metal: 0 };

export function chungdongChurch(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 5 : 2, plain = { eaves: null };
  const brick = m.finish('brick', '#ad6857', .3, .3), trim = m.finish('brick', '#84473d', .3, .4), grey = m.finish('brick', '#7f7b74', .35, .4), buff = m.finish('stone', '#b8a184', .3, .4), granite = m.finish('stone', '#b7a994', .35, .5);
  const white = m.finish('stucco', '#ebe8e0', .1, .15), roof = m.finish('metal-roof', '#72787c', .25, .3), black = m.finish('stucco', '#2c2e31', .15, .2), cream = m.finish('stucco', '#cfc4ae', .15, .2);
  const wood = '#e8e5dd', pane = '#1f2629';
  const leaf = (f, path, w, color, finish = shine) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), rect = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];
  const rod = (f, [u0, y0], [u1, y1], t, w, color) => { const L = Math.hypot(u1 - u0, y1 - y0), a = (y1 - y0) / L * t / 2, b = (u1 - u0) / L * t / 2; leaf(f, [[u0 + a, y0 - b], [u1 + a, y1 - b], [u1 - a, y1 + b], [u0 - a, y0 + b]], w, color, paint); };

  /** 세 겹 둥근 머리의 창 한 칸. */
  const light = (f, c, q, y0, y1, w) => leaf(f, [[c, y0], [c + q, y0], [c + q, y1 - 1.1 * q], [c + q * .9, y1 - .72 * q], [c + q * .5, y1 - .6 * q], [c + q * .4, y1 - .18 * q], [c, y1], [c - q * .4, y1 - .18 * q], [c - q * .5, y1 - .6 * q], [c - q * .9, y1 - .72 * q], [c - q, y1 - 1.1 * q], [c - q, y0]], w, pane);
  /** 뾰족한 아치 머리에 뚫린 작은 칸들: 가운데 두 줄 두 짝, 양옆 물방울. */
  const head = (f, u, H, spring, rise, w) => {
    const Y = t => spring + .07 + (rise - .1) * t, peg = (c, q, a, b) => leaf(f, [[c - q, Y(a)], [c + q, Y(a)], [c + q, Y(b) - q * .8], [c, Y(b)], [c - q, Y(b) - q * .8]], w, pane);
    for (const s of S) { peg(u + s * H * .17, H * .12, .03, .48); peg(u + s * H * .17, H * .115, .55, .83); peg(u + s * H * .47, H * .095, .03, .33); peg(u + s * H * .77, H * .085, .03, .27); leaf(f, [[u + s * H * .6 - H * .08, Y(.5)], [u + s * H * .6, Y(.37)], [u + s * H * .6 + H * .08, Y(.5)], [u + s * H * .6, Y(.61)]], w, pane); }
  };
  /** 아치 위에 한 겹 내어 쌓은 벽돌 눈썹띠. */
  const hood = (f, { u, h, spring, tip, drop = .3 }) => {
    const path = q => opening(u, h, spring - drop, spring, tip - spring, n, q), a = path(.02), b = path(.21);
    m.band(f, a, .05, b, .05, trim, plain); m.edge(f, b, .05, 0, trim, false, false); m.edge(f, a, .05, 0, trim, false, true);
  };
  /** 흰 나무 창: 위는 살 무늬, 아래는 세 칸씩 두 단. door면 두 짝 문이다. */
  const lancet = (f, hole) => {
    const { u, h, y0, spring, tip, door, split = .53 } = hole, H = h - .11, back = -.18, rise = tip - spring;
    if (!fine) { leaf(f, opening(u, h, y0, spring, rise, 2), .03, wood, paint); if (!door) leaf(f, rect(u - H * .86, u + H * .86, y0 + .15, spring - .1), .05, pane); leaf(f, [[u - H * .7, spring + .1], [u + H * .7, spring + .1], [u, tip - .25]], .05, '#7d8180', paint); return; }
    const outer = opening(u, h, y0, spring, rise, n), inner = opening(u, h, y0, spring, rise, n, -.11), g = back + .015;
    m.band(f, outer, .01, inner, -.03, white, plain); m.edge(f, inner, -.03, back, white, false, true); leaf(f, inner, back, wood, paint);
    m.slab(f, u - H, u + H, spring - .07, spring + .06, back, -.05, white, 'ftu', plain); head(f, u, H, spring, rise - .13, g);
    if (door) {
      const T = spring - .07; m.slab(f, u - .02, u + .02, y0, T, back, back + .03, white, 'flr', plain);
      for (const s of S) for (const [a, b] of [[.05, .3], [.36, .6], [.66, .95]]) { const c = u + s * H * .5, q = H * .36, p = y0 + (T - y0) * a, t = y0 + (T - y0) * b; leaf(f, rect(c - q, c + q, p, t), g, '#c9c6be', paint); leaf(f, rect(c - q + .05, c + q - .05, p + .05, t - .05), g + .01, wood, paint); }
      return;
    }
    const cut = y0 + (spring - y0) * split, third = H * 2 / 3;
    m.slab(f, u - H, u + H, cut - .05, cut + .05, back, back + .07, white, 'ftu', plain);
    for (const k of [-1, 0, 1]) { light(f, u + k * third, third * .4, y0 + .16, cut - .09, g); light(f, u + k * third, third * .4, cut + .09, spring - .13, g); }
    m.slab(f, u - h - .1, u + h + .1, y0 - .16, y0, 0, .09, granite, 'flrtu', plain);
  };
  const cut = ({ u, h, y0, spring, tip }) => opening(u, h, y0, spring, tip - spring, n);
  /** 여섯 모 살을 끼운 둥근 창. */
  const rose = (f, u, y, r = .77) => {
    const N = fine ? 20 : 8, ring = q => { const c = circle(u, y, q, N); return [...c, c[0]]; }, g = r * .74;
    if (!fine) { leaf(f, circle(u, y, r, N), .03, wood, paint); leaf(f, circle(u, y, g, N), .05, pane); return; }
    m.band(f, ring(r), .05, ring(r + .12), .05, trim, plain); m.edge(f, circle(u, y, r + .12, N), .05, 0, trim, true, false);
    m.band(f, ring(r), .05, ring(r * .84), .02, white, plain); m.band(f, ring(r * .84), .02, ring(g), -.1, white, plain); leaf(f, circle(u, y, g, N), -.1, pane);
    const hex = circle(u, y, g * .52, 6, Math.PI / 2), out = circle(u, y, g, 6, Math.PI / 2); hex.forEach((p, i) => { rod(f, p, hex[(i + 1) % 6], .05, -.08, wood); rod(f, p, out[i], .05, -.08, wood); });
  };
  const roseHole = (u, y, r = .77) => circle(u, y, r, 20);

  /** 모서리와 벽 사이의 회색 벽돌 부벽. 갓돌은 두 번 꺾여 벽에 닿는다. */
  const buttress = (f, u, { h = .26, deep = .42, top = 3.88 } = {}) => {
    m.slab(f, u - h, u + h, foot, top, 0, deep, grey, 'flr', { eaves: top });
    if (!fine) { m.sheet(f, [[u - h, top, deep], [u + h, top, deep], [u + h, top + .58, 0], [u - h, top + .58, 0]], buff, [0, 1, 1], plain); return; }
    m.slab(f, u - h - .07, u + h + .07, foot, base - .1, 0, deep + .08, granite, 'flrt', plain);
    const k = .04, steps = [[top, deep + k, top + .27, deep * .5], [top + .32, deep * .5 + .06, top + .58, 0]];
    for (const [y0, w0, y1, w1] of steps) { m.sheet(f, [[u - h - k, y0, w0], [u + h + k, y0, w0], [u + h + k, y1, w1], [u - h - k, y1, w1]], buff, [0, 1, 1], plain); m.slab(f, u - h - k, u + h + k, y0 - .06, y0, w1, w0, buff, 'flru', plain); for (const s of S) m.sheet(f, [[u + s * (h + k), y0, 0], [u + s * (h + k), y0, w0], [u + s * (h + k), y1, w1], ...w1 ? [[u + s * (h + k), y1, 0]] : []], buff, [s, 0, 0], plain); }
  };
  const plinth = (f, u0, u1) => m.slab(f, u0, u1, foot, base, 0, fine ? .08 : .02, granite, fine ? 'flrt' : 'f', plain);
  /** 박공의 비탈을 따라 도는 검은 처마 널과 그 밑의 벽돌 띠. points는 왼쪽에서 오른쪽으로 지붕선을 잇는다. */
  const rake = (f, points, reach = over) => {
    const at = q => points.map(([u, y]) => [u, y + q]);
    m.band(f, at(-.2), reach, at(.03), reach, black, plain); if (!fine) return;
    const flat = (q, w0, w1, finish, up) => { const p = at(q); for (let i = 1; i < p.length; i++) m.sheet(f, [[...p[i - 1], w0], [...p[i], w0], [...p[i], w1], [...p[i - 1], w1]], finish, [0, up, 0], plain); };
    flat(.03, reach - .3, reach, black, 1); flat(-.2, 0, reach, black, -1); m.band(f, at(-.42), .1, at(-.2), .1, trim, plain); flat(-.42, 0, .1, trim, -1);
  };
  /** 처마 밑의 검은 물받이와 크림색 처마 널. w는 벽에서 처마 끝까지. */
  const gutter = (f, u0, u1, y, w) => { m.slab(f, u0, u1, y - .2, y + .04, w - .24, w, black, fine ? 'flrut' : 'f', plain); if (fine) m.sheet(f, [[u0, y - .06, 0], [u1, y - .06, 0], [u1, y - .06, w - .2], [u0, y - .06, w - .2]], cream, [0, -1, 0], plain); };
  const pipe = (f, u, y, w) => { if (!fine) return; m.slab(f, u - .06, u + .06, foot, y - .45, .05, .17, black, 'flr', plain); m.slab(f, u - .12, u + .12, y - .5, y - .3, .03, .24, black, 'flrtu', plain); m.slab(f, u - .06, u + .06, y - .32, y - .2, .1, w - .1, black, 'flru', plain); };
  const lamp = (f, u, y) => { if (fine) { m.bar(f, u, y, .16, [.15, .24, .15], '#8b867c', dark); m.bar(f, u, y + .17, .1, [.08, .08, .2], '#4a4742', dark); } };
  const steps = (f, u, y, wide = 1.3) => { for (let i = 0; i < (fine ? 4 : 1); i++) m.slab(f, u - wide, u + wide, foot, y - (fine ? .22 * i : .3), 0, fine ? .42 + .32 * i : 1.1, granite, 'flrt', plain); };
  /** 둥근 덮개를 쓴 벽돌 굴뚝. 정면으로 아치 구멍이 난다. */
  const chimney = (f, u, from, top) => {
    const bow = fine ? 8 : 4, q = .46, w0 = -.86, w1 = -.14, cap = top - .52, slab = (y0, y1, k, finish = brick, sides = 'flrtu') => { m.slab(f, u - q - k, u + q + k, y0, y1, w0 - k, w1 + k, finish, sides, plain); m.sheet(f, [[u - q - k, y0, w0 - k], [u + q + k, y0, w0 - k], [u + q + k, y1, w0 - k], [u - q - k, y1, w0 - k]], finish, [0, 0, -1], plain); };
    slab(from, cap - (fine ? .3 : .14), 0, brick, 'flr'); if (fine) { slab(from, top - 2.25, .06, brick, 'flrt'); slab(cap - .62, cap - .52, .06, trim); slab(cap - .3, cap - .14, .07, brick); }
    slab(cap - .14, cap + .02, .14, trim); const dome = (r, k = 0) => Array.from({ length: bow + 1 }, (_, i) => { const t = Math.PI * (1 - i / bow); return [u + Math.cos(t) * r, cap + .02 + k + Math.sin(t) * r]; }), arch = dome(q + .02);
    for (const [w, s] of [[w1, 1], [w0, -1]]) for (let i = 1; i < arch.length - 1; i++) m.sheet(f, [[...arch[0], w], [...arch[i], w], [...arch[i + 1], w]], trim, [0, 0, s], plain);
    m.edge(f, arch, w1, w0, trim, false, false); leaf(f, dome(q - .14, .04), w1 + .02, '#15110f', dark);
  };

  mainRoof(); front(); for (const s of S) side(s), transept(s); chancel(); belfry();
  return m.build('정동제일교회 벧엘예배당');

  function mainRoof() {
    const z1 = hall.front + over, vz = wing.z + (wing.ridge - bend.y) / wing.slope, inner = (ridge - wing.ridge) / steep, tail = roofAt(bend.x) - low * (wing.x + .4 - bend.x), apseEnd = apse.z - over, notch = ridge - steep * apse.eave;
    for (const s of S) {
      const X = d => mid + s * d, lay = (points, hint = [s, 1.2, 0]) => m.poly(points.map(([d, y, z]) => [X(d), y, z]), roof, hint);
      lay([[0, ridge, z1], [bend.x, bend.y, z1], [bend.x, bend.y, vz], [inner, wing.ridge, wing.z], [0, ridge, wing.z]]);
      lay([[0, ridge, wing.z], [inner, wing.ridge, wing.z], [apse.eave, notch, wing.z - (wing.ridge - notch) / wing.slope], [apse.eave, notch, apseEnd], [0, ridge, apseEnd]]);
      // 곁칸 위의 완만한 지붕. 남동쪽은 종탑 앞에서 끊긴다.
      const end = roofAt(hall.eave), q = wing.x + .4, vend = wing.z + (wing.ridge - tail) / wing.slope, stop = s < 0 ? tower.z - tower.h : z1, cutX = mid - tower.x - tower.h;
      lay([[hall.eave, end, stop], [hall.eave, end, vend], [q, tail, vend], [bend.x, bend.y, vz], [bend.x, bend.y, stop]], [s * .3, 1, 0]); if (s < 0) lay([[bend.x, bend.y, z1], [cutX, roofAt(cutX), z1], [cutX, roofAt(cutX), stop], [bend.x, bend.y, stop]], [s * .3, 1, 0]);
      // 익랑 지붕 두 면.
      const foot1 = wing.h + .3, wy = wing.ridge - wing.slope * foot1;
      lay([[q, wing.ridge, wing.z], [inner, wing.ridge, wing.z], [bend.x, bend.y, vz], [q, tail, vend]], [0, 1, 1]);
      lay([[q, wing.ridge, wing.z], [inner, wing.ridge, wing.z], [apse.eave, notch, wing.z - (wing.ridge - notch) / wing.slope], [apse.eave, wy, wing.z - foot1], [q, wy, wing.z - foot1]], [0, 1, -1]);
      lay([[apse.eave, notch, wing.z - (wing.ridge - notch) / wing.slope], [apse.x, notch, wing.z - (wing.ridge - notch) / wing.slope], [apse.x, wy, wing.z - foot1], [apse.eave, wy, wing.z - foot1]], [0, 1, -1]);
    }
    if (fine) m.box(mid - .09, mid + .09, ridge - .06, ridge + .07, apseEnd, z1, black, 'lrt', plain);
  }

  function front() {
    const f = face(0, hall.front, 0, 1), left = tower.x + tower.h, right = mid + hall.x, lift = .03;
    const windows = [{ u: -5.4, h: .5, y0: 1.38, spring: 3.62, tip: 4.18 }, { u: -2.65, h: .62, y0: 1.4, spring: 4.0, tip: 4.78 }, { u: .62, h: .82, y0: 1.36, spring: 4.4, tip: 5.42 }, { u: 3.88, h: .62, y0: 1.45, spring: 4.0, tip: 4.78 }, { u: 8.47, h: .59, y0: 1.55, spring: 3.42, tip: 4.1 }], gate = { u: 10.15, h: .6, y0: .85, spring: 3.25, tip: 4.12, door: true }, all = [...windows, gate];
    m.plate(f, [[left, foot], [right, foot], [right, roofAt(hall.x) - lift], [mid + bend.x, bend.y - lift], [mid, ridge - lift], [mid - bend.x, bend.y - lift], [left, roofAt(mid - left) - lift]], fine ? [...all.map(cut), roseHole(.65, 6.95)] : [], 0, brick, { eaves: 11 });
    for (const hole of all) { lancet(f, hole); if (fine) hood(f, hole); } rose(f, .65, 6.95); plinth(f, left, right); steps(f, gate.u, gate.y0, 1);
    const half = (ridge - 9.15) / steep - .35; m.slab(f, mid - half, mid + half, 9.05, 9.25, 0, .07, trim, fine ? 'ftu' : 'f', plain); if (fine) m.slab(f, mid - half - .1, mid + half + .1, 8.95, 9.05, 0, .035, trim, 'fu', plain);
    rake(f, [[left, roofAt(mid - left)], [mid - bend.x, bend.y], [mid, ridge], [mid + bend.x, bend.y], [mid + hall.eave, roofAt(hall.eave)]]);
    buttress(f, 7.14, { deep: .3 }); buttress(f, right - .26); chimney(f, 1.95, ridge - 1.95, 13.7);
  }

  function side(s) {
    const x = mid + s * hall.x, f = face(x, 0, s, 0), U = z => -s * z, z1 = s < 0 ? tower.z - tower.h : hall.front, [a, b] = [U(hall.side), U(z1)].sort((p, q) => p - q), y = roofAt(hall.x), pane3 = { h: .61, y0: 1.75, spring: 4.05, tip: 4.85 };
    const windows = (s < 0 ? [3.67, 7.03] : [11.25, 4.95, 1.65]).map(z => ({ ...pane3, u: U(z) })), gate = { u: U(s < 0 ? .1 : 8.3), h: .63, y0: .85, spring: 3.23, tip: 4.31, door: true }, all = [...windows, gate];
    m.plate(f, rect(a, b, foot, y), fine ? all.map(cut) : [], 0, brick, { eaves: y });
    for (const hole of all) { lancet(f, hole); if (fine) hood(f, hole); } plinth(f, a, b); steps(f, gate.u, gate.y0, 1); lamp(f, gate.u, 4.78);
    gutter(f, a, b, roofAt(hall.eave), hall.eave - hall.x); for (const z of s < 0 ? [-2.35, 2.35, 8.85] : [-2.35, 6.7]) pipe(f, U(z), roofAt(hall.eave), hall.eave - hall.x);
    if (s > 0) buttress(f, U(hall.front - .26));
  }

  function transept(s) {
    const x = mid + s * wing.x, f = face(x, 0, s, 0), c = -s * wing.z, k = -s, top = q => wing.ridge - wing.slope * q, far = c + k * (wing.back - wing.z);
    const windows = [{ u: c + k * -2.5, h: .61, y0: 1.75, spring: 3.98, tip: 4.77 }, { u: c, h: .82, y0: 1.75, spring: 4.36, tip: 5.5 }, { u: c + k * 2.55, h: .64, y0: 1.75, spring: 3.94, tip: 4.77 }];
    m.plate(f, [[c - wing.h, foot], [c + wing.h, foot], [c + wing.h, top(wing.h) - .03], [c, wing.ridge - .03], [c - wing.h, top(wing.h) - .03]], fine ? windows.map(cut) : [], 0, brick, { eaves: 8 });
    for (const hole of windows) { lancet(f, hole); if (fine) hood(f, hole); } plinth(f, c - wing.h, c + wing.h);
    m.slab(f, c - 2.95, c + 2.95, 6.74, 6.9, 0, .07, trim, fine ? 'ftu' : 'f', plain); if (fine) m.slab(f, c - 3.05, c + 3.05, 6.64, 6.74, 0, .035, trim, 'fu', plain);
    rake(f, [[c - wing.h - .28, top(wing.h + .28)], [c, wing.ridge], [c + wing.h + .28, top(wing.h + .28)]]); chimney(f, c + k * 1.55, top(2.1), 11.3);
    buttress(f, c + k * (wing.h - .26)); buttress(f, far - k * .26);
    // 뒤를 보는 벽과 처마.
    const g = face(0, wing.back, 0, -1), [a, b] = [-(mid + s * apse.x), -x].sort((p, q) => p - q), y = top(wing.h);
    m.slab(g, a, b, foot, y, -.1, 0, brick, 'f', { eaves: y }); plinth(g, a, b); gutter(g, a, b, top(wing.h + .3), .32); buttress(g, -x + s * .26);
  }

  function chancel() {
    const f = face(0, apse.z, 0, -1), y = ridge - steep * apse.x, half = (ridge - 8.15) / steep - .35;
    m.plate(f, [[-mid - apse.x, foot], [apse.x - mid, foot], [apse.x - mid, y - .03], [-mid, ridge - .03], [-mid - apse.x, y - .03]], [], 0, brick, { eaves: 11 }); plinth(f, -mid - apse.x, apse.x - mid);
    m.slab(f, -mid - half, -mid + half, 8.05, 8.25, 0, .07, trim, fine ? 'ftu' : 'f', plain); rake(f, [[-mid - apse.eave, ridge - steep * apse.eave], [-mid, ridge], [-mid + apse.eave, ridge - steep * apse.eave]]);
    for (const s of S) {
      const g = face(mid + s * apse.x, 0, s, 0), [a, b] = [-s * apse.z, -s * (wing.back + .6)].sort((p, q) => p - q), hole = { u: -s * -12.48, h: .45, y0: 1.75, spring: 3.62, tip: 4.42 }, open = s < 0;
      m.plate(g, rect(a, b, foot, y), open && fine ? [cut(hole)] : [], 0, brick, { eaves: y }); if (open) { lancet(g, hole); if (fine) hood(g, hole); }
      plinth(g, a, b); gutter(g, a, b, ridge - steep * apse.eave, apse.eave - apse.x); buttress(g, -s * (apse.z + .26)); buttress(f, -mid - s * (apse.x - .26));
    }
    // 뒷벽에 붙은 낮은 달림채.
    const A = { x0: -4.5, x1: .5, z: -15.3, eave: 5.2, top: 5.9 }, c = (A.x0 + A.x1) / 2;
    m.box(A.x0, A.x1, foot, A.eave, A.z, apse.z, brick, 'blr'); m.poly([[A.x0, A.eave, A.z], [A.x1, A.eave, A.z], [c, A.top - .03, A.z]], brick, [0, 0, -1]);
    for (const s of S) { const q = (A.x1 - A.x0) / 2 + .3, e = A.eave - .3 * (A.top - A.eave) / (q - .3); m.poly([[c, A.top, A.z - .25], [c, A.top, apse.z], [c + s * q, e, apse.z], [c + s * q, e, A.z - .25]], roof, [s, 1.5, 0]); gutter(face(c + s * (q - .3), 0, s, 0), -s * (s < 0 ? A.z - .25 : apse.z), -s * (s < 0 ? apse.z : A.z - .25), e, .32); }
    rake(face(0, A.z, 0, -1), [[-c - 2.8, A.eave - .156], [-c, A.top], [-c + 2.8, A.eave - .156]], .25);
  }

  function belfry() {
    const { x, z, h, belt, top } = tower, inset = -.1, post = .55, q = h - post, slots = [-1.245, -.415, .415, 1.245], ink = '#25272a';
    const sides = [{ f: face(x - h, 0, -1, 0), c: z, open: true }, { f: face(0, z + h, 0, 1), c: x, open: true }, { f: face(0, z - h, 0, -1), c: -x }, { f: face(x + h, 0, 1, 0), c: -z }];
    for (const { f, c, open } of sides) {
      const gate = { u: c, h: .78, y0: .85, spring: 3.78, tip: 5.0, door: true }, r = 8.02;
      m.plate(f, rect(c - h, c + h, foot, belt), open && fine ? [cut(gate), roseHole(c, r)] : [], 0, brick, { eaves: belt });
      if (open) { lancet(f, gate); if (fine) hood(f, gate); rose(f, c, r); lamp(f, c, 5.42); plinth(f, c - h, c + h); steps(f, c, gate.y0, 1.15); }
      // 종루: 기둥 사이로 물러난 벽에 비늘살 창이 네 개씩 두 단.
      const lowS = slots.map(u => rect(c + u - .21, c + u + .21, 10.97, 12.7)), high = slots.map(u => opening(c + u, .21, 12.86, 13.5, .32, fine ? 3 : 1));
      m.plate(f, rect(c - q, c + q, belt, top), fine ? [...lowS, ...high] : [], inset, brick, { depth: fine ? .16 : 0, eaves: top });
      for (const path of [...lowS, ...high]) {
        leaf(f, path, fine ? inset - .15 : inset + .02, ink, dark); if (!fine) continue; const [u0, y0] = path[0], u1 = u0 + .42, end = Math.max(...path.map(p => p[1]));
        for (let y = y0 + .06; y < end - .1; y += .135) { const t = Math.min(1, Math.max(0, (end - y) / .32)), k = end > 13 && t < 1 ? .21 * (1 - Math.sqrt(t)) : 0; m.leaf(f, [[u0 + k, y, inset - .05], [u1 - k, y, inset - .05], [u1 - k, y + .06, inset - .1], [u0 + k, y + .06, inset - .1]], '#a9a598', paint); }
        for (const s of S) m.slab(f, s < 0 ? u0 : u1 - .035, s < 0 ? u0 + .035 : u1, y0, end > 13 ? 13.5 : end, inset - .15, inset - .03, white, 'f', plain);
      }
      m.slab(f, c - q, c + q, 12.7, 12.85, inset, .06, black, fine ? 'fut' : 'f', plain); m.slab(f, c - q, c + q, 10.83, 10.97, inset, .05, trim, fine ? 'fut' : 'f', plain); if (fine) m.slab(f, c - q, c + q, 10.3, 10.4, inset, 0, trim, 'fut', plain);
      // 가운데가 세모로 꺾인 돌림띠와 그 안의 작은 구멍.
      const belted = d => [[c - h - (d < 0 ? 0 : .07), belt + d], [c - .62 - d * .4, belt + d], [c, belt + .78 + d * 1.5], [c + .62 + d * .4, belt + d], [c + h + (d < 0 ? 0 : .07), belt + d]], a = belted(-.07), b = belted(.07);
      m.sheet(f, [[c - .62, belt, 0], [c + .62, belt, 0], [c, belt + .78, 0]], brick); m.band(f, a, .07, b, .07, trim, plain); if (fine) { m.edge(f, a, .07, 0, trim, false, true); m.edge(f, b, .07, inset, trim, false, false); leaf(f, opening(c, .1, belt + .12, belt + .27, .12, 2), .015, ink, dark); }
      // 처마 밑의 톱니 벽돌과 검은 난간 선.
      m.slab(f, c - q, c + q, 14.16, top, inset, 0, brick, fine ? 'fu' : 'f', plain); m.slab(f, c - q, c + q, top, top + .08, -.3, .05, black, 'fut', plain); if (fine) for (let i = 0; i < 13; i++) { const u = c - q + (i + .5) * 2 * q / 13; m.slab(f, u - .065, u + .065, 14.02, 14.16, inset, -.02, trim, 'flru', plain); }
    }
    m.box(x - q, x + q, top - .1, top, z - q, z + q, black, 't', plain);
    for (const a of S) for (const b of S) {
      const cx = x + a * (h - post / 2), cz = z + b * (h - post / 2), p = post / 2, y = 14.56, tip = 14.9;
      for (const [nx, nz] of [[a, 0], [0, b], [-a, 0], [0, -b]]) {
        const f = face(cx + nx * p, cz + nz * p, nx, nz);
        m.slab(f, -p, p, belt, y, 0, 0, brick, 'f', { eaves: tip }); m.sheet(f, [[-p, y, 0], [p, y, 0], [0, tip, 0]], brick);
        for (const s of S) m.poly([[f.ox + f.tx * s * p + nx * .012, y, f.oz + f.tz * s * p + nz * .012], [f.ox + nx * .012, tip + .03, f.oz + nz * .012], [cx, tip + .03, cz]], trim, [f.tx * s, 1.5, f.tz * s], plain);
        if (fine) for (const s of S) m.sheet(f, [[s * p, y - .08, .012], [s * p, y, .012], [0, tip + .03, .012], [0, tip - .07, .012]], trim, [0, 0, 1], plain);
      }
      spun(m, [cx, cz], [[.1, tip - .1], [.23, tip + .04], [.1, tip + .24], [.21, tip + .32], [0, tip + .7]], 4, '#e9e8e2', paint, { turn: Math.PI / 4 });
    }
    for (const [f, u] of [[sides[0].f, z - h + .26], [sides[0].f, z + h - .26], [sides[1].f, x - h + .26], [sides[1].f, x + h - .26], [sides[2].f, -(x - h) - .26]]) buttress(f, u);
  }
}
