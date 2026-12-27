// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 서울식물원에서 보이는 두 날개의 방향으로 지붕 위 격자판도 꺾인다.
import { Mason } from '../mason.js';
import { deck } from '../curtain.js';
import { wall, plain, sides } from './parts-hotel.js';
import { awning, coolers, panels, plinth, roof } from './parts-hotel4.js';

const base = [[17.95, -5.05], [22.05, -1.75], [28.2, 0], [82.1, 0], [63.6, -18.4],
  [45.85, -18.5], [20.75, -43.65], [0, -23.2]];
const canopy = [[28.1, 0], [22.1, -1.7], [17.8, -5.1], [0, -23.1],
  [-2.1, -21], [12.7, -6.3], [16.9, -3.3], [21.8, -.7]];
const wing = [[2.1, -22.35], [18.7, -5.9], [23.6, -2.2], [27.15, -.25], [81.1, -.3],
  [63.25, -17.25], [32.9, -17.25], [14.55, -34.6]];
export const footprint = [base, canopy];

function solar(m, stone) {
  const y = 47.38;
  roof(m, wing, y, 48.5, stone, m.finish('concrete', '#bdbbb0'));
  panels(m, 29.2, 72.95, -8.1, -2.55, y + .18, 29, 5, '#3d515c', '#878e8e', .085, .18);
  panels(m, 40.4, 65.8, -11.3, -8.55, y + .23, 19, 2, '#33464b', '#747d76', .09, .23);
  panels(m, 42.3, 55.05, -16, -11.75, y + .23, 9, 3, '#36494c', '#777e7d', .055, .23);
  const f = wall([2.1, -22.35], [18.7, -5.9]);
  for (const u of [12.6, 20.45]) {
    m.slab(f, u, u + 7.4, y, y + .19, -14.75, -2.1, stone);
    m.sheet(f, [[u, y, -14.75], [u + 7.4, y, -14.75], [u + 7.4, y + .19, -14.75], [u, y + .19, -14.75]], stone, [0, 0, -1]);
    deck(m, f, u, u + 7.4, y + .19, -14.75, -2.1, '#45545a');
    if (!m.fine) continue;
    for (let i = 0; i <= 5; i++) deck(m, f, u + i * 1.48 - .045, u + i * 1.48 + .045, y + .22, -14.75, -2.1, '#858e8f');
    for (let i = 0; i <= 9; i++) deck(m, f, u, u + 7.4, y + .23, -14.75 + i * 1.4, -14.68 + i * 1.4, '#858e8f');
  }
  plinth(m, [[4.25, -22.5], [11.65, -15.45], [21.55, -25.95], [14.15, -32.85]], y, y + 2.8, stone);
  coolers(m, 27.8, 35.8, -15.9, -12.05, y, 1.65, 2);
  m.floor([[59.3, -11.65], [67.65, -11.65], [63, -16.25], [59.3, -16.25]], y + .05, m.finish('concrete', '#526545'));
}

export function courtyardBotanicPark(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('metal-cassette', '#c0bcb3', .16, .24);
  plinth(m, base, -.83, 10.3, stone, m.finish('concrete', '#887f72'));
  awning(m, canopy, 4.2, 4.6, stone, [[-.63, -21.05], [5.45, -15], [11.4, -9], [17.65, -3.95]], .135, -.62);
  for (const f of sides(wing)) plain(m, f, 0, f.L, 10.3, 48.5, stone);
  solar(m, stone);
  return m.build('코트야드 메리어트 서울 보타닉파크');
}
