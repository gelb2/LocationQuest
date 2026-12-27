// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 마곡중앙로 143의 소노트리니티 커먼스. 코엑스 본동의 H 표지는 이 건물에 옮기지 않는다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof } from './parts-hotel4.js';

const plan = [[.1, 0], [83.5, 0], [83.4, -22.1], [79.35, -22.1], [65.75, -34.2],
  [9.8, -34.2], [1.85, -24.95], [2, -22.05], [0, -21.8]];
export const footprint = [plan];

function plant(m, stone) {
  const y = 56.66;
  roof(m, plan, y, 57.842, stone, m.finish('concrete', '#b7b3a2'));
  const span = [1.3, 14.9, 33.3, 51.6, 69.9, 82.35];
  for (let j = 0; j < 2; j++) {
    const z = -10.5 + j * 4.83;
    for (let i = 0; i < 5; i++) {
      const a = span[i], b = span[i + 1] - .63;
      panels(m, a, b, z, z + 4.17, y + .32, Math.round((b - a) / 1.42), 4, '#2c4349', '#828d8b', .076, .32);
    }
  }
  const cap = m.finish('metal-cassette', '#969e99');
  for (const x of [20.25, 45.15]) plinth(m, rect(x, x + 18.95, -22.65, -12.25), y, y + 3.31, stone, cap);
  for (const x of [40.2, 51.35]) panels(m, x, x + 9.4, -32.15, -24.75, y + .64, 7, 2, '#849291', '#566561', .105, .64);
  deck(m, front, 28.2, 40.65, y + .07, -32.87, -24.7, '#475c3f');
  coolers(m, 11.2, 17.5, -30.15, -24.05, y, 1.78, 2);
  coolers(m, 66.5, 73.45, -21.1, -15.65, y, 1.7, 2);
}

export function mercureMagok(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#a2a19c', .11, .16);
  for (const f of sides(plan)) plain(m, f, 0, f.L, -.56, 57.842, stone);
  plant(m, stone);
  return m.build('머큐어 서울 마곡');
}
