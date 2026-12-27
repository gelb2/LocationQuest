// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 중화문. 중화전과 같은 방향으로 놓고, 앞 석계 세 구간 중 어칸에만 답도와 석수를 둔다.
import { Mason, face } from '../mason.js';
import { hall, plaque, stairs, terrace } from './parts-palace.js';
import { threeGates, transom } from './gyeongbokgung.js';

function approach(m, y) {
  terrace(m, [-8.18, 8.18, -4.95, 4.95], -.49, y, { courses: 3, courseHeight: .24, cap: .18, floor: '#aaa8a0' });
  // 1915년 돌계단 너비 44척. 뜰은 서쪽에서 동쪽으로 약 24cm 낮아진다.
  const front = face(0, 5.05, 0, 1);
  for (const [a, b, ground] of [[-6.66, -2.73, .015], [2.73, 6.66, -.113]]) {
    stairs(m, front, a, b, y, ground, { count: 4, tread: .395, curb: .24, foot: .19 });
  }
  stairs(m, front, -2.47, 2.47, y, -.026, { count: 4, tread: .395, curb: .24, foot: .14, path: 1.81, guards: 'inner', carved: 'twin' });
  stairs(m, face(0, -5.05, 0, -1), -6.66, 6.66, y, -.107, { count: 4, tread: .38, curb: 0, foot: .18 });
}

export function junghwamun(lib, place) {
  const m = new Mason(lib, place), y = .79;
  approach(m, y);
  hall(m, {
    y, pitch: .382, beasts: 7,
    levels: [{
      bays: [[4.16, 5.02, 4.16], [3.42, 3.42]], h: 5.37, r: .273, roundBase: true, lintelH: .48,
      exposed: true, coffer: 'bays', fill: ['o', 'o', 'o', 'o'], eave: 2.64, drop: .424,
      bracket: { height: 1.27, out: 1.02, tiers: 2, spine: true, bands: 'flower', between: [[3, 4], [2, 2]] },
    }],
    roof: { X: 10.51, Z: 6.99, rise: 4.61, ridgeLength: 13.3, gableDepth: 7.24, curl: 1.33, sweep: .42, crest: .72, eagle: 1.04 },
  });
  // 앞뒤 기둥 사이의 고주 두 개에 문짝을 걸고, 문인방 위에 풍혈과 홍살을 짠다.
  threeGates(m, y, { half: 6.67, centre: 2.51, r: .273, top: 6.86, height: 3.68, roundBase: true, open: 1.536 });
  for (const [l, r, n] of [[-6.67, -2.51, 3], [-2.51, 2.51, 4], [2.51, 6.67, 3]]) {
    transom(m, l + .22, r - .22, y + 4.04, { count: n, height: 1.46, pitch: .415, painted: true, lining: true });
  }
  plaque(m, face(0, 3.42, 0, 1), 0, y + 5.86, 1.27, 2.75, 1.04, '中和門', { rim: '#74402f', board: '#382823', ink: '#e4b75d', thick: .111 });
  return m.build('junghwamun');
}
