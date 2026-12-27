// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 세종대로 쪽 중앙부는 2.4m 앞으로 나온다. 옥탑은 뒷벽에 붙고 양옆에 색이 다른 판이 있다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof } from './parts-hotel4.js';

const base = [[0, -2.4], [12.4, -2.4], [12.4, 0], [30.1, 0], [30.1, -2.4], [42.45, -2.4], [42.45, -23.38], [0, -23.38]];
const plan = rect(0, 42.45, -23.38, -2.4);
export const footprint = [base];

function skyline(m, stone) {
  const y = 55.98;
  roof(m, plan, y, 57.08, stone, m.finish('concrete', '#afa58c'));
  plinth(m, rect(15.5, 29.4, -22.65, -14.8), y, y + 3.1, stone, m.finish('metal-cassette', '#babdb8'));
  panels(m, 1.45, 7.9, -18.9, -11.45, y + .26, 4, 5, '#e6ddc7', '#aba293', .09, .26);
  panels(m, 34.6, 41.75, -22.45, -10.3, y + .35, 5, 8, '#47545b', '#8b908f', .09, .35);
  coolers(m, 8.35, 14.7, -19.3, -12.9, y, 1.46, 2);
  coolers(m, 29.8, 34, -21.1, -16.2, y, 2.1);
}

export function fraserNamdaemun(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c2b9ac', .31, .34);
  plinth(m, base, -.65, 6.5, stone);
  for (const f of sides(plan)) plain(m, f, 0, f.L, 6.5, 57.08, stone);
  skyline(m, stone);
  return m.build('프레이저 플레이스 남대문');
}
