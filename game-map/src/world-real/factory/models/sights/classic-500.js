// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 자양동의 두 동은 같은 저층부를 쓴다. 옥상 사각판 아래의 좁아지는 벽과 설비층은 각각 둔다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, plinth, rect, roof } from './parts-hotel4.js';

const base = [
  [5.6, -1.1], [20, -1.2], [21.35, 0], [24.45, -.95], [88.85, -.9], [91, -10.45],
  [90.95, -17.95], [93.4, -17.85], [92.8, -59.35], [59.7, -59.4], [59.7, -52.5],
  [56.1, -52.5], [56, -50.85], [37.3, -50.85], [37.3, -52.65], [33.6, -52.7], [33.7, -59.45],
  [0, -59.5], [.9, -42.25], [.8, -26.75], [5.4, -26.65],
];
export const footprint = [base];

function tower(m, x, z, top, mirror, stone) {
  const local = ring => ring.map(([u, v]) => [x + u * mirror, z + v]);
  const wall = local([[-4.5, 26.7], [12.4, 26.7], [12.4, 10.7], [16.7, 10.7], [16.7, -9.8],
    [12.4, -9.8], [12.4, -25.25], [-4.15, -25.25], [-5.45, -18.25], [-13.8, -10.7],
    [-13.8, 11.1], [-5.45, 18.8]]);
  const y = top - 1.25, metal = m.finish('metal-rib', '#737a7a');
  for (const f of sides(wall)) plain(m, f, 0, f.L, 18.6, top, stone);
  roof(m, wall, y, top, stone, m.finish('concrete', '#666c67'));
  for (const dz of [-20.9, 16.05]) {
    const cx = x + 3.8 * mirror;
    coolers(m, cx - 6.1, cx + 6.1, z + dz, z + dz + 4.73, y, 2.26, 3);
  }
  plinth(m, rect(x - 9.5, x + 9.5, z - 9.8, z + 9.8), y, y + 4.7, metal);
  m.box(x - 11.72, x + 11.72, y + 4.63, y + 5.2, z - 11.69, z + 11.69, stone, 'fblrtu');
  pad(m, x, z, y + 5.21, 15.1, { border: false, base: '#babfbc', turn: Math.PI / 2 });
}

export function classic500(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#939b9b', .16, .19);
  plinth(m, base, -.85, 18.6, stone, m.finish('concrete', '#5c654f'));
  tower(m, 16.4, -30, 181.2, 1, stone);
  tower(m, 73.6, -31, 146.6, -1, stone);
  return m.build('더 클래식 500 펜타즈');
}
