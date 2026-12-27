// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 남대문로 9번지와 15번지는 서로 다른 대장에 등재됐다. 브이월드 건물 번호는 하나다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, plinth, rect, roof } from './parts-hotel4.js';

const hotel = [[0, -12.8], [42.9, -12.8], [48.7, -11.45], [54, -29.87], [50.25, -31.18],
  [54.65, -42.7], [19.23, -56.47], [13.2, -41.2], [13.3, -33.6], [.43, -32.75]];
const annex = [[52, -7.25], [50.52, -.15], [70.3, 0], [78.37, -25.6],
  [55.1, -33.9], [54.1, -29.85], [48.8, -11.43]];
const upper = [...hotel.slice(0, 5), [54.65, -39.74], [19.23, -53.3], ...hotel.slice(7)];
export const footprint = [hotel, annex];

function services(m, stone) {
  const y = 78.59, gray = m.finish('concrete', '#948d7e');
  roof(m, upper, y, 79.8, stone, gray);
  roof(m, annex, 62.2, 63.34, stone, gray);
  const clear = m.finish('metal-cassette', '#89a09c');
  plinth(m, [[14.8, -26.45], [38.4, -26.45], [38.4, -35.05], [27.4, -39.25], [14.8, -38.15]], y, y + 2.6, clear);
  panels(m, 14.8, 38.4, -35.05, -26.45, y + 2.63, 16, 7, '#91a5a2', '#536866', .085);
  panels(m, 24.2, 38.4, -23.98, -14.25, y + .22, 9, 6, '#465866', '#777e7d', .055, .22);
  for (let i = 0; i < 6; i++) {
    const x = 18.05 + i * 3.93, z = -49.75 + i * 1.51;
    coolers(m, x, x + 3.74, z, z + 4.15, y, 2.06);
  }
  pad(m, 46.6, -36.9, y, 8.6, { border: false, base: '#9b927c', turn: .37 });
  panels(m, 3.3, 12.35, -30.25, -13.75, y + .23, 2, 4, '#404d4d', '#777e7d', .055, .23);
  coolers(m, 16.45, 20.8, -23, -17.2, y, 1.5, 2);
  plinth(m, rect(56.8, 64.65, -18.2, -5.5), 62.2, 65.65, stone);
  panels(m, 65.15, 70.45, -17.5, -4.1, 62.43, 4, 8, '#49565d', '#858786', .06, .23);
  coolers(m, 57.45, 63.7, -17.6, -14.2, 65.65, 1.18, 2);
}

export function courtyardNamdaemun(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#b8b1a4', .22, .22);
  plinth(m, hotel, -.55, 63.6, stone);
  for (const f of sides(upper)) plain(m, f, 0, f.L, 63.6, 79.8, stone);
  for (const f of sides(annex)) plain(m, f, 0, f.L, -.55, 63.34, stone);
  services(m, stone);
  return m.build('코트야드 메리어트 서울 남대문·흥국생명 별관');
}
