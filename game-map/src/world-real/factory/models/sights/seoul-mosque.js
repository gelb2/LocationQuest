// 정본: [종교 건물 외관](../../../../../../design/landmarks/FAITH-CANON.md#이슬람-서울중앙성원)
// 한국이슬람교 서울중앙성원(1976): 흰 예배당 위의 흰 양파꼴 돔 하나, 정면 양쪽의 팔각 첨탑 둘, 옆벽의 마름모 살창, 정면 문틀 위의 초록 아랍어 글자.
// 원점은 대조표 윤곽의 가운데이고 정면(동북동)이 +z다. 평면은 항공 사진, 높이는 동쪽과 북서쪽 사진 두 장에서 푼 카메라로 쟀다. 높이 0은 윤곽의 바닥이다.
import { Mason, face } from '../mason.js';
import { arc } from '../gothic.js';
import { ball, spun, turned } from './round-parts.js';

const half = 9.25, z0 = -13, z1 = 10, floor = 4.15, par = 11.2, deck = 14.5, S = [-1, 1];
// 문틀 위의 الله أكبر. 읽는 차례는 오른쪽에서 왼쪽이다. 획마다 [가로, 문틀 꼭대기에서 잰 높이, 굵기 비율]이고, 자리는 동쪽 사진에서 쟀다. 줄마다 [획의 반 굵기, 점…].
const allahuAkbar = [
  // 알리프
  [.13, [2.86, 2.04, .8], [2.8, 1.1], [2.74, .26, .7]],
  // 람, 람, 하
  [.13, [2.3, 2.02, .8], [2.28, 1.2], [2.22, .62], [2, .33], [1.76, .32], [1.6, .48]], [.13, [1.62, 2, .8], [1.62, 1.2], [1.58, .6], [1.4, .33], [1.18, .32], [1.02, .48], [.97, .9], [.92, 1.4, .7]], [.11, [.95, 1], [.7, .86], [.5, .62], [.46, .36], [.68, .3], [1.02, .44]],
  // 함자를 얹은 알리프
  [.13, [0, 2.08, .8], [0, 1.1], [.05, .26, .7]], [.065, [.2, 2.76, .8], [.04, 2.84], [-.15, 2.72], [-.12, 2.54], [.03, 2.48], [.27, 2.53, .8]], [.065, [.27, 2.53], [.02, 2.42], [-.18, 2.3, .6]],
  // 카프와 바. 바의 점은 줄 아래에 하나 있다.
  [.13, [-.22, 2.04, .8], [-.74, 1.74], [-1.14, 1.46], [-1.26, 1.24], [-1.02, 1.06], [-.66, .84], [-.52, .6], [-.66, .37], [-1, .31], [-1.3, .32], [-1.5, .44], [-1.6, .92, .6]], [.135, [-1.34, -.09], [-1.61, -.09]],
  // 라. 바의 줄에서 이어지고 꼬리는 줄 아래로 내려간다.
  [.12, [-1.5, .46], [-1.66, .33], [-1.88, .31], [-2.08, .4]], [.13, [-2.2, .82, .6], [-2.06, .5], [-2.06, .16], [-2.22, -.14], [-2.46, -.3, .8], [-2.76, -.3, .2]],
];

export function seoulCentralMosque(lib, options) {
  const m = new Mason(lib, options), { fine } = m, n = fine ? 4 : 1;
  m.slide = .9;
  const white = m.finish('stucco', '#e9e8e2', .2, .35), shell = m.finish('stucco', '#e4e7e0', .15, .3), grey = m.finish('stone-large', '#b2b0a9', .25, .35), base = m.finish('stone-rough', '#a3a19b', .3, .4), slate = m.finish('stone', '#9aa6ae', .2, .3), paving = m.finish('stone', '#a9a8a2', .4, .5), flat = m.finish('concrete', '#a7acaa', .4, .5);
  const dark = '#262a2d', matte = { rough: .85, metal: 0 }, glass = { rough: .22, metal: .3, glow: .08 }, black = '#2a2b2d', brass = '#6b6552', metal = { rough: .4, metal: .7 };
  const pointed = (u, h, y0, spring, rise = h * 1.75, k = n) => [[u - h, y0], ...arc(u, h, spring, rise, k), [u + h, y0]], leaf = (f, path, w, color = dark, finish = matte) => m.leaf(f, path.map(([u, y]) => [u, y, w]), color, finish);
  const rect = (a, b, y0, y1) => [[a, y0], [b, y0], [b, y1], [a, y1]];

  /** 예배당 벽 한 구간: 아래에 뾰족 아치 회랑, 위에 마름모 살창, 맨 위에 난간벽. open이면 아치가 바닥까지 열린다. */
  const screen = (f, a, b, pitch, open) => {
    const count = Math.max(1, Math.round((b - a) / pitch)), step = (b - a) / count, h = step * .5 - .1, spring = 5.55, rise = .9, y0 = open ? floor : 4.6, list = Array.from({ length: count }, (_, i) => a + step * (i + .5));
    m.slab(f, a, b, -3, floor, 0, 0, white, 'f'); if (fine) { m.plate(f, rect(a, b, floor, 6.6), list.map(u => pointed(u, h, y0, spring, rise)), 0, white, { depth: open ? .5 : .3, eaves: 6.6 }); for (const u of list) { leaf(f, pointed(u, h, y0, spring, rise), open ? -.48 : -.28); if (open) m.slab(f, u - step / 2 - .13, u - step / 2 + .13, spring - .12, spring + .02, 0, .06, white, 'flrtu', { eaves: null }); } } else { m.slab(f, a, b, floor, 6.6, 0, 0, white, 'f'); const L = b - a, k = Math.max(1, Math.round(L / 3.4)); for (let i = 0; i < k; i++) leaf(f, rect(a + L * (i + .16) / k, a + L * (i + .84) / k, y0, 6.1), .04); }
    m.slab(f, a, b, 6.6, 10.12, 0, 0, white, 'f', { eaves: 10.2 }); m.slab(f, a, b, 10.12, par, 0, .1, white, fine ? 'fut' : 'f'); if (fine) { m.slab(f, a, b, 6.52, 6.68, 0, .08, white, 'ftu', { eaves: null }); m.slab(f, a, b, par - .1, par, .1, .18, white, 'fut', { eaves: null }); }
    // 살창: 엇갈린 줄로 파인 마름모.
    if (!fine) { m.leaf(f, rect(a + .1, b - .1, 6.8, 10), .03, '#b9bcb9', matte); return; }
    const cols = Math.round((b - a - .2) / .5), w = (b - a - .2) / cols; for (let r = 0; r < 10; r++) for (let i = 0; i < cols; i++) { const u = a + .1 + w * (i + (r % 2 ? .28 : .72)), y = 6.98 + r * .325; m.leaf(f, [[u - .13, y - .05, .012], [u + .02, y - .13, .012], [u + .13, y + .05, .012], [u - .02, y + .13, .012]], '#6c7173', matte); }
  };
  const right = face(half, 0, 1, 0), left = face(-half, 0, -1, 0), front = face(0, z1, 0, 1), rear = face(0, z0, 0, -1), portal = 3.85;
  for (const s of S) { screen(front, s > 0 ? portal : -half, s > 0 ? half : -portal, .64, true); screen(rear, s > 0 ? 2.1 : -half, s > 0 ? half : -2.1, .84, false); }
  screen(right, -z1, 1.6, 1, false); screen(right, 2.4, -z0, 1, false); screen(left, z0, -2.4, 1, false); screen(left, -1.6, z1, 1, true);
  m.floor([[-half, z0], [-half, z1], [half, z1], [half, z0]], par - .5, flat); for (const [f, a, b] of [[face(half, 0, -1, 0), z0, z1], [face(-half, 0, 1, 0), -z1, -z0], [face(0, z1, 0, -1), -half, half], [face(0, z0, 0, 1), -half, half]]) m.slab(f, a, b, par - .5, par, 0, 0, white, 'f', { eaves: null });
  // 뒷벽 가운데로 나온 미흐랍.
  m.box(-2.1, 2.1, -3, 10.6, z0 - 1.55, z0, white, 'blrt'); if (fine) for (const y of [10, 10.35]) m.slab(face(0, z0 - 1.55, 0, -1), -2.1, 2.1, y - .05, y, 0, .06, white, 'ftu', { eaves: null });

  // ── 정면 문틀: 회색 돌 상자 안에 네모 창 셋과 흰 뾰족 아치 셋.
  const gate = face(0, z1 + 1.1, 0, 1), back = -.65; m.plate(gate, rect(-portal, portal, floor - .02, 12.45), [rect(-3.2, 3.2, floor - .02, 10.9)], 0, grey, { depth: fine ? .65 : 0, eaves: 12.4 });
  for (const s of S) m.slab(face(s * portal, z1 - 1.2, s, 0), -2.3, 2.3, par - .6, 12.45, 0, 0, grey, 'f'); for (const s of S) { const f = face(s * portal, z1 + .55, s, 0); m.slab(f, -.55, .55, floor, 12.45, 0, 0, grey, 'f'); }
  m.box(-portal, portal, 12.45, 12.46, z1 - 3.5, z1 + 1.1, grey, 't'); m.slab(face(0, z1 - 3.5, 0, -1), -portal, portal, par - .6, 12.45, 0, 0, white, 'f');
  const arches = [-1.72, 0, 1.72], wide = fine ? 3.2 : 3.8; m.sheet(gate, rect(-wide, wide, 8.95, 10.9).map(([u, y]) => [u, y, back]), grey, [0, 0, 1], { eaves: 10.9 });
  if (fine) { m.plate(gate, rect(-3.2, 3.2, 7.1, 8.8), arches.map(u => pointed(u, .74, 7.1, 7.25, 1.2)), back, slate, { depth: .5, eaves: null }); for (const u of arches) m.band(gate, pointed(u, .74, 7.1, 7.25, 1.2), back + .06, [[u - .88, 7.1], ...arc(u, .74, 7.25, 1.2, n, .14), [u + .88, 7.1]], back + .06, white, { eaves: null }); } else { m.sheet(gate, rect(-wide, wide, 7.1, 8.8).map(([u, y]) => [u, y, back]), slate, [0, 0, 1]); for (const u of arches) leaf(gate, pointed(u, .74, 7.1, 7.25, 1.2, 1), back + .04); }
  m.sheet(gate, rect(-wide, wide, floor, 8.6).map(([u, y]) => [u, y, back - 1.6]), m.finish('stucco', '#8d9290', .3, .4), [0, 0, 1], { eaves: null }); leaf(gate, rect(-3.1, 3.1, floor, 6.6), back - 1.55, '#2b211b'); if (fine) for (const u of [-3.1, -1.72, 0, 1.72, 3.1]) m.bar(gate, u, 5.35, back - 1.5, [.12, 2.5, .08], '#5b4a3c', { rough: .6 });
  m.slab(gate, -3.2, 3.2, 8.8, 8.98, back, back + .3, white, fine ? 'ftu' : 'f', { eaves: null });
  for (const u of [-1.8, 0, 1.8]) { leaf(gate, rect(u - .62, u + .62, 9.2, 10.5), back + .03, '#39434b', glass); if (fine) { for (const k of S) m.slab(gate, u + k * .62 - .05, u + k * .62 + .05, 9.15, 10.55, back, back + .1, grey, 'flr', { eaves: null }); m.slab(gate, u - .62, u + .62, 10.5, 10.6, back, back + .1, grey, 'ftu', { eaves: null }); m.bar(gate, u, 9.85, back + .05, [.05, 1.3, .04], '#8a9094', metal); } }
  for (const u of [-2.58, -.86, .86, 2.58]) { const at = [u, z1 + 1.1 + back - .25]; turned(m, at, fine ? [[.3, floor], [.3, floor + .2], [.22, floor + .3], [.22, 6.75], [.32, 7.05], [.32, 7.2]] : [[.24, floor], [.24, 7.2]], fine ? 10 : 4, slate, { eaves: null }); }
  script(gate, 12.46);

  // ── 앞 테라스와 옆 날개, 넓은 계단.
  const wing = (f, a, b, list = []) => { m.plate(f, rect(a, b, -3, floor), fine ? list.map(([u, h, y0, spring]) => [[u - h, y0], ...arc(u, h, spring, h, n), [u + h, y0]]) : [], 0, white, { depth: .3 }); for (const [u, h, y0, spring] of list) leaf(f, [[u - h, y0], ...arc(u, h, spring, h, n), [u + h, y0]], fine ? -.28 : .03, '#3a444b', glass); rail(f, a, b); };
  /** 테라스 난간: 낮은 흰 벽과 총총한 작은 기둥. */
  const rail = (f, a, b) => { m.slab(f, a, b, floor, floor + .32, -.18, 0, white, 'fbt'); m.slab(f, a, b, floor + .74, floor + .88, -.18, .04, white, fine ? 'fbtu' : 'f', { eaves: null }); if (fine) { const k = Math.round((b - a) / .55); for (let i = 0; i <= k; i++) m.slab(f, a + (b - a) * i / k - .07, a + (b - a) * i / k + .07, floor + .32, floor + .74, -.16, -.02, white, 'fblr', { eaves: null }); } };
  const wx = 11.4, sx = 6.3, terrace = face(0, deck, 0, 1); for (const s of S) { const end = face(s * wx, 0, s, 0), [a, b] = s > 0 ? [-deck, -1] : [-2, deck]; wing(end, a, b, s > 0 ? [] : [2.2, 6.4, 10.6].map(u => [u, 1.25, .4, 1.9])); wing(terrace, s > 0 ? sx + .3 : -wx, s > 0 ? wx : -sx - .3, s < 0 ? [[-8.9, .55, 1.2, 2.3]] : []); m.slab(face(0, s > 0 ? 1 : -2, 0, -1), s > 0 ? -wx : half, s > 0 ? -half : wx, -3, floor, 0, 0, white, 'f'); }
  { const door = face(wx, 12.45, 1, 0); leaf(door, rect(-.85, .85, 1.3, 3.2), .04, '#394349', glass); if (fine) { for (const u of [-.88, 0, .88]) m.bar(door, u, 2.25, .06, [.08, 1.95, .06], '#8f9496', metal); m.slab(door, -1.05, 1.05, 3.3, 3.42, 0, .9, white, 'flrtu'); } }
  m.floor([[-wx, -2], [-wx, deck], [wx, deck], [wx, 1], [half, 1], [half, z1], [-half, z1], [-half, -2]], floor, paving);
  const run = 10.4, low = .45, steps = fine ? 20 : 1; if (fine) for (let i = 0; i < steps; i++) { const y = floor - (floor - low) * i / steps, z = run * i / steps; m.slab(terrace, -sx, sx, y - (floor - low) / steps, y, z, z + run / steps + .02, paving, 'ft', { eaves: null }); } else m.sheet(terrace, [[-sx, low, run], [sx, low, run], [sx, floor, 0], [-sx, floor, 0]], paving, [0, 1, 1]);
  for (const s of S) { const a = s * sx, b = s * (sx + .3), top = [[floor + .88, 0], [low + .9, run]]; for (const [u, k] of [[a, -s], [b, s]]) m.sheet(terrace, [[u, -3, 0], [u, -3, run], [u, top[1][0], run], [u, top[0][0], 0]], white, [k, 0, 0]); m.sheet(terrace, [[a, top[1][0], run], [b, top[1][0], run], [b, top[0][0], 0], [a, top[0][0], 0]], white, [0, 1, 1]); m.sheet(terrace, [[a, -3, run], [b, -3, run], [b, top[1][0], run], [a, top[1][0], run]], white, [0, 0, 1]); if (fine) m.leaf(terrace, [[b + s * .02, top[1][0] - .16, run], [b + s * .02, top[1][0], run], [b + s * .02, top[0][0], 0], [b + s * .02, top[0][0] - .16, 0]], '#6da7cf', { rough: .5, metal: .1 }); }

  // ── 돔: 아치 창이 도는 북 위의 흰 양파꼴.
  const dc = [0, -4.8], sides = fine ? 36 : 10, drum = 2.7; turned(m, dc, [[drum, par - .6], [drum, 13], [drum + .12, 13.05]], sides, white, { eaves: null, smooth: true }); const bulb = [...ball(15.65, 4.3, -50, 56, fine ? 12 : 3, .86), [1.5, 19], [.8, 19.3], [.36, 19.62], [.1, 20.1]]; turned(m, dc, bulb, sides, shell, { eaves: null, smooth: true });
  if (fine) for (let i = 0; i < 16; i++) { const a = (i + .5) * Math.PI / 8, f = face(dc[0] + Math.cos(a) * drum, dc[1] + Math.sin(a) * drum, Math.cos(a), Math.sin(a)), h = .27; leaf(f, [[-h, 12], ...arc(0, h, 12.55, h, 3), [h, 12]], .035); }
  finial(dc, 20, 1.45);

  // ── 정면 양쪽의 큰 첨탑과 옥상 둘레의 작은 첨탑.
  for (const s of S) minaret([s * 9.35, 9.8]);
  for (const s of S) for (const z of [z0, -2]) turret([s * (half + .05), z]);
  return m.build('이슬람 서울중앙성원');

  /** 획마다 두께를 준 입체 글자. 꺾이는 자리는 안팎을 이어 끊기지 않게 한다. */
  function script(f, y0) {
    const green = '#2f9b3c', shine = { rough: .45, metal: .1, glow: .25 }, w0 = .03, w1 = .2, quad = p => m.leaf(f, p, green, shine);
    for (const [bold, ...points] of allahuAkbar) {
      const all = points.map(([u, y, k = 1]) => [u, y, k * bold]), last = all.length - 1;
      const line = fine && last > 1 ? all.flatMap((p, i) => { if (i === last) return [p]; const a = all[Math.max(0, i - 1)], b = all[i + 1], c = all[Math.min(last, i + 2)]; return [0, 1 / 3, 2 / 3].map(q => [0, 1, 2].map(k => .5 * (2 * p[k] + (b[k] - a[k]) * q + (2 * a[k] - 5 * p[k] + 4 * b[k] - c[k]) * q * q + (3 * p[k] - a[k] - 3 * b[k] + c[k]) * q * q * q))); }) : all;
      const side = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], v = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...v); return [-v[1] / L * p[2], v[0] / L * p[2]]; });
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]], [p, q] = [side[i - 1], side[i]], A = [a[0] + p[0], y0 + a[1] + p[1]], B = [b[0] + q[0], y0 + b[1] + q[1]], C = [b[0] - q[0], y0 + b[1] - q[1]], D = [a[0] - p[0], y0 + a[1] - p[1]];
        quad([[...D, w1], [...C, w1], [...B, w1], [...A, w1]]); quad([[...A, w0], [...B, w0], [...C, w0], [...D, w0]]); if (fine) { quad([[...A, w1], [...B, w1], [...B, w0], [...A, w0]]); quad([[...D, w0], [...C, w0], [...C, w1], [...D, w1]]); if (i === 1) quad([[...D, w0], [...D, w1], [...A, w1], [...A, w0]]); if (i === line.length - 1) quad([[...C, w1], [...C, w0], [...B, w0], [...B, w1]]); }
      }
    }
  }
  /** 꼭대기 장식: 대와 구슬, 위로 열린 초승달. */
  function finial([x, z], y, tall) {
    spun(m, [x, z], [[.06, y - .1], [.045, y + tall * .62]], fine ? 6 : 3, brass, metal); const g = face(x, z, 0, 1), r = tall * .21, cy = y + tall * .8, k = fine ? 10 : 4, moon = Array.from({ length: k + 1 }, (_, i) => { const a = Math.PI * (.22 - 1.44 * i / k), t = Math.sin(Math.PI * i / k) * r * .42 + .012, c = Math.cos(a), q = Math.sin(a); return [[c * r, cy + q * r], [c * (r - t), cy + q * (r - t)]]; });
    if (fine) spun(m, [x, z], ball(y + tall * .3, tall * .07, -90, 90, 4), 6, brass, metal);
    for (let i = 1; i <= k; i++) for (const back of [0, 1]) { const p = [...moon[i - 1], ...moon[i].toReversed()].map(([u, v]) => [u, v, back ? -.02 : .02]); m.leaf(g, back ? p.toReversed() : p, brass, metal); }
  }
  /** 팔각 첨탑: 두 단의 돌 밑동, 난간 발코니, 가늘어지는 흰 몸, 기둥 여덟의 정자와 검은 지붕. */
  function minaret([x, z]) {
    const k = 8, turn = Math.PI / 8, c = [x, z], o = Math.cos(turn), at = (i, r) => { const a = turn + (i + .5) * Math.PI / 4; return face(x + Math.cos(a) * r * o, z + Math.sin(a) * r * o, Math.cos(a), Math.sin(a)); };
    turned(m, c, [[1.55, -3], [1.55, 13.95], [1.4, 14.25], [1.4, 15.45]], k, base, { turn, eaves: 15.9 });
    turned(m, c, fine ? [[1.4, 15.4], [1.86, 15.85], [1.95, 15.95], [1.95, 17.15], [1.8, 17.15], [1.8, 16.1], [1.08, 16.1]] : [[1.4, 15.4], [1.95, 15.95], [1.95, 17.15], [1.05, 17.15]], k, white, { turn, eaves: null });
    turned(m, c, [[1.08, 16.1], [.96, 25.7]], k, shell, { turn, eaves: 26 }); turned(m, c, fine ? [[.96, 25.7], [1.7, 26.25], [1.8, 26.35], [1.8, 27.6], [1.66, 27.6], [1.66, 26.6], [0, 26.6]] : [[.96, 25.7], [1.8, 26.35], [1.8, 27.6]], k, white, { turn, eaves: null });
    turned(m, c, [[1.62, 29.2], [1.72, 29.25], [1.72, 29.6]], k, white, { turn, eaves: null }); if (!fine) turned(m, c, [[1.2, 27.6], [1.2, 29.25]], k, m.finish('stucco', '#8c908f', .3, .4), { turn, eaves: null });
    spun(m, c, [[1.6, 29.55], [1.92, 29.55], [1.92, 29.7], [.1, 30.75]], k, black, { rough: .6, metal: .2 }, { turn }); finial(c, 30.6, 1.9); if (!fine) return;
    turned(m, c, [[0, 29.22], [1.66, 29.22]], k, white, { turn, eaves: null });
    for (let i = 0; i < k; i++) {
      const a = turn + i * Math.PI / 4, q = [x + Math.cos(a) * 1.56, z + Math.sin(a) * 1.56]; turned(m, q, [[.15, 27.5], [.15, 29.25]], 5, white, { eaves: null });
      for (const [r, y] of [[1.95, 16.55], [1.8, 26.98]]) { const f = at(i, r), h = r * Math.sin(turn); for (const s of S) for (const v of S) { const cu = s * h * .3, cy = y + v * .24, d = .15; m.leaf(f, [[cu - d, cy, .015], [cu, cy - d, .015], [cu + d, cy, .015], [cu, cy + d, .015]], '#54595b', matte); } }
      const f = at(i, 1.55); if (i % 2) for (const [p, q] of [[7, 8.2], [11.1, 12.4]]) leaf(f, rect(-.12, .12, p, q), .03, '#1f2224'); if (i % 4 === 1) leaf(at(i, .99), rect(-.1, .1, 23.9, 25.2), .03, '#1f2224');
    }
  }
  /** 뒤 모서리와 옆벽 가운데의 작은 첨탑: 벽을 따라 오르는 기둥, 난간벽 위의 등롱과 꼭지 달린 작은 돔. */
  function turret(c) {
    const k = fine ? 8 : 4, turn = Math.PI / k; turned(m, c, [[.47, -3], [.47, 12.25]], k, white, { turn, eaves: 12.3 }); turned(m, c, fine ? [[.47, 12.25], [.66, 12.32], [.66, 12.45], [.4, 12.45]] : [[.6, 12.3], [.6, 12.45]], k, white, { turn, eaves: null }); turned(m, c, [[.4, 12.45], [.4, 13.25]], k, m.finish('stucco', fine ? '#8c908f' : '#b9bbb7', .3, .4), { turn, eaves: null });
    turned(m, c, [[.46, 13.22], [.64, 13.28], [.64, 13.42], ...fine ? [[.5, 13.44], [.52, 13.7], [.4, 14.02], [.16, 14.28], [.03, 14.62]] : [[.02, 14.6]]], k, white, { turn, eaves: null }); if (fine) for (let i = 0; i < k; i++) { const a = turn + i * Math.PI / 4; turned(m, [c[0] + Math.cos(a) * .5, c[1] + Math.sin(a) * .5], [[.07, 12.42], [.07, 13.25]], 4, white, { eaves: null }); }
  }
}
