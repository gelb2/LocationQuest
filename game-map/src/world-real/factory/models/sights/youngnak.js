// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#영락교회-본당)
// 영락교회 본당(1950): 화강석을 거칠게 쌓은 십자 모양 예배당. 정면 왼쪽에 뾰족지붕 종탑이 선다.
// 원점은 대조표 윤곽의 가운데이고 정면(동쪽)이 +z, 북쪽이 +x다. 자리와 높이는 정면과 남쪽 사진에서 함께 푼 카메라로 쟀고 높이 0은 정면 현관 바닥이다.
import { Mason, face } from '../mason.js';
import { arc, circle, opening } from '../gothic.js';
import { spun, turned } from './round-parts.js';

const S = [-1, 1], low = -2.4, ridge = 15.4, eave = 7.9, axis = -2, wing = 9.1, nave = 10.2, long = 24.6, slope = { wing: (ridge - eave) / wing, nave: (ridge - eave) / nave };
const tower = { x: -6.85, z: 17.75, h: 2.3 }, plain = { eaves: null }, dark = { rough: .75, metal: .1 }, shine = { rough: .22, metal: .35, glow: .06 };
const rect = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];

export function youngnakChurch(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 5 : 2;
  const stone = m.finish('stone-rough', '#969085', .35, .4), trim = m.finish('stone', '#b9b0a2', .3, .45), carved = m.finish('stone', '#aba294', .3, .5), tile = m.finish('roof-tile', '#a4553b', .3, .4), slab = m.finish('stone', '#a7a39a', .35, .5);
  const leaf = (f, path, w, color, finish = dark) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  const glass = '#33424f', lead = '#20262b';

  /** 앞을 보는 작은 박공 머리: 부벽과 현관의 꼭대기. */
  const gablet = (f, u, half, y, rise, w0, w1) => {
    m.sheet(f, [[u - half, y, w1], [u + half, y, w1], [u, y + rise, w1]], trim, [0, 0, 1]);
    for (const k of S) m.sheet(f, [[u + k * half, y, w1], [u, y + rise, w1], [u, y + rise, w0], [u + k * half, y, w0]], trim, [k, 1, 0]);
  };
  /** 물러나며 올라가는 부벽. levels = [[윗변 높이, 깊이, 반폭], ...]. cap이 있으면 맨 위에 박공 머리를 얹는다. */
  const pier = (f, u, levels, { w = 0, from = low, cap } = {}) => {
    levels.forEach(([y, deep, h], i) => {
      const y0 = i ? levels[i - 1][0] : from, next = levels[i + 1], back = next ? next[1] : 0, rise = Math.min(.55, (deep - back) * 1.1);
      m.slab(f, u - h, u + h, y0, y, w, w + deep, stone, 'flr', plain);
      if (!next && cap) { gablet(f, u, h + .04, y, cap, w, w + deep + .05); return; }
      m.sheet(f, [[u - h - .03, y, w + deep + .05], [u + h + .03, y, w + deep + .05], [u + h + .03, y + rise, w + back], [u - h - .03, y + rise, w + back]], trim, [0, 1, 1]);
      if (fine) { m.slab(f, u - h - .03, u + h + .03, y - .14, y, w + back, w + deep + .05, trim, 'flr', plain); for (const k of S) m.sheet(f, [[u + k * h, y, w + back], [u + k * h, y, w + deep], [u + k * h, y + rise, w + back]], stone, [k, 0, 0]); }
    });
  };
  const pinnacle = (at, half, tall, crockets = 3) => m.spire(at, half, tall, trim, { crockets: fine ? crockets : 0, finial: fine });
  /** 총안 난간. teeth = 솟은 이의 수. */
  const battlement = (f, u0, u1, y0, y1, w0, w1, teeth) => {
    const step = (u1 - u0) / (teeth * 2 - 1); m.slab(f, u0, u1, y0, (y0 + y1) / 2, w0, w1, stone, 'ft', plain); if (!fine) { m.slab(f, u0, u1, (y0 + y1) / 2, y1 - .1, w1 - .1, w1, stone, 'f', plain); return; }
    m.sheet(f, [[u0, y0, w0], [u1, y0, w0], [u1, (y0 + y1) / 2, w0], [u0, (y0 + y1) / 2, w0]], stone, [0, 0, -1]);
    for (let i = 0; i < teeth; i++) { const a = u0 + step * i * 2, b = a + step; m.slab(f, a, b, (y0 + y1) / 2, y1 - .1, w0, w1, stone, 'flr', plain); m.slab(f, a - .04, b + .04, y1 - .1, y1, w0 - .05, w1 + .05, trim, 'flrtu', plain); m.sheet(f, [[a, (y0 + y1) / 2, w0], [b, (y0 + y1) / 2, w0], [b, y1 - .1, w0], [a, y1 - .1, w0]], stone, [0, 0, -1]); }
  };
  /** 박공의 갓돌. path는 벽면의 윗선이다. */
  const coping = (f, path, w0, w1, tall = .3) => { m.edge(f, path, w1, w0, trim, false, false); if (fine) { const under = path.map(([u, y]) => [u, y - tall]); m.band(f, under, w1, path, w1, trim, plain); m.edge(f, under, w1, w1 - .12, trim, false, true); } };

  /** 옆벽의 창 한 칸: 아래에 네모 창 둘, 가운데에 돌 무늬판, 위에 둥근 머리 창 둘. top은 아치 꼭대기의 높이다. */
  const bay = (f, u, y0, top, w = 0) => {
    const half = .98, c = .5, h = .39, spring = top - .52, mid = [y0 + (top - y0) * .34, y0 + (top - y0) * .72];
    if (!fine) { m.slab(f, u - 1.08, u + 1.08, y0, spring + .3, w, w + .05, carved, 'f', plain); leaf(f, rect(u - half, u + half, y0 + .1, mid[0]), w + .08, glass, shine); leaf(f, rect(u - half, u + half, mid[1], top), w + .08, glass, shine); return; }
    const back = w - .32, head = k => arc(u + k * c, h + .04, spring, .52, 3); 
    leaf(f, rect(u - half, u + half, y0, mid[0]), back, glass, shine); leaf(f, [[u - half, mid[1]], [u + half, mid[1]], [u + half, spring], ...head(1).toReversed(), ...head(-1).toReversed(), [u - half, spring]], back, glass, shine);
    m.sheet(f, rect(u - half, u + half, mid[0], mid[1]).map(([a, y]) => [a, y, w - .14]), trim);
    for (const k of S) {
      for (let r = 0; r < 8; r++) for (let q = 0; q < 3; q++) { const a = u + k * c + (q - 1) * .26 + (r % 2 ? .065 : -.065), y = mid[0] + .1 + (mid[1] - mid[0] - .2) * (r + .5) / 8; leaf(f, [[a - .07, y], [a, y - .055], [a + .07, y], [a, y + .055]], w - .13, '#5b564f'); }
      for (const [a, b] of [[y0, mid[0]], [mid[1], spring + .2]]) { leaf(f, rect(u + k * c - .02, u + k * c + .02, a, b), back + .03, lead); for (let i = 1; i < 4; i++) { const y = a + (b - a) * i / 4; leaf(f, rect(u + k * c - h, u + k * c + h, y - .015, y + .015), back + .03, lead); } }
    }
    m.slab(f, u - .11, u + .11, y0, spring + .12, back, w - .02, trim, 'flr', plain); for (const y of mid) m.slab(f, u - half, u + half, y - .09, y + .09, back, w - .02, trim, 'ftu', plain);
    // 돌 창틀: 옆 기둥과 문지방, 두 아치의 눈썹돌
    const inner = bayPath(u, y0, top), outer = bayPath(u, y0, top, .16); m.band(f, inner, w + .05, outer, w + .05, trim, plain); m.edge(f, outer, w + .05, w, trim, false, false); m.slab(f, u - half - .2, u + half + .2, y0 - .16, y0, w, w + .1, trim, 'ftlr', plain);
  };
  /** 창 한 칸의 뚫린 자리. */
  const bayPath = (u, y0, top, out = 0) => {
    const spring = top - .52, side = k => arc(u + k * .5, .48, spring, .52, 3).map(([x, y]) => { const a = x - u - k * .5, b = y - spring, L = Math.hypot(a, b) || 1; return [u + k * Math.max(0, k * (x + a / L * out - u)), y + b / L * out]; });
    return [[u - .98 - out, y0], ...side(-1), ...side(1), [u + .98 + out, y0]];
  };
  /** 창이 뚫린 곧은 벽. */
  const wall = (f, u0, u1, y1, bays, y0, top, w = 0) => { m.plate(f, rect(u0, u1, low, y1), fine ? bays.map(u => bayPath(u, y0, top)) : [], w, stone, { depth: .34, eaves: y1 }); for (const u of bays) bay(f, u, y0, top, w); };
  /** 처마 끝: 밑의 받침돌 띠와 홈통. */
  const gutter = (f, u0, u1, w = 0) => { m.slab(f, u0, u1, eave - .12, eave + .06, w, w + .36, m.finish('stucco', '#4c4038', .3, .4), 'fu', plain); if (fine) m.slab(f, u0, u1, eave - .55, eave - .37, w, w + .1, trim, 'ftu', plain); };

  // ── 십자 지붕: 네 면이 가운데에서 골을 이루며 만난다
  const roof = (points, hint) => m.poly(points, tile, hint, plain), at = (x, z) => [x, ridge, z];
  const chancel = { x0: -6.3, x1: 5.8, z: -18.1 }, end = -14.9;
  for (const s of S) {
    const E = s * (nave + .3 * nave / wing), drop = eave - .3 * slope.wing, front = s < 0 ? 15.4 : 19;
    roof([at(0, axis), at(0, front), [E, drop, front], [E, drop, axis + wing + .3]], [s, 1, 0]);
    roof([at(0, axis), at(0, end), [E, drop, end], [E, drop, axis - wing - .3]], [s, 1, 0]);
    for (const k of S) { const z = axis + k * (wing + .3); roof([at(0, axis), at(s * long, axis), [s * long, drop, z], [E, drop, z]], [0, 1, k]); }
    // 제단 쪽은 폭이 좁아 처마가 높다
    const X = s < 0 ? chancel.x0 : chancel.x1, y = ridge - slope.nave * Math.abs(X); roof([at(0, end), at(0, chancel.z - .2), [X, y, chancel.z - .2], [X, y, end]], [s, 1, 0]);
    m.sheet(face(X, 0, s, 0), [[-s * end, low, 0], [-s * chancel.z, low, 0], [-s * chancel.z, y, 0], [-s * end, y, 0]], stone, [0, 0, 1], { eaves: y });
  }
  { const x = -4.5, y = ridge + slope.nave * x; roof([at(0, 15.4), at(0, 19), [x, y, 19], [x, y, 15.4]], [-1, 1, 0]); }
  if (fine) { const cap = m.finish('roof-tile', '#8a4631', .3, .4); for (const [f, a, b] of [[face(0, axis, 0, 1), -long, long], [face(0, 0, 1, 0), -19, -chancel.z]]) for (const k of S) m.sheet(f, [[a, ridge - .06, k * .22], [b, ridge - .06, k * .22], [b, ridge + .14, 0], [a, ridge + .14, 0]], cap, [0, 1, k]); }
  /** 지붕에 난 작은 세모 환기창. (x, z)에서 (nx, nz) 쪽을 본다. */
  const vent = (x, z, nx, nz) => {
    const f = face(x, z, nx, nz), t = nx ? slope.nave : slope.wing, y = ridge - t * (nx ? Math.abs(x) : Math.abs(z - axis)), back = -.8 / t;
    leaf(f, [[-.55, y + .06], [.55, y + .06], [0, y + .72]], .02, '#2a2320'); for (const k of S) m.sheet(f, [[k * .8, y - .02, .18], [0, y + .92, .18], [0, y + .92, back - .3]], tile, [k, 1, 0]);
  };
  if (fine) { for (const s of S) { for (const x of [13.6, 18.6]) for (const k of S) vent(s * x, axis + k * 4.3, 0, k); for (const z of [7.6, 13]) if (s > 0 || z < 13) vent(s * 4.5, z, s, 0); vent(s * 4.5, -10.4, s, 0); } vent(-4.5, 12.6, -1, 0); }

  // ── 남쪽과 북쪽의 넓은 박공
  for (const s of S) {
    const f = face(s * long, axis, s, 0), shoulder = 8.35, top = t => 15.72 - .855 * Math.abs(t), bays = [-5.87, -1.96, 1.96, 5.87], line = [[-8.55, shoulder], [0, 15.72], [8.55, shoulder]];
    m.plate(f, [[-8.55, low], [8.55, low], ...line.toReversed()], fine ? bays.map(u => bayPath(u, 1.4, 6.6)) : [], 0, stone, { depth: .34, eaves: 9 }); for (const u of bays) bay(f, u, 1.4, 6.6);
    coping(f, line, -.5, .14); m.sheet(f, [[-8.55, shoulder, -.5], [0, 15.72, -.5], [8.55, shoulder, -.5]], stone, [0, 0, -1]);
    for (const u of [-3.91, 0, 3.91]) pier(f, u, [[4.4, .75, .4], [6.35, .45, .36]], { cap: .8 });
    for (const k of S) { const q = face(s * long, axis + k * 8.35, s, 0); turned(m, [s * (long - .1), axis + k * 8.35], [[.95, low], [.95, 9.15], ...fine ? [[1.06, 9.2], [1.06, 9.45]] : [[.95, 9.45]], [0, 9.6]], 8, stone, { turn: Math.PI / 8, eaves: 9.4 }); if (fine) for (const y of [4.4, 8.3]) turned(m, [s * (long - .1), axis + k * 8.35], [[.95, y - .1], [1.02, y - .06], [1.02, y + .08], [.95, y + .12]], 8, trim, { turn: Math.PI / 8, eaves: null }); if (fine) gablet(q, 0, .42, 6.1, .6, .6, .95); }
    if (!fine) continue;
    // 남쪽 사진에서 읽은 돌 장식: 박공을 따라가는 띠와 그 아래 엇갈린 돌, 십자를 새긴 원, 벽돌처럼 세운 돌의 줄
    if (s < 0) {
      m.edge(f, [[-4.8, top(4.8) - .95], [0, top(0) - 1.15], [4.8, top(4.8) - .95]], .1, 0, trim, false, false); m.band(f, [[-4.8, top(4.8) - 1.13], [0, top(0) - 1.36], [4.8, top(4.8) - 1.13]], .1, [[-4.8, top(4.8) - .95], [0, top(0) - 1.15], [4.8, top(4.8) - .95]], .1, trim, plain);
      for (const k of S) for (let i = 0; i < 8; i++) { const u = k * (1.05 + i * .5), y = 13.55 - .8 * Math.abs(u) + .35; m.sheet(f, [[u - .15, y - .3 + k * .1, .07], [u + .15, y - .3 - k * .1, .07], [u + .15 + k * .12, y - k * .1 + .02, .07], [u - .15 + k * .12, y + k * .1 + .02, .07]], trim); }
      for (let i = 0; i < 19; i++) { const u = -5.85 + i * .65; if (Math.abs(u) > .3) m.slab(f, u - .16, u + .16, 8.75, 9.45, 0, .07, trim, 'flrt', plain); } m.slab(f, -.17, .17, 8.55, 9.7, 0, .09, trim, 'flrt', plain);
      for (const [u, y0, y1] of [[-.42, 11.4, 11.95], [0, 11.3, 12.25], [.42, 11.4, 11.95]]) m.slab(f, u - .14, u + .14, y0, y1, 0, .07, trim, 'flrt', plain);
      medallion(f, 0, 13.55, .56);
    }
  }
  /** 원 안에 같은 길이의 십자를 새긴 돌. */
  function medallion(f, u, y, r) {
    const a = circle(u, y, r, 20), b = circle(u, y, r - .1, 20); m.band(f, [...b, b[0]], .1, [...a, a[0]], .1, trim, plain); m.edge(f, a, .1, 0, trim, true, false); m.sheet(f, b.map(([p, q]) => [p, q, .04]), carved);
    m.slab(f, u - .1, u + .1, y - r - .04, y + r + .04, .04, .14, trim, 'flrtu', plain); m.slab(f, u - r - .04, u + r + .04, y - .1, y + .1, .04, .13, trim, 'flrtu', plain);
  }

  // ── 옆벽: 날개의 앞뒤와 정면 팔의 옆
  for (const s of S) {
    for (const k of S) { const f = face(s * (nave - .2 + long) / 2, axis + k * (wing - .1), 0, k), L = (long - nave + .2) / 2; wall(f, -L, L, eave, [-4.55, 0, 4.55], 1.55, 6.75); for (const u of [-2.28, 2.28]) pier(f, u, [[4.7, .6, .42], [7.2, .35, .38]]); gutter(f, -L, L); }
    const f = face(s * (nave - .2), 13, s, 0), z0 = 7, z1 = s < 0 ? 15.6 : 16; wall(f, s < 0 ? z0 - 13 : 13 - z1, s < 0 ? z1 - 13 : 13 - z0, eave, s < 0 ? [-3.85, .25] : [-.25, 3.85], 1.72, 6.85); for (const z of [11.25]) pier(f, s < 0 ? z - 13 : 13 - z, [[4.8, .6, .42], [7.45, .35, .38]]); gutter(f, s < 0 ? z0 - 13 : 13 - z1, s < 0 ? z1 - 13 : 13 - z0);
    const b = face(s * (nave - .2), -12.9, s, 0); wall(b, s < 0 ? end + 12.9 : -12.9 + 11, s < 0 ? -11 + 12.9 : -12.9 - end, eave, [], 1.72, 6.85); gutter(b, -1.9, 2);
  }
  // 제단 쪽 벽: 사진이 없어 돌벽만 세운다
  { const f = face(0, end, 0, -1), g = face(0, chancel.z, 0, -1), roofAt = x => ridge - slope.nave * Math.abs(x) - .05, a = -chancel.x1, b = -chancel.x0;
    for (const [u0, u1] of [[-nave + .2, a], [b, nave - .2]]) m.plate(f, [[u0, low], [u1, low], [u1, roofAt(u1)], [u0, roofAt(u0)]], [], 0, stone, { eaves: 9 });
    m.plate(g, [[a, low], [b, low], [b, roofAt(b)], [0, ridge], [a, roofAt(a)]], [], 0, stone, { eaves: 12 }); coping(g, [[a, roofAt(a) + .25], [0, ridge + .3], [b, roofAt(b) + .25]], -.3, .1); }

  // ── 정면: 큰 뾰족 아치 하나에 창 셋과 둥근 꽃무늬 창 셋
  const F = face(0, 19.3, 0, 1), arch = { u: 0, h: 2.95, y0: 6.2, spring: 8.7, rise: 3.8 }, gable = [[-4.9, 13.5], [0, 17.1], [4.9, 13.5]];
  m.plate(F, [[-nave + .2, low], [nave - .2, low], [nave - .2, 8.05], [4.9, 11.95], ...gable.toReversed(), [-4.9, 11.95], [-nave + .2, 8.05]], [opening(0, arch.h, arch.y0, arch.spring, arch.rise, n, .6)], 0, stone, { eaves: 13 });
  coping(F, gable, -.6, .14, .34); m.sheet(F, [[-4.9, 11.5, -.6], [4.9, 11.5, -.6], ...gable.toReversed().map(([u, y]) => [u, y])].map(([u, y]) => [u, y, -.6]), stone, [0, 0, -1]);
  /** 둥근 잎이 lobes개 돌아가는 구멍. */
  const petals = (u, y, r, lobes, rho) => { const d = r - rho, out = []; for (let i = 0; i < lobes; i++) { const a = i / lobes * Math.PI * 2 + Math.PI / 2; for (let j = -2; j <= 2; j++) { const b = a + j * .82; out.push([u + Math.cos(a) * d + Math.cos(b) * rho, y + Math.sin(a) * d + Math.sin(b) * rho]); } } return out; };
  const lancets = [-1.66, 0, 1.66], foils = [[0, 11.28, .7, 8], [-1.42, 10.86, .47, 4], [1.42, 10.86, .47, 4]], inner = opening(0, arch.h, arch.y0, arch.spring, arch.rise, n);
  const steps = fine ? [[.6, 0], [.6, .12], [.42, .12], [.36, -.12], [.18, -.16], [.12, -.4], [0, -.4]] : [[.6, 0], [0, -.4]], paths = steps.map(([out]) => opening(0, arch.h, arch.y0, arch.spring, arch.rise, n, out));
  for (let i = 1; i < steps.length; i++) if (steps[i][0] === steps[i - 1][0]) m.edge(F, paths[i], steps[i][1], steps[i - 1][1], trim, false, false); else m.band(F, paths[i - 1], steps[i - 1][1], paths[i], steps[i][1], trim, { shade: 1 - .03 * i });
  if (fine) {
    m.plate(F, inner, [...lancets.map(u => opening(u, .6, 6.5, 9, .98, 4)), ...foils.map(([u, y, r, k]) => petals(u, y, r, k, k === 8 ? .17 : .19))], -.4, trim, { depth: .4 });
    for (const [u, y, r] of foils) { const a = circle(u, y, r + .1, 20), b = circle(u, y, r + .2, 20); m.band(F, [...a, a[0]], -.36, [...b, b[0]], -.36, trim, plain); m.edge(F, b, -.36, -.4, trim, true, false); }
    leaf(F, rect(-2.9, 2.9, 6.3, 10.1), -.8, '#4a6076', shine); leaf(F, rect(-2, 2, 10.1, 12.2), -.8, '#2c3640', shine);
    for (const u of lancets) { for (const d of [-.3, 0, .3]) leaf(F, rect(u + d - .02, u + d + .02, 6.5, 9.95), -.77, lead); for (let y = 6.85; y < 9.9; y += .34) leaf(F, rect(u - .6, u + .6, y - .018, y + .018), -.77, lead); }
    for (const k of S) for (let i = 0; i < 5; i++) { const u = k * (.92 + i * .52), y = 14.45 - .73 * Math.abs(u); m.sheet(F, [[u - .17, y - .22 + k * .1, .07], [u + .17, y - .22 - k * .1, .07], [u + .17 + k * .14, y + .2 - k * .1, .07], [u - .17 + k * .14, y + .2 + k * .1, .07]], trim); }
    medallion(F, 0, 14.9, .52);
  } else { m.plate(F, inner, [], -.4, trim); for (const u of lancets) leaf(F, opening(u, .6, 6.5, 9, .98, 2), -.36, '#4a6076', shine); leaf(F, circle(0, 11.28, .6, 8).toReversed(), -.36, '#2c3640', shine); }
  // 박공 양옆의 팔각 기둥과 그 앞 부벽
  for (const s of S) {
    turned(m, [s * 4.65, 19.7], [[1.3, low], [1.3, 14.1], ...fine ? [[1.46, 14.2], [1.46, 14.5]] : [[1.3, 14.5]], [1.2, 14.75], [0, 14.85]], 8, stone, { turn: Math.PI / 8, eaves: 14 });
    if (fine) for (const y of [4.85, 5.7, 10, 13.1]) turned(m, [s * 4.65, 19.7], [[1.3, y - .1], [1.4, y - .04], [1.4, y + .08], [1.3, y + .14]], 8, trim, { turn: Math.PI / 8, eaves: null });
    pier(F, s * 4.75, [[4.9, 2.4, .8], [9.15, 2.05, .62], [11.5, 1.75, .55]], { cap: .85 });
    m.box(s * 4.7 - .34, s * 4.7 + .34, 11.3, 13.2, 20.6, 21.3, stone, 'fblr', plain); gablet(F, s * 4.7, .38, 13.2, .55, 1.4, 2.05); pinnacle([s * 4.7, 13.3, 21.02], .23, 2.5, 4);
  }
  pier(face(5.6, 19.75, 1, 0), 0, [[7.85, 1.35, .62], [11.05, .85, .5]]);

  // ── 현관: 뾰족 아치 둘과 총안 난간
  const P = face(0, 21.4, 0, 1), arches = [-1.68, 1.68];
  m.plate(P, rect(-3.95, 3.95, low, 4.75), arches.map(u => opening(u, 1.02, 0, 2.45, 1.4, n)), 0, stone, { depth: .55, eaves: 4.7 });
  for (const s of S) m.slab(face(s * 3.95, 20.35, s, 0), -1.05, 1.05, low, 4.75, -.01, 0, stone, 'f', { eaves: 4.7 });
  m.slab(P, -3.95, 3.95, 4.68, 4.86, 0, .1, trim, 'ftu', plain); battlement(P, -2.95, 2.95, 4.86, 5.65, -.3, .03, 6); for (const s of S) battlement(face(s * 3.95, 20.35, s, 0), -1.05, 1.05, 4.86, 5.65, -.3, .03, 2);
  m.floor([[-3.95, 19.3], [3.95, 19.3], [3.95, 21.4], [-3.95, 21.4]], 4.9, slab);
  for (const u of [-3.4, 0, 3.4]) pier(P, u, [[3.4, .7, .52], [4.45, .42, .46]], { cap: .72 }); for (const s of S) { m.box(s * 3.4 - .26, s * 3.4 + .26, 4.7, 5.35, 21.3, 21.82, trim, 'fblr', plain); pinnacle([s * 3.4, 5.35, 21.56], .27, 1.35); }
  if (fine) {
    const white = '#d6d2c8', wood = '#7c3b22'; for (const u of arches) { const a = opening(u, 1.02, 0, 2.45, 1.4, n), b = opening(u, 1.02, 0, 2.45, 1.4, n, .26); m.band(P, a, .02, b, .06, trim, plain); m.edge(P, b, .06, 0, trim, false, false); }
    leaf(F, rect(-3.9, 3.9, 0, 4.6), .05, white); for (const s of S) leaf(face(s * 3.9, 20.35, -s, 0), rect(-1.05, 1.05, 0, 4.6), 0, white); m.box(-3.9, 3.9, 4.4, 4.42, 19.3, 20.85, m.finish('stucco', white, .1, .1), 'u', plain);
    for (const u of arches) { leaf(F, opening(u, 1.08, 0, 2.2, 1, 4), .08, '#8f887b'); leaf(F, opening(u, .9, 0, 2.2, .82, 4), .1, '#54281a'); for (const k of S) for (const [a, b] of [[.12, 1.05], [1.15, 2.15]]) m.bar(F, u + k * .45, (a + b) / 2, .13, [.66, b - a, .05], wood, { rough: .55 }); m.bar(F, u, 1.1, .13, [.05, 2.2, .06], '#2c140c', dark); }
    // 아치 사이 벽에 붙은 작은 돌등 모양 장식
    for (const u of [-2.72, -.72, .72, 2.72]) { m.slab(P, u - .1, u + .1, 3.72, 4, 0, .16, trim, 'flru', plain); m.sheet(P, [[u - .14, 4, .2], [u + .14, 4, .2], [u, 4.36, 0]], trim, [0, .5, 1]); for (const k of S) m.sheet(P, [[u + k * .14, 4, .2], [u + k * .14, 4, 0], [u, 4.36, 0]], trim, [k, .5, 0]); }
  } else for (const u of arches) leaf(F, rect(u - 1.02, u + 1.02, 0, 3.9), .05, '#4a3a33');
  m.floor([[-3.95, 19.3], [3.95, 19.3], [3.95, 21.4], [-3.95, 21.4]], .01, slab);

  // ── 종탑
  const T = tower, sides = [[0, 1], [-1, 0], [0, -1], [1, 0]].map(([a, b]) => face(T.x + a * T.h, T.z + b * T.h, a, b)), belfry = [-.7, .7];
  sides.forEach((f, i) => {
    const seen = i < 2, from = seen ? low : 8, small = seen ? [[5.35, 6.35, 7.15], [9.2, 10.2, 11]] : [[9.2, 10.2, 11]], door = i === 0, slit = ([y0, spring, top]) => opening(-.05, .36, y0, spring, top - spring, 3), bells = belfry.map(u => opening(u, .56, 13.45, 16.1, .95, 4));
    m.plate(f, rect(-T.h, T.h, from, 18.35), fine ? [...small.map(slit), ...bells, ...(door ? [opening(-.35, .62, 0, 1.75, .8, 4)] : [])] : [], 0, stone, { depth: .3, eaves: 18 });
    for (const u of S) pier(f, u * 1.9, i === 0 || i === 1 ? [[5.35, 1.5, .7], [9.35, 1.2, .62], [12.95, .95, .58], [14.85, .72, .54], [16, .52, .5]] : [[12.95, .95, .58], [14.85, .72, .54], [16, .52, .5]], { from, cap: .75 });
    m.slab(f, -T.h, T.h, 12.95, 13.2, 0, .16, trim, 'ftu', plain); m.slab(f, -T.h, T.h, 18.1, 18.35, 0, .2, trim, 'ftu', plain); battlement(f, -T.h, T.h, 18.35, 19.25, -.35, .06, 4);
    if (fine) {
      for (const hole of small) { leaf(f, slit(hole), -.28, glass, shine); const a = slit(hole), b = opening(-.05, .36, hole[0], hole[1], hole[2] - hole[1], 3, .15); m.band(f, a, .03, b, .05, trim, plain); m.edge(f, b, .05, 0, trim, false, false); leaf(f, rect(-.07, -.03, hole[0], hole[2]), -.25, lead); for (let y = hole[0] + .3; y < hole[2] - .2; y += .3) leaf(f, rect(-.41, .31, y - .015, y + .015), -.25, lead); m.slab(f, -.55, .45, hole[0] - .14, hole[0], 0, .12, trim, 'ftlr', plain); }
      for (const u of belfry) {
        const a = opening(u, .56, 13.45, 16.1, .95, 4), b = opening(u, .56, 13.45, 16.1, .95, 4, .18), louver = m.finish('stone', '#c9c8c0', .2, .3); m.band(f, a, .02, b, .1, trim, plain); m.edge(f, b, .1, 0, trim, false, false);
        leaf(f, rect(u - .56, u + .56, 13.45, 16.3), -.3, '#1d1d1c'); for (let k = 0; k < 9; k++) { const y = 13.5 + k * .295; m.sheet(f, [[u - .55, y, -.1], [u + .55, y, -.1], [u + .55, y + .24, -.2], [u - .55, y + .24, -.2]], louver, [0, .3, 1]); }
        m.plate(f, a, [-.29, .29].map(d => opening(u + d, .215, 13.5, 15.55, .42, 3)), -.06, trim, { depth: .12 }); const o = circle(u, 16.45, .16, 12), q = circle(u, 16.45, .24, 12); m.band(f, [...o, o[0]], -.02, [...q, q[0]], -.02, trim, plain); m.edge(f, q, -.02, -.06, trim, true, false); leaf(f, petals(u, 16.45, .15, 4, .065), -.05, '#8d8579', { rough: .9 });
      }
      for (let k = 0; k < 9; k++) { const u = -1.2 + k * .3; m.slab(f, u - .08, u + .08, 12.72, 12.95, 0, .13, trim, 'flru', plain); }
      m.slab(f, -.17, .17, 13.2, 15, 0, .34, trim, 'flr', plain); m.sheet(f, [[-.19, 15, .36], [.19, 15, .36], [.19, 15.12, .22], [-.19, 15.12, .22]], trim, [0, 1, 1]); m.slab(f, -.17, .17, 15.1, 15.75, 0, .22, trim, 'flr', plain); gablet(f, 0, .2, 15.75, .36, 0, .26); m.slab(f, -.15, .15, 15.7, 17.95, 0, .1, trim, 'flrt', plain);
      if (seen) { m.slab(f, -.4, .4, 4.75, 5.05, 0, .2, trim, 'flrt', plain); m.slab(f, -.25, .25, 4.5, 4.75, 0, .13, trim, 'flru', plain); }
      if (door) { const u = -.35, a = opening(u, .62, 0, 1.75, .8, 4); leaf(f, a, -.28, '#5a2c1a'); m.band(f, a, .02, opening(u, .62, 0, 1.75, .8, 4, .24), .1, trim, plain); m.edge(f, opening(u, .62, 0, 1.75, .8, 4, .24), .1, 0, trim, false, false); m.bar(f, u, .9, -.24, [.05, 1.8, .05], '#2c140c', dark); for (const k of S) m.bar(f, u + k * .31, .95, -.24, [.4, 1.5, .05], '#8a4526', { rough: .55 }); }
      if (i === 1) { leaf(f, rect(-.35, .35, 2.05, 2.85), .03, glass, shine); m.slab(f, -.45, .45, 1.93, 2.05, 0, .1, trim, 'ftlr', plain); m.slab(f, -.45, .45, 2.85, 2.97, 0, .06, trim, 'ftu', plain); }
    } else { for (const u of belfry) leaf(f, rect(u - .5, u + .5, 13.45, 16.8), .03, '#a9a294'); for (const [y0, , y1] of small) leaf(f, rect(-.4, .3, y0, y1), .03, glass, shine); if (door) leaf(f, rect(-.95, .25, 0, 2.4), .03, '#5a2c1a'); }
  });
  m.floor([[T.x - T.h, T.z - T.h], [T.x + T.h, T.z - T.h], [T.x + T.h, T.z + T.h], [T.x - T.h, T.z + T.h]], 18.4, slab);
  for (const a of S) for (const b of S) {
    const x = T.x + a * 1.98, z = T.z + b * 1.98; m.box(x - .44, x + .44, 16.6, 19.2, z - .44, z + .44, stone, 'fblr', plain); pinnacle([x, 19.6, z], .3, 1.5, 4);
    if (!fine) continue;
    const c = face(x, z, a, 0), e = face(x, z, 0, b); for (const f of [c, e, face(x, z, -a, 0), face(x, z, 0, -b)]) gablet(f, 0, .48, 19.2, .62, 0, .48);
    for (const f of [c, e]) { m.slab(f, -.27, .27, 16, 18.55, .4, .78, stone, 'flr', plain); gablet(f, 0, .3, 18.55, .42, .4, .82); const [px, , pz] = f.at ? f.at(0, 0, .6) : [f === c ? x + a * .6 : x, 0, f === e ? z + b * .6 : z]; pinnacle([px, 18.7, pz], .14, .95, 3); }
  }
  // 여덟 모 뾰족지붕과 네 방향의 작은 환기창, 꼭대기 십자가
  const half = y => 1.95 - .1525 * (y - 18.9); spun(m, [T.x, T.z], [[half(18.4), 18.4], [half(29.9), 29.9], [.16, 30.2], [.1, 30.5]], 8, '#4a4648', { rough: .6, metal: .25 }, { turn: Math.PI / 8 });
  if (fine) for (const [a, b] of [[0, 1], [-1, 0], [0, -1], [1, 0]]) { const r = half(19.9) * Math.cos(Math.PI / 8), f = face(T.x + a * r, T.z + b * r, a, b); leaf(f, [[-.26, 19.95], [.26, 19.95], [.26, 20.55], [0, 20.95], [-.26, 20.55]], .12, '#1f1e20'); for (const k of S) { m.bar(f, k * .29, 20.25, -.02, [.06, .7, .3], '#3d393b', dark); } m.bar(f, 0, 19.9, .02, [.72, .08, .36], '#3d393b', dark); }
  const c = face(T.x, T.z, 0, 1), iron = { rough: .5, metal: .5 }; m.bar(c, 0, 31.9, 0, [.2, 2.9, .2], '#3a3436', iron); m.bar(c, 0, 32.45, 0, [1.56, .2, .2], '#3a3436', iron);

  // ── 북동쪽 덧집: 정면 팔 옆에 붙은 낮은 맞배집
  { const x1 = 10.1, z0 = 15.8, z1 = 20.35, top = 11, y = 8.4, mid = (z0 + z1) / 2, f = face(0, z1, 0, 1), g = face(x1, mid, 1, 0), w = (z1 - z0) / 2;
    m.plate(f, rect(5.8, x1, low, y), [], 0, stone, { eaves: y }); m.plate(g, [[-w, low], [w, low], [w, y], [0, top], [-w, y]], [], 0, stone, { eaves: y }); coping(g, [[-w - .1, y + .1], [0, top + .25], [w + .1, y + .1]], -.3, .1);
    m.slab(face(0, z0, 0, -1), -x1, -9.9, low, y, -.01, 0, stone, 'f', plain); const out = .35, drop = (top - y) / w * out; m.poly([[4.4, top, mid], [x1 - .2, top, mid], [x1 - .2, y - drop, z1 + out], [6.9, y - drop, z1 + out]], tile, [0, 1, 1], plain); m.poly([[4.4, top, mid], [x1 - .2, top, mid], [x1 - .2, y, z0], [4.4, y, z0]], tile, [0, 1, -1], plain);
    m.slab(f, 5.8, x1, y - .3, y - .18, 0, .3, m.finish('stucco', '#4c4038', .3, .4), 'fu', plain); m.slab(f, 5.8, x1, 1.68, 1.82, 0, .08, trim, 'ftu', plain);
    if (fine) { leaf(f, rect(8.1, 9.3, 5.6, 7.2), .03, glass, shine); for (const [a, b, p, q] of [[7.95, 8.1, 5.5, 7.35], [9.3, 9.45, 5.5, 7.35], [7.95, 9.45, 7.2, 7.35], [7.95, 9.45, 5.45, 5.6], [8.65, 8.75, 5.6, 7.2]]) m.slab(f, a, b, p, q, 0, .1, trim, 'ftlru', plain); } }
  // ── 북서쪽 덧집: 항공 사진에만 보이는 낮은 맞배집
  { const x0 = 5.9, x1 = 14, z0 = -23.1, z1 = -14.9, y = 5, top = 7.6, mid = (z0 + z1) / 2, w = (z1 - z0) / 2; m.box(x0, x1, low, y, z0, z1, stone, 'fblr'); for (const s of S) { m.sheet(face(s < 0 ? x0 : x1, mid, s, 0), [[-w, y, 0], [w, y, 0], [0, top, 0]], stone); m.poly([[x0 - .2, top, mid], [x1 + .2, top, mid], [x1 + .2, y - .2, mid + s * (w + .3)], [x0 - .2, y - .2, mid + s * (w + .3)]], tile, [0, 1, s], plain); } }

  // ── 정면 계단: 현관 바닥에서 동쪽 마당으로 내려간다
  { const x0 = -11, x1 = 8.2, z = 23.9, count = fine ? 9 : 3, rise = 1.45 / count, tread = 3.6 / count; m.floor([[x0, 18], [x1, 18], [x1, z], [x0, z]], 0, slab); const f = face(0, z, 0, 1);
    for (let i = 0; i < count; i++) { m.slab(f, x0, x1, i === count - 1 ? low - .6 : -rise * (i + 1), -rise * i, 0, tread * i, slab, 'f', plain); m.sheet(f, [[x0, -rise * (i + 1), tread * i], [x1, -rise * (i + 1), tread * i], [x1, -rise * (i + 1), tread * (i + 1)], [x0, -rise * (i + 1), tread * (i + 1)]], slab, [0, 1, 0]); }
    for (const s of S) { const g = face(s < 0 ? x0 : x1, 0, s, 0); m.sheet(g, [[18, low - .6, 0], [z + 3.6, low - .6, 0], [z + 3.6, -1.45, 0], [z, 0, 0], [18, 0, 0]].map(([p, q, w]) => [s < 0 ? p : -p, q, w]), slab); } }
  return m.build('youngnak-church');
}
