// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 구로디지털단지 사거리 쪽의 1층 지붕 두 개는 수치지도에서 번호가 따로 붙어 있다.
import { Mason } from '../mason.js';
import { plain, sides } from './parts-hotel.js';
import { awning, coolers, plinth, rect, roof, soffit } from './parts-hotel4.js';

const base = [[0, -.1], [4.7, -.2], [4.8, -6.7], [13, -6.1], [13.35, 0], [54.5, 0], [44.7, -22.95], [4.55, -22.65]];
const strip = [[4.7, -.1], [.5, 0], [.4, 3.2], [52.1, 3.3], [50.9, 0], [12.9, -.1], [12.9, -6.6], [4.8, -6.6]];
const entry = [[5.2, 12], [12.6, 12], [12.8, 3.3], [5.2, 3.3]];
const tower = [[2.75, .3], [53.2, .65], [46.4, -14.65], [3.6, -14.65]];
export const footprint = [base, strip, entry];

function services(m, stone) {
  const y = 57.75;
  roof(m, tower, y, 58.85, stone, m.finish('concrete', '#878683'));
  plinth(m, rect(10.45, 19.3, -14.1, -7.2), y, y + 2.55, stone);
  plinth(m, rect(32.85, 42.6, -14.05, -5.65), y, y + 2.75, stone);
  coolers(m, 22.6, 32, -13.2, -7.9, y, 1.87, 2);
  coolers(m, 5.15, 10, -12.65, -8.55, y, 1.36, 2);
  coolers(m, 35, 42, -11.35, -6.9, y + 2.75, 1.05, 2);
}

export function fourPointsGuro(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#a79f8b', .28, .36);
  soffit(m, tower, 10.65, stone);
  plinth(m, base, -2.16, 10.65, stone, m.finish('concrete', '#858176'));
  for (const f of sides(tower)) plain(m, f, 0, f.L, 10.65, 58.85, stone);
  awning(m, strip, 4.08, 4.6, stone, [[2.15, 2.7], [16, 2.7], [24.6, 2.7], [33.2, 2.7], [41.8, 2.7], [50.25, 2.7]], .17, -1.96);
  awning(m, entry, 4.1, 4.6, stone, [[5.75, 11.35], [12.1, 11.35]], .23, -1.97);
  services(m, stone);
  return m.build('포포인츠 바이 쉐라톤 서울 구로');
}
