// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 남대문로5길 모퉁이의 두 날개. 짧은 쪽에 옥상 기계실과 설비가 모인다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, planter, plinth, rect, roof, soffit } from './parts-hotel4.js';

const plan = [[9.62, 0], [33.2, 0], [32.75, -34.9], [12.3, -34.25], [0, -29.3], [1.8, -16.7], [9.75, -14.9]];
const tower = [[17.05, .85], [32.5, .65], [31.45, -34.9], [16.35, -34.35],
  [16.35, -30.9], [0, -29.3], [1.8, -16.7], [16.95, -16.15]];
export const footprint = [plan];

function garden(m, stone) {
  const y = 53.65;
  roof(m, tower, y, 54.82, stone, m.finish('concrete', '#b7ac94'));
  plinth(m, rect(3, 10.55, -24.35, -18.1), y, y + 2.45, stone);
  plinth(m, rect(13.25, 23.1, -30, -17.9), y, y + 1.3, m.finish('concrete', '#9d9d94'));
  coolers(m, 3.2, 11.9, -28.1, -24.8, y, 1.85, 2);
  coolers(m, 13.85, 22.2, -27.9, -24.4, y + 1.3, 1.5, 3);
  const grass = m.finish('concrete', '#68704a');
  for (let i = 0; i < 5; i++) {
    for (const x of [24.95, 28.62]) plinth(m, rect(x, x + 2.15, -30.9 + i * 6.05, -26.85 + i * 6.05), y, y + .51, stone, grass);
  }
  for (let i = 0; i < 3; i++) planter(m, 18.1, y, -12.7 + i * 2.55, 2.95 - i * .35, .68, i);
}

export function sotetsuSplaisir(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#aca89d', .19, .33);
  plinth(m, plan, -.55, 11.2, stone);
  soffit(m, tower, 11.2, stone);
  for (const f of sides(tower)) plain(m, f, 0, f.L, 11.2, 54.82, stone);
  garden(m, stone);
  return m.build('소테츠호텔즈 더 스프라지르 서울 명동');
}
