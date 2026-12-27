// 정본: [덕수궁](../../../../../../design/landmarks/PALACES-CANON.md#덕수궁)
// 중화전. 건평과 기둥 굵기, 문과 창의 수, 돌계단 너비는 덕수궁원안의 1915년 조사표를 따랐다.
import { Mason, face } from '../mason.js';
import { hall, plaque, stairs, terrace } from './parts-palace.js';
import { ironBasin } from './courtyard-palace.js';

function platforms(m) {
  const lower = .94, upper = 1.68;
  terrace(m, [-20.32, 20.32, -20.6, 24.9], -.9, lower, { courses: 3 });
  terrace(m, [-16.86, 16.86, -17.38, 19.91], lower, upper, { courses: 2 });
  const ramp = { path: 2.04, curb: .35, guards: 'inner', carved: 'twin', tread: .407 };
  stairs(m, face(0, 25, 0, 1), -3.18, 3.18, lower, -.04, { ...ramp, count: 5 });
  stairs(m, face(0, 20.01, 0, 1), -3.18, 3.18, upper, lower, { ...ramp, count: 4 });
  stairs(m, face(0, -20.7, 0, -1), -1.36, 1.36, lower, .05, { count: 4, curb: .25 });
  stairs(m, face(0, -17.48, 0, -1), -1.36, 1.36, upper, lower, { count: 2, curb: .25, tread: .46 });
  for (const side of [-1, 1]) {
    // 동쪽 끝의 뜰이 서쪽보다 약 0.65m 낮다.
    stairs(m, face(20.42 * side, 0, side, 0), -1.2, 1.2, lower, side > 0 ? -.54 : .18, { count: 4, curb: .25 });
    stairs(m, face(16.96 * side, 0, side, 0), -1.32, 1.32, upper, lower, { count: 2, curb: .25, tread: .46 });
    for (const z of [-13.72, 14.36]) ironBasin(m, side * 15.5, upper, z);
  }
  return upper;
}

export function junghwajeon(lib, place) {
  const m = new Mason(lib, place), y = platforms(m);
  // 단층 정전이다. 어칸의 네 짝과 협칸의 세 짝은 문턱까지, 나머지 창은 머름 위까지 내린다.
  hall(m, {
    y, beasts: 10, pitch: .48,
    paint: { door: '#b88942', lattice: '#cfaa63', panel: '#416052', paper: '#cebfa3' },
    levels: [{
      bays: [[4.14, 4.36, 5.6, 4.36, 4.14], [4.2, 4.6, 4.6, 4.2]], h: 5.28, r: .273, cornerRadius: .303,
      solid: true, roundBase: true, fill: ['rgggr', 'rgggr', 'r', 'r'], leaves: [[3, 3, 4], [3, 3]], transom: .93,
      eave: 3.28, drop: .46, bracket: { height: 1.61, out: 1.23, tiers: 3, between: [[2, 2, 3], [2, 2]] },
    }],
    roof: { X: 16.53, Z: 13.55, rise: 7.59, ridgeLength: 22.7, gableDepth: 18.2, crest: .81, curl: 1.52, sweep: .54, eagle: 1.21, variant: 'curl' },
  });
  plaque(m, face(0, 8.8, 0, 1), 0, y + 5.93, 1.59, 3.25, 1.19, '中和殿', { board: '#2d2621', rim: '#8f3d31', ink: '#e4b75d' });
  return m.build('junghwajeon');
}
