// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 지하철역 쪽을 앞으로 둔다. 저동2가의 오래된 집 대신 수치지도의 26층 벽을 따른다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, plinth, rect, roof } from './parts-hotel4.js';

const plan = [[0, 0], [23.3, 0], [23.3, -1.9], [29.75, -1.95], [29.9, -8.05], [42.9, -8.1],
  [42.85, -23.05], [18.8, -22.8], [18.85, -16.5], [9.25, -16.5], [9.25, -21.7], [0, -21.6]];
const rooms = [[.2, -.4], [23, -.4], [23, -2], [29.4, -2], [29.4, -16.85],
  [18.9, -16.85], [18.9, -16.25], [.2, -16.25]];
export const footprint = [plan];

function plant(m, stone) {
  const y = 97.8;
  roof(m, rooms, y, 99, stone, m.finish('concrete', '#665f48'));
  pad(m, 23.45, -7.9, y, 10.9, { border: false, base: '#47483c' });
  plinth(m, rect(5.7, 16.55, -15.65, -10.18), y, y + 2.6, stone);
  coolers(m, 5.6, 16.2, -15.5, -10.6, y + 2.6, 1.45, 2);
  coolers(m, 12.8, 16.75, -8.45, -2.25, y, 2.05, 3);
  panels(m, 2.2, 6.65, -6.5, -3.1, y + .18, 5, 2, '#3c484b', '#838887', .085, .18);
}

export function fourPointsMyeongdong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#a3a29d', .14, .26);
  plinth(m, plan, -1, 12.3, stone, m.finish('concrete', '#555a52'));
  for (const f of sides(rooms)) plain(m, f, 0, f.L, 12.3, 99, stone);
  plant(m, stone);
  return m.build('포포인츠 바이 쉐라톤 조선 서울 명동');
}
