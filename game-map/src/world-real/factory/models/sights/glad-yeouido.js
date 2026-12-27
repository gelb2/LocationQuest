// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 의사당대로 쪽 옥상 정원과 중앙 천창. 뒤 모서리가 계단식으로 꺾인다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[0, 0], [6.9, 0], [6.9, -1.5], [42.75, -1.5], [42.25, -10.3], [42.75, -10.3],
  [42.75, -19.15], [45.4, -19.15], [45.4, -29.6], [23.55, -29.6], [23.55, -33.6], [0, -33.6]];
const upper = rect(-.3, 45.15, -31.4, -.95);
export const footprint = [base];

function skyline(m, brick) {
  const y = 40.25, rim = m.finish('metal-rib', '#a09f94');
  roof(m, upper, y, 41.4, brick, m.finish('concrete', '#9d9b93'));
  plinth(m, rect(10.6, 32.65, -21.8, -10.25), y, 42.15, rim);
  panels(m, 10.95, 32.3, -21.45, -10.5, 42.16, 15, 7, '#5c7475', '#9aaba5', .08);
  deck(m, front, 34.7, 41.05, y + .06, -26.35, -2.45, '#838756');
  coolers(m, 2.05, 9.25, -28.65, -19.45, y, 1.65, 4);
  coolers(m, 2.05, 9.25, -17.85, -7.55, y, 1.65, 4);
  coolers(m, 23.85, 32.35, -28.35, -22.25, y, 1.85, 3);
  if (m.fine) coolers(m, 12.85, 32.25, -8.95, -6.3, y, 1.28, 8);
}

export function gladYeouido(lib, place) {
  const m = new Mason(lib, place), brick = m.finish('brick', '#8a6656', .23, .32);
  plinth(m, base, -.75, 8.65, brick);
  soffit(m, upper, 8.65, brick);
  for (const f of sides(upper)) plain(m, f, 0, f.L, 8.65, 41.4, brick);
  skyline(m, brick);
  return m.build('글래드 여의도');
}
