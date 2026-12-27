// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 한강대로의 트윈시티 남산. 왼쪽 호텔동이 오른쪽 동에 비해 대지 안쪽에 있다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[0, -14.3], [3.3, -14.3], [3.3, -13.25], [9.55, -13.25], [9.55, -14.1], [34.05, -14.1],
  [34.05, -19.65], [45.35, -19.65], [45.7, -1.3], [54.35, -1.6], [54.35, 0], [62.4, 0], [62.4, -1.5],
  [72.7, -1.3], [72.7, -18], [71.55, -18], [71.2, -38.45], [77.45, -38.9], [77.45, -41.5], [72.85, -41.5],
  [72.5, -48.65], [64.85, -48.65], [64.85, -42.65], [39, -42.65], [37.9, -45], [34.05, -45.5],
  [34.05, -54.1], [2.7, -54.2], [2.7, -55.1], [0, -55.1]];
const hotel = [[1.65, -14.35], [33.95, -14.35], [33.95, -55.35], [11.35, -55.35],
  [11.35, -51.65], [1.65, -51.65]];
const second = [[45.85, -1.35], [73.1, -1.8], [71.65, -36.8], [44.85, -36.05]];
export const footprint = [base];

function crowns(m, stone) {
  const y = 118.75;
  for (const ring of [hotel, second]) roof(m, ring, y, 119.97, stone, m.finish('concrete', '#a29c83'));
  plinth(m, rect(6.85, 24.45, -47, -24.65), y, 121.15, stone);
  panels(m, 7.05, 24.25, -46.8, -26.9, 121.2, 10, 11, '#344855');
  for (const x of [2.35, 19.85]) coolers(m, x, x + 11.8, -22.4, -16.1, y, 2.2, 2);
  deck(m, front, 47.25, 71, y + .08, -34.2, -3.1, '#81836a');
  panels(m, 50.85, 63.95, -28.15, -4, y + .16, 8, 14, '#394b58', '#777e7d', .055, .16);
  coolers(m, 57.95, 68.65, -35.35, -29.85, y + .09, 1.55, 2);
}

export function fourPointsSeoulStation(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#b9b7ae', .3, .34);
  soffit(m, hotel, 14, stone);
  soffit(m, second, 14, stone);
  plinth(m, base, -1.95, 14, stone, m.finish('concrete', '#888481'));
  for (const f of [...sides(hotel), ...sides(second)]) plain(m, f, 0, f.L, 14, 119.97, stone);
  crowns(m, stone);
  return m.build('트윈시티 남산·포포인츠 바이 쉐라톤 조선 서울역');
}
