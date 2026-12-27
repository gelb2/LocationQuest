// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 마포대로에서 보는 앞 건물과 세 단으로 물러선 뒷건물.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[.4, 0], [68.9, 0], [68.7, -15.95], [69.55, -15.95], [69.3, -32.85], [61.2, -40.65],
  [38.55, -40.65], [38.55, -47.55], [22.55, -47.65], [23.05, -54.1], [1.2, -54.65], [0, -16.35], [.8, -16.3]];
const wing = rect(.35, 68.9, -17.75, 0);
export const footprint = [base];

function skyline(m, stone) {
  const y = 59.2;
  roof(m, wing, y, 60.45, stone, m.finish('concrete', '#ada890'));
  plinth(m, rect(38.25, 66.5, -15.7, -3.1), y, y + 2.65, stone, m.finish('metal-cassette', '#d2cec5'));
  plinth(m, rect(37.45, 48.55, -17.1, -10), y + 2.65, y + 4.5, stone);
  coolers(m, 38.15, 47.95, -16.65, -10.45, y + 4.51, 1.75, 2);
  coolers(m, 2.75, 14.85, -14.65, -3.7, y, 1.95, 3);
  coolers(m, 22.55, 35.45, -15.95, -11.25, y, 1.63, 4);
  coolers(m, 39.35, 55.5, -37.45, -30.55, 12.45, 1.6, 5);
}

export function seoulGardenHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b9ab99', .37, .48);
  soffit(m, wing, 12.45, stone);
  plinth(m, base, -.85, 12.45, stone, m.finish('concrete', '#497064'));
  for (const f of sides(wing)) plain(m, f, 0, f.L, 12.45, 60.45, stone);
  skyline(m, stone);
  return m.build('서울가든호텔');
}
