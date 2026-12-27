// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 용산역 앞의 넓은 저층부와 모서리가 한 번 꺾인 높은 객실동.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[0, 0], [52.9, 0], [52.8, -27.4], [16.1, -27.15], [16.05, -28.5], [0, -28.4]];
const wing = [[14.25, 0], [50.85, 0], [50.85, -27.25], [32.55, -27.25], [32.55, -28.7],
  [22.05, -28.7], [22.05, -18.9], [16.15, -18.9], [16.15, -9.55], [14.25, -9.55]];
export const footprint = [base];

function skyline(m, stone) {
  const y = 141.4;
  roof(m, wing, y, 142.6, stone, m.finish('concrete', '#777d72'));
  plinth(m, rect(32.55, 50.2, -27.07, -13.1), y, 145.3, stone, m.finish('concrete', '#afac9f'));
  panels(m, 16.65, 31.9, -18.45, -1.35, y + .15, 12, 10, '#414e55', '#919f9d', .06, .15);
  coolers(m, 35.3, 41.1, -25.3, -17.1, 145.3, 1.75, 2);
  deck(m, front, 39.05, 50.15, y + .065, -12, -.85, '#566562');
  if (m.fine) {
    const inside = arc(44.8, -6.5, 3.95, 0, 360, 28), outside = arc(44.8, -6.5, 4.32, 0, 360, 28);
    const pad = m.finish('concrete', '#c9cdc3');
    for (let i = 0; i < 28; i++) {
      const pts = [inside[i], inside[i + 1], outside[i + 1], outside[i]];
      m.poly(pts.map(([x, z]) => [x, y + .112, z]), pad, [0, 1, 0]);
    }
  }
}

export function rokausHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#b5b6b1', .12, .28);
  plinth(m, base, -.85, 44.5, stone, m.finish('concrete', '#778464'));
  soffit(m, wing, 44.5, stone);
  for (const f of sides(wing)) plain(m, f, 0, f.L, 44.5, 142.6, stone);
  skyline(m, stone);
  return m.build('나인트리 프리미어 로카우스 호텔 서울 용산');
}
