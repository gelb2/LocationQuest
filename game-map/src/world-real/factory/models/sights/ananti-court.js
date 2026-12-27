// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 본관과 수영장 사이의 1층 동. 수치지도에 보이는 약 1m 간격을 그대로 둔다.
import { Mason } from '../mason.js';
import { block, plain, sides, steel } from './parts-hotel.js';
import { roof } from './parts-hotel4.js';

const edge = [[19.05, -27.14], [29.03, -26.87], [29.1, -31], [19.22, -31.33]];
export const footprint = [edge];

export function anantiCourt(lib, place) {
  const m = new Mason(lib, place);
  const brick = m.finish('brick', '#a35f50', .48, .3);
  const cap = m.finish('metal-cassette', '#adb5b2');
  const walls = sides(edge);
  for (const f of walls) {
    plain(m, f, 0, f.L, -1.68, 5.25, brick);
    if (!m.fine) continue;
    block(m, f, 0, f.L, 4.995, 5.07, 0, .065, '#714942', steel, 'ftu');
    block(m, f, 0, f.L, 5.185, 5.25, 0, .036, '#928579', steel, 'ftu');
  }
  if (m.fine) roof(m, edge, 5.03, 5.25, brick, cap, .148);
  else m.parts.flat([0, 1, 2, 0, 2, 3].flatMap(i => m.place([edge[i][0], 5.25, edge[i][1]])), '#adb5b2', steel);
  return m.build('아난티 앳 강남 안마당 1층 동');
}
