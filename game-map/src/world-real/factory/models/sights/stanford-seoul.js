// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 상암동의 5층 앞동과 12층 객실동은 서로 다른 지점에서 꺾인다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { awning, coolers, plinth, roof } from './parts-hotel4.js';

const lower = [[.55, -2.95], [14, 0], [63.85, 0], [63.7, -14.65], [64.7, -14.65], [64.8, -17.4],
  [63.55, -17.3], [63.4, -18.45], [64.25, -18.5], [64.55, -26], [46.5, -27.9], [6.15, -36.45], [0, -13.65], [3.85, -12.75]];
const rooms = [[5.55, -12.7], [20.4, -8.1], [63.65, -8], [63.9, -25.7], [21.35, -25.95], [7.95, -29.95]];
const rim = [[1.5, -26.5], [2.2, -26.3], [-2.1, -12.1], [2, -10.8], [2.3, -12.9], [.3, -13.3],
  [2.3, -19.1], [.6, -19.6], [6, -36.1], [18.5, -33.5], [18.8, -34.8], [4, -37.9]];
export const footprint = [lower, rim];

function skyline(m, stone) {
  const y = 49.25;
  roof(m, rooms, y, 50.45, stone, m.finish('concrete', '#aba899'));
  plinth(m, [[32.55, -12.45], [52.15, -12.45], [52.15, -26.15], [40.05, -26.15],
    [40.05, -17.25], [32.55, -17.25]], y, 52.6, stone, m.finish('concrete', '#609a83'));
  plinth(m, [[7.25, -16.25], [32.45, -11.65], [32.45, -20.35], [9.5, -25.2]], y, 51.55, stone, m.finish('concrete', '#d8d5cb'));
  coolers(m, 54.8, 62.75, -24.65, -15.5, y, 2.1, 4);
  if (m.fine) coolers(m, 14.7, 24.45, -20.8, -17.75, 51.55, .85, 5);
}

export function stanfordSeoul(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b9b3a9', .27, .4);
  plinth(m, lower, -.75, 17.65, stone, m.finish('concrete', '#787875'));
  for (const f of sides(rooms)) plain(m, f, 0, f.L, 17.65, 50.45, stone);
  awning(m, rim, 4.15, 4.6, stone, [[-1.1, -12.55], [.75, -18.55], [3, -27.9], [5, -36.8], [11, -35.75], [17.8, -34.2]]);
  skyline(m, stone);
  return m.build('스탠포드 호텔 서울');
}
