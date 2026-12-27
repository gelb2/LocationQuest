// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 경인로와 철길 사이. 앞쪽 홈과 중앙 옥탑, 옥탑을 세 면에서 감싸는 녹지.
import { Mason } from '../mason.js';
import { crate } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[0, 0], [40.35, 0], [41.05, -33], [1.3, -35.5]];
const plan = [[1.75, 0], [13.7, 0], [13.7, -4.1], [21.95, -3.45], [21.95, 0],
  [36.9, .6], [37.15, -33.65], [2, -34.75]];
export const footprint = [base];

function garden(m, stone) {
  const y = 79.1, turf = m.finish('concrete', '#516034');
  roof(m, plan, y, 80.2, stone, turf, .97);
  plinth(m, rect(11.9, 24.25, -26.7, -11.4), y, y + 3.75, stone, m.finish('concrete', '#b9b6a9'));
  panels(m, 33.05, 35.65, -27.8, -2.15, y + .14, 3, 13, '#394548', '#87897c', .055, .14);
  coolers(m, 27.3, 32.4, -15.2, -2.65, y, 1.6, 3);
  coolers(m, 16, 23.5, -9.9, -6.5, y, 1.25, 2);
  if (!m.fine) return;
  for (let i = 0; i < 5; i++) crate(m, 7.8, 9.1, y, y + .88, -29.4 + 5.8 * i, -28.05 + 5.8 * i, '#dad9cd');
}

export function linkSeoul(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c5c3ba', .18, .29);
  plinth(m, base, -.64, 16.75, stone);
  soffit(m, plan, 16.75, stone);
  for (const f of sides(plan)) plain(m, f, 0, f.L, 16.75, 80.2, stone);
  garden(m, stone);
  return m.build('더 링크 서울');
}
