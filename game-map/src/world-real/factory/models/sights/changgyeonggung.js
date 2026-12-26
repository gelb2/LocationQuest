// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창경궁)
// 창경궁의 전각과 행각. 동쪽을 보는 궁궐이라 모형의 앞(z)이 동쪽이다. 행각은 명정전 윤곽의 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { cloister, hall, plaque, stairs, terrace } from './parts-palace.js';
import { plankGate } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

/** 명정전: 낮은 두 단 월대 위 단층 팔작지붕, 정면 5칸 측면 3칸, 다포. */
export function myeongjeongjeon(lib, place) {
  const m = new Mason(lib, place), y = 1.35;
  terrace(m, [-13.6, 13.6, 4, 19.5], -1.8, .1); terrace(m, [-12.6, 12.6, 1, 16.3], -1, .85); terrace(m, [-11.4, 11.4, -7.2, 7.2], -.4, y);
  stairs(m, south(19.6), -2.7, 2.7, .1, -.9, { path: 1.3 }); stairs(m, south(16.4), -2.7, 2.7, .85, .1, { path: 1.3 }); stairs(m, south(7.2), -2, 2, y, .85);
  hall(m, { y, beasts: 5, pitch: .48, levels: [{ bays: [[3.5, 3.7, 4.4, 3.7, 3.5], [3.2, 4, 3.2]], h: 3.9, r: .28, fill: ['f', 'd', 'sds', 'sds'], leaves: 4, transom: .8, eave: 2.2, bracket: { height: 1.15, out: 1, tiers: 3, between: [[1, 2, 2], [1, 2]] } }], roof: { rise: 6, gable: .55, curl: .8, sweep: .45, eagle: 1.4, crest: .8 } });
  plaque(m, south(5.4), 0, y + 4.75, 1.2, 2.5, .9, '明政殿');
  return m.build('myeongjeongjeon');
}

/** 명정문: 단층 팔작지붕, 정면 3칸 측면 2칸, 다포. */
export function myeongjeongmun(lib, place) {
  const m = new Mason(lib, place), y = .7;
  terrace(m, [-7.4, 7.4, -4.4, 4.4], -1, y); for (const f of [south(4.5), north(-4.5)]) stairs(m, f, -5.8, 5.8, y, 0, { path: 1.3 });
  hall(m, { y, beasts: 5, pitch: .44, levels: [{ bays: [[4, 4.6, 4], [3, 3]], h: 3.7, r: .25, fill: ['o', 'o', 'b', 'b'], eave: 2.1, bracket: { height: 1, out: .85, tiers: 2, between: [[1, 2], [1, 1]] } }], roof: { rise: 4.7, gable: .55, curl: .7, sweep: .4, eagle: 1.2, crest: .7 } });
  if (m.fine) for (const [a, b] of [[-6, -2.5], [-2.1, 2.1], [2.5, 6]]) plankGate(m, a, b, y, y + 2.95);
  plaque(m, south(3), 0, y + 4.4, 1.05, 2.2, .8, '明政門');
  return m.build('myeongjeongmun');
}

/** 명정전 남행각: 명정문 남쪽에서 문정전 앞까지. */
export function myeongjeongSouth(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-37.9, 8.2, 2.6], [-37.6, 73, .1], [-37.1, 131, -.2], [-34, 141.6, -.15]], { half: 5.1, h: 3.2, rise: 2.7, bay: 3.3, left: 'b', right: ['o', 'b', 'b'], closed: [false, true] });
  cloister(m, [[-6.6, 71.5, .15], [-48, 73.6, -.1]], { half: 4.75, h: 3.2, rise: 2.6, bay: 3.3, left: 'b', right: 'o', closed: [false, true] });
  cloister(m, [[-64.8, 5.7, 2.2], [-26.3, 5.4, 2.7]], { half: 2.85, eave: .9, h: 2.8, rise: 1.7, bay: 2.8, left: 'bs', right: 'sd' });
  return m.build('myeongjeong-south');
}
/** 명정전 북행각: 명정문 북쪽에서 명정전 옆까지. */
export function myeongjeongNorth(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[39.7, -4.7, 2.5], [40.5, 69.3, -.2], [44.4, 138.4, -.95]], { half: 4.9, h: 3.2, rise: 2.6, bay: 3.3, left: ['o', 'b'], right: 'b' });
  cloister(m, [[8, 70.4, -.55], [51.3, 68.6, -.3]], { half: 4.75, h: 3.2, rise: 2.6, bay: 3.3, left: 'b', right: 'o', closed: [false, true] });
  cloister(m, [[21.9, -19.5, 3.2], [21.9, 3.6, 2.5], [35, 3.4, 2.4]], { half: 3, eave: .9, h: 2.8, rise: 1.8, bay: 2.9, left: 'sd', right: 'sd', closed: [true, false] });
  return m.build('myeongjeong-north');
}
