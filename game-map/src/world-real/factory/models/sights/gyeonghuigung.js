// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경희궁)
// 경희궁의 전각. 원점은 전각 평면의 가운데이고 y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { hall, plaque, stairs, terrace } from './parts-palace.js';
import { plankGate } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

/** 흥화문: 단층 우진각지붕, 정면 3칸 측면 2칸, 다포. */
export function heunghwamun(lib, place) {
  const m = new Mason(lib, place), y = .6;
  terrace(m, [-8.4, 8.4, -5, 5], -1.2, y); for (const f of [south(5.1), north(-5.1)]) stairs(m, f, -6.6, 6.6, y, 0, { curb: .35 });
  hall(m, { y, beasts: 5, pitch: .46, levels: [{ bays: [[4.5, 5, 4.5], [3.7, 3.7]], h: 4.1, r: .28, fill: ['o', 'o', 's', 's'], eave: 2.2, bracket: { height: 1.1, out: .95, tiers: 2, between: [[2, 2], [1, 1]] } }], roof: { rise: 5, gable: 1, hip: .9, curl: .75, sweep: .4, eagle: 1.3, crest: .75 } });
  if (m.fine) for (const [a, b] of [[-6.7, -2.8], [-2.25, 2.25], [2.8, 6.7]]) plankGate(m, a, b, y, y + 3.3);
  plaque(m, south(3.7), 0, y + 4.9, 1.1, 2.6, .9, '興化門');
  return m.build('heunghwamun');
}
