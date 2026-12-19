// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 청량리역 민자역사(2010): 롯데백화점 청량리점, 역사, 주차동, 선로 위 광장이 한 덩어리다. 치수는 항공 사진(한 화소 0.24m)의 평면과
// 사진 네 장(광장 계단 ac604ef2·1af14bec, 역 광장 쪽 7b59a5fc, 드론 baceed35)의 카메라를 함께 풀어 얻은 높이다(평균 오차 사진 높이의 4~6‰).
// 도로 쪽 뒷벽과 주차동 북쪽은 사진이 없어 항공 사진의 윤곽으로 만들었다.
// 원점은 백화점 정면 아래 가운데, x는 정면을 볼 때 오른쪽(역사 쪽), z는 광장 쪽이다. 높이 0은 광장이다.
import * as THREE from 'three';
import { Mason, face, front } from './mason.js';
import { blades, chillers, cladding, crate, curtain, deck, parapet, railing } from './curtain.js';
import { circle } from './gothic.js';
import { letters } from './letters.js';

const terrace = 10.6, foot = -3;
const green = ['#5fa096', '#589a90', '#66a69c', '#5c9d93', '#63a399'], pale = ['#86a5a1', '#8caba6', '#809f9b', '#89a8a2'], clear = ['#7fbab1', '#78b3aa', '#87c0b7', '#74afa6'], deep = ['#44706b', '#3c6560', '#4d7a74'];
const white = '#e3e5e6', steel = { rough: .42, metal: .5 }, matt = { rough: .88 };
const south = x => face(x, 0, 1, 0), north = x => face(x, 0, -1, 0), rear = z => face(0, z, 0, -1), at = z => face(0, z, 0, 1);

export function cheongnyangniStation(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('stucco-line', '#aeaca7', .2, .5), brown = m.finish('stone', '#6b5c52', .3, .4), slab = m.finish('concrete', '#b4b2aa', .35, .6), paving = m.finish('stone-large', '#bdb9b0', .25, .35);
  const lawn = m.finish('stucco', '#7d8a4c', .1, .2), shrub = m.finish('stucco', '#4c6234', .1, .2), beige = m.finish('stucco', '#b3aca0', .3, .7), tread = m.finish('stucco', '#95938e', .3, .1);
  const box = (x0, x1, y0, y1, z0, z1, finish, sides = 'fblrt') => m.box(x0, x1, y0, y1, z0, z1, finish, sides);
  const bar = (a, b, r, tone, more = {}) => m.parts.bar(m.place(a), m.place(b), r, tone, { sides: 6, ...steel, ...more });

  // 항공 사진에서 높은 곳은 왼쪽으로 밀려 보인다(높이 1m에 0.17m). 지붕에서 잰 세 덩어리를 그만큼 되돌린다.
  m.slide = 1.7; store(); station(); parking(); m.slide = 0; plaza();
  return m.build('Cheongnyangni Station');

  /** 백화점: 양 모서리의 흰 금속 덩어리, 사이에 걸린 큰 틀, 뒤로 물러난 유리, 옥상 정원. */
  function store() {
    const L = -63.5, R = 61.5, B = -125.5, roof = 45, band = 50;
    [[L, -45, -16.3, 0], [43.8, R, -16.3, 0], [L, -45.2, B, -109.6], [43.2, R, B, -109.6]].forEach(([x0, x1, z0, z1], k) => {
      const fine = { color: white, bay: 1.55, row: 5.5, seed: 3 + k }, y0 = k < 2 ? terrace - 1 : foot, top = k < 2 ? 56 : 53.5;
      const cut = k === 0 ? [0, 4.5] : k === 1 ? [4.5, 0] : [0, 0], walls = [[at(z1), x0, x1], [rear(z0), -x1, -x0], [south(x1), -z1, -z0], [north(x0), z0, z1]];
      for (const [f, a, b] of walls) cladding(m, f, a, b, y0, band, 0, fine);
      // 꼭대기의 초록 날창 상자.
      crate(m, x0 + .5 + cut[0], x1 - .5 - cut[1], band, top, z0 + .5, z1 - .5, '#24352f', { rough: .6 }, null);
      const c0 = x0 + cut[0], c1 = x1 - cut[1];
      for (const [f, a, b] of [[at(z1), c0, c1], [rear(z0), -c1, -c0], [south(c1), -z1, -z0], [north(c0), z0, z1]]) {
        blades(m, f, a + .1, b - .1, Array.from({ length: m.fine ? 11 : 3 }, (_, i) => band + .3 + (top - band - .5) * i / (m.fine ? 10 : 2)), -.45, -.1, '#56766b', m.fine ? .2 : 1.2);
        if (m.fine) for (let u = a + .2; u < b; u += 2.9) m.leaf(f, [[u, band, -.04], [u + .14, band, -.04], [u + .14, top, -.04], [u, top, -.04]], '#43604f', steel);
      }
      deck(m, front, x0, x1, band, z0, z1, '#a9acaa', matt); crate(m, c0 + 1, c1 - 1, top - 1.4, top - 1.3, z0 + 1, z1 - 1, '#8e9290', matt); parapet(m, c0, c1, z0, z1, top - .3, top, .35, '#b9bebc');
      if (m.fine) for (const [a, b, c, d] of [[.2, .45, .2, .7], [.55, .85, .15, .45], [.55, .85, .55, .85]]) chillers(m, c0 + (c1 - c0) * a, c0 + (c1 - c0) * b, z0 + (z1 - z0) * c, z0 + (z1 - z0) * d, top - 1.3, 1.5);
    });
    // 벽은 한 겹이라 햇빛을 막는 속심을 안에 둔다. 건물 밑은 차로다.
    const core = m.finish('concrete', '#5b5f60', .3, .5); box(L + 1, R - 1, terrace - 1, 44.8, B + .8, -17, core, 'fblrtu'); box(L + .2, R - .2, terrace - 1.1, terrace - .9, -17, -.2, core, 'fblrtu'); box(L + .4, -45.4, terrace, 49.8, -16, -.3, core, 'fblrtu'); box(44.2, R - .3, terrace, 49.8, -16, -.3, core, 'fblrtu'); box(-45, 43.6, 35, 35.2, -17, -.8, core, 'fblrtu'); box(L, R, foot, terrace - 1, -22, -21.6, core, 'fb');
    for (let x = -52; x < 60; x += 12.4) box(x - .6, x + .6, foot, terrace - 1, -13, -11.8, core, 'fblr');
    // 정면 큰 틀: 위 띠, 열린 테라스, 유리벽, 아래 그늘.
    cladding(m, at(-.02), -45, 43.8, 44, band, 0, { color: white, bay: 1.6, row: 3 }); deck(m, front, -45, 43.8, 44, -1.6, 0, '#aeb3b4', steel, -1); deck(m, front, -45, 43.8, band, -1.6, 0, white, steel);
    cladding(m, rear(-1.6), -43.8, 45, 44, band, 0, { color: white, bay: 3.2, row: 6 });
    for (let i = 0; i <= 9; i++) { const x = -45 + 88.8 / 9 * i; crate(m, x - .35, x + .35, 35.4, 49.8, -1.3, -.4, '#dfe2e2'); crate(m, x - .3, x + .3, 49.2, 49.9, -10.6, -1.4, '#dfe2e2'); }
    curtain(m, at(-.6), -45, 41.4, 15.6, 35.2, 0, { bay: 1.6, row: 4.9, tones: pale, frame: '#9fb6b1', seed: 11 }); deck(m, front, -45, 41.4, 35.3, -10.6, -.5, '#8f9a7a', matt); deck(m, front, -45, 41.4, 15.6, -10.6, -.5, '#aab0ae', matt, -1);
    curtain(m, at(-10.6), -45, 43.8, 35.3, 45, 0, { bay: 1.6, row: 3.2, tones: green, seed: 12 }); curtain(m, at(-8), -45, 43.8, terrace - 1, 15.6, 0, { bay: 3, row: 3, tones: deep, seed: 13, lit: .25 });
    m.leaf(at(-.3), [[41.4, terrace, 0], [43.8, terrace, 0], [43.8, 44, 0], [41.4, 44, 0]], '#2b3336', { rough: .6 });
    blades(m, at(-.3), 41.5, 43.7, Array.from({ length: m.fine ? 26 : 4 }, (_, i) => 11.5 + i * (m.fine ? 1.25 : 8)), 0, .22, '#8b9698', .12);
    hedge(-44, 41, 35.4, -3.2, -1.6, 2.2, 19, ['#8a5a4a', '#5f7a3a', '#a0574e', '#6d8446']);
    if (m.fine) letters(m, at(0), 'LOTTE 백화점', 43.6, 45.8, .14, 1.7, '#4f555a');
    // 모서리 덩어리의 세로 글자와 걸린 그림.
    if (m.fine) ['롯데백화점', '롯데마트', '롯데시네마', '하이마트'].forEach((text, i) => letters(m, front, text, 46.6, 41.2 - i * 2.2, .1, 1.5, '#4a5058'));
    m.leaf(front, [[46, 22.5, .12], [55.5, 22.5, .12], [55.5, 33.4, .12], [46, 33.4, .12]], '#d4d7d8', { rough: .6, metal: .1 });
    for (const [x0, x1, y0, y1] of [[45.8, 55.7, 22.3, 22.6], [45.8, 55.7, 33.3, 33.6], [45.8, 46.1, 22.3, 33.6], [55.4, 55.7, 22.3, 33.6]]) crate(m, x0, x1, y0, y1, 0, .22, '#8f9699');
    // 역사 쪽 옆벽: 세로 날창 띠와 작은 창이 흩어진 흰 벽.
    const side = south(R - .8); m.leaf(south(R + .02), [[16.3, terrace, 0], [19.4, terrace, 0], [19.4, 57, 0], [16.3, 57, 0]], '#31393c', { rough: .6 });
    blades(m, south(R), 16.4, 19.3, Array.from({ length: m.fine ? 36 : 5 }, (_, i) => terrace + 1 + i * (m.fine ? 1.27 : 9)), 0, .25, '#69757a', .12); crate(m, R - 3, R, band, 57, -19.4, -16.3, '#39443f');
    cladding(m, side, 19.4, 109.6, 12, band, 0, { color: '#cfd2d2', bay: 1.6, row: 5.5, seed: 21 });
    if (m.fine) for (const [y, shift] of [[46.2, 0], [40.8, 1.6], [37.4, .7], [34.2, 2.4]]) for (let u = 24 + shift, i = 0; u < 106; u += 3.3 + (i++ * 7 % 5)) { m.leaf(side, [[u, y, .03], [u + 1.1, y, .03], [u + 1.1, y + 1.7, .03], [u, y + 1.7, .03]], '#33454a', { rough: .15, metal: .4, glow: -.4 }); m.leaf(side, [[u, y - .12, .06], [u + 1.1, y - .12, .06], [u + 1.1, y, .06], [u, y, .06]], '#8c9395', steel); }
    // 북쪽 벽과 뒷벽(사진 없음).
    cladding(m, north(L + .8), -109.6, -16.3, foot, band, 0, { color: '#c4c7c7', bay: 3.1, row: 5.5, seed: 22 });
    cladding(m, rear(B + .6), -43.2, 45.2, foot, band, 0, { color: '#c6c8c7', bay: 3.1, row: 5.5, seed: 23 });
    if (m.fine) for (let y = 14; y < 45; y += 10.8) curtain(m, rear(B + .55), -36, 38, y, y + 2, .05, { bay: 3, row: 2, tones: deep, seed: y });
    for (const [x0, x1] of [[-30, -16.5], [12, 25.5]]) crate(m, x0, x1, foot, 52, B - 2.4, B + 3, '#bfc2c2');
    for (let k = 0; k < 5; k++) m.leaf(rear(B + .5), [[-34 + k * 8, 0, .06], [-29 + k * 8, 0, .06], [-29 + k * 8, 4.2, .06], [-34 + k * 8, 4.2, .06]], '#5d6467', steel);
    // 옥상: 난간, 잔디, 검은 긴 지붕, 둥근 천창, 설비.
    const inner = { color: white, bay: 3.2, row: 5 };
    box(L, R, roof - .6, roof, B, -10.6, paving, 't'); cladding(m, north(R - .9), -109.6, -19.4, roof, band, 0, inner); cladding(m, south(L + .9), 16.3, 109.6, roof, band, 0, inner); cladding(m, at(B + .7), -45, 43, roof, band, 0, inner);
    deck(m, front, L, R, band, B + .6, B + 1.1, white, steel); deck(m, front, R - .9, R - .5, band, -109.6, -19.4, white, steel); deck(m, front, L + .5, L + .9, band, -109.6, -16.3, white, steel);
    for (const [x0, x1, z0, z1] of [[-43, 42, -120, -86], [42, 59, -108, -42], [-60, -46, -108, -66], [-60, -46, -62, -30], [-20, 38, -56, -50], [-2, 8, -46, -22], [39, 59, -42, -24]]) box(x0, x1, roof, roof + .12, z0, z1, lawn, 't');
    crate(m, -46, 40, roof, 52.6, -81.5, -59.5, '#6f7a7c', steel, '#33393c'); parapet(m, -46, 40, -81.5, -59.5, 52.6, 53.2, .8, '#dcdedd');
    if (m.fine) for (let x = -33; x < 40; x += 12.2) m.leaf(at(-59.4), [[x, roof, 0], [x + .2, roof, 0], [x + .2, 52.6, 0], [x, 52.6, 0]], '#4e5759', steel);
    drum(-1, -35.3, 12, roof, 49.2, '#dfe1e0', '#3a4043');
    box(13, 38.5, roof, 49.4, -44.5, -26, slab); parapet(m, 13, 38.5, -44.5, -26, 49.4, 49.9, .6, '#d9dbd9');
    for (const x of [-27, 18.5]) crate(m, x, x + 7, roof, 48.4, -89, -84.5, '#d6d8d7', steel, '#9a9d9b');
    for (const [a, b, c, d] of [[-36.5, -30, -56.5, -29], [-35, -16, -25, -19.5], [-24, -16, -57, -50.5], [14, 21, -20, -14.5], [24, 27.5, -19, -14]]) chillers(m, a, b, c, d, roof + 1, 2.2, 3);
    if (!m.fine) return;
    const wood = m.finish('wood', '#a98468', .3, .3);
    for (const [x, z, sx, sz, turn] of [[-8, -103, 7, 12, .42], [13, -104, 6, 11, -.36]]) { const c = Math.cos(turn), s = Math.sin(turn); m.floor([[-sx, -sz], [sx, -sz], [sx, sz], [-sx, sz]].map(([a, b]) => [x + a * c - b * s, z + a * s + b * c]), roof + .3, wood); }
    crate(m, -11, -4, roof + 3, roof + 3.3, -108, -97, '#4f9a86'); crate(m, 11, 15, roof + 3, roof + 3.3, -106, -98, '#4f9a86');
    for (const [x, z, r] of [[-34, -115, 3], [-28, -114, 2.6], [-24, -116, 3], [-32, -97, 2.6], [-26, -97, 3], [27, -116, 2.6], [32, -114, 3], [36, -116, 2.6], [24, -100, 2.6], [30, -99, 2.8], [46, -70, 2.6], [50, -60, 3], [55, -72, 2.4], [47, -45, 2.6], [56, -50, 2.8], [52, -36, 2.6], [-55, -78, 2.4]]) m.tree([x, roof, z], r * 1.8, 1);
    for (const [x0, x1, z] of [[-40, -20, -28], [-40, -20, -27], [17, 40, -22]]) bar([x0, roof + 1.4, z], [x1, roof + 1.4, z], .28, '#b4b9ba');
  }

  /** 역사: 유리 상자와 그 위로 기울어 올라간 격자 지붕틀. */
  function station() {
    const x0 = 70, x1 = 99.5, z0 = -127, z1 = -9.5, low = 15, top = 31.6, w = { bay: 1.18, row: 2.08, tones: green, frame: '#93bfb7', blind: .08, floor: 4.15 }, f = at(z1), s = south(x1);
    curtain(m, f, x0, x1, low, top, 0, { ...w, seed: 31, lit: .05 }); curtain(m, s, -z1, -z0, low, top, 0, { ...w, seed: 32, lit: .05 }); curtain(m, rear(z0), -x1, -x0, low, top, 0, { ...w, seed: 33 }); curtain(m, north(x0), z0, z1, low, top, 0, { ...w, seed: 34 });
    box(x0 + .3, x1 - .3, low + .1, top - .6, z0 + .3, z1 - .3, m.finish('concrete', '#5b5f60', .3, .5), 'fblrtu');
    for (const [a, p, q] of [[f, x0, x1], [s, -z1, -z0]]) { blades(m, a, p, q, [low - .15], 0, .3, '#d5d9d8', .35); blades(m, a, p, q, [top + .2], -.2, .25, '#dfe3e2', .5); }
    // 아래층은 물러나고 둥근 기둥이 선다.
    deck(m, front, x0, x1, low, z0, z1, '#c9cdcb', matt, -1); curtain(m, at(z1 - 7), x0, x1, terrace, low, 0, { bay: 1.6, row: 2.2, tones: deep, seed: 35, lit: .35 });
    curtain(m, south(x1 - 3.2), -z1 + 7, -z0, terrace, low, 0, { bay: 1.5, row: 2.2, tones: green, frame: '#b9cdc6', seed: 36, lit: .2 });
    for (const [x, z] of [[x1 - 1.4, z1 - 2], [x0 + 2, z1 - 2], [(x0 + x1) / 2, z1 - 2], [x1 - 1.4, z1 - 9]]) bar([x, terrace, z], [x, low, z], .62, '#b9bcba', { sides: 14, rough: .5, metal: .2 });
    crate(m, x0 - 8, x0, 22, 23, z0, -20, '#59686a'); curtain(m, at(-20), x0 - 8, x0, terrace, 22, 0, { bay: 1.6, row: 2.2, tones: green, seed: 37 });
    // 옆벽의 차양과 앞으로 나온 유리 탑 둘, 그 사이 입구.
    blades(m, s, 21, 62, [14.4, 17.1, 19.2, 21.3, 23.4], 0, 1.1, '#cfd8d5', .14);
    for (const [a, b] of [[62, 69.5], [78, 85]]) { const out = x1 + 3; curtain(m, south(out), a, b, terrace, 30.8, 0, { ...w, seed: a }); curtain(m, at(-a), x1 - .1, out, terrace, 30.8, 0, { ...w, seed: a + 1 }); curtain(m, rear(-b), -out, -x1 + .1, terrace, 30.8, 0, { ...w, seed: a + 2 }); deck(m, front, x1, out, 30.8, -b, -a, '#6d8b85'); }
    crate(m, x1, x1 + 8, 15.2, 15.5, -78, -69.5, '#6fa79d', { rough: .15, metal: .4 }); curtain(m, south(x1 + .1), 69.5, 78, terrace, 15.2, 0, { bay: 1.4, row: 2.4, tones: deep, seed: 39, lit: .5 });
    for (const z of [-70.5, -77]) bar([x1 + 7, terrace, z], [x1 + 7, 15.2, z], .16, '#c9cecd', { sides: 8 });
    if (m.fine) { letters(m, f, '청량리역', 80.6, 27.3, .5, 2.4, '#1f3f9c', { thick: .17 }); letters(m, s, '청량리역', 70.2, 26, .5, 1.7, '#2e2f6e'); letters(m, f, 'CHEONGNYANGNI STATION 淸凉里驛', 76.2, 25.5, .5, .85, '#2b4da3'); letters(m, s, 'CHEONGNYANGNI STATION', 69.8, 24.6, 3.2, .6, '#2e2f6e'); }
    // 지붕.
    box(x0, x1, top - .5, top, z0, z1, paving, 't'); parapet(m, x0, x1, z0, z1, top, top + .9, .4, '#cfd3d1');
    crate(m, 77, 96, top, top + 4.4, -46, -14.5, '#3c5c53', { rough: .7 }, '#b3b1a7'); crate(m, 77, 96, top, top + 4.4, -122, -98, '#3c5c53', { rough: .7 }, '#b3b1a7');
    for (const z of [-34, -84]) crate(m, 66.5, 73, top, top + 1.6, z - 25, z, '#e0e2e0', steel, '#33393c');
    chillers(m, 79.5, 91.5, -60, -52.5, top + .4, 2.6, 2.8); crate(m, 77, 91, top, top + .3, -73, -62, '#c9bda4', matt);
    const p = [[78, top + .6, -84], [86, top + .6, -90], [91, top + 4, -80], [83, top + 4, -74]].map(q => m.place(q)); m.parts.flat([0, 2, 1, 0, 3, 2].flatMap(i => p[i]), '#26313a', { rough: .2, metal: .5 });
    truss(x0, x1, z0, z1, top + .6);
    // 남쪽 아래 처마.
    crate(m, x1 - 3.2, x1 + 2.6, terrace - .1, terrace + .25, z0, z1 - 7, '#b9b6ad', matt);
  }

  /** 지붕틀: 유리 상자 위에서 바깥으로 기울어 올라가는 격자판, 아래를 받치는 지그재그 보. */
  function truss(x0, x1, z0, z1, y) {
    const out = 3.6, inner = 3.2, tip = 36, color = '#6f7673', skinFinish = { rough: .55, metal: .45 };
    const ring = (k, h) => [[x0 - k, h, z1 + k], [x1 + k, h, z1 + k], [x1 + k, h, z0 - k], [x0 - k, h, z0 - k]], low = ring(-inner, y + 1.2), high = ring(out, tip);
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), tube = (a, b, r, sides = 4) => bar(a, b, r, color, { sides, ...skinFinish });
    const strip = (a, b, half, across) => m.parts.flat([[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]].flatMap(([p, k]) => m.place(p.map((v, i) => v + across[i] * half * k))), color, skinFinish);
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      const unit = v => { const s = Math.hypot(...v); return v.map(k => k / s); }, minus = (a, b) => a.map((v, k) => v - b[k]), L = Math.hypot(...minus(high[j], high[i])), dir = unit(minus(high[j], high[i])), up = unit(minus(mix(high[i], high[j], .5), mix(low[i], low[j], .5)));
      // 백화점 쪽 변은 양 끝에만 있다.
      for (const [t0, t1] of i === 3 ? [[0, .16], [.84, 1]] : [[0, 1]]) {
        const p = (t, k) => mix(mix(low[i], low[j], t), mix(high[i], high[j], t), k);
        if (!m.fine) { const q = [p(t0, 0), p(t1, 0), p(t1, 1), p(t0, 1)]; m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(k => m.place(q[k])), '#8b918e', skinFinish); continue; }
        const rafters = Math.round(L * (t1 - t0) / 1.5), bays = Math.max(1, Math.round(L * (t1 - t0) / 8.4)), under = t => { const q = p(t, .45); return [q[0], y - .2, q[2]]; };
        for (let k = 0; k <= rafters; k++) { const t = t0 + (t1 - t0) * k / rafters; strip(p(t, 0), p(t, 1), .05, dir); }
        for (let k = 0; k <= 6; k++) strip(p(t0, k / 6), p(t1, k / 6), k % 6 ? .05 : .16, up);
        tube(p(t0, 1), p(t1, 1), .2, 5);
        for (let k = 0; k < bays; k++) {
          const a = t0 + (t1 - t0) * k / bays, b = t0 + (t1 - t0) * (k + 1) / bays, c = (a + b) / 2;
          tube(under(a), p(c, .95), .2); tube(p(c, .95), under(b), .2); tube(under(c), p(c, .95), .16); if (k < bays - 1) tube(under(b), p(b, 1), .16);
        }
      }
    }
  }

  /** 주차동: 모서리가 둥근 7층. 북쪽과 도로 쪽은 사진이 없다. */
  function parking() {
    const x0 = -128, x1 = -71, z0 = -125.5, z1 = -6, roof = 36, n = m.fine ? 14 : 5, path = [[x1, z1]];
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 * (1 + i / n); path.push([x0 + 34 + 34 * Math.cos(a), z1 - 42 + 42 * Math.sin(a)]); }
    path.push([x0, z0 + 4], [x0 + 4, z0], [x1, z0]);
    for (let i = 1; i < path.length; i++) {
      const [bx, bz] = path[i - 1], [ax, az] = path[i], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L, g = face(ax, az, nx, nz), back = face(bx, bz, -nx, -nz);
      for (let k = 0; k < 7; k++) { const y = k * 5; m.slab(g, 0, L, k ? y : foot, y + 2.1, -.3, 0, beige, 'f'); m.leaf(g, [[0, y + 2.1, -1.4], [L, y + 2.1, -1.4], [L, y + 5, -1.4], [0, y + 5, -1.4]], '#3a3f40', { rough: .8, glow: -.15 }); if (m.fine) blades(m, g, 0, L, [y + 2.9, y + 3.7, y + 4.4], -.3, -.05, '#a39a8a', .22); }
      m.slab(g, 0, L, 35, 37.2, -.3, 0, beige, 'f'); m.slab(back, 0, L, roof, 37.2, 0, .3, beige, 'f');
    }
    m.floor(path, roof, slab); m.slab(south(x1), -z1, -z0, foot, 37.2, -.3, 0, beige, 'f');
    crate(m, x1, -63, roof - .8, roof, -80, -62, '#a9adab', matt); for (const z of [-70, -101, -22, -118]) crate(m, -79, -72, roof, roof + 3.4, z, z + 11, '#b9b5aa', matt);
    crate(m, -78.5, -72, roof, roof + 1, -97, -77, '#4f7d75', { rough: .2, metal: .4 });
    if (m.fine) for (let i = 0; i < 46; i++) { const x = -121 + (i * 7 % 13) * 3, z = -118 + Math.floor(i / 13) * 24 + (i % 2) * 5.5, tone = ['#e6e7e8', '#2b2e33', '#9aa1a8', '#d8d9da', '#3c4f78'][i * 3 % 5]; crate(m, x, x + 1.85, roof + .3, roof + 1, z, z + 4.5, tone, { rough: .25, metal: .4 }); crate(m, x + .15, x + 1.7, roof + 1, roof + 1.5, z + 1.1, z + 3.6, '#23282c', { rough: .15, metal: .4 }, tone); }
  }

  /** 광장 쪽: 2층 높이의 테라스와 그 밑 상가, 둥근 화단, 계단과 에스컬레이터, 승강기 유리 상자, 선로 위 광장. */
  function plaza() {
    // 테라스: 정면 앞에서 광장 앞줄까지. 앞줄 왼쪽은 둥글게 휜다.
    const edge = 69.6, curve = [[43, 3], [49, 9], [53.5, 16], [55.5, 24], [56, 32.6]];
    m.floor([...curve, [edge, 32.6], [edge, 3]], terrace, paving); box(43, 99.5, terrace - .5, terrace, -20, 3, paving, 't'); box(edge, 99.3, terrace - .5, terrace, 3, 9, paving, 't'); box(38.5, 56, terrace - .6, terrace, 24, 32.6, paving, 't');
    wallAlong(curve, foot, terrace + 1.05, brown); shops(38.5, edge, 32.6, terrace + 1.05);
    // 낮은 상가 상자(지붕에 화분).
    const aR = 79.2, aF = 35, aT = 7.4; box(edge, aR, aT - .4, aT, 14.5, aF, paving, 't');
    for (const [f, a, b] of [[at(aF), edge, aR], [south(aR), -aF, -9]]) { m.slab(f, a, b, f.nz ? 4.6 : foot, aT + 1, -.4, 0, granite, 'f'); deck(m, f, a, b, aT + 1, -.4, 0, '#b1aca2'); }
    m.slab(rear(aF - .4), -aR, -edge, aT, aT + 1, 0, 0, granite, 'f'); m.slab(at(14.5), edge, aR, aT, terrace + 1, 0, .02, granite, 'f'); m.slab(south(edge), -aF, -14.5, aT, terrace + 1, 0, .02, granite, 'f');
    curtain(m, at(aF - 1.2), edge, aR - 1.6, 0, 4.6, 0, { bay: 1.35, row: 2.3, tones: deep, seed: 51, lit: .6 }); m.slab(at(aF), aR - 1.8, aR, foot, 4.6, -1.4, 0, brown, 'fl'); deck(m, front, edge, aR, 4.6, aF - 1.4, aF, '#8b857c', matt, -1);
    if (m.fine) for (const [x, z] of [[71.5, 31], [75, 31], [71.5, 25], [75, 25], [78, 25], [75, 19], [45, 12], [60, 10], [63, 17], [60, 24], [64, 27], [52, 29], [58, 29.5], [47, 27]]) { const y = x > edge ? aT : terrace; bar([x, y, z], [x, y + .55, z], .75, '#7d6f62', { sides: 10, end: .85, rough: .9, metal: 0 }); bush(x, y + .4, z, 1.05); }
    // 계단: 아래 폭 11.7m, 가운데 손잡이 둘.
    const x0 = 87, x1 = 98.6, F = 30.9, steps = m.fine ? 50 : 8, rise = terrace / steps, run = (F - 9) / steps;
    for (let i = 0; i < steps; i++) { const z = F - run * i, y = rise * i; m.poly([[x0, y, z], [x1, y, z], [x1, y + rise, z], [x0, y + rise, z]], tread, [0, 0, 1], { shade: .68 }); m.poly([[x0, y + rise, z], [x1, y + rise, z], [x1, y + rise, z - run], [x0, y + rise, z - run]], tread, [0, 1, 0]); if (m.fine) m.leaf(at(z + .01), [[x0, y + rise - .045, 0], [x1, y + rise - .045, 0], [x1, y + rise, 0], [x0, y + rise, 0]], '#b5b3ad', { rough: .8 }); }
    for (const x of [90.9, 91.3, 94.5, 94.9]) { bar([x, 1, F], [x, terrace + 1, 9], .035, '#d3d6d6', { sides: 5 }); if (m.fine) for (let i = 0; i <= 10; i++) { const y = terrace * i / 10, z = F - (F - 9) * i / 10; bar([x, y, z], [x, y + 1, z], .03, '#d3d6d6', { sides: 4 }); } }
    // 에스컬레이터 두 줄과 화단 계단, 그 위 유리 지붕.
    const wedge = (a, b, h, finish) => { m.sheet(south(b), [[-F, foot, 0], [-9, foot, 0], [-9, terrace + h, 0], [-F, h, 0]], finish); m.sheet(north(a), [[F, foot, 0], [9, foot, 0], [9, terrace + h, 0], [F, h, 0]], finish); m.poly([[a, h, F], [b, h, F], [b, terrace + h, 9], [a, terrace + h, 9]], finish, [0, 1, .5]); m.sheet(at(F), [[a, foot, 0], [b, foot, 0], [b, h, 0], [a, h, 0]], finish); };
    for (const x of [80.2, 82.1, 84, 86.1]) wedge(x, x + .35, .95, granite);
    wedge(82.45, 84, .1, shrub);
    for (const [a, b] of [[80.55, 82.1], [84.35, 86.1]]) { const n = m.fine ? 34 : 4; for (let i = 0; i < n; i++) { const z = F - (F - 9) * i / n, y = terrace * i / n, h = terrace / n; m.leaf(at(z), [[a, y, 0], [b, y, 0], [b, y + h, 0], [a, y + h, 0]], '#3c4144', { rough: .5, metal: .5 }); deck(m, front, a, b, y + h, z - (F - 9) / n, z, '#565d60', { rough: .5, metal: .5 }); } }
    for (let i = 0; i < 6; i++) {
      const z = 32.5 - i * 5.6, y = Math.min(7.4 + i * 2.7, 15.6), a = 79, b = 88.6;
      crate(m, a, b, y, y + .12, z - 5, z, '#6ea69c', { rough: .12, metal: .35 });
      if (!m.fine) continue;
      for (const k of [0, 1, 2, 3]) bar([a, y - .3, z - .6 - k * 1.25], [b, y - .3, z - .6 - k * 1.25], .17, '#9ca6a5', { sides: 7 });
      for (const x of [a + 1.6, 83.2, b - 1.6]) bar([x, y - .55, z], [x, y - .55, z - 5], .14, '#8f9a99');
      if (i % 2 === 0) { for (const [p, q] of [[a + 1.4, z - .6], [b - 1.4, z - .6], [a + 1.4, z - 4.4], [b - 1.4, z - 4.4]]) bar([83.2, Math.max(1.4, y - 3.6), z - 2.5], [p, y - .5, q], .16, '#9ca6a5', { sides: 7 }); for (const x of [82.9, 83.5]) bar([x, Math.max(0, y - 9), z - 2.5], [x, Math.max(1.6, y - 3.4), z - 2.5], .2, '#9ca6a5', { sides: 8 }); }
    }
    // 승강기 쪽 화강석 상자와 유리 상자.
    const c0 = 99.4, c1 = 110.4, cF = 27.8, cT = 9.8, f = at(cF); m.slab(f, c0, c0 + 1.5, foot, cT, -3, 0, granite, 'fr'); m.slab(f, c1 - 1.9, c1, foot, cT, -3, 0, granite, 'fl'); m.slab(f, c0 + 1.5, c1 - 1.9, 6.6, cT, -3, 0, granite, 'fu'); m.slab(south(c1), -cF, 20, foot, cT, -.3, 0, granite, 'f'); m.slab(north(c0), -20, cF, foot, cT, -.3, 0, granite, 'f');
    box(c0, c1, cT - .2, cT, -20, cF, paving, 't'); curtain(m, at(cF - 2.6), c0 + 1.5, c1 - 1.9, 0, 6.6, 0, { bay: 1.2, row: 1.65, tones: deep, seed: 61, lit: .3 }); m.leaf(at(cF - 2.4), [[c0 + 1.6, 3.8, 0], [c0 + 5.2, 3.8, 0], [c0 + 5.2, 4.5, 0], [c0 + 1.6, 4.5, 0]], '#2a62b8', { rough: .5, glow: 1.2 });
    const g0 = 99.6, g1 = 108.2, gF = 26, gB = 13.5, gT = 19.6, glass = { bay: 1.23, row: 1.63, tones: clear, frame: '#b5d4ce', blind: .08, floor: 3.26 };
    curtain(m, at(gF), g0, g1, cT, gT, 0, { ...glass, seed: 62, lit: .1 }); curtain(m, south(g1), -gF, -gB, cT, gT, 0, { ...glass, seed: 63 }); curtain(m, north(g0), gB, gF, cT, gT, 0, { ...glass, seed: 64 }); curtain(m, rear(gB), -g1, -g0, cT, gT, 0, { ...glass, seed: 65 }); crate(m, g0, g1, gT, gT + .15, gB, gF, '#5f938a', { rough: .15, metal: .4 });
    if (m.fine) { letters(m, at(gF), '청량리역', 101.6, 16.2, .3, 1.35, '#f1f4f4'); letters(m, at(gF), 'CHEONGNYANGNI STATION 淸凉里驛', 99.9, 15, .28, .35, '#f4f8f8', { gap: .08 }); }
    // 둥근 화단(회전 차로 위)과 앞쪽 곡선 화단.
    drum(23.7, .5, 13.6, foot, 9, '#54595a', '#54595a'); drum(23.7, .5, 14.6, 8.6, 12.6, '#dfe1de', '#6e7c47', 11.4); for (let i = 0; i < 9; i++) { const a = .3 + i * .33; bush(23.7 + Math.cos(a) * 10.5, 11.2, .5 + Math.sin(a) * 10.5, 1.4); }
    const bed = [[-39, 1], [-34.5, 6.6], [-11.7, 10], [.3, 16.9], [10.6, 26.8], [20.5, 31.5], [28.7, 32.8], [38.5, 31.5], [47, 25], [50, 17], [47, 10], [39, 17], [24, 21], [8, 17], [0, 8], [-10, 3.5]];
    m.floor(bed, 5.4, lawn); wallAlong([...bed, bed[0]], foot, 5.9, brown);
    for (let i = 0; i < 20; i++) { const t = i / 19 * 7, k = Math.min(6, Math.floor(t)), a = bed[k + 1], b = bed[k + 2], v = t - k; bush(a[0] + (b[0] - a[0]) * v, 5.2, a[1] + (b[1] - a[1]) * v - 2.4, 1 + (i % 3) * .35); }
    // 난간: 계단 옆과 승강기 상자 위, 테라스 앞, 선로 위 광장의 앞과 옆.
    for (const [a, b] of [[[99.6, cT, 27.6], [110.2, cT, 27.6]], [[110.2, cT, 27.6], [110.2, cT, 1]], [[99.2, terrace, 9], [99.2, terrace, 3]], [[111, terrace, .5], [182, terrace, .5]], [[86.6, terrace, 9], [79.4, terrace, 9]]]) railing(m, a, b);
    // 선로 위 광장: 판, 옆면, 기둥, 화단, 붉은 바닥.
    const D = [[99.5, -125], [140, -125], [152, -114], [152, -61], [153.2, -33], [162, -14.7], [183.8, .7], [99.5, .7]];
    m.floor(D, terrace, paving); wallAlong(D, terrace - 2.6, terrace + .12, slab); for (const k of [1, 2, 3, 4, 5]) railing(m, [D[k][0], terrace, D[k][1]], [D[k + 1][0], terrace, D[k + 1][1]], 1.2, '#aeb4b4', 2.4);
    for (let x = 108; x < 150; x += 13) for (let z = -116; z < 0; z += 16) box(x - .6, x + .6, foot - 2, terrace - 2.4, z - .6, z + .6, slab, 'fblr');
    for (const [a, b, c, d, finish] of [[108, 118, -18, -11, shrub], [121, 131, -18, -11, shrub], [108, 118, -30, -22, lawn], [121, 131, -30, -22, lawn], [109, 124, -52, -36, shrub], [128, 140, -46, -34, lawn], [109, 124, -100, -84, shrub], [128, 140, -104, -90, lawn], [108, 118, -120, -108, lawn], [121, 131, -120, -108, shrub], [141, 149, -98, -60, shrub]]) { box(a, b, terrace, terrace + .55, c, d, finish); for (let k = 0; k < 5; k++) { const x = a + 1.5 + (b - a - 3) * (k * .37 % 1), z = c + 1.2 + (d - c - 2.4) * (k * .61 % 1); m.tree([x, terrace + .45, z], 4.5 + k * 13 % 4, k % 3 ? 1 : 0); } }
    box(108, 126, terrace, terrace + .06, -80, -62, m.finish('brick', '#b07a5c', .2, .3), 't');
  }

  /** 앞줄 상가: 갈색 돌 위띠, 유리 가게, 기둥. */
  function shops(x0, x1, z, top) {
    m.slab(at(z), x0, x1, 5.2, top, -.5, 0, brown, 'f'); deck(m, front, x0, x1, top, z - .5, z, '#93867a'); deck(m, front, x0, x1, 5.2, z - 2, z, '#6f6259', matt, -1);
    curtain(m, at(z - 1.8), x0, x1, 0, 5.2, 0, { bay: 1.5, row: 2.6, tones: ['#5f5a48', '#4a5350', '#6d5f45'], frame: '#4a4a46', seed: 71, lit: .7 }); for (let x = x0; x <= x1 + .1; x += (x1 - x0) / 4) m.slab(at(z), x - .7, x + .7, foot, 5.2, -1.8, 0, brown, 'flr');
    if (m.fine) m.leaf(at(z), [[x0 + 3, 6.4, .06], [x0 + 12, 6.4, .06], [x0 + 12, 8, .06], [x0 + 3, 8, .06]], '#d9d2c4', { rough: .6, glow: 1 });
  }

  /** 길을 따라 선 벽. 양쪽에서 보인다. */
  function wallAlong(path, y0, y1, finish) {
    for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (const k of [1, -1]) m.poly([[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]], finish, [-(b[1] - a[1]) / L * k, 0, (b[0] - a[0]) / L * k], { eaves: y1 }); }
  }

  /** 둥근 벽과 그 안의 바닥. */
  function drum(x, z, r, y0, y1, rim, top, inner = y1 - .5) {
    const n = m.fine ? 40 : 12, p = circle(x, z, r, n), q = circle(x, z, r - 1.3, n), P = (a, y) => m.place([a[0], y, a[1]]), quad = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], wall = [], lip = [], well = [], cap = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      wall.push(...quad(P(p[j], y0), P(p[i], y0), P(p[i], y1), P(p[j], y1))); lip.push(...quad(P(p[j], y1), P(p[i], y1), P(q[i], y1), P(q[j], y1))); well.push(...quad(P(q[i], inner), P(q[j], inner), P(q[j], y1), P(q[i], y1))); cap.push(...m.place([x, inner, z]), ...P(q[j], inner), ...P(q[i], inner));
    }
    for (const tri of [wall, lip, well]) m.parts.flat(tri, rim, { rough: .6, metal: .15 }); m.parts.flat(cap, top, matt);
  }
  function bush(x, y, z, r) { if (m.fine) m.parts.add(leafball(), m.matrix([x, y + r * .62, z], [r, r * .85, r], x * 7 + z), ['#4d6633', '#5b7439', '#47602f', '#6a7d41'][Math.abs(Math.round(x + z)) % 4], { rough: .95 }); }
  function hedge(x0, x1, y, z0, z1, h, count, tones) { if (m.fine) for (let i = 0; i < count; i++) m.parts.add(leafball(), m.matrix([x0 + (x1 - x0) * (i + .5) / count, y + h * .45, (z0 + z1) / 2], [1.9, h * .62, 1.1], i), tones[i % tones.length], { rough: .95 }); }
}

let ball;
/** 잎 덩어리: 겉이 울퉁불퉁한 다면체. */
function leafball() {
  if (ball) return ball;
  ball = new THREE.IcosahedronGeometry(1, 1); const p = ball.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(.88 + .2 * Math.abs(Math.sin(v.x * 9 + v.y * 13 + v.z * 7))); p.setXYZ(i, v.x, v.y, v.z); }
  ball.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: p.count * 3 }, (_, i) => { const k = Math.floor(i / 3), d = Math.hypot(p.getX(k), p.getY(k), p.getZ(k)); return p.array[i] / d; }), 3));
  return ball;
}
