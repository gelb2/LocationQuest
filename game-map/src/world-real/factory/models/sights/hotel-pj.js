// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 마른내로에서 을지로까지. 브이월드의 보행판 외곽과 수치지도의 내벽 선을 구분한다.
import { Mason } from '../mason.js';
import { crate } from '../curtain.js';
import { arc, plain, sides } from './parts-hotel.js';
import { coolers, panels, plinth, rect, roof } from './parts-hotel4.js';

const decks = [
  [1.75, -.15], [44, 0], [44.35, -6.8], [46.2, -6.75], [46.7, -21.55], [43.45, -21.85],
  [43.9, -107.45], [46.8, -107.55], [46.7, -125.45], [44.75, -125.55], [45.35, -221.55],
  [2.8, -221.6], [1.9, -21.8], [0, -21.9], [.15, -6.3], [2.1, -6.2],
];
const pj = [[8.65, -9.05], [38.25, -9.05], [38.5, -94.4], [8.7, -94.4]];
const shops = [[9, -130], [39.8, -130], [40.85, -217.15], [9.45, -217.15]];
export const footprint = [decks];

function promenade(m) {
  const y = 10.8, concrete = m.finish('concrete', '#85827a');
  for (const [a, b] of [[2.45, 6.45], [41.15, 44.75]]) {
    const x = (a + b) / 2;
    m.box(a, b, y - .72, y, -221.45, -.25, concrete);
    for (let i = 0; i < 18; i++) {
      const z = -5.6 - i * 12.35;
      m.box(x - .38, x + .38, -2.2, y - .72, z - .57, z + .57, concrete, 'fblr');
      if (m.fine) m.box(a, b, y - 1.2, y - .72, z - .64, z + .64, concrete);
    }
    for (const cx of [a + .1, b - .1]) {
      crate(m, cx - .09, cx + .09, y + .94, y + 1.06, -221.45, -.25, '#757977');
      for (let i = 0; i <= 74; i += m.fine ? 1 : 18) {
        const z = -.35 - i * 2.985;
        crate(m, cx - .06, cx + .06, y, y + .96, z - .06, z + .06, '#827f75');
      }
    }
  }
  for (const [a, b, c, d] of [[0, 10, -21.8, -6.3], [37.8, 46.3, -21.6, -6.85], [38.4, 46.7, -125.4, -107.5]]) {
    m.box(a, b, y - .85, y + .045, c, d, concrete);
  }
}

function skyline(m, stone) {
  const y = 50.35, green = m.finish('concrete', '#347265'), taupe = m.finish('concrete', '#a9a28c');
  roof(m, pj, y, 51.55, stone, green);
  plinth(m, rect(10.85, 37.2, -45.9, -37.45), y, y + 2.55, green);
  plinth(m, rect(20.1, 37.5, -93.6, -84.55), y, y + 3.1, green);
  coolers(m, 11, 18.5, -93.6, -86.7, y, 2.2);
  coolers(m, 30.2, 36.6, -93.4, -89.4, y + 3.1, 1.2, 2);
  roof(m, shops, y, 51.55, stone, taupe);
  const rib = m.finish('metal-rib', '#617366');
  plinth(m, rect(11.4, 38.6, -167.85, -146.95), y, y + 2.65, rib);
  plinth(m, rect(20.9, 32.5, -183.5, -167.85), y, y + 2.65, rib);
  panels(m, 11.4, 38.6, -167.85, -146.95, y + 2.68, 14, 3, '#5b7066');
  for (const x of [11.8, 32.6]) coolers(m, x, x + 5.25, -139.5, -131.85, y, 2.5);
  plinth(m, rect(19.8, 30.55, -141.4, -131.85), y, y + 3.8, stone);
  plinth(m, rect(20, 30, -216.75, -207.55), y, y + 3.4, stone);
  coolers(m, 21.1, 29, -215.6, -208.1, y + 3.4, 1.23);
  m.floor(arc(22.4, -199, 5.25, 0, -360, 16).slice(0, -1), y + .06, m.finish('concrete', '#68674a'));
  const middle = rect(9.15, 38.48, -130, -94.4);
  plinth(m, middle, -2.2, 40.6, stone, taupe);
  plinth(m, rect(9.25, 38.33, -111.15, -94.75), 40.6, 42.15, stone, m.finish('concrete', '#52605e'));
  panels(m, 17.95, 24.15, -110.8, -101.15, 42.23, 2, 3, '#637f6a');
  plinth(m, rect(27, 37.75, -110.8, -99.45), 42.15, 42.87, stone);
  const oval = arc(0, 0, 4.6, 0, -360, 20, 6.95).slice(0, -1).map(([x, z]) => [29 + .87 * x + .49 * z, -120.1 + .87 * z - .49 * x]);
  plinth(m, oval, 40.6, 41.2, taupe, m.finish('concrete', '#867653'));
}

export function hotelPj(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b6afa4', .33, .44);
  for (const plan of [pj, shops]) for (const f of sides(plan)) plain(m, f, 0, f.L, -2.2, 51.55, stone);
  promenade(m);
  skyline(m, stone);
  return m.build('호텔 PJ·삼풍상가');
}
