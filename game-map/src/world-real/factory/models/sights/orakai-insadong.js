// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 로담코인사빌딩의 높은 동은 양옆이 가운데서 넓어지고 안쪽으로 좁아진다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, plinth, rect, roof } from './parts-hotel4.js';

const base = [[11.5, 0], [51.3, 0], [51.15, -6.2], [50.15, -6.2], [51, -13.1], [50.15, -23.9],
  [51.35, -23.9], [51.1, -30.6], [37.2, -30], [37, -35.1], [18.55, -35.05], [9.55, -33.15],
  [0, -29.8], [9.85, -9.7], [11.6, -9.7]];
const tower = [[14.4, -.25], [48.65, -.25], [50.3, -5.8], [50.95, -13.15], [50.05, -23.7],
  [48, -30.1], [14.15, -30.1], [12, -24], [11.5, -16], [12.2, -6.7]];
export const footprint = [base];

function plant(m, stone) {
  const y = 89.35;
  roof(m, tower, y, 90.55, stone, m.finish('concrete', '#65715b'));
  plinth(m, rect(25.9, 38.55, -10.9, -1.05), y, y + 1.7, stone);
  pad(m, 32.3, -6.03, y + 1.7, 9.65, { base: '#acad9e' });
  for (const z of [-7.55, -4.2]) coolers(m, 15, 24.8, z, z + 3.25, y, 1.51, 3);
  panels(m, 26.8, 36.75, -21.05, -11.4, y + .17, 9, 8, '#475558', '#96978a', .055, .17);
  plinth(m, rect(14.4, 24.65, -21.45, -8.4), y, y + 2.82, m.finish('metal-rib', '#938167'));
  coolers(m, 15.1, 19, -21.15, -9.4, y + 2.82, 1.23, 3);
  coolers(m, 15.6, 22.1, -28.15, -23.05, y, 1.67, 2);
  m.floor([[39, -1.4], [47.7, -1.4], [49.9, -13], [47.3, -28.7], [38, -28.7], [38, -11]], y + .075, m.finish('concrete', '#334639'));
}

export function orakaiInsadong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#ac9e84', .23, .32);
  plinth(m, base, -.77, 10.7, stone, m.finish('concrete', '#827c6c'));
  for (const f of sides(tower)) plain(m, f, 0, f.L, 10.7, 90.55, stone);
  plant(m, stone);
  return m.build('오라카이 인사동 스위츠');
}
