// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 두 직선 벽 사이의 호는 수치지도의 세 점과 양쪽 접선을 통과한다.
import { Mason } from '../mason.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof } from './parts-hotel4.js';

const plan = [[.72, -15.35], ...arc(19.76, -12.65, 12.68, 134, 87, 9), [34.58, -.7], [33.85, -11.7],
  [30.25, -11.3], [29.7, -17.5], [22.1, -17.2], [13.9, -26.4], [11.05, -24.05], [9.85, -25.25],
  [7.1, -23.05], [3.45, -27.15], [0, -24.15], [3.3, -20.25], [.3, -17.75], [1.6, -16.1]];
export const footprint = [plan];

function skyline(m, stone) {
  const y = 86.55, pale = m.finish('concrete', '#afa992');
  roof(m, plan, y, 87.8, stone, m.finish('concrete', '#485744'), .29);
  const well = [[3.4, -16.6], [12.7, -6.15], [17.6, -9.65], [14.35, -13.25], [20.4, -18.1],
    [14, -25.45], [8.25, -20.3], [5.9, -22.85], [2.45, -20]];
  plinth(m, well, y, y + 3.4, stone, pale);
  coolers(m, 10.6, 14.6, -22.1, -17.55, y + 3.4, 1.2);
  plinth(m, rect(21.4, 29.1, -16.4, -8.5), y, y + 1.6, stone);
  coolers(m, 23.4, 28.75, -15.5, -10.4, y + 1.6, 1.2, 2);
  panels(m, 29.9, 33.35, -9.45, -3.45, y + .5, 3, 6, '#47525a', '#777e7d', .055, .5);
  m.floor([[14.3, -2.55], [21, -1], [33, -1.6], [33, -2.7], [28.75, -2.65], [28.7, -7.8], [18.8, -7.95]], y + .06, pale);
}

export function aloftMyeongdong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#a5aaac', .18, .28);
  for (const f of sides(plan)) plain(m, f, 0, f.L, -.85, 87.8, stone);
  skyline(m, stone);
  return m.build('알로프트 서울 명동');
}
