// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 통일로 모서리의 둥근 벽. 곧은 지붕 위의 흰 살이 모서리에서는 부채꼴로 벌어진다.
import { Mason } from '../mason.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, plinth, rect, roof, soffit } from './parts-hotel4.js';

const nose = arc(48.6, -12.18, 12.36, 82, -72, 13, 12.15);
const plan = [[0, 0], [40.95, 0], [40.95, -3.62], [44.78, -3.62], [44.8, -1.72], [47.4, -.27],
  ...nose, [49.45, -23.62], [48.88, -21.69], [45.42, -22.64], [45.84, -24.36], [7.05, -35.37],
  [4, -24.41], [4.75, -24.17], [2.36, -16.08]];
const upper = [[1.5, -.15], [42.35, 0], ...plan.slice(2, 6), ...arc(48.6, -12.18, 11.05, 82, -72, 13, 12.1),
  ...plan.slice(-8)];
export const footprint = [plan];

function crown(m, stone) {
  const y = 88.35;
  roof(m, upper, y, 89.6, stone, m.finish('concrete', '#7e8475'));
  const green = m.finish('concrete', '#5d7962');
  plinth(m, [[13.65, -9.55], [27.6, -9.1], [31.05, -20.9], [16.85, -23.9]], y, y + 2.1, green);
  pad(m, 23.4, -16.15, y + 2.1, 11.4, { turn: .277, base: '#567964' });
  panels(m, 2.2, 10.8, -9.4, -1.15, y + .13, 5, 6, '#bead8a', '#777e7d', .055, .13);
  plinth(m, rect(11, 41.75, -6.1, -.9), y, y + 1.74, stone);
  coolers(m, 10, 15.5, -26.9, -22.2, y, 1.8, 2);
  if (!m.fine) return;
  const cover = m.finish('metal-cassette', '#88a3a0');
  plinth(m, [[28, -9.7], [44.55, -10.5], [45.6, -15.4], [31.3, -19.8]], y, y + .4, cover);
  const top = y + 3.35, color = '#d8d8c9';
  function bar([x, z], [a, b], r = .14, low = top) {
    m.parts.bar(m.place([x, low, z]), m.place([a, top, b]), r, color, { sides: 5 });
  }
  const rib = arc(48.6, -12.18, 10.7, 90, -75, 8, 11.6);
  const mid = arc(48.6, -12.18, 7.8, 90, -75, 8, 7.8);
  for (let i = 0; i < rib.length; i++) {
    bar([48.6, -12.18], rib[i]);
    if (i) { bar(rib[i - 1], rib[i]); bar(mid[i - 1], mid[i]); }
    if (i % 2 === 0) bar(rib[i], rib[i], .18, y);
  }
  for (const [p, q] of [[[15, -4.6], mid[0]], [[18, -9.5], [48.6, -12.18]], [[22, -27.8], rib.at(-1)], [[19.8, -24.3], mid.at(-1)]]) bar(p, q);
  for (let i = 0; i < 5; i++) {
    const x = 16.4 + 6.95 * i, z = -28.8 + 1.96 * i;
    if (i > 1) bar([x, -4.6], [x + 5.9, z]);
    else { bar([x, -4.6], [x + 1.3, -9.5]); bar([x + 4.7, z + 3.9], [x + 5.9, z]); }
    bar([x, -4.6], [x, -4.6], .16, x < 41.75 ? y + 1.74 : y);
    bar([x + 5.9, z], [x + 5.9, z], .16, y);
  }
}

export function fraserCentral(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#b2b9b9', .21, .18);
  plinth(m, plan, -1.15, 13.2, stone);
  soffit(m, upper, 13.2, stone);
  for (const f of sides(upper)) plain(m, f, 0, f.L, 13.2, 89.6, stone);
  crown(m, stone);
  return m.build('프레이저 플레이스 센트럴 서울');
}
