// 정본: [호텔 전용 모형 · 더플라자](../../../../../../design/landmarks/HOTEL-CANON.md#더플라자)
// 더플라자(1976, 22층). 폭 96m, 깊이 15m의 병풍 같은 판. 윤곽은 브이월드 11140000107560, 옥상은 브이월드 항공 사진에서 읽었다.
// 원점은 서울광장 쪽 정면의 동쪽 아래, x는 서쪽, z는 광장 쪽이다. y=0은 지도의 건물 바닥값(30m)이다. 사진 대조 전의 초안이다.
import { Mason } from '../mason.js';
import { chillers, roomGlow } from '../curtain.js';
import { helipad, plain, roof, sides, steel } from './parts-hotel.js';
import { seeded } from '../../../mesh-utils.js';

const foot = -1, low = 12, high = 78, wing = 66;
const slab = [[11.8, -7.1], [68, -1.9], [72, -20.5], [9.5, -25.5], [8.2, -13.5]];
const west = [[68, -1.9], [80.8, 0], [92, -6.4], [95.2, -12.9], [91.9, -14.5], [70, -23.5], [72, -20.5]];
const base = [[11.8, -7.1], [66.3, -1.6], [80.8, 0], [91.2, -6.5], [95.2, -12.9], [63.1, -26.8], [28.3, -29.9], [.7, -32.1], [0, -25.6], [3.4, -24.1], [7.7, -14]];
const metal = ['#b5a389', '#a8957a', '#c1b096', '#9c8a70'], glass = ['#3f4a50', '#4a565c', '#35403f', '#56615f'];

/** 네 꼭짓점의 깊이가 서로 다른 금속 판을 창 둘레에 두른 벽. 판마다 빛을 다르게 받는다. */
function facets(m, f, u0, u1, y0, y1, cols, rows, seed) {
  const cw = (u1 - u0) / cols, rh = (y1 - y0) / rows, rand = seeded(seed);
  if (!m.fine) { m.leaf(f, [[u0, y0, 0], [u1, y0, 0], [u1, y1, 0], [u0, y1, 0]], metal[0], steel); for (let j = 0; j < rows; j++) m.leaf(f, [[u0 + .6, y0 + rh * (j + .28), .05], [u1 - .6, y0 + rh * (j + .28), .05], [u1 - .6, y0 + rh * (j + .82), .05], [u0 + .6, y0 + rh * (j + .82), .05]], glass[1], { rough: .15, metal: .3 }); return; }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = u0 + cw * i, b = a + cw, c = y0 + rh * j, d = c + rh, p = a + cw * .14, q = b - cw * .14, r = c + rh * .26, s = d - rh * .14, deep = k => ((i * 7 + j * 5 + k * 3) % 4) * .12;
    const o = [[a, c, deep(0)], [b, c, deep(1)], [b, d, deep(2)], [a, d, deep(3)]], n = [[p, r, -.15], [q, r, -.15], [q, s, -.15], [p, s, -.15]];
    for (let k = 0; k < 4; k++) { const t = (k + 1) % 4; m.leaf(f, [o[k], o[t], n[t], n[k]], metal[(k + j) % 4], steel); }
    m.leaf(f, n, glass[Math.floor(rand() * 4)], { rough: .12, metal: .35, glow: roomGlow('window', rand(), -.12) });
  }
}

export function thePlaza(lib, place = {}) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#8f8577', .2, .3), deck = m.finish('concrete', '#8b8b86', .3, .4);
  sides(base).forEach(f => plain(m, f, 0, f.L, foot, low, stone));
  roof(m, base, low, low + .8, stone, deck);
  sides(slab).forEach((f, i) => facets(m, f, 0, f.L, low, high, Math.max(1, Math.round(f.L / 3.5)), 19, 11 + i));
  roof(m, slab, high - 1, high, stone, deck);
  sides(west).forEach((f, i) => facets(m, f, 0, f.L, low, wing, Math.max(1, Math.round(f.L / 3.5)), 15, 31 + i));
  roof(m, west, wing - 1, wing, stone, deck);
  helipad(m, 24, -15.5, high - .9, 11);
  chillers(m, 40, 62, -20, -14, high - 1, 3);
  return m.build('더플라자');
}
