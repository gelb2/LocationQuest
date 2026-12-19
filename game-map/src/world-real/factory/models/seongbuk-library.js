// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 성북정보도서관(2001, 천장산우화극장이 지하에 있다). 윤곽은 브이월드 11290000152840, 높이 29.0m(옥탑까지).
// 북서쪽 정면은 사진 78f9e7d8·d180152a, 북동쪽 끝과 남동쪽 길 쪽은 34268b1d, 입구는 80d9a528에서 쟀다. 남서쪽 끝은 78f9e7d8의 오른쪽에 비스듬히 보인다.
// 원점은 북서쪽 정면의 북동쪽(왼쪽) 아래, x는 정면을 볼 때 오른쪽, z는 바깥쪽이다. 길 쪽 땅은 두 층 높다.
import { Mason, face, front } from './mason.js';
import { chillers, crate, curtain, deck, parapet, pierced, railing } from './curtain.js';
import { letters } from './letters.js';

const steel = { rough: .4, metal: .5 }, matt = { rough: .85 }, glass = ['#33424c', '#2b3943', '#3c4d58', '#304049'];

export function seongbukLibrary(lib, place = {}) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c9c6bf', .25, .6), floor = m.finish('stone-large', '#b3afa7', .3, .4), core = m.finish('concrete', '#6b6c6b', .2, .3), green = m.finish('concrete', '#6f9b84', .2, .3);
  const W = 64.4, D = 15.6, deep = 21, H = 24, foot = -3, up = 8.4, at = z => face(0, z, 0, 1), rear = z => face(0, z, 0, -1), left = x => face(x, 0, -1, 0), right = x => face(x, 0, 1, 0), storey = 4.3, sill = k => 2.2 + k * storey;
  // 정면: 낮은 왼쪽 덩어리, 문, 탑, 창 띠가 있는 오른쪽 덩어리.
  const band = (a, b, floors, h = 1.1) => floors.map(k => [a, b, sill(k) + 1.4, sill(k) + 1.4 + h]);
  pierced(m, front, 0, 9.4, foot, H - 1.6, 0, band(2.2, 7.2, [0, 1, 2, 3, 4], .95), stone, { tones: glass, seed: 2 });
  pierced(m, at(.5), 9.4, 19.9, foot, H, 0, [0, 1, 2, 3, 4].map(k => [13.9, 16.3, sill(k) + .4, sill(k) + 3.4]), stone, { tones: glass, seed: 3, row: 1.5 }); for (const [x, s] of [[9.4, -1], [19.9, 1]]) m.slab(face(x, 0, s, 0), s > 0 ? -.5 : 0, s > 0 ? 0 : .5, foot, H, 0, 0, stone, 'f');
  // 문: 다섯 층 높이의 빈 칸, 뒤의 유리벽, Y자 기둥.
  const g0 = 19.9, g1 = 31.3, gz = -6.2, gTop = 21.2; m.slab(front, g0, g1, gTop, H, -.6, 0, stone, 'f'); m.box(g0, g1, gTop - .1, gTop, gz, 0, stone, 'u'); m.slab(right(g0), 0, -gz, foot, gTop, 0, .01, stone, 'f'); m.slab(left(g1), gz, 0, foot, gTop, 0, .01, stone, 'f');
  curtain(m, at(gz), g0, g1, 0, gTop, 0, { bay: 1.55, row: 1.45, tones: ['#3f5f86', '#375678', '#4a6d95', '#33506f'], frame: '#20303c', line: .05, seed: 5, finish: { rough: .07, metal: .6, glow: -.15 }, lit: .06 }); m.floor([[g0, 0], [g1, 0], [g1, gz], [g0, gz]], 0, floor);
  const pole = (a, b, r) => m.parts.bar(m.place(a), m.place(b), r, '#c3c9cb', { sides: m.fine ? 16 : 8, rough: .38, metal: .45 });
  pole([27, 0, -1.6], [27, 11.6, -1.6], .62); pole([27, 11.4, -1.6], [20.2, 21, -1.4], .46); pole([27, 11.4, -1.6], [31.2, 16.6, -1.4], .46); pole([27, 11.6, -1.6], [23.6, 14.6, gz], .3); pole([27, 6.8, -1.6], [27, 6.8, gz], .3);
  if (m.fine) for (let y = 1.4; y < 11.4; y += 1.45) m.parts.bar(m.place([27, y, -1.6]), m.place([27, y + .06, -1.6]), .64, '#8f989b', { sides: 16, ...steel });
  // 현관.
  crate(m, 21.4, 28.6, 3.1, 3.75, gz, gz + 2.3, '#4b3a30', { rough: .35, metal: .5 }); curtain(m, at(gz + 2.1), 21.6, 28.4, 0, 3.1, 0, { bay: 1.36, row: 3.1, tones: ['#56706d', '#4c6561'], frame: '#4b3a30', line: .14, seed: 7, lit: .6 }); if (m.fine) letters(m, at(gz + 2.3), 'SEONGBUK DIGITAL LIBRARY', 22.2, 3.24, .03, .34, '#e0b25a', { gap: .16 });
  for (let i = 0; i < 4; i++) m.box(18.8, 32.4, foot, -.16 * i, 0, .4 + i * .4, floor, 'flrt');
  // 탑: 옥탑까지 솟은 벽, 가운데 세로 유리, 위의 창.
  const t1 = 47.9; pierced(m, at(.4), g1, t1, foot, 28.6, 0, [[37.6, 43.4, 24.6, 27.4]], stone, { tones: glass, seed: 9, bay: 1.45, row: 2.8 }); curtain(m, at(.46), 34.6, 41.7, .8, 22, 0, { bay: 1.42, row: 1.5, tones: ['#2c3a47', '#25323e', '#34445a', '#3b5069'], frame: '#17222b', line: .05, seed: 11, finish: { rough: .07, metal: .6, glow: -.15 } });
  m.slab(left(g1), -9, .4, H, 28.6, 0, .01, stone, 'f'); m.slab(right(t1), -.4, 9, H, 28.6, 0, .01, stone, 'f'); m.slab(rear(-9), -t1, -g1, H, 28.6, 0, 0, stone, 'f'); m.box(g1, t1, 28.2, 28.6, -9, .4, green, 't'); parapet(m, g1, t1, -9, .4, 28.55, 28.8, .25, '#bfc3c2');
  // 오른쪽: 층마다 가로 창 띠 셋. 맨 위 오른쪽은 깊은 발코니다.
  pierced(m, front, t1, W, foot, H, 0, [0, 1, 2, 3, 4].flatMap(k => [...band(45.8 + 3.2, 50.6, [k], .85), ...band(51.2, 56.8, [k], .95), ...band(57.6, 63.4, [k], k === 4 ? 2 : 1.4)]), stone, { tones: glass, seed: 13, depth: .45, row: 1.4 });
  if (m.fine) m.parts.bar(m.place([62.6, 20.6, -.3]), m.place([62.6, 22.8, -.3]), .4, '#c9c6bf', { sides: 14, rough: .8 });
  // 양 끝과 길 쪽. 땅이 두 층 높아 창은 위 세 층에 있다.
  pierced(m, left(0), -D, 0, foot, H, 0, [[-12.4, -5, 18.4, 20.2], [-12.4, -5, 14.1, 15.9], [-3.4, -1.8, 9, 20.5]], stone, { tones: glass, seed: 17 });
  pierced(m, right(W), 0, deep, foot, H, 0, [0, 1, 2, 3, 4].flatMap(k => [[3, 6.6, sill(k) + 1.2, sill(k) + 2.8], [11, 17, sill(k) + 1.2, sill(k) + 2.8]]), stone, { tones: glass, seed: 19 });
  m.slab(rear(-D), -(W - 23.4), 0, foot, H, 0, 0, stone, 'f', {}); // 뒤 벽의 속
  const ribbon = [[-38, -6, 18.6, 20.1], [-38, -24, 14.3, 15.8]], gate = [-22, -11];
  pierced(m, rear(-D - .02), -(W - 23.4), gate[0], up - 3, H, 0, ribbon.map(([a, b, c, d]) => [a + 1, Math.min(b, gate[0] - 1), c, d]), stone, { tones: glass, seed: 23 }); pierced(m, rear(-D - .02), gate[1], 0, up - 3, H, 0, [[-9.6, -1.6, 18.4, 20.2], [-9.6, -1.6, 14.1, 15.9]], stone, { tones: glass, seed: 25 }); m.slab(rear(-D - .02), gate[0], gate[1], 20.8, H, 0, 0, stone, 'f');
  curtain(m, rear(-D + .6), gate[0], gate[1], up, 20.8, 0, { bay: 1.57, row: 1.55, tones: glass, frame: '#1d2930', seed: 27 }); pole([16.5, up, -D - .3], [16.5, up + 6, -D - .3], .4); pole([16.5, up + 6, -D - .3], [11.4, 20.6, -D - .3], .32); pole([16.5, up + 6, -D - .3], [21.6, 20.6, -D - .3], .32);
  const deepX = W - 23.4; pierced(m, rear(-deep), -W, -deepX, foot, H, 0, [[-60, -44, 18.6, 20.1], [-60, -44, 14.3, 15.8]], stone, { tones: glass, seed: 29 }); m.slab(left(deepX), -deep, -D, foot, H, 0, 0, stone, 'f');
  crate(m, deepX + 1, W - 1, up + 4, up + 4.3, -deep - 2.6, -deep, '#5f9a86', { rough: .3, metal: .3 });
  // 지붕, 난간, 옥상 시설.
  m.floor([[0, 0], [W, 0], [W, -deep], [deepX, -deep], [deepX, -D], [0, -D]], H - .9, green); m.box(.4, W - .4, 1, H - 1, -D + .8, gz - .4, core, 'fblrtu'); m.box(g1 + .3, W - .4, 1, H - 1, gz - .4, -.8, core, 'fblrtu'); m.box(.4, g0 - .3, 1, H - 2, gz - .4, -.8, core, 'fblrtu'); m.box(deepX + .4, W - .4, 1, H - 1, -deep + .4, -D, core, 'fblrtu');
  for (const [a, b] of [[[t1, H, -.3], [W - .3, H, -.3]], [[W - .3, H, -.3], [W - .3, H, -deep + .3]], [[W - .3, H, -deep + .3], [deepX, H, -deep + .3]], [[deepX, H, -D + .3], [.3, H, -D + .3]], [[.3, H, -D + .3], [.3, H, -.3]]]) railing(m, a, b, 1, '#c8cccb', 2.4);
  m.box(8.6, 12.8, H - 1, 27.2, -6.5, -2.2, stone, 'fblrt'); for (const x of [15.2, 18]) { m.parts.bar(m.place([x, H - .9, -4]), m.place([x, H + 2.2, -4]), 1.15, '#d6d8d6', { sides: 14, rough: .6 }); m.parts.bar(m.place([x, H + 2.2, -4]), m.place([x, H + 3.1, -4]), 1.15, '#c4c8c6', { sides: 14, end: .7, rough: .6 }); }
  chillers(m, 52, 58, -12, -8, H - .7, 1.6, 2); if (m.fine) { for (const x of [50, 54.6, 57]) m.parts.bar(m.place([x, H - .9, -3]), m.place([x, H + 1.9, -3]), .2, '#c9cdcc', { sides: 8, ...steel }); m.parts.bar(m.place([40, 28.6, -2]), m.place([40, 33, -2]), .05, '#8f9596', { sides: 5, ...steel }); }
  { const p = [[30, H + .8, -D + 1.5], [45, H + .8, -D + 1.5], [45, H + 3, -9.6], [30, H + 3, -9.6]].map(v => m.place(v)); m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(i => p[i]), '#26374c', { rough: .2, metal: .5 }); }
  // 이름.
  if (m.fine) { letters(m, front, '성북정보도서관', 21.2, 21.9, .22, 1.35, '#3f86b4', { thick: .17 }); letters(m, left(0), '성북정보도서관', -11.2, 21.6, .15, 1.1, '#4f7fa6', { thick: .16 }); letters(m, at(.5), '천장산', 10.6, 19.6, .12, .9, '#d0702c'); letters(m, at(.5), '우화극장', 10.6, 18.4, .12, .9, '#d0702c'); for (const x of [32.6, 33.8, 35]) m.parts.bar(m.place([x, 0, 2.6]), m.place([x, 9, 2.6]), .07, '#d5d9da', { sides: 6, end: .04, ...steel }); }
  deck(m, front, g0, g1, H - .85, gz, 0, '#8f9592', matt);
  return m.build('Seongbuk Library');
}
