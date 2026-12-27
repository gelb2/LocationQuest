// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#절두산-순교성지)
// 절두산 순교성지(1967, 이희태): 잠두봉 바위 끝에 선 둥근 벽돌 성당과 돌탑, 한 층 낮은 기둥 회랑의 박물관이 한 몸으로 이어진다.
// 원점은 대조표 윤곽의 가운데, 박물관의 긴 회랑(동남동쪽)이 +z, 성당 앞마당이 있는 북북동쪽이 +x, 한강 쪽이 -x다. 자리와 높이는 사진 다섯 장에서 함께 푼 카메라로 재었다.
import { Mason, face } from '../mason.js';
import { brush } from './temple-hall.js';
import { spun, turned } from './round-parts.js';

const lerp = (a, b, t) => a + (b - a) * t, S = [-1, 1], TAU = Math.PI * 2, plain = { eaves: null }, matt = { rough: .88, metal: 0 }, paint = { rough: .7, metal: 0 }, shine = { rough: .25, metal: .3 };
// 박물관: 지붕 윤곽과 처마 끝, 마루 윤곽과 두 마루의 [난간 위, 바닥 밑], 벽돌 상자, 기둥 줄
const ROOF = [-5.1, 30.5, -4.1, 17.6], LIP = 18.5, DECK = [-2.75, 28.2, -1.9, 15.4], FLOORS = [[14.93, 13.6], [9.47, 8.2]], CORE = [0, 25, 1.5, 12], MID = 12.5, COLUMN = 14.43, FOOT = 4.9;
// 탑: 앞(한강 쪽) 모서리, 뒤 모서리(밑과 위), 두께, 꼭대기. 성당: 가운데, 반지름, 처마 끝, 고리 마루
const TOWER = { x0: -4.65, low: 4.6, x1: 3.07, z0: -.18, z1: 2.42, top: 33.97, bend: [.9, 31.85] }, C = [-19.97, -6.82], R = { roof: 8.6, drum: 6.57, ring: 9.67, cap: 2.79 }, BRIM = 22.17, RING = [17.58, 16.11], COURT = 16.5;
const NAVE = [[-22.4, -16], [2.05, -17.58], [2.05, -2.4], [-4.45, -2.4], [-4.45, 2.8], [-16.1, 2.05]];
// 잠두봉의 벼랑: 건물 밑으로 들어가는 점 x z, 가장자리 x z 높이, 밑둥 x z 높이(지도의 땅에서 1.6m 아래), 맨바위 정도
const CLIFF = [
  [-3.6, .6, -4.2, 1.6, 11, -3, 2.6, 7.1, 0], [-4.6, 1.4, -4.9, 4, 11.2, -3.6, 10.6, 5.68, 0], [-9, 1.2, -9.5, 4.6, 14.4, -9, 13, 3.96, .25], [-18.31, -.64, -17.15, 3.71, 14.65, -14.28, 14.43, 2.3, .5],
  [-21.08, -.52, -21.81, 3.62, 14.9, -24.05, 16.32, -1.02, .9], [-23.36, -1.39, -25.48, 2, 15.15, -32.16, 12.69, -3.24, 1], [-25.08, -2.97, -28.2, -.62, 15.15, -37.14, 6.12, -4.05, 1], [-26.09, -4.95, -29.82, -3.81, 14.9, -39.1, -.97, -4.23, 1],
  [-26.37, -7.04, -30.16, -7.18, 15.15, -39.46, -7.5, -4.14, 1], [-25.94, -9.11, -29.59, -10.51, 14.65, -38.17, -13.81, -3.85, 1], [-24.73, -11.1, -27.7, -13.78, 14.65, -34.46, -19.87, -3.12, .9], [-22.88, -12.52, -24.78, -16.26, 14.65, -29.05, -24.64, -1.85, .7],
  [-20.86, -13.16, -21.53, -17.91, 14.9, -22.75, -26.63, -.25, .5], [-13, -14.4, -14, -18.8, 15.4, -13, -26, 2.66, .3], [-5.6, -15, -6, -19.4, 16, -5, -27, 3.92, 0], [1.2, -17.6, 2, -19.8, 16.5, 3, -28, 4.95, 0],
  [10, -17.6, 10, -20, 16.5, 11, -28, 5.47, 0], [18.2, -17.6, 18.6, -19.6, 16.5, 22, -26.5, 5.92, 0], [18.2, -12, 19.6, -12, 16.5, 27.5, -14, 7.07, 0], [18.2, -5.4, 19.8, -5.4, 16.5, 29.5, -6, 6.78, 0],
  [18.2, -4.9, 19.2, -4.7, 16.5, 22.6, -2.4, 7.59, 0],
];
// 사진에 보이는 큰 덩어리와 골: 둘레의 자리, 위에서 아래로의 자리, 폭 둘, 나온 정도(m)
const LUMPS = [[5.6, .17, .6, .11, 1.3], [4.7, .46, .55, .16, 1.4], [7.5, .3, .6, .28, 1.3], [9.1, .6, .7, .24, 1], [8.1, .68, .5, .16, .7], [6.6, .28, .28, .26, -1.2], [5.6, .45, .35, .11, -.9], [10.6, .42, .35, .4, -1.1], [5.8, .66, .4, .11, -.8]];
// 지도의 땅 셰이더(terrain-shader.js)가 맨땅과 숲 바닥에 쓰는 값(선형)
const SLOPE = { soil: [[.14, .122, .098], [.335, .297, .232]], gravel: [[.201, .187, .146], [.548, .475, .337]], wood: [.09, .15, .05] };
const hue = { concrete: '#b3ac98', soffit: '#857e6f', column: '#b9b4a6', glass: '#2b3436', frame: '#dcdacf', copper: '#98cfb9', joint: '#c4bfb0', stone: '#a39d8e', rail: '#4a4d4c' };

export function jeoldusan(lib, options) {
  const m = new Mason(lib, options), { fine } = m, at = brush(m), { quad, box } = at;
  const brick = m.finish('brick', '#9a6252', .3, .45), concrete = m.finish('concrete', hue.concrete, .35, .5), stone = m.finish('concrete', hue.stone, .3, .5), flat = m.finish('concrete', '#858b8d', .3, .5), paving = m.finish('stone', '#a19a8a', .35, .5);
  museum(); tower(); church(); hill(); at.flush();
  return m.build('jeoldusan-shrine');

  /** 가장자리가 둥글게 말린 얇은 콘크리트 지붕. 처마 밑도 같은 곡선으로 들린다. */
  function shell([x0, x1, z0, z1], lip, top, under) {
    const n = fine ? 7 : 2, corner = (d, y) => [[x0 + d, y, z1 - d], [x1 - d, y, z1 - d], [x1 - d, y, z0 + d], [x0 + d, y, z0 + d]], a = i => i / n * Math.PI / 2, rim = i => corner(2.6 * (1 - Math.cos(a(i))), lip + .3 + (top - .3) * Math.sin(a(i))), cove = i => corner(2.3 * (1 - Math.cos(a(i))) + .02, lip + under * Math.sin(a(i))), out = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (let k = 0; k < 4; k++) { const l = (k + 1) % 4, [ox, oz] = out[k]; quad(corner(0, lip)[k], corner(0, lip)[l], rim(0)[l], rim(0)[k], hue.concrete, matt); for (let i = 0; i < n; i++) { const [p, q, r, s] = [rim(i), rim(i + 1), cove(i), cove(i + 1)]; m.poly([p[k], p[l], q[l], q[k]], concrete, [ox, i / n + .1, oz], plain); quad(r[k], r[l], s[l], s[k], hue.soffit, matt); } }
    quad(...cove(n), hue.soffit, matt); m.poly(rim(n), flat, [0, 1, 0], plain);
  }

  /** 콘크리트 난간: 위의 넓은 띠, 가는 쇠줄 둘이 지나는 틈, 바닥판의 마구리. */
  function parapet(f, a, b, [high, low]) { box(f, a, b, high - .62, high, -.22, 0, hue.concrete, fine ? 'fbtu' : 'ft', matt); box(f, a, b, low, low + .28, -.3, 0, hue.concrete, 'f', matt); if (!fine) return; for (const y of [.36, .52]) box(f, a, b, low + y - .02, low + y + .02, -.14, -.1, hue.rail, 'f', paint); const n = Math.round((b - a) / 1.25); for (let i = 1; i < n; i++) box(f, lerp(a, b, i / n) - .03, lerp(a, b, i / n) + .03, low + .28, high - .62, -.2, -.14, hue.rail, 'flr', paint); }

  function museum() {
    const [x0, x1, z0, z1] = DECK, [a0, a1, b0, b1] = CORE; shell(ROOF, LIP, 2, .95);
    m.block([6.9, 20.4, 1.4, 11], LIP + 1.9, [6.9, 20.4, 1.4, 11], LIP + 3, concrete, 'fblrt', plain); if (fine) { const f = face(13.6, 6.2, 0, 1); for (let i = 0; i < 6; i++) quad([8.4 + i * 1.75, LIP + 3.07, 9.4], [10 + i * 1.75, LIP + 3.07, 9.4], [10 + i * 1.75, LIP + 3.07, 3], [8.4 + i * 1.75, LIP + 3.07, 3], '#3c4a4c', shine); box(f, 7, 7.3, LIP + 1.9, LIP + 3.3, -5, 4.6, hue.concrete, 'fblrt', matt); }
    m.block([a0, a1, b0, b1], FOOT, [a0, a1, b0, b1], LIP + .97, brick, 'fblr', plain);
    for (const [high, low] of FLOORS) {
      const y = low + .28; m.poly([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], paving, [0, 1, 0], plain); quad([x0, low, z1], [x1, low, z1], [x1, low, z0], [x0, low, z0], hue.soffit, matt);
      parapet(face(MID, z1, 0, 1), x0 - MID, x1 - MID, [high, low]); parapet(face(x1, 0, 1, 0), -z1, -z0, [high, low]); parapet(face(x0, 0, -1, 0), z0, z1, [high, low]);
      // 모퉁이를 받치는 비스듬한 보
      if (fine) for (const [x, u] of [[a0, x0], [a1, x1]]) { const dx = u - x, dz = z1 - b1, L = Math.hypot(dx, dz), f = face(x, b1, -dz / L, dx / L); box(f, Math.min(0, (dx * f.tx + dz * f.tz)), Math.max(0, (dx * f.tx + dz * f.tz)), low - .42, low, -.18, .18, hue.column, 'fbu', matt); }
    }
    // 두 개씩 짝지은 기둥 다섯 벌과 양 끝의 기둥
    const spots = [-10, -5, 0, 5, 10].flatMap(k => S.map(s => [MID + k + s * .63, COLUMN])).concat([x0 + .7, x1 - .7].flatMap(x => (fine ? [4.25, 9.25] : [9.25]).map(z => [x, z])));
    for (const [x, z] of spots) { const f = face(x, z, 0, 1); box(f, -.21, .21, FOOT, LIP + .95, -.21, .21, hue.column, fine ? 'fblr' : 'flr', matt); if (fine) for (const [, low] of FLOORS) box(f, -.29, .29, low - .34, low, -.29, .29, hue.column, 'fblru', matt); }
    if (fine) for (const x of [a0, a1]) for (const z of [b0, b1]) spun(m, [x, z], [[.4, FOOT], [.4, LIP + .95]], 10, hue.column, matt);
    // 벽돌 벽을 가로지르는 콘크리트 띠와 아래층의 창
    for (const [f, a, b] of [[face(MID, b1, 0, 1), a0 - MID, a1 - MID], [face(a1, 0, 1, 0), -b1, -b0], [face(a0, 0, -1, 0), b0, b1]]) for (const [y, h, tone] of [[18.7, .75, '#8d8371'], [16.65, .65, '#c2b89f'], [13.2, .4, '#8d8371'], [11.4, .55, '#c2b89f']]) box(f, a, b, y, y + h, 0, .07, tone, fine ? 'ftu' : 'f', matt);
    const front = face(MID, b1, 0, 1), panes = [[.9, 1.8], [6.4, 7.3], [8, 11.8], [13, 17.4], [18, 18.85], [23.1, 24.75]]; for (const [u0, u1] of panes) window(front, u0 - MID, u1 - MID, 9, 11.35, Math.max(1, Math.round((u1 - u0) / .95)));
    if (fine) { for (const x of [7.4, 17.4]) box(face(x, 17.6, 0, 1), -.2, .2, LIP + .62, LIP + .9, -.4, .42, hue.column, 'flrtu', matt); for (const z of [4.25, 9.25]) box(face(ROOF[1], z, 1, 0), -.2, .2, LIP + .62, LIP + .9, -.4, .42, hue.column, 'flrtu', matt); }
  }

  /** 흰 창틀과 짙은 유리. */
  function window(f, u0, u1, y0, y1, n, lattice = true) {
    box(f, u0, u1, y0, y1, 0, .05, hue.glass, 'f', shine); if (!fine) return; for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n); box(f, u - .05, u + .05, y0, y1, .05, .12, hue.frame, 'flr', paint); } for (const y of [y0, y1 - .1]) box(f, u0, u1, y, y + .1, .05, .12, hue.frame, 'ftu', paint);
    // 네모 안에 네모가 든 살
    if (lattice) for (let i = 0; i < n; i++) { const [a, b] = [lerp(u0, u1, i / n) + .22, lerp(u0, u1, (i + 1) / n) - .22], [c, d] = [y0 + .4, y1 - .4], bar = (...q) => box(f, ...q, .05, .07, hue.frame, 'f', paint); for (const u of [a, b]) bar(u - .025, u + .025, c, d); for (const y of [c, (c + d) / 2, d]) bar(a, b, y - .025, y + .025); for (const y of [c + .3, d - .3]) { bar(a - .2, a, y - .025, y + .025); bar(b, b + .2, y - .025, y + .025); } }
  }

  /** 돌판을 붙인 네모 탑. 뒤 위쪽 모서리는 둥글고, 둥근 구멍이 앞뒤로 뚫린다. 강을 보는 좁은 면의 홈에 청동빛 십자가를 세웠다. */
  function tower() {
    const { x0, low, x1, z0, z1, top, bend: [bx, by] } = TOWER, base = 5, n = fine ? 7 : 3, curve = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI / 2; return [bx + (x1 - bx) * Math.sin(a), by + (top - by) * Math.cos(a)]; }), hole = Array.from({ length: fine ? 18 : 8 }, (_, i, k = fine ? 18 : 8) => [.05 + Math.cos(i / k * TAU) * .8, 31.1 + Math.sin(i / k * TAU) * .8]), side = [[x0, base], [low, base], ...curve.toReversed(), [x0, top]];
    for (const [z, s] of [[z1, 1], [z0, -1]]) { const f = face(0, z, 0, s); m.plate(f, side.map(([x, y]) => [x * s, y]), [hole.map(([x, y]) => [x * s, y])], 0, stone, { depth: 0, rim: false, eaves: null }); }
    for (let i = 0; i < hole.length; i++) { const [a, b] = [hole[i], hole[(i + 1) % hole.length]]; quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], '#4b4a45', matt); }
    const edge = [[low, base], ...curve.toReversed(), [x0, top]]; for (let i = 1; i < edge.length; i++) { const [a, b] = [edge[i - 1], edge[i]]; m.poly([[...a, z1], [...a, z0], [...b, z0], [...b, z1]], stone, [b[1] - a[1] + .01, a[0] - b[0] + .01, 0], plain); }
    const f = face(x0, (z0 + z1) / 2, -1, 0), g = .55, h = (z1 - z0) / 2; for (const [a, b] of [[-h, -g], [g, h]]) m.sheet(f, [[a, base, 0], [b, base, 0], [b, top, 0], [a, top, 0]], stone); m.sheet(f, [[-g, base, -.35], [g, base, -.35], [g, top, -.35], [-g, top, -.35]], stone); for (const s of S) quad(m.on(f, s * g, base, 0), m.on(f, s * g, top, 0), m.on(f, s * g, top, -.35), m.on(f, s * g, base, -.35), '#6e6a60', matt);
    m.bar(f, 0, 32.9, .22, [.34, 7.75, .22], hue.copper, matt); m.bar(f, 0, 35.09, .22, [2.28, .34, .22], hue.copper, matt); if (!fine) return;
    // 돌판의 줄눈: 키 큰 줄과 낮은 줄이 번갈아 쌓인다.
    const right = y => y > by ? bx + (x1 - bx) * Math.sqrt(Math.max(0, 1 - ((y - by) / (top - by)) ** 2)) : lerp(low, x1, (y - 12) / (by - 12)), clear = (x, y) => Math.hypot(x - .05, y - 31.1) > .84, line = (h, a, b, y0, y1) => m.leaf(h, [[a, y0, .015], [b, y0, .015], [b, y1, .015], [a, y1, .015]], hue.joint, matt), rows = [33.49]; for (let y = 33.49, k = 0; y > 21; k++) { y -= k % 2 ? .92 : 1.86; rows.push(y); }
    for (const [z, s] of [[z1, 1], [z0, -1]]) { const p = face(0, z, 0, s), seg = (xa, xb, y0, y1) => line(p, Math.min(xa * s, xb * s), Math.max(xa * s, xb * s), y0, y1);
      rows.forEach((y, k) => { const e = right(y) - .03; if (Math.abs(y - 31.1) < .8) { const c = Math.sqrt(.84 ** 2 - (y - 31.1) ** 2); seg(x0, .05 - c, y - .02, y + .02); seg(.05 + c, e, y - .02, y + .02); } else seg(x0, e, y - .02, y + .02);
        if (k + 1 === rows.length) return; const y1 = rows[k + 1], tall = k % 2 === 0, xs = tall ? [-3.95, -3.33, -2.1, -1.5, -.28, .4, 1.63, 2.28, 3.5] : [-3.7, -2.75, -1.8, -.85, .1, 1.05, 2, 2.95]; for (const x of xs) if (x < right(y) - .1 && clear(x, (y + y1) / 2) && clear(x, y - .2) && clear(x, y1 + .2)) seg(x - .02, x + .02, y1, y); }); }
    rows.forEach((y, k) => { for (const [a, b] of [[-h, -g], [g, h]]) line(f, a, b, y - .02, y + .02); if (k + 1 < rows.length && k % 2 === 0) for (const u of [-.92, .92]) line(f, u - .02, u + .02, rows[k + 1], y); });
  }

  /** 삿갓 같은 둥근 지붕을 얹은 벽돌 성당, 둘레의 고리 마루, 앞마당 쪽으로 이어지는 낮은 지붕. */
  function church() {
    const n = fine ? 60 : 14, [cx, cz] = C; turned(m, C, [[R.roof, BRIM + .2], [8.52, BRIM + .52], [8.3, BRIM + .85], [7.9, BRIM + 1.16], [7.3, BRIM + 1.4], [6.4, BRIM + 1.58], [R.cap, BRIM + 1.85]].filter((_, i) => fine || i % 3 === 0), n, concrete, { eaves: null, smooth: fine }); turned(m, C, [[R.cap, BRIM + 1.85], [R.cap, BRIM + 2.4], [2.3, BRIM + 2.75], [0, BRIM + 2.98]].filter((_, i) => fine || i !== 2), fine ? 40 : 8, concrete, { eaves: null });
    spun(m, C, [[R.drum - .1, BRIM + .95], ...(fine ? [[7.5, BRIM + .72], [8.2, BRIM + .38]] : []), [R.roof, BRIM], [R.roof, BRIM + .2]], n, (i, k) => k < (fine ? 4 : 2) ? hue.soffit : hue.concrete, matt); turned(m, C, [[R.drum, 11], [R.drum, BRIM + 1]], n, brick, { eaves: null, smooth: fine });
    // 고리 마루: 66도에서 255도까지. 짝지은 살은 36도마다 선다.
    const from = 62 * Math.PI / 180, to = 258 * Math.PI / 180, k = fine ? 42 : 9, arc = { from, to }, [high, low] = RING; spun(m, C, [[R.drum, low], [R.ring, low], [R.ring, low + .43]], k, (i, q) => q === 1 ? hue.soffit : hue.concrete, matt, arc); spun(m, C, [[R.ring, low + .43], [R.drum, low + .43]], k, '#9b9586', matt, arc); spun(m, C, [[R.ring, high - .62], [R.ring, high], [R.ring - .22, high]], k, hue.concrete, matt, arc); spun(m, C, [[R.ring - .22, high], [R.ring - .22, high - .62]], k, hue.soffit, matt, arc);
    if (fine) { for (const y of [.56, .7]) spun(m, C, [[R.ring - .1, low + y], [R.ring - .1, low + y + .045]], k, hue.rail, paint, arc); for (const d of [108, 144, 180, 216, 252]) for (const e of [-.9, .9]) { const a = (d + e) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); box(face(cx + c * R.ring, cz + s * R.ring, c, s), -.075, .075, low - .25, high - .5, -.1, .2, hue.concrete, 'flru', matt); }
      for (let d = 72; d < 256; d += 12) if (d % 36) { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); box(face(cx + c * (R.ring - .12), cz + s * (R.ring - .12), c, s), -.03, .03, low + .43, high - .62, 0, .06, hue.rail, 'flr', paint); } }
    // 낮은 지붕과 그 밑의 벽
    const lid = [...NAVE], out = lid.map((p, i) => { const q = lid[(i + 1) % lid.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / L * -1, (q[0] - p[0]) / L * -1]; }); m.poly(lid.map(([x, z]) => [x, 21.85, z]), flat, [0, 1, 0], plain); quadFan(lid, 20.85, hue.soffit);
    for (let i = 0; i < 5; i++) { const [p, q] = [lid[i], lid[i + 1]]; m.poly([[p[0], 20.85, p[1]], [q[0], 20.85, q[1]], [q[0], 21.85, q[1]], [p[0], 21.85, p[1]]], concrete, [out[i][0], .02, out[i][1]], plain); }
    const wall = (a, b, y0 = 11, y1 = 20.9) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -(b[1] - a[1]) / L, (b[0] - a[0]) / L); m.sheet(f, [[-L / 2, y0, 0], [L / 2, y0, 0], [L / 2, y1, 0], [-L / 2, y1, 0]], brick); return [f, L]; };
    const [west, w] = wall([.75, -16.2], [-20.5, -14.85]), [east] = wall([-15, 1.05], [-4.7, 1.5]); wall([.75, -2.4], [.75, -16.2]); wall([-4.7, 1.5], [-4.7, -2.4], FOOT); wall([-4.7, -2.4], [.75, -2.4], FOOT); wall([-15.6, -1.7], [-15, 1.05]); wall([-20.5, -14.85], [-20.5, -13.2]);
    window(west, -w / 2 + .5, w / 2 - 4.6, 18.55, 20.7, 5, false); window(east, -3.4, 5, 13.4, 15.1, 5, false); box(east, -5.1, 5.1, 15.25, 15.75, 0, .08, '#c2b89f', fine ? 'ftu' : 'f', matt);
  }
  function quadFan(ring, y, color) { const p = i => [ring[i][0], y, ring[i][1]]; quad(p(0), p(1), p(2), p(3), color, matt); quad(p(0), p(3), p(4), p(5), color, matt); }

  /** 잠두봉: 성당 밑의 바위 벼랑과 앞마당의 언덕. 한 장의 이어진 면이고 색은 지도의 땅 셰이더가 쓰는 흙·자갈·숲 바닥의 값이다. */
  function hill() {
    const last = CLIFF.length - 1, bell = (u, t, [cu, ct, du, dt]) => Math.exp(-(((u - cu) / du) ** 2) - ((t - ct) / dt) ** 2), row = u => { const i = Math.min(last - 1, Math.floor(u)), s = u - i; return CLIFF[i].map((v, k) => lerp(v, CLIFF[i + 1][k], s)); };
    // t는 가장자리 0, 밑둥 1. 0보다 작으면 건물 밑으로 들어가는 윗면이다.
    const spot = (u, t) => { const [ix, iz, x, z, y, fx, fz, low] = row(Math.max(0, Math.min(last, u))); if (t < 0) return [lerp(x, ix, -t), y, lerp(z, iz, -t)]; const o = t ** 1.12, L = Math.hypot(fx - x, fz - z), push = LUMPS.reduce((v, q) => v + q[4] * bell(u, t, q), 0) * Math.min(1, t * 12, (1 - t) * 6); return [lerp(x, fx, o) + (fx - x) / L * push, lerp(y, low, t) + push * .35, lerp(z, fz, o) + (fz - z) / L * push]; };
    const us = fine ? Array.from({ length: last * 2 + 21 }, (_, i) => i < 6 ? i / 2 : i < 36 ? 3 + (i - 6) / 3 : 13 + (i - 36) / 2).filter(u => u <= last) : CLIFF.map((_, i) => i), ts = fine ? [-1, 0, .06, .14, .23, .33, .44, .56, .69, .84, 1] : [-1, 0, .45, 1], { parts } = m, start = parts.position.length / 3;
    for (const u of us) for (const t of ts) {
      const p = spot(u, t), [a, b, c, d] = [spot(u - .3, t), spot(u + .3, t), spot(u, Math.max(-1, t - .06)), spot(u, Math.min(1, t + .06))], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; if (n[1] < 0) n = n.map(v => -v); const N = Math.hypot(...n) || 1; n = n.map(v => v / N);
      const bare = Math.max(0, Math.min(1, row(u)[8] * (t < 0 ? 0 : Math.min(1, .35 + t * 9)) + LUMPS.reduce((v, q) => v + Math.sign(q[4]) * .75 * bell(u, t, q), 0))), grain = .5 + .28 * Math.sin(u * 5.3 + t * 9) + .22 * Math.sin(u * 2.1 - t * 21), tone = SLOPE.soil[0].map((v, k) => lerp(lerp(v, SLOPE.soil[1][k], grain), lerp(SLOPE.gravel[0][k], SLOPE.gravel[1][k], grain), .67)), color = SLOPE.wood.map((v, k) => lerp(v * (.8 + grain * .4), tone[k], bare));
      const at = m.place(p), way = [n[0] * m.cos + n[2] * m.sin, n[1], n[2] * m.cos - n[0] * m.sin]; parts.position.push(...at); parts.normal.push(...way); parts.color.push(...color); parts.finish.push(.89, 0, 0);
    }
    const w = ts.length; for (let i = 1; i < us.length; i++) for (let k = 1; k < w; k++) { const [a, b, c, d] = [start + (i - 1) * w + k - 1, start + i * w + k - 1, start + i * w + k, start + (i - 1) * w + k]; if ((i + k) % 2) parts.index.push(a, b, c, a, c, d); else parts.index.push(a, b, d, b, c, d); }
    // 앞마당 바닥과 박물관 뒤의 턱
    m.poly([[.7, COURT + .03, -4.8], [18.4, COURT + .03, -4.8], [18.4, COURT + .03, -17.7], [.7, COURT + .03, -17.7]], paving, [0, 1, 0], plain); m.poly([[.7, FOOT, -4.8], [18.4, FOOT, -4.8], [18.4, COURT + .03, -4.8], [.7, COURT + .03, -4.8]], stone, [0, 0, 1], plain);
  }
}
