// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 성북정보도서관(2001, 천장산우화극장이 지하에 있다). 윤곽은 브이월드 11290000152840, 높이 29.0m(옥탑까지).
// 북서쪽 정면은 사진 78f9e7d8·d180152a, 북동쪽 끝과 남동쪽 길 쪽은 34268b1d, 입구는 80d9a528에서 쟀다. 남서쪽 끝은 78f9e7d8의 오른쪽에 비스듬히 보인다.
// 원점은 북서쪽 정면의 북동쪽(왼쪽) 아래, x는 정면을 볼 때 오른쪽, z는 바깥쪽이다. 길 쪽 땅은 두 층 높다.
import { Mason, face, front } from './mason.js';
import { chillers, crate, curtain, deck, parapet, pierced as opened, railing, seams } from './curtain.js';
import { letters } from './letters.js';
import { turnedProfile } from '../../mesh-utils.js';

const joints = { bay: 1.2, row: .9 };
const pierced = (m, f, a, b, c, d, w, windows, finish, options) => opened(m, f, a, b, c, d, w, windows, finish, { depth: .18, joints, ...options });
const steel = { rough: .4, metal: .5 }, matt = { rough: .85 }, glass = ['#33424c', '#2b3943', '#3c4d58', '#304049'];

export function seongbukLibrary(lib, place = {}) {
  const m = new Mason(lib, place), stone = m.finish('stucco', '#d2d0cc', 0, .22), floor = m.finish('stone-large', '#b3afa7', .3, .4), core = m.finish('concrete', '#6b6c6b', .2, .3), green = m.finish('concrete', '#6f9b84', .2, .3);
  const W = 64.4, D = 15.6, deep = 21, H = 24, foot = -3, up = 8.4, at = z => face(0, z, 0, 1), rear = z => face(0, z, 0, -1), left = x => face(x, 0, -1, 0), right = x => face(x, 0, 1, 0), storey = 4.3, sill = k => 2.2 + k * storey;
  // 정면: 낮은 왼쪽 덩어리, 문, 탑, 창 띠가 있는 오른쪽 덩어리.
  const band = (a, b, floors, h = 1.1) => floors.map(k => [a, b, sill(k) + 1.4, sill(k) + 1.4 + h]);
  pierced(m, front, 0, 9.4, foot, H - 1.6, 0, band(2.2, 7.2, [0, 1, 2, 3, 4], .95), stone, { tones: glass, seed: 2 });
  pierced(m, at(.5), 9.4, 19.9, foot, H, 0, [0, 1, 2, 3, 4].map(k => [13.9, 16.3, sill(k) + .4, sill(k) + 3.4]), stone, { tones: glass, seed: 3, row: 1.5 }); for (const [x, s] of [[9.4, -1], [19.9, 1]]) m.slab(face(x, 0, s, 0), s > 0 ? -.5 : 0, s > 0 ? 0 : .5, foot, H, 0, 0, stone, 'f');
  // 문: 다섯 층 높이의 빈 칸, 뒤의 유리벽, Y자 기둥.
  const g0 = 19.9, g1 = 31.3, gz = -6.2, gTop = 21.2; m.slab(front, g0, g1, gTop, H, -.6, 0, stone, 'f'); m.box(g0, g1, gTop - .1, gTop, gz, 0, stone, 'u'); m.slab(right(g0), 0, -gz, foot, gTop, 0, .01, stone, 'f'); m.slab(left(g1), gz, 0, foot, gTop, 0, .01, stone, 'f');
  curtain(m, at(gz), g0, g1, 0, gTop, 0, { bay: 1.55, row: 1.45, tones: ['#3f5f86', '#375678', '#4a6d95', '#33506f'], frame: '#20303c', line: .05, seed: 5, finish: { rough: .07, metal: .6, glow: -.15 }, lit: .06 }); m.floor([[g0, 0], [g1, 0], [g1, gz], [g0, gz]], 0, floor);
  const pole = (a, b, r) => m.parts.bar(m.place(a), m.place(b), r, '#c3c9cb', { sides: m.fine ? 16 : 8, rough: .38, metal: .45 });
  pole([26, 0, -1.6], [26, 11.5, -1.6], .62); pole([26, 11.3, -1.6], [20.3, 21, -.5], .46); pole([26, 11.3, -1.6], [31.1, 18.8, -3.6], .46); pole([26, 11.5, -1.6], [23.4, 14.8, gz], .3); pole([26, 7, -1.6], [26, 7, gz], .3);
  for (const [a, b, c, d] of [[21.4, 21.7, 0, gTop], [29.6, 29.9, 0, gTop], [g0, g1, 14.6, 15], [g0, g1, 6.8, 7.2]]) crate(m, a, b, c, d, gz - .05, gz + .25, '#2c3a42');
  if (m.fine) for (let y = 1.4; y < 11.4; y += 1.45) m.parts.bar(m.place([26, y, -1.6]), m.place([26, y + .06, -1.6]), .64, '#8f989b', { sides: 16, ...steel });
  // 현관.
  crate(m, 21.4, 28.6, 3.1, 3.75, gz - .05, gz + 2.3, '#4b3a30', { rough: .35, metal: .5 }); curtain(m, at(gz + 2.1), 21.6, 28.4, 0, 3.1, 0, { bay: 1.36, row: 3.1, tones: ['#56706d', '#4c6561'], frame: '#4b3a30', line: .14, seed: 7, lit: .6 }); if (m.fine) letters(m, at(gz + 2.3), 'Seongbuk Digital Public Library', 21.7, 3.26, .03, .36, '#e0b25a', { gap: .06 });
  for (let i = 0; i < 4; i++) m.box(18.8, 32.4, foot, -.16 * i, 0, .4 + i * .4, floor, 'flrt');
  // 탑과 오른쪽 날개는 한 면이다. 탑은 옥탑까지 솟고 가운데 세로 유리가 있다. 날개는 층마다 창 세 묶음이고 맨 위층 모서리가 발코니로 파였다.
  const t1 = 46.4, peak = 27.7, corner = 57.2, ledge = 19.6, lid = 22.7, groups = k => [[46.3, 49.7, sill(k) + 1.5, sill(k) + 2.4], [50.6, 56.6, sill(k) + 1.5, sill(k) + 2.4]], low = [0, 1, 2, 3];
  pierced(m, front, g1, t1, H, peak, 0, [[37.4, 42.6, 24.6, 26.9]], stone, { tones: glass, seed: 9, bay: 1.3, row: 2.3 });
  pierced(m, front, g1, corner, foot, H, 0, [[34.6, 41.7, .8, 21.9], ...[0, 1, 2, 3, 4].flatMap(groups)], stone, { tones: ['#2f3d49', '#2c3945', '#33424f'], seed: 13, bay: 1.42, row: 1.5, frame: '#1b262e' });
  pierced(m, front, corner, W, foot, ledge, 0, low.flatMap(k => [[57.6, 63.4, sill(k) + 1.5, sill(k) + 2.4], [59.4, 61.6, sill(k) + .5, sill(k) + 1.5]]), stone, { tones: glass, seed: 15, bay: 1.45, row: 1 });
  m.slab(front, corner, W, lid, H, -.4, 0, stone, 'f'); m.slab(front, t1, W + .3, H - .55, H, 0, .35, stone, 'flrtu'); deck(m, front, corner, W, ledge, -2.6, 0, '#bdbbb6'); deck(m, front, corner, W, lid, -2.6, 0, '#c9c7c2', matt, -1); curtain(m, at(-2.6), corner, W, ledge, lid, 0, { bay: 1.4, row: 3.1, tones: glass, frame: '#27333a', seed: 16 }); m.slab(right(corner), 0, 2.6, ledge, lid, 0, 0, stone, 'f'); railing(m, [corner, ledge, -.15], [W - .1, ledge, -.15], 1, '#c8cccb', 1.2);
  m.parts.bar(m.place([62.9, ledge, -.6]), m.place([62.9, lid, -.6]), .42, '#d2d0cc', { sides: 16, rough: .8 });
  for (const [f, p, q] of [[left(g1), -9, 0], [right(t1), 0, 9]]) pierced(m, f, p, q, H, peak, 0, [], stone); m.slab(rear(-9), -t1, -g1, H, peak, 0, 0, stone, 'f'); m.box(g1, t1, peak - .4, peak, -9, 0, green, 't'); parapet(m, g1 - .15, t1 + .15, -9.15, .15, peak - .05, peak + .3, .3, '#d8d6d2');
  // 양 끝과 길 쪽. 땅이 두 층 높아 창은 위 세 층에 있다.
  pierced(m, left(0), -D, 0, foot, H, 0, [[-12.4, -5, 18.4, 20.2], [-12.4, -5, 14.1, 15.9], [-3.4, -1.8, 9, 20.5]], stone, { tones: glass, seed: 17 });
  // 남서쪽 끝: 층마다 작은 창 하나인 앞면과 한 단 물러난 민벽.
  pierced(m, right(W), 0, 6.4, foot, ledge, 0, low.map(k => [2.6, 5.2, sill(k) + 1.3, sill(k) + 2.6]), stone, { tones: glass, seed: 19 }); pierced(m, right(W), 2.6, 6.4, ledge, H, 0, [[3, 5.2, sill(4) + 1.3, sill(4) + 2.6]], stone, { tones: glass, seed: 20 }); m.slab(right(W), 0, 2.6, lid, H, 0, 0, stone, 'f'); pierced(m, right(W - 1.5), 6.4, deep, foot, H, 0, [], stone); m.slab(rear(-6.4), -W, -W + 1.5, foot, H, 0, 0, stone, 'f');
  m.slab(rear(-D), -(W - 23.4), 0, foot, H, 0, 0, stone, 'f', {}); // 뒤 벽의 속
  const ribbon = [[-38, -6, 18.6, 20.1], [-38, -24, 14.3, 15.8]], gate = [-22, -11];
  pierced(m, rear(-D - .02), -(W - 23.4), gate[0], up - 3, H, 0, ribbon.map(([a, b, c, d]) => [a + 1, Math.min(b, gate[0] - 1), c, d]), stone, { tones: glass, seed: 23 }); pierced(m, rear(-D - .02), gate[1], 0, up - 3, H, 0, [[-9.6, -1.6, 18.4, 20.2], [-9.6, -1.6, 14.1, 15.9]], stone, { tones: glass, seed: 25 }); m.slab(rear(-D - .02), gate[0], gate[1], 20.8, H, 0, 0, stone, 'f');
  curtain(m, rear(-D + .6), gate[0], gate[1], up, 20.8, 0, { bay: 1.57, row: 1.55, tones: glass, frame: '#1d2930', seed: 27 }); pole([16.5, up, -D - .3], [16.5, up + 6, -D - .3], .4); pole([16.5, up + 6, -D - .3], [11.4, 20.6, -D - .3], .32); pole([16.5, up + 6, -D - .3], [21.6, 20.6, -D - .3], .32);
  const deepX = W - 23.4; pierced(m, rear(-deep), -W + 1.5, -deepX, foot, H, 0, [[-60, -44, 18.6, 20.1], [-60, -44, 14.3, 15.8]], stone, { tones: glass, seed: 29 }); m.slab(left(deepX), -deep, -D, foot, H, 0, 0, stone, 'f');
  crate(m, deepX + 1, W - 1, up + 4, up + 4.3, -deep - 2.6, -deep + .03, '#5f9a86', { rough: .3, metal: .3 });
  // 지붕, 난간, 옥상 시설.
  m.floor([[0, 0], [W, 0], [W, -6.4], [W - 1.5, -6.4], [W - 1.5, -deep], [deepX, -deep], [deepX, -D], [0, -D]], H - .9, green); m.box(.4, W - 2, 1, H - 1, -D + .8, gz - .4, core, 'fblrtu'); m.box(g1 + .3, corner - .3, 1, H - 1, gz - .4, -.8, core, 'fblrtu'); m.box(corner - .3, W - .4, 1, ledge - .2, gz - .4, -.8, core, 'fblrtu'); m.box(.4, g0 - .3, 1, H - 2, gz - .4, -.8, core, 'fblrtu'); m.box(deepX + .4, W - 2, 1, H - 1, -deep + .4, -D, core, 'fblrtu');
  for (const [a, b] of [[[t1, H, -.3], [W - .3, H, -.3]], [[W - .3, H, -.3], [W - .3, H, -6.2]], [[W - 1.8, H, -6.4], [W - 1.8, H, -deep + .3]], [[W - 1.8, H, -deep + .3], [deepX, H, -deep + .3]], [[deepX, H, -D + .3], [.3, H, -D + .3]], [[.3, H, -D + .3], [.3, H, -.3]]]) railing(m, a, b, 1, '#c8cccb', 2.4);
  m.box(8.6, 12.8, H - 1, 27.2, -6.5, -2.2, stone, 'fblrt'); for (const x of [15.4, 18.6]) m.parts.add(turnedProfile([[1.35, 0], [1.25, .9], [.82, 2.1], [.86, 2.6], [1.02, 3.1]], m.fine ? 18 : 8, null), m.place([x, H - .9, -4]), '#e4e5e3', { rough: .55 });
  // 굵은 연통, 굽은 환기구, 배기관, 설비 상자, 갈색 지붕 정자, 태양광판.
  m.parts.bar(m.place([47.4, H - .9, -2.2]), m.place([47.4, peak + 2.6, -2.2]), .34, '#e2e3e1', { sides: 12, rough: .5 }); chillers(m, 52, 58, -12, -8, H - .7, 1.6, 2);
  if (m.fine) { for (const [x, z] of [[49.6, -3.4], [52.4, -4.4], [60.2, -3.2], [61.6, -5]]) { m.parts.bar(m.place([x, H - .9, z]), m.place([x, H + 1, z]), .24, '#d9dbd9', { sides: 9, ...steel }); for (let k = 0; k < 4; k++) { const p = k * .78, q = p + .78; m.parts.bar(m.place([x + .45 - .45 * Math.cos(p), H + 1 + .45 * Math.sin(p), z]), m.place([x + .45 - .45 * Math.cos(q), H + 1 + .45 * Math.sin(q), z]), .24, '#d9dbd9', { sides: 9, ...steel }); } } for (const [x, h] of [[50.8, 1.4], [54.2, 1.9], [56.4, 1.2], [58.6, 2.2]]) m.parts.bar(m.place([x, H - .9, -2.6]), m.place([x, H + h, -2.6]), .1, '#c3c7c6', { sides: 7, ...steel }); m.parts.bar(m.place([40, peak, -2]), m.place([40, peak + 4.4, -2]), .05, '#8f9596', { sides: 5, ...steel }); crate(m, 60.6, 63.2, H - .9, H + .9, -9, -7.4, '#c9ccca', matt); }
  { const x = 53.4, z = -15, r = 2.3, y = H + 1.5, tip = m.place([x, y + 1.1, z]), c = [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, b]) => m.place([x + a, y, z + b])); for (let i = 0; i < 4; i++) m.parts.flat([...c[(i + 1) % 4], ...c[i], ...tip], '#6b4636', matt); for (const [a, b] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) m.parts.bar(m.place([x + a, H - .9, z + b]), m.place([x + a, y, z + b]), .09, '#5d4535', { sides: 6 }); }
  { const p = [[30, H + .8, -D + 1.5], [42, H + .8, -D + 1.5], [42, H + 3, -9.6], [30, H + 3, -9.6]].map(v => m.place(v)); m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(i => p[i]), '#26374c', { rough: .2, metal: .5 }); }
  // 이름.
  if (m.fine) {
    letters(m, front, '성북정보도서관', 21.4, 21.75, .2, 1.22, '#3a7fb8', { thick: .18 }); letters(m, left(0), '성북정보도서관', -11.2, 21.4, .15, 1.1, '#4f7fa6', { thick: .16 });
    // 물방울 로고.
    for (const [x, y, r, tone] of [[20.6, 22.25, .42, '#4f9a5a'], [20.95, 22.5, .26, '#3a7fb8']]) m.leaf(front, Array.from({ length: 14 }, (_, i) => { const a = i * Math.PI / 7; return [x + Math.sin(a) * r * (Math.cos(a) > 0 ? 1 - Math.cos(a) * .55 : 1), y + Math.cos(a) * r * (Math.cos(a) > 0 ? 1.35 : 1), .2]; }), tone, { rough: .5, glow: .8 });
    [...'천장산우화극장'].forEach((c, i) => letters(m, at(.5), c, 10.9, 22.2 - i * 1.02, .12, .86, '#d0702c', { thick: .16 }));
    for (const [x, tone] of [[32.4, '#eceeed'], [33.6, '#2f64a8'], [34.8, '#4f9a5a']]) { m.parts.bar(m.place([x, 0, 1.8]), m.place([x, 9, 1.8]), .06, '#d5d9da', { sides: 6, end: .035, ...steel }); m.leaf(at(1.8), [[x + .06, 7.5, 0], [x + 1.5, 7.3, 0], [x + 1.5, 8.3, 0], [x + .06, 8.6, 0]], tone, matt); }
    m.box(31.6, 45, -2, .5, .4, 2.6, floor, 'flr'); m.box(31.9, 44.7, .3, .42, .6, 2.4, m.finish('stucco', '#4c6234', .1, .2), 't');
  }
  for (const [x, h] of [[38, 6], [41.5, 5], [44.5, 6.5], [3, 5], [7, 6], [49, 5.5], [53, 6], [58, 5], [62, 5.5]]) m.tree([x, -.2, 3.2], h, x % 3 ? 1 : 0);
  deck(m, front, g0, g1, H - .85, gz, 0, '#8f9592', matt);
  return m.build('Seongbuk Library');
}
