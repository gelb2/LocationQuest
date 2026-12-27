// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 인사동5길에서 바라보면 오른쪽 끝이 둥글고 뒤쪽의 옥탑이 길다.
import { Mason } from '../mason.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, plinth, rect, roof } from './parts-hotel4.js';

const base = [[.45, 0], [42.65, 0], [42.75, -19.1], [39.35, -19.4], [39.25, -20],
  [3.1, -20.05], [1.5, -18.55], [1.25, -12.95], [0, -12.95]];
const plan = [[.66, -1.45], ...arc(37.6, -4.6, 4.6, 90, 0, 6), [42.65, -18.75], [15, -18.35],
  [15, -10.55], [1.25, -10.55]];
export const footprint = [base];

function skyline(m, stone) {
  const y = 49.6;
  roof(m, plan, y, 50.7, stone, m.finish('concrete', '#a5a28e'));
  plinth(m, rect(15.6, 22, -17.85, -7.1), y, y + 2.75, stone);
  plinth(m, rect(2.25, 20.8, -6.85, -2.2), y, y + 1.68, stone);
  plinth(m, rect(28.9, 35.2, -16.8, -6.7), y, y + 2.6, stone);
  coolers(m, 23.1, 27.35, -15.3, -6.7, y, 1.82, 2);
  coolers(m, 23.1, 27.35, -6.2, -1.72, y, 2.2);
  coolers(m, 29.5, 33.55, -5.9, -1.37, y, 1.5);
}

export function amidHotel(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b8ad99', .23, .34);
  plinth(m, base, -.68, 8.8, stone, m.finish('concrete', '#6e7169'));
  for (const f of sides(plan)) plain(m, f, 0, f.L, 8.8, 50.7, stone);
  skyline(m, stone);
  return m.build('아미드 호텔 서울');
}
