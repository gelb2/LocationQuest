// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 삼일대로30길에 면한 긴 동. 짧은 동은 안쪽으로 이어지고 중앙에는 옥상 설비가 모인다.
import { Mason } from '../mason.js';
import { crate } from '../curtain.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, panels, planter, plinth, rect, roof } from './parts-hotel4.js';

const plan = [
  [0, 0], [9.5, 0], [9.5, -1.6], [21.8, -1.6], [21.8, 0], [49.8, 0], [49.9, -14.85],
  [43.85, -14.85], [43.85, -15.7], [30.75, -15.7], [30.75, -14.75], [27.85, -14.75],
  [27.85, -22.6], [26.6, -22.6], [26.6, -30.8], [8.55, -31], [8.5, -35], [7.35, -36.1], [0, -36.1],
];
export const footprint = [plan];

function garden(m, stone) {
  const y = 31.8, turf = m.finish('concrete', '#546143');
  roof(m, plan, y, 32.87, stone, turf);
  const wood = m.finish('wood', '#876750');
  const walk = [[1.2, -2.45], ...arc(40.4, -7, 5.1, 90, -90, 14), [27, -12.1],
    [25, -7.95], [5.7, -7.95], [5.6, -26.1], [20, -26.1], [22.5, -29.6], [1.2, -29.6]];
  plinth(m, walk, y, y + .16, wood);
  plinth(m, rect(6.4, 26.85, -22.35, -9.05), y, y + .88, m.finish('metal-rib', '#74786f'));
  plinth(m, rect(9.5, 17.4, -22.15, -14.2), y + .88, y + 2.2, stone);
  coolers(m, 17.6, 25.2, -20.6, -15.6, y + .88, 1.3, 2);
  coolers(m, 7.1, 9.25, -21.2, -14, y + .88, .84, 3);
  panels(m, 12, 17.4, -22.15, -19.5, y + 2.24, 6, 1, '#b6b5ac');
  if (!m.fine) return;
  for (let i = 0; i < 6; i++) {
    const x = 8.55 + i * 2.84;
    crate(m, x, x + 2.45, y + .88, y + 1.85, -12.2, -9.8, '#b1b2aa');
  }
  for (const [x, z] of [[37.6, -7.9], [41.4, -9.2], [39.4, -4.9]]) {
    m.parts.bar(m.place([x, y + .16, z]), m.place([x, y + 2.1, z]), .045, '#88725d', { sides: 6 });
    m.parts.bar(m.place([x, y + 2.08, z]), m.place([x, y + 2.43, z]), 1.23, '#dfb286', { sides: 10, end: .08 });
  }
  for (const [x, z] of [[5, -1.3], [24.5, -1.3], [29.7, -1.3], [35.6, -1.3], [5.8, -32], [25.2, -25.7], [46.7, -9.5]]) {
    planter(m, x, y, z, 2.5 + Math.sin(x) * .64, .71, x);
  }
}

export function ibisInsadong(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#bbb5aa', .26, .25);
  for (const f of sides(plan)) plain(m, f, 0, f.L, -.65, 32.87, stone);
  garden(m, stone);
  return m.build('이비스 앰배서더 서울 인사동');
}
