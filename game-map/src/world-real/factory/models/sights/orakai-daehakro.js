// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 율곡로와 나란한 앞면. 뒤는 원남동 골목을 따라 사선으로 잘렸다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, planter, plinth, rect, roof } from './parts-hotel4.js';

const plan = [[2.5, 0], [39, 0], [36.55, -10], [35.45, -20.65], [36.45, -36.28], [0, -24.3], [2.8, -12.25]];
export const footprint = [plan];

function crown(m, stone) {
  const y = 48.9;
  roof(m, plan, y, 50, stone, m.finish('concrete', '#55584d'));
  plinth(m, rect(21.5, 27.45, -23.1, -9.15), y, y + 2.85, stone, m.finish('metal-cassette', '#c5c7bf'));
  plinth(m, rect(7.65, 20.45, -18.4, -9.15), y, y + 1.3, stone);
  coolers(m, 8.3, 11.65, -17.65, -9.7, y + 1.3, 1.2, 2);
  coolers(m, 15.35, 19.3, -17.7, -10.45, y + 1.3, 1.4, 2);
  for (const z of [-21.55, -14.75]) panels(m, 28.6, 34, z, z + 5.3, y + .36, 4, 6, '#b5b8b1', '#737771', .115, .36);
  deck(m, front, 3.3, 18.6, y + .06, -4.1, -.7, '#7a5945');
  deck(m, front, 28.3, 35.9, y + .06, -7.2, -.7, '#b7aa91');
  for (const x of [5.5, 16.5]) planter(m, x, y + .06, -2.45, 2.2, .82, x);
}

export function orakaiDaehakro(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b19e8a', .21, .28);
  for (const f of sides(plan)) plain(m, f, 0, f.L, -1.64, 50, stone);
  crown(m, stone);
  return m.build('오라카이 대학로 호텔');
}
