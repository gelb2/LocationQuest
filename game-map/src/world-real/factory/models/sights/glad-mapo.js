// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 효성해링턴스퀘어 A동. 공덕역과 맞닿은 낮은 동 위에 호텔이 있는 높은 동을 세운다.
import { Mason, front } from '../mason.js';
import { deck } from '../curtain.js';
import { plain, sides } from './parts-hotel.js';
import { coolers, pad, panels, planter, plinth, rect, roof } from './parts-hotel4.js';

const base = [[0, -.65], [57.95, 0], [58.3, -47.2], [2.55, -47.85], [2.3, -12.1], [.1, -12.15]];
const wing = rect(3, 39.2, -44.55, -6.75);
export const footprint = [base];

function terraces(m, stone) {
  const y = 108.75;
  roof(m, wing, y, 109.9, stone, m.finish('concrete', '#767b77'));
  for (const x of [4.1, 28.1]) panels(m, x, x + 9.7, -37.6, -7.65, y + .12, 6, 15, '#435460', '#777e7d', .055, .12);
  deck(m, front, 14.15, 27.85, y + .06, -37.6, -15.4, '#648c73');
  pad(m, 21, -28.8, y + .06, 12.75, { border: false, base: '#699677', ring: .33 });
  coolers(m, 5.3, 36.45, -43.8, -38.25, y, 1.8, 7);
  plinth(m, rect(14.5, 27.65, -14.75, -10.1), y, 111.55, stone);
  deck(m, front, 40.2, 54.9, 39.13, -44.8, -27.9, '#6e7657');
  if (!m.fine) return;
  for (let i = 0; i < 4; i++) planter(m, 41.7 - i * .6, 39.1, -24 + i * 5, 2.15 + (i % 2) * .45, .85, i + 1);
}

export function gladMapo(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#adafae', .2, .29);
  plinth(m, base, -1.55, 39.1, stone, m.finish('concrete', '#898675'));
  for (const f of sides(wing)) plain(m, f, 0, f.L, 39.1, 109.9, stone);
  terraces(m, stone);
  return m.build('효성해링턴스퀘어 A동·글래드 마포');
}
