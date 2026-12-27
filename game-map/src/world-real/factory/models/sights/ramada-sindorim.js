// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 경인로 모퉁이로 뻗은 마당과 안쪽 수치지도의 14층 건물. 가운데 녹지에 어두운 띠가 감긴다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { panels, planter, plinth, rect, roof } from './parts-hotel4.js';

const court = [[3.35, 0], [65.25, 0], [78.3, -15.1], [74.6, -41], [57, -41.25],
  [33.4, -43], [24.25, -42.35], [14.7, -43], [2.3, -39.85], [0, -4.25]];
const wing = [[5.65, -10.2], [13.45, -10.5], [13.45, -7.8], [40, -8.3], [40, -5.8],
  [57.1, -6.3], [57.85, -13.3], [60.2, -14.5], [58.9, -40.2], [45.6, -42.05], [6, -41.9]];
export const footprint = [court];

function roofGarden(m, stone) {
  const y = 69.05, grass = m.finish('concrete', '#8a8654');
  roof(m, wing, y, 70.1, stone, m.finish('concrete', '#908978'));
  plinth(m, rect(20.2, 43.4, -38.55, -21), y, y + .25, stone, grass);
  const panelsAt = (x0, x1, z0, z1, nx, nz) => panels(m, x0, x1, z0, z1, y + .42, nx, nz, '#374246', '#657075', .07, .42);
  panelsAt(11.9, 19.85, -39.35, -20.5, 4, 10);
  panelsAt(43.75, 48.25, -39.35, -20.5, 3, 10);
  panelsAt(11.9, 48.25, -20.25, -17.15, 18, 2);
  panelsAt(49.2, 52.3, -36.25, -13.5, 2, 12);
  plinth(m, rect(15.3, 48.15, -16.85, -12.24), y, y + 2.3, stone);
  plinth(m, rect(37.5, 55, -12.9, -9), y, y + 1.2, stone, m.finish('concrete', '#cecdc8'));
  for (const x of [23.5, 28.75, 34.1]) planter(m, x, y + .25, -26.23, 2.1, .69, x);
}

export function ramadaSindorim(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#c3b5a5', .28, .3);
  plinth(m, court, -.75, .16, stone, m.finish('concrete', '#9b9286'));
  for (const f of sides(wing)) plain(m, f, 0, f.L, -.75, 70.1, stone);
  roofGarden(m, stone);
  return m.build('라마다 서울 신도림');
}
