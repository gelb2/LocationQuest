// 정본: [서울역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#서울역사박물관)
// 경희궁 쪽 중정은 서쪽으로 열린다. 세로로 긴 전시실 지붕의 천창을 한 줄씩 따로 둔다.
import { Mason } from '../mason.js';
import { belt, sheet } from './parts-modern.js';
import { bottomRoof, exhibitionWings, passage, topRoof } from './history-sides-modern.js';
import { entrance } from './history-entry-modern.js';
import { gallery } from './history-gallery-modern.js';
import { longSkylight } from './history-glass-modern.js';

const plan = [[57.92, -132.63], [58.1, -120.43], [65.23, -120.54], [65.34, -108.54],
  [72.43, -108.51], [72.49, -96.51], [86.76, -96.5], [86.83, -84.24], [93.98, -84.4],
  [93.97, -48.13], [86.87, -47.98], [86.9, -36.28], [93.79, -36.27], [94.03, -23.95],
  [86.8, -24.04], [86.88, -11.99], [79.79, -11.88], [79.53, 0], [35.94, -.06], [35.85, -12.12],
  [28.63, -12.21], [28.54, -24.12], [21.76, -24.14], [21.59, -35.96], [14.39, -36.02],
  [14.35, -48.52], [50.48, -48.58], [50.31, -84.09], [7.25, -84.17], [7.39, -96.13],
  [.12, -96.15], [0, -132.74]];
const rows = [
  [-131.853, 2.78, 21.61, 24.39, 43.31, 46.12, 56.9], [-128.107, 2.7, 21.58, 24.39, 43.34, 46.12, 56.9],
  [-123.89, 9.92, 29.93, 31.57, 51.15], [-119.91, 53.32, 64.31], [-116.04, 9.92, 29.93, 31.57, 51.15, 53.32, 64.31],
  [-112.341, 9.92, 29.93, 31.57, 51.15, 53.32, 64.31], [-103.84, 9.92, 29.93, 31.57, 51.15, 53.32, 72.13],
  [-99.71, 9.92, 29.93, 31.57, 51.15, 53.32, 72.13], [-96.15, 74.72, 86.43],
  [-91.78, 9.92, 29.93, 31.57, 51.15, 53.32, 72.47, 74.72, 86.43],
  [-51.59, 53.32, 72.47, 74.72, 86.43], [-48.06, 16.85, 29.98, 31.57, 51.15],
  [-43.67, 16.85, 29.98, 31.57, 51.15, 53.32, 72.47, 74.72, 86.43],
  [-39.44, 31.57, 51.15, 53.32, 72.47], [-35.91, 82.39, 93.13], [-31.55, 31.57, 51.15, 53.32, 72.47, 82.39, 93.13],
  [-23.57, 38.82, 57.83, 60.38, 71.85, 75.01, 85.5], [-17.82, 38.82, 57.83, 60.38, 71.85, 75.01, 85.5],
  [-11.52, 38.82, 57.83, 60.38, 78.62], [-5.74, 38.82, 57.83, 60.38, 78.62],
];

function roofWindows(m, frame) {
  // 항공 사진에서 마주 보는 두 줄의 유리는 가운데 턱에서 방향이 갈린다.
  for (const [z, ...ends] of rows) {
    for (let i = 0; i < ends.length; i += 2) {
      const tilt = [-131.853, -123.89, -119.91, -103.84, -96.15, -51.59, -48.06, -39.44, -35.91, -23.57, -11.52].includes(z);
      const low = z < -124 || (z < -108.56 && ends[i] > 52.2) || z > -24 || (z > -36.28 && ends[i] > 79.8);
      longSkylight(m, ends[i], ends[i + 1], z, low ? bottomRoof : topRoof, tilt ? .56 : -.56, frame);
    }
  }
}

// 광장 위 천창은 긴 띠와 달리 정사각형 네 귀에서 중앙으로 솟는다.
function pyramid(m, x, z, frame, level, depth) {
  const apex = [x, level + .32 + .588 * depth, z], r = 2.67;
  m.box(x - r, x + r, level - .13, level + .32, z - depth, z + depth, frame, 'fblr');
  const p = [[-r, -depth], [r, -depth], [r, depth], [-r, depth]].map(([u, v]) => [x + u, level + .32, z + v]);
  p.forEach((a, i) => {
    const b = p[(i + 1) % 4];
    sheet(m, [a, apex, b], i % 2 ? '#506461' : '#465859', { rough: .22, metal: .31 });
    if (!m.fine) return;
    for (const q of [apex, b]) m.parts.bar(m.place(a), m.place(q), .105, '#b9b7a6', { sides: 4 });
  });
}

export function seoulHistoryMuseum(lib, place = {}) {
  const [ox, oy, oz] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [ox, oy + (place.args?.level ?? 0), oz] });
  const wall = m.finish('stone-large', '#d8ccbe', .28, .39);
  const trim = m.finish('metal-cassette', '#8e3944', .13, .18);
  const rim = m.finish('metal-cassette', '#62584b', .27, .29);
  const cap = m.finish('concrete', '#d2cebb', .36, .32);
  const roof = topRoof;
  exhibitionWings(m, plan, wall, trim);
  entrance(m, trim, wall, cap);
  gallery(m, trim, wall, cap);
  roofWindows(m, rim);
  m.box(52.4, 74.58, roof - .01, 14.87, -87.95, -51.98, rim);
  const border = [[55.26, -85.12], [71.33, -85.12], [71.33, -55.06], [55.26, -55.06]];
  belt(m, border, 14.83, 14.98, .65, wall, undefined, 14.87);
  for (const x of [63.24, 77.6, 84.152]) {
    const raised = x < 70;
    const lights = raised ? [-79.12, -73.04, -66.98, -60.83] : [-78.12, -73.06, -66.93, -61.77];
    lights.forEach((z, j) => pyramid(m, x, z, cap, raised ? 14.87 : roof, raised || j === 1 || j === 2 ? 2.67 : 1.68));
  }
  for (const [x, z] of [[6.18, -106.72], [27.66, -34.38]]) {
    m.box(x - 3.24, x + 3.24, roof - .05, 16.97, z - 5.48, z + 5.48, rim);
    m.box(x - 3.43, x + 3.43, 16.9, 17.28, z - 5.62, z + 5.62, cap);
  }
  passage(m, cap, trim);
  return m.build('Seoul Museum of History');
}
