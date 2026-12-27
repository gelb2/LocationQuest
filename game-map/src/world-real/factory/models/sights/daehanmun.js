// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 대한문. 평주 세 줄 사이로 통로 셋이 지나고 어칸만 서까래까지 트여 있다.
import { Mason, face } from '../mason.js';
import { hall, plaque, stairs, terrace } from './parts-palace.js';
import { stoneRings } from './stone-palace.js';
import { threeGates } from './gyeongbokgung.js';

// 돌계단 곁의 용두석. 마당 쪽은 길게 누운 몸돌이고 거리 쪽에서 눈썹과 코가 솟는다.
function headstone(m, f, x, y) {
  const rock = m.finish('stone', '#887f72', .29, .46), drop = .38;
  const body = (a, sections) => stoneRings(m, f, x + a, y, drop, rock, sections);
  body(0, [[.015, .036, .12, .105], [.32, .055, .157, .149], [.74, .105, .213, .186], [1.02, .166, .235, .206],
    [1.19, .239, .253, .256], [1.31, .238, .218, .219], [1.48, .187, .173, .149], [1.58, .226, .145, .108]]);
  for (const d of [-1, 1]) {
    body(d * .16, [[.94, .238, .04, .055], [1.08, .341, .074, .136], [1.23, .373, .09, .09], [1.324, .344, .053, .052]]);
    body(d * .085, [[1.39, .229, .052, .055], [1.51, .302, .082, .087], [1.581, .322, .063, .048]]);
  }
}

function approach(m, y) {
  terrace(m, [-7.78, 7.78, -5.29, 9.6], -.37, y, { cap: .157, floor: '#c3bba7', color: '#c4bdb0' });
  const front = face(0, 9.7, 0, 1);
  stairs(m, front, -2.46, 2.46, y, -.131, { count: 3, tread: .4, curb: .52 });
  for (const d of [-1, 1]) {
    const x = d * 5.43;
    stairs(m, front, x - 2.44, x + 2.44, y, -.13, { count: 3, tread: .4, curb: 0 });
    if (m.fine) headstone(m, front, d * 2.72, y + .206);
  }
  stairs(m, face(0, -5.39, 0, -1), -7.88, 7.88, y, .061, { count: 2, tread: .43, curb: 0 });
}

export function daehanmun(lib, place) {
  const m = new Mason(lib, place), y = .424;
  approach(m, y);
  hall(m, {
    y, pitch: .39, beasts: 7,
    levels: [{
      bays: [[4.72, 5.42, 4.72], [4.1, 4.1]], h: 4.82, r: .295, roundBase: true, lintelH: .51,
      exposed: true, coffer: 'bays', fill: ['o', 'o', 'a', 'a'], eave: 2.68, drop: .47,
      bracket: { height: 1.2, out: 1.1, tiers: 2, bands: 'flower', spine: true, between: [[3, 4], [2, 2]] },
    }],
    roof: { X: 11.06, Z: 7.47, rise: 4.86, ridgeLength: 9.9, curl: 1.51, sweep: .48, eagle: 1.05, crest: .71 },
  });
  threeGates(m, y, { half: 7.43, centre: 2.71, r: .295, top: 4.82, height: 3.71, roundBase: true, overhead: 4.34, open: 1.535 });
  plaque(m, face(0, 4.1, 0, 1), 0, y + 5.15, 1.37, 2.75, 1.08, '大漢門', { ink: '#e4b75d', board: '#2f2422', thick: .122 });
  return m.build('daehanmun');
}
