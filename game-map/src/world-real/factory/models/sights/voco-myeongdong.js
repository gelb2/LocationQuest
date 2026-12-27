// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 긴 객실동은 퇴계로를 따라 놓이고 북서쪽 모서리에서 뒤로 꺾인다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, planter, plinth, rect, roof } from './parts-hotel4.js';

const plan = [[.2, -.4], [73.25, -.4], [73.52, -16.96], [61.33, -17.35],
  [61.15, -27], [34.3, -26.9], [34.3, -16.75], [0, -16.35]];
const upper = [plan[0], [73.25, -1.15], ...plan.slice(2, 5), [34.3, -26.35], ...plan.slice(6)];
export const footprint = [plan];

function skyline(m, stone) {
  const y = 69.65, pale = m.finish('concrete', '#bcb5a3');
  roof(m, upper, y, 70.85, stone, pale);
  plinth(m, rect(34.95, 55.45, -21.95, -5.95), y, y + 3.3, stone, pale);
  pad(m, 29, -9.5, y, 10.8, { base: '#b6ad9a' });
  panels(m, 1.45, 15.35, -6.86, -1.7, y + .22, 10, 3, '#414f57', '#777e7d', .055, .22);
  panels(m, 6, 14.9, -15.45, -9.75, y + .22, 6, 3, '#45575d', '#777e7d', .055, .22);
  panels(m, 42.2, 51.95, -18.7, -11.05, y + 3.36, 7, 6, '#43535c');
  panels(m, 52, 60.25, -26.18, -22.5, y + .23, 6, 2, '#42535e', '#777e7d', .055, .23);
  for (const z of [-15.75, -8.2]) panels(m, 64, 72.38, z, z + 6.15, y + .24, 6, 5, '#465864', '#777e7d', .055, .24);
  coolers(m, 35.35, 42.35, -26.08, -22.5, y, 1.6, 2);
  coolers(m, 56.32, 61.25, -15.35, -9.1, y, 2.1, 2);
  deck(m, front, 23.15, 59, y + .04, -4.08, -1.3, '#465c34');
  for (let i = 0; i < 8; i++) planter(m, 24.8 + 4.63 * i, y + .05, -2.65, 2.6 + .65 * Math.sin(i * 5), 1, i);
}

export function vocoMyeongdong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#bfb4a3', .21, .29);
  plinth(m, plan, -1.3, 60.6, stone);
  for (const f of sides(upper)) plain(m, f, 0, f.L, 60.6, 70.85, stone);
  skyline(m, stone);
  return m.build('보코 서울 명동');
}
