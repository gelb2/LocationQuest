// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 삼봉로 쪽의 공용 저층부와 안으로 물러난 객실동, 길게 이어지는 덮개.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof } from './parts-hotel4.js';

const base = [[0, 0], [35.6, 0], [35.8, -26.75], [35.3, -27.4], [33.65, -27.4], [33.7, -47.95],
  [32.25, -47.95], [32.2, -52.5], [3.75, -52.6], [3.55, -9.3], [.1, -9.3]];
const plan = rect(5.35, 31, -48.1, -4);
export const footprint = [base];

function crown(m, stone) {
  const y = 65.65, pale = m.finish('concrete', '#a9a597');
  roof(m, plan, y, 66.9, stone, m.finish('concrete', '#444644'));
  plinth(m, rect(14.25, 22.65, -39.9, -12.15), y, y + 2.45, stone, pale);
  coolers(m, 15.15, 22, -39.25, -35.72, y + 2.45, 1.15, 2);
  panels(m, 14.95, 21.98, -35.35, -13.1, y + 2.53, 5, 14, '#49585b');
  panels(m, 6.1, 10.87, -43.55, -9.4, y + .08, 3, 17, '#444f54', '#777e7d', .055, .08);
  for (const z of [-47.3, -8.1]) panels(m, 6.1, 27.65, z, z + 3.1, y + .07, 12, 2, '#434e55');
  coolers(m, 23.4, 29.55, -39.6, -11, y, 2.47, 5);
  if (!m.fine) return;
  const fins = m.finish('metal-rib', '#908a7a');
  for (let i = 0; i < 50; i++) {
    const z = -40 + i * .61;
    m.box(29.65, 30.6, y, y + 3.1, z, z + .16, fins, 'frbt');
  }
}

export function shillaStayGwanghwamun(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#979995', .18, .23);
  plinth(m, base, -1.5, 13.8, stone, m.finish('concrete', '#5f6549'));
  for (const f of sides(plan)) plain(m, f, 0, f.L, 13.8, 66.9, stone);
  crown(m, stone);
  return m.build('신라스테이 광화문·교보생명');
}
