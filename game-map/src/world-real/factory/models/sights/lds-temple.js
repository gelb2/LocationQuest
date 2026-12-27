// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#예수그리스도-후기성도-교회-서울-성전)
// 예수그리스도 후기성도 교회 서울 성전: 화강석 벽이 앞뒤에서 V자로 모이고 흰 첨탑 여섯이 서는 긴 맞배지붕 건물. 앞 첨탑 위에 나팔을 든 금색 천사상이 있다.
// 원점은 지도 윤곽의 가운데이고 앞 첨탑이 선 남남동쪽이 +z다. 높이와 자리는 사진 다섯 장에서 함께 푼 카메라로 쟀고 높이 0은 앞 첨탑 받침이 선 꽃밭이다. 현관 앞 땅은 그보다 0.75 m 낮다.
import { Mason, face } from '../mason.js';
import { letters, strokesOf } from '../letters.js';
import { ball, spun } from './round-parts.js';
import { brush } from './temple-hall.js';

const FOOT = -1.1, LOW = -.76, CX = -.15, S2 = Math.SQRT1_2, plain = { eaves: null };
/** V자 벽의 끝(옆벽 쪽)과 앞 모서리. s는 끝에서 앞으로 잰 길이다. */
const END = [10.48, 17.12], NOSE = [.83, 26.9], RUN = Math.hypot(END[0] - NOSE[0], NOSE[1] - END[1]), top = s => Math.min(11.04, 5.47 + .427 * s), brow = s => Math.min(10.18, 4.61 + .427 * s);
const POSTS = [5.75, 7.2, 8.7, 10.15], ARCHES = [5.55, 6.13, 6.75], eave = [12.7, 4.2], ridge = 10.9, roofAt = x => ridge - (ridge - eave[1]) * Math.abs(x) / eave[0];
/** 첨탑 잎의 옆선 [모서리에서 골까지, 갈라진 높이]와 벽 가운데 골의 깊이. */
const LEAF = [[1, 0], [.86, .34], [.58, .66], [.3, .86], [0, 1]], CREASE = .93;
/** letters.js의 획에 쌍기역이 없어 '께'의 ㄲ을 좁은 ㄱ 둘로 긋는다. */
const strokes = char => { if (char !== '께') return strokesOf(char); const [g, ...rest] = strokesOf('게'); return [...[.02, .29].map(x0 => g.map(([x, y]) => [x0 + (x - .02) * .46, y])), ...rest]; };
const matt = { rough: .85, metal: 0 }, paint = { rough: .45, metal: .05 }, steel = { rough: .32, metal: .7 }, gold = { rough: .3, metal: .75 }, glass = { rough: .18, metal: .25, glow: .05 };
const tone = { white: '#eceeef', tile: '#3a3b3d', gold: '#d9a83a', letter: '#c79a45', pane: '#26332f', deep: '#191c1d', steel: '#aeb3b5', beam: '#6d7174', soffit: '#4b4a46', ring: '#b7bfba', joint: '#5b6163' };

export function ldsTemple(lib, options) {
  const m = new Mason(lib, options), { fine } = m, { tri, quad, box, flush } = brush(m);
  const granite = m.finish('stone-large', '#bcc0c0', .15, .22), small = m.finish('stone', '#aeb3b3', .15, .22), trim = m.finish('stone-large', '#c6c9c8', .12, .2), shade = m.finish('stone', '#8d9293', .2, .35), slate = m.finish('slate', '#77716c', .35, .35), black = m.finish('slate', '#46484a', .25, .35), flat = m.finish('concrete', '#8b8e8d', .3, .4);
  const span = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return { f: face(...a, -(b[1] - a[1]) / L, (b[0] - a[0]) / L), L }; };
  const leaf = (f, path, w, color, finish = matt) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish), rect = (u0, u1, y0, y1) => [[u0, y0], [u1, y0], [u1, y1], [u0, y1]];

  for (const back of [false, true]) for (const side of [-1, 1]) vee(side, back);
  for (const side of [-1, 1]) flank(side);
  prow(1); prow(-1); roof(); porch();
  tower(CX, 29.86, true); tower(CX, -29.86, false);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = CX + sx * 12.95, z = sz * 16.84; pillar(x, z, .86, FOOT, 5.36); tiles(x, z, 1.01, .66, 5.36); needle(x, z, 5.46, 11); }
  angel();
  flush(); return m.build('예수그리스도 후기성도 교회 서울 성전');

  /** 가운데로 갈수록 높아지는 V자 벽 하나. 앞쪽 둘에만 벽감과 세로 기둥이 있고, 창은 왼쪽 벽에만 보인다. */
  function vee(side, back) {
    const e = [CX + side * END[0], END[1] * (back ? -1 : 1)], n = [CX + side * NOSE[0], NOSE[1] * (back ? -1 : 1)], ends = (side < 0) !== back, { f, L } = ends ? span(e, n) : span(n, e), U = s => ends ? s : L - s, map = path => path.map(([s, y]) => [U(s), y]), w = .16;
    const sheet = (path, at, finish = granite, out = [0, 0, 1], opts = plain) => m.sheet(f, map(path).map(([u, y]) => [u, y, at]), finish, out, opts), strip = (a, b, lo, hi, at, finish) => sheet([[a, lo(a)], [b, lo(b)], [b, hi(b)], [a, hi(a)]], at, finish);
    const under = (a, b, line, w0, w1) => m.sheet(f, [[U(a), line(a), w0], [U(b), line(b), w0], [U(b), line(b), w1], [U(a), line(a), w1]], shade, [0, -1, 0], plain);
    for (const [a, b] of [[0, 13.05], [13.05, L]]) { strip(a, b, brow, top, w, trim); m.sheet(f, [[U(a), top(a), w], [U(b), top(b), w], [U(b), top(b), -.35], [U(a), top(a), -.35]], trim, [0, 1, 0]); }
    m.sheet(f, [[U(0), top(0) - 1, -.35], [U(13), top(13) - 1.6, -.35], [U(13), top(13), -.35], [U(0), top(0), -.35]], granite, [0, 0, -1], plain);
    if (back || !fine) { sheet([[0, FOOT], [L, FOOT], [L, brow(L)], [13.05, brow(L)], [0, brow(0)]], fine ? 0 : w - .01); if (fine) under(0, 13.05, brow, 0, w); if (!back) for (const [i, p] of ARCHES.entries()) leaf(f, map([[POSTS[i] + .2, .2], [POSTS[i + 1] - .2, .2], [POSTS[i + 1] - .2, p - .5], [(POSTS[i] + POSTS[i + 1]) / 2, p], [POSTS[i] + .2, p - .5]]), w + .02, '#a2a8a9'); return; }
    const second = s => brow(s) - .25, h = .16;
    under(0, 13.05, brow, 0, w); for (const [a, b] of [[0, POSTS[0] - h], [POSTS[3] + h, 13.05]]) { strip(a, b, second, brow, w / 2, trim); under(a, b, second, 0, w / 2); }
    for (const [a, b] of [...POSTS.map(s => [s - h, s + h]), [13.05, L]]) { sheet([[a, FOOT], [b, FOOT], [b, brow(b)], [a, brow(a)]], w, trim); for (const [s, k] of [[a, -1], [b, 1]]) if (s < L) m.sheet(f, [[U(s), FOOT, -.14], [U(s), FOOT, w], [U(s), brow(s), w], [U(s), brow(s), -.14]], trim, [ends ? k : -k, 0, 0], plain); }
    sheet([[0, FOOT], [POSTS[0] - h, FOOT], [POSTS[0] - h, brow(POSTS[0] - h)], [0, brow(0)]], 0);
    ARCHES.forEach((peak, i) => {
      const a = POSTS[i] + h, b = POSTS[i + 1] - h, c = (a + b) / 2, r = (b - a) / 2 - .03, n = 10, bow = Array.from({ length: n + 1 }, (_, k) => { const t = Math.PI * (1 - k / n); return [c + Math.cos(t) * r, peak - r + Math.sin(t) * r]; });
      for (let k = 1; k <= n; k++) sheet([bow[k - 1], bow[k], [bow[k][0], brow(bow[k][0])], [bow[k - 1][0], brow(bow[k - 1][0])]], 0);
      for (const [p, q] of [[a, bow[0][0]], [bow[n][0], b]]) sheet([[p, FOOT], [q, FOOT], [q, brow(q)], [p, brow(p)]], 0);
      sheet([[bow[0][0], FOOT], [bow[n][0], FOOT], ...bow.toReversed()], -.14, small);
      m.edge(f, map([[bow[0][0], FOOT], ...bow, [bow[n][0], FOOT]]), 0, -.14, shade, false, true);
      for (const s of [bow[0][0], bow[n][0]]) { const u = U(s); m.slab(f, u - .05, u + .05, peak - r - .07, peak - r + .01, 0, .05, trim, 'flru', plain); }
    });
    const a = POSTS[3] + h, b = 13.05, doors = side < 0 ? [[10.42, 11.28], [11.88, 12.76]] : [], sill = -.36, head = 1.94; let s = a;
    for (const [p, q] of doors) { sheet([[s, FOOT], [p, FOOT], [p, head], [s, head]], 0); sheet([[p, FOOT], [q, FOOT], [q, sill], [p, sill]], 0); s = q; } if (doors.length) { sheet([[s, FOOT], [b, FOOT], [b, head], [s, head]], 0); sheet([[a, head], [b, head], [b, brow(b)], [a, brow(a)]], 0); } else sheet([[a, FOOT], [b, FOOT], [b, brow(b)], [a, brow(a)]], 0);
    for (const [p, q] of doors) { const path = map([[p, sill], [q, sill], [q, head], [p, head]]); m.edge(f, path, 0, -.28, trim, true, true); leaf(f, path, -.27, tone.pane, glass); const [u0, u1] = [U(p), U(q)].sort((x, y) => x - y); for (const [x0, x1, y0, y1] of [[u0, u0 + .07, sill, head], [u1 - .07, u1, sill, head], [u0, u1, head - .07, head], [u0, u1, sill, sill + .07]]) box(f, x0, x1, y0, y1, -.27, -.2, tone.steel, 'flrtu', steel); }
  }

  /** 두 V자 벽이 만나는 앞 끝: 여섯모로 깎은 머리와 좁고 깊은 유리 틈. 뒤쪽에는 틈을 넣지 않는다. */
  function prow(k) {
    const f = face(CX, k * 27.06, 0, k), cap = 11.27, side = 10.96, shell = [[-.92, FOOT], [.92, FOOT], [.92, side], [.46, cap], [-.46, cap], [-.92, side]], slit = (h, y1, cut) => [[-h, .35], [h, .35], [h, y1 - cut], [h * .45, y1], [-h * .45, y1], [-h, y1 - cut]];
    if (fine && k > 0) { const outer = slit(.6, 10.56, .34), inner = slit(.44, 10.36, .3); m.plate(f, shell, [outer], 0, trim, plain); m.band(f, [...outer, outer[0]], 0, [...inner, inner[0]], -.24, granite, plain); m.edge(f, inner, -.24, -.4, m.finish('concrete', '#4a4d4e', .2, .3)); leaf(f, inner, -.39, tone.deep, glass); for (const u of [-.13, .13]) box(f, u - .02, u + .02, .35, 10, -.39, -.34, '#3c3f40', 'flr', paint); }
    else { m.plate(f, shell, [], 0, trim, plain); if (k > 0) leaf(f, slit(.42, 10.35, .32), .02, tone.deep, glass); }
    for (let i = 1; i < 5; i++) { const [a, b] = [shell[i], shell[i + 1]], up = i > 1; m.sheet(f, [[...a, 0], [...b, 0], [...b, -1.1], [...a, -1.1]], up ? trim : granite, i === 1 ? [1, 0, 0] : [(a[0] + b[0]) / 2, 1, 0], plain); }
    m.sheet(f, [[-.92, FOOT, 0], [-.92, FOOT, -1.1], [-.92, side, -1.1], [-.92, side, 0]], granite, [-1, 0, 0], plain); m.sheet(f, shell.slice(2).map(([u, y]) => [u, y, -1.1]), granite, [0, 0, -1], plain);
    // 앞 첨탑 받침과 잇는 낮은 벽.
    m.slab(f, -.62, .62, FOOT, 3.5, 0, 1.6, granite, 'lr', plain); for (const s of [-1, 1]) m.sheet(f, [[s * .82, 3.42, 0], [s * .82, 3.42, 1.7], [0, 3.72, 1.7], [0, 3.72, 0]], black, [s * .3, 1, 0], plain); if (fine) for (const s of [-1, 1]) for (let q = .15; q < 1.5; q += .28) roll(m.on(f, s * .84, 3.44, q), m.on(f, s * .3, 3.68, q));
  }

  /** 옆벽: 처마 밑에 납작한 받침이 벽에서 비스듬히 나오고 그 사이가 둥근 아치로 이어진다. */
  function flank(side) {
    const z = 15.95, f = face(CX + side * 11.65, 0, side, 0), jog = side < 0 ? span([CX - 12.25, 16.92], [CX - END[0], END[1]]) : span([CX + END[0], END[1]], [CX + 12.25, 16.92]), rear = side < 0 ? span([CX - END[0], -END[1]], [CX - 12.25, -16.92]) : span([CX + 12.25, -16.92], [CX + END[0], -END[1]]);
    for (const [g, low] of [[jog, side < 0], [rear, side > 0]]) { const [a, b] = low ? [4.88, 5.47] : [5.47, 4.88]; m.sheet(g.f, [[0, FOOT, 0], [g.L, FOOT, 0], [g.L, b, 0], [0, a, 0]], granite, [0, 0, 1], plain); m.sheet(g.f, [[0, a, 0], [g.L, b, 0], [g.L, b, -.3], [0, a, -.3]], trim, [0, 1, 0]); m.sheet(g.f, [[0, 3, -.3], [g.L, 3, -.3], [g.L, b, -.3], [0, a, -.3]], granite, [0, 0, -1], plain); }
    m.sheet(f, [[-z, FOOT, 0], [z, FOOT, 0], [z, 4.2, 0], [-z, 4.2, 0]], granite, [0, 0, 1], { eaves: 4.2 });
    const D = .6, n = 27, pitch = 2 * z / n, h = .15, r = pitch / 2 - h, spring = 3.27 - r, LINTEL = 3.32, steps = fine ? 6 : 2;
    m.slab(f, -z, z, LINTEL, 4.24, 0, D, granite, fine ? 'flr' : 'fulr', plain);
    if (!fine) { m.slab(f, -z, z, 1.75, LINTEL, 0, .3, shade, 'f', plain); return; }
    for (const y of [3.5, 3.63]) m.slab(f, -z, z, y - .035, y + .035, D, D + .035, trim, 'fut', plain);
    for (let i = 0; i <= n; i++) {
      const u = -z + i * pitch, a = Math.max(-z, u - h), b = Math.min(z, u + h);
      m.sheet(f, [[a, 1.97, D], [b, 1.97, D], [b, LINTEL, D], [a, LINTEL, D]], trim, [0, 0, 1], plain); m.sheet(f, [[a, 1.32, 0], [b, 1.32, 0], [b, 1.97, D], [a, 1.97, D]], shade, [0, -1, 1], plain);
      for (const [s, k] of [[a, -1], [b, 1]]) m.sheet(f, [[s, 1.32, 0], [s, 1.97, D], [s, spring, D], [s, spring, 0]], granite, [k, 0, 0], plain);
      if (i === n) break; const c = u + pitch / 2, bow = Array.from({ length: steps + 1 }, (_, k) => { const t = Math.PI * (1 - k / steps); return [c + Math.cos(t) * r, spring + Math.sin(t) * r]; });
      for (let k = 1; k <= steps; k++) { const [p, q] = [bow[k - 1], bow[k]]; m.sheet(f, [[...p, D], [...q, D], [q[0], LINTEL, D], [p[0], LINTEL, D]], trim, [0, 0, 1], plain); m.sheet(f, [[...p, 0], [...p, D], [...q, D], [...q, 0]], shade, [c - (p[0] + q[0]) / 2, -1, 0], plain); }
    }
  }

  /** 맞배지붕과 화강석 용마루, 처마의 기왓골. */
  function roof() {
    const half = [[0, 26.3], [END[0], END[1] - .1], [12.2, 16.7], [eave[0], 15.95]];
    for (const s of [-1, 1]) { const path = [...half, ...half.toReversed().map(([x, z]) => [x, -z])]; m.poly(path.map(([x, z]) => [CX + s * x, roofAt(x), z]), slate, [s * .5, 1, 0], plain); const f = face(CX + s * eave[0], 0, s, 0); m.sheet(f, [[-15.95, eave[1] - .1, 0], [15.95, eave[1] - .1, 0], [15.95, eave[1], 0], [-15.95, eave[1], 0]], slate, [0, 0, 1], plain); m.sheet(f, [[-15.95, eave[1] - .1, 0], [15.95, eave[1] - .1, 0], [15.95, eave[1] - .06, -.5], [-15.95, eave[1] - .06, -.5]], shade, [0, -1, 0], plain); }
    m.box(CX - .19, CX + .19, 10.5, 11.32, -26.2, 26.2, trim, 'lrt', plain); if (!fine) return; m.box(CX - .25, CX + .25, 11.27, 11.36, -26.1, 26.1, trim, 'lrtu', plain);
    for (const s of [-1, 1]) { const f = face(CX + s * eave[0], 0, s, 0); quad([CX + s * .19, 11, -26], [CX + s * .19, 11, 26], [CX + s * .62, roofAt(.62) + .1, 26], [CX + s * .62, roofAt(.62) + .1, -26], tone.tile, matt); quad([CX + s * .62, roofAt(.62) + .1, -26], [CX + s * .62, roofAt(.62) + .1, 26], [CX + s * .62, roofAt(.62), 26], [CX + s * .62, roofAt(.62), -26], tone.tile, matt); for (let u = -15.8; u < 15.9; u += .32) roll(m.on(f, u, eave[1] + .03, .06), m.on(f, u, roofAt(eave[0] - .42) + .03, -.42), .075); }
  }

  /** 기왓골 한 줄: 처마 끝에서 위로 오르는 세모 막대와 둥근 마구리. */
  function roll(low, high, r = .052) {
    const dx = high[0] - low[0], dz = high[2] - low[2], L = Math.hypot(dx, dz) || 1, sx = -dz / L * r, sz = dx / L * r, up = r * 1.25, a = [low[0] + sx, low[1], low[2] + sz], b = [low[0] - sx, low[1], low[2] - sz], c = [low[0], low[1] + up, low[2]], A = [high[0] + sx, high[1], high[2] + sz], B = [high[0] - sx, high[1], high[2] - sz], C = [high[0], high[1] + up, high[2]];
    quad(a, c, C, A, tone.tile, matt); quad(c, b, B, C, tone.tile, matt); tri(tone.tile, matt, b, c, a);
  }

  /** 45도 돌아간 네모 기둥. r은 가운데에서 모서리까지. */
  function pillar(x, z, r, y0, y1) { for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) m.poly([[x + sx * r, y0, z], [x, y0, z + sz * r], [x, y1, z + sz * r], [x + sx * r, y1, z]], granite, [sx * S2, 0, sz * S2], { eaves: y1 }); }
  /** 받침의 단마다 두른 기와 띠. r은 바깥, q는 안쪽 모서리까지의 길이. */
  function tiles(x, z, r, q, y) {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      m.poly([[x + sx * r, y - .08, z], [x, y - .08, z + sz * r], [x, y + .16, z + sz * q], [x + sx * q, y + .16, z]], black, [sx * S2, 1, sz * S2], plain); m.poly([[x + sx * r, y - .16, z], [x, y - .16, z + sz * r], [x, y - .08, z + sz * r], [x + sx * r, y - .08, z]], black, [sx, 0, sz], plain);
      if (!fine) continue; const f = face(x + sx * r / 2, z + sz * r / 2, sx * S2, sz * S2), half = r * S2, deep = (r - q) * S2, n = Math.round(half * 2 / .19);
      for (let i = 0; i < n; i++) { const u = -half + (i + .5) * 2 * half / n, end = Math.min(deep, half - Math.abs(u) + .02); roll(m.on(f, u, y - .1, .03), m.on(f, u, y - .1 + (end + .05) / (deep + .05) * .27, -end)); }
    }
    if (fine) m.poly([[x + r, y - .16, z], [x, y - .16, z + r], [x - r, y - .16, z], [x, y - .16, z - r]], shade, [0, -1, 0], plain);
  }

  /** 앞뒤 첨탑: 위로 갈수록 좁아지는 세 단 받침. 글자는 사진이 있는 앞 첨탑에만 있다. */
  function tower(x, z, main) {
    const r = [1.42, 1.17, .92], y = [5.11, 8.21, 11.3]; let from = FOOT;
    r.forEach((d, i) => { pillar(x, z, d, from, y[i]); tiles(x, z, d + .16, r[i + 1] ?? .66, y[i]); from = y[i] + .1; });
    needle(x, z, 11.4, main ? 8.45 : 10.6); if (!main) return;
    const d = r[1], line = (sx, text, u0, wide, y0, size, units) => { const f = face(x + sx * d / 2, z + d / 2, sx * S2, S2), k = wide / (units * size), thin = { ...f, tx: f.tx * k, tz: f.tz * k }; if (fine) letters(m, thin, text, (u0 - d * S2) / k, y0, .05, size, tone.letter, { thick: .13, gap: .12, finish: { rough: .35, metal: .55, glow: .25 }, strokes }); else leaf(f, rect(u0 - d * S2, u0 - d * S2 + wide, y0 + size * .25, y0 + size * .75), .03, tone.letter, gold); };
    line(-1, '예수 그리스도', .07, 1.52, 6.97, .36, 7.12); line(-1, '후기성도교회', .25, 1.18, 6.6, .28, 6.6); line(-1, '한국 서울 성전', .17, 1.33, 5.99, .28, 7.64);
    line(1, '주님께 거룩함', .05, 1.52, 6.93, .34, 7.12); line(1, '주님의 집', .27, 1.1, 6.29, .34, 4.88);
  }

  /** 흰 첨탑: 모서리마다 끝이 뾰족한 잎이 겹겹이 감싸며 좁아진다. tall에서 끊는다. */
  function needle(x, z, y0, tall) {
    const tiers = [[-.1, .66, 1.7, .59, 2.62, .665], [1.5, .51, 3.98, .42, 4.87, .49], [3.8, .385, 5.75, .315, 6.52, .37], [5.6, .3, 7.5, .24, 8.2, .29]], full = 11, tip = tall < 9 ? .2 : 0, at = (k, r, y) => { const a = k * Math.PI / 4, q = k % 2 ? r * S2 : r; return [x + Math.sin(a) * q, y0 + y, z + Math.cos(a) * q]; };
    if (!fine) { for (let k = 0; k < 8; k += 2) { quad(at(k, .66, -.1), at(k + 2, .66, -.1), at(k + 2, .4, 4.9), at(k, .4, 4.9), tone.white, paint); if (tip) quad(at(k, .4, 4.9), at(k + 2, .4, 4.9), at(k + 2, tip, tall), at(k, tip, tall), tone.white, paint); else tri(tone.white, paint, at(k, .4, 4.9), at(k + 2, .4, 4.9), at(k, 0, tall)); } return; }
    for (const [lo, r0, mid, r1, peak, r2] of tiers) for (let k = 0; k < 8; k += 2) for (const s of [-1, 1]) {
      const j = (k + s + 8) % 8, put = (...p) => { const o = s > 0 ? p : p.reverse(); if (o.length > 3) quad(...o, tone.white, paint); else tri(tone.white, paint, ...o); }, up = peak - mid;
      // 잎의 모서리(k)에서 벽 가운데의 골(j)까지. t는 모서리에서 골까지, q는 잎이 갈라진 뒤의 높이. 잎 끝은 바깥으로 살짝 벌어진다.
      const on = (t, q, deep = 0) => { const r = r1 + (r2 - r1) * q ** 1.7 - deep, y = mid + up * q - deep * .5, a = at(k, r, y), b = at(j, r * CREASE, y); return a.map((v, i) => v + (b[i] - v) * t); };
      put(at(k, r0, lo), at(j, r0 * CREASE, lo), at(j, r1 * CREASE, mid), at(k, r1, mid));
      LEAF.slice(1).forEach(([t, q], i) => { const [t0, q0] = LEAF[i], a = on(t0, q0), b = on(t, q), d = .035 + r2 * .08; if (t) { put(on(0, q0), a, b, on(0, q)); } else put(on(0, q0), a, b); put(a, on(t0, q0, d), on(t, q, d), b); });
    }
    for (let k = 0; k < 8; k++) { const j = (k + 1) % 8, r = .225; if (tip) { quad(at(k, r, 7.4), at(j, r, 7.4), at(j, tip, tall), at(k, tip, tall), tone.white, paint); tri(tone.white, paint, at(k, tip, tall), at(j, tip, tall), [x, y0 + tall, z]); } else tri(tone.white, paint, at(k, r, 7.4), at(j, r, 7.4), [x, y0 + full * tall / 11, z]); }
  }

  /** 금색 공 위에 서서 나팔을 부는 천사상. */
  function angel() {
    const x = CX + .02, z = 29.86, y = 20.33, n = fine ? 10 : 4, limb = (points, radii, sides = fine ? 5 : 3) => { for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], d = b.map((v, k) => v - a[k]), L = Math.hypot(...d), t = d.map(v => v / L), h = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0], p = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]], P = Math.hypot(...p), u = p.map(v => v / P), w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], ring = (c, r, k) => c.map((v, q) => v + (Math.cos(k * 2 * Math.PI / sides) * u[q] + Math.sin(k * 2 * Math.PI / sides) * w[q]) * r); for (let k = 0; k < sides; k++) quad(ring(a, radii[i - 1], k), ring(a, radii[i - 1], k + 1), ring(b, radii[i], k + 1), ring(b, radii[i], k), tone.gold, gold); } };
    spun(m, [CX, z], ball(20.08, .25, -80, 90, fine ? 6 : 2), fine ? 12 : 5, tone.gold, gold);
    spun(m, [x, z], [[.13, y - .05], [.25, y + .02], [.24, y + .16], [.19, y + .55], [.165, y + .95], [.15, y + 1.15], [.18, y + 1.38], [.21, y + 1.55], [.15, y + 1.68], [.065, y + 1.73], [.06, y + 1.8]], n, tone.gold, gold, { squash: .82 });
    spun(m, [x, z + .03], ball(y + 1.92, .115, -80, 90, fine ? 5 : 2, 1.15), fine ? 8 : 4, tone.gold, gold);
    limb([[x + .17, y + 1.53, z], [x + .27, y + 1.17, z - .16], [x + .25, y + .86, z - .4]], [.075, .06, .035]);
    limb([[x - .17, y + 1.55, z], [x - .16, y + 1.62, z + .36], [x + .02, y + 1.84, z + .68]], [.075, .06, .035]);
    limb([[x + .01, y + 1.87, z + .13], [x + .1, y + 1.98, z + .75], [x + .15, y + 2.06, z + 1.18], [x + .16, y + 2.09, z + 1.31]], [.015, .022, .032, .085]);
    // 뒤로 날리는 옷자락.
    const A = [-1, 1].map(k => [x + k * .12, y + .8, z - .12]), B = [-1, 1].map(k => [x + k * .13, y + .24, z - .37]), C = [-1, 1].map(k => [x + k * .225, y + .1, z - .03]);
    if (fine) { quad(A[1], B[1], B[0], A[0], tone.gold, gold); quad(B[0], B[1], C[1], C[0], tone.gold, gold); tri(tone.gold, gold, A[1], C[1], B[1]); tri(tone.gold, gold, A[0], B[0], C[0]); }
  }

  /** 앞 오른쪽의 낮은 현관: 둥근 통 지붕, 기둥 둘, 창살 유리문. */
  function porch() {
    const path = [[.55, 28.1], [9.74, 28.1], [12.16, 26.16], [9.9, 23.95], [13.15, 20.5], [END[0] + CX - .2, 17.2], [.9, 26.7]], H = 2.68, c = 6.81, R = 1.78, r = 1.32, Y = 1.9, back = 20.6, front = 33, n = fine ? 18 : 6;
    m.floor(path, H, flat);
    for (let i = 0; i < 5; i++) {
      const { f, L } = span(path[i], path[i + 1]), gaps = i ? [[0, L]] : [[0, 4.9], [7.62, L]];
      for (const [a, b] of gaps) { m.slab(f, a, b, FOOT, H + .02, 0, 0, granite, 'f', { eaves: H }); m.sheet(f, [[a, H, .16], [b, H, .16], [b, H + .24, -.16], [a, H + .24, -.16]], black, [0, 1, 1], plain); m.sheet(f, [[a, H - .1, .16], [b, H - .1, .16], [b, H, .16], [a, H, .16]], black, [0, 0, 1], plain); if (fine) { m.sheet(f, [[a, H, -.3], [b, H, -.3], [b, H + .24, -.16], [a, H + .24, -.16]], black, [0, 1, -1], plain); for (let u = a + .14; u < b - .05; u += .21) roll(m.on(f, u, H - .02, .19), m.on(f, u, H + .23, -.14)); } }
    }
    const f = face(c, 0, 0, 1), at = (t, q) => [Math.cos(Math.PI * (1 - t)) * q, Y + Math.sin(Math.PI * (1 - t)) * q], p = ([u, y], w) => m.on(f, u, y, w);
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / n, (i + 1) / n]; quad(p(at(a, R), front - .06), p(at(b, R), front - .06), p(at(b, R), back), p(at(a, R), back), i % 2 ? '#c6cbcd' : '#bac0c2', steel); quad(p(at(a, r), front), p(at(b, r), front), p(at(b, R + .02), front), p(at(a, R + .02), front), tone.ring, matt); tri(tone.steel, steel, p(at(a, R), back), p(at(b, R), back), p([0, Y], back));
      if (fine) { quad(p(at(a, r), 30.1), p(at(b, r), 30.1), p(at(b, r), front), p(at(a, r), front), tone.soffit, paint); quad(p(at(a, R + .02), front), p(at(b, R + .02), front), p(at(b, R + .02), front - .09), p(at(a, R + .02), front - .09), tone.ring, matt); }
    }
    const g = face(c, 30.12, 0, 1), arch = Array.from({ length: n + 1 }, (_, i) => at(1 - i / n, r)); leaf(g, arch, .0, tone.pane, glass);
    for (const s of [-1, 1]) { const lo = s < 0 ? -R - .03 : r - .02, hi = s < 0 ? -r + .02 : R + .03; box(f, lo, hi, Y - .01, Y + .2, 28.1, front - .1, tone.beam, 'flrtu', steel); spun(m, [s < 0 ? 5.35 : 8.28, 30.3], [[.21, LOW - .1], [.21, Y]], fine ? 14 : 6, tone.steel, steel); }
    const d0 = -1.22, d1 = 1.24; leaf(g, rect(d0, d1, LOW - .1, Y), .0, tone.deep, glass);
    for (const s of [-1, 1]) { const q = face(c + s * 1.3, 0, s, 0), u0 = s < 0 ? 28.1 : -30.12, u1 = s < 0 ? 30.12 : -28.1; leaf(q, rect(u0, u1, LOW - .1, Y), 0, tone.deep, glass); if (fine) for (let k = 0; k < 7; k++) { const y = LOW + .06 + k * .42; box(q, u0, u1, y - .04, y + .04, 0, .05, tone.steel, 'ftu', steel); } }
    if (!fine) return;
    for (let i = 0; i < 10; i++) { const [a, b] = [at((i + .5) / 10 - .003, r), at((i + .5) / 10 - .003, R + .02)], [e, h] = [at((i + .5) / 10 + .003, r), at((i + .5) / 10 + .003, R + .02)]; quad(p(a, front + .006), p(b, front + .006), p(h, front + .006), p(e, front + .006), tone.joint, matt); }
    for (const z of [31.6, 30.2, 28.8, 27.4, 26, 24.6]) for (let i = 2; i < n; i++) { const [a, b] = [i / n, (i + 1) / n]; quad(p(at(a, R + .008), z), p(at(b, R + .008), z), p(at(b, R + .008), z - .035), p(at(a, R + .008), z - .035), tone.beam, steel); }
    // 부챗살 창과 네 짝 문.
    const bar = (a, b, t, w = .06) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), x = -(b[1] - a[1]) / L * t / 2, y = (b[0] - a[0]) / L * t / 2, q = (v, s) => m.on(g, v[0] + x * s, v[1] + y * s, w); quad(q(a, 1), q(a, -1), q(b, -1), q(b, 1), tone.steel, steel); quad(q(a, -1), q(a, 1), q(b, 1), q(b, -1), tone.steel, steel); };
    for (let i = 0; i < 12; i++) bar(at(i / 12, .36), at((i + 1) / 12, .36), .05); for (const t of [.18, .34, .5, .66, .82]) bar(at(t, .36), at(t, r), .05); for (let i = 0; i < n; i++) bar(at(i / n, r - .04), at((i + 1) / n, r - .04), .07);
    box(g, d0 - .1, d1 + .1, Y - .12, Y + .04, 0, .1, tone.steel, 'fut', steel); for (const [u, t] of [[d0, .07], [-.86, .07], [0, .05], [.88, .07], [d1, .07]]) box(g, u - t, u + t, LOW - .1, Y - .1, 0, .08, tone.steel, 'flr', steel);
    for (let k = 0; k < 6; k++) { const y = LOW + .1 + k * .42; for (const [a, b] of [[d0, -.86], [-.8, -.05], [.05, .82], [.88, d1]]) box(g, a, b, y - .045, y + .045, 0, .06, tone.steel, 'ftu', steel); } for (const s of [-1, 1]) box(g, s < 0 ? -.46 : .1, s < 0 ? -.1 : .46, .25, .62, .08, .12, '#c3c7c8', 'flrtu', steel);
  }
}
