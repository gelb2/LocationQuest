// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 경복궁의 전각과 행각. 전각은 원점이 평면의 가운데이고, 행각은 근정전 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { balustrade, cloister, hall, plaque, stairs, terrace } from './parts-palace.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

/** 근정전: 두 단 월대 위 중층 팔작지붕, 정면 5칸 측면 5칸, 다포. */
export function geunjeongjeon(lib, place) {
  const m = new Mason(lib, place), low = [-26.6, 26.6, -23.8, 32.4], high = [-22, 22, -19, 26.1], a = 1.35, b = 2.75, c = 3.55, s = 3.5;
  terrace(m, low, -1.4, a); terrace(m, high, a, b); terrace(m, [-17.4, 17.4, -12.9, 12.9], b, c, { cap: .28 });
  for (const [r, y] of [[low, a], [high, b]]) balustrade(m, [[-s - .4, r[3]], [r[0], r[3]], [r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [s + .4, r[3]]], y, { pitch: 3.2 });
  for (const [z, y1, y0] of [[32.5, a, -.4], [26.2, b, a]]) stairs(m, south(z), -s, s, y1, y0, { path: 1.6 });
  stairs(m, south(12.9), -2.6, 2.6, c, b);
  for (const [z, y1, y0] of [[-23.9, a, .5], [-19.1, b, a]]) stairs(m, north(z), -1.4, 1.4, y1, y0);
  hall(m, {
    y: c, beasts: 7, pitch: .58,
    levels: [
      { bays: [[5.2, 6.4, 6.9, 6.4, 5.2], [4.1, 4.2, 4.5, 4.2, 4.1]], h: 5.6, r: .36, fill: ['f', 'd', 'd', 'd'], transom: 1.1, leaves: 4, eave: 3.3, bracket: { height: 1.45, out: 1.35, tiers: 3, between: [[2, 2, 3], [2, 2, 2]] }, roof: { run: 6.6, rise: 3.3, curl: .9, sweep: .6 } },
      { bays: [[3.6, 6.4, 6.9, 6.4, 3.6], [2.4, 4.2, 4.5, 4.2, 2.4]], h: 2.5, r: .3, fill: ['w', 'w', 'w', 'w'], eave: 3.3, bracket: { height: 1.45, out: 1.35, tiers: 3, between: [[1, 2, 3], [1, 2, 2]] } },
    ],
    roof: { rise: 8.6, gable: .55, curl: 1, sweep: .6, eagle: 1.9, crest: 1 },
  });
  plaque(m, south(8.5), 0, 13.9, 1.5, 3.4, 1.25, '勤政殿');
  return m.build('geunjeongjeon');
}

/** 근정문: 중층 우진각지붕, 정면 3칸 측면 2칸, 다포. 칸마다 두짝 판문. */
export function geunjeongmun(lib, place) {
  const m = new Mason(lib, place), y = 1.05;
  terrace(m, [-9.1, 9.1, -5.3, 5.3], -1, y); for (const f of [south(5.4), north(-5.4)]) stairs(m, f, -7, 7, y, 0, { path: 1.6 });
  hall(m, {
    y, beasts: 7, pitch: .5,
    levels: [
      { bays: [[4.6, 5.4, 4.6], [3.5, 3.5]], h: 4.3, r: .28, fill: ['o', 'o', 'b', 'b'], eave: 2.2, bracket: { height: 1.15, out: 1, tiers: 2, between: [[2, 2], [2, 2]] }, roof: { run: 4.4, rise: 2.1, curl: .75, sweep: .45 } },
      { bays: [[3.6, 5.4, 3.6], [2.8, 2.8]], h: 1.75, r: .24, fill: ['w', 'w', 'w', 'w'], eave: 2.3, bracket: { height: 1.1, out: 1, tiers: 2, between: [[1, 2], [1, 1]] } },
    ],
    roof: { rise: 5.2, gable: 1, hip: .95, curl: .85, sweep: .45, eagle: 1.4, crest: .8 },
  });
  // 가운데 기둥 줄의 판문.
  if (m.fine) for (const [a, b] of [[-7, -2.98], [-2.42, 2.42], [2.98, 7]]) plankGate(m, a, b, y, y + 3.4);
  plaque(m, south(3), 0, 9.55, 1.35, 2.7, .95, '勤政門');
  return m.build('geunjeongmun');
}
export function plankGate(m, a, b, y0, y1, z = 0) { const f = south(z), w = (b - a) / 2; for (const k of [0, 1]) { m.leaf(f, [[a + w * k + .04, y0 + .15, 0], [a + w * (k + 1) - .04, y0 + .15, 0], [a + w * (k + 1) - .04, y1, 0], [a + w * k + .04, y1, 0]], '#7e3428', { rough: .8 }); for (const v of [.6, 1.7, 2.8]) m.leaf(f, [[a + w * k + .04, y0 + v, .05], [a + w * (k + 1) - .04, y0 + v, .05], [a + w * (k + 1) - .04, y0 + v + .14, .05], [a + w * k + .04, y0 + v + .14, .05]], '#5d6a62', { rough: .6 }); } m.leaf(f, [[a, y1, 0], [b, y1, 0], [b, y1 + .5, 0], [a, y1 + .5, 0]], '#3f7a68', { rough: .8 }); }

/** 근정전 서행각과 사정전·강녕전 서쪽 행각(융문루 포함). 좌표는 근정전 가운데가 원점이다. */
export function geunjeongWest(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-7.7, 88.9, -2.5], [-54.8, 88.9, -2.45], [-54.6, -40.9, -.1], [-5.4, -40.8, -.18]], { half: 4.85, h: 3.4, rise: 2.7, left: ['o', 'o', 'b'], right: ['bbs', 'b', 'psp'] });
  cloister(m, [[-59, 39.9, -1.55], [-65.7, 39.9, -1.55]], { half: 5.5, h: 3.9, rise: 3, left: 'd', right: 'd', closed: [false, true] });
  cloister(m, [[-49.6, -45.5, 0], [-49.6, -79.2, .6], [-5.9, -79.1, .5]], { half: 3.6, h: 2.9, rise: 2.1, bay: 3, left: ['sd', 'sdd'], right: ['b', 'dsd'], closed: [false, true] });
  cloister(m, [[-49.6, -82.5, .65], [-49.4, -121.7, 1.35]], { half: 3.1, h: 2.7, rise: 1.9, bay: 3, left: 'sd', right: 'b', closed: [false, true] });
  cloister(m, [[-55.1, -116, 1.25], [-55, -172.4, 2.1]], { half: 3.2, h: 2.7, rise: 1.9, bay: 3, left: 'sd', right: 'b' });
  return m.build('geunjeong-west');
}
/** 근정전 동행각과 사정전·강녕전 동쪽 행각(융무루 포함). */
export function geunjeongEast(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[7.7, 88.9, -2.2], [52.5, 89, -2.25], [53.4, -40.8, -.05], [5.4, -40.8, 0]], { half: 4.85, h: 3.4, rise: 2.7, left: ['bbs', 'b', 'psp'], right: ['o', 'o', 'b'] });
  cloister(m, [[57.4, 39.7, -1.45], [64.2, 39.7, -1.45]], { half: 5.3, h: 3.9, rise: 3, left: 'd', right: 'd', closed: [false, true] });
  cloister(m, [[50.4, -45.4, .1], [50.9, -79.1, .65], [7.4, -79, .75]], { half: 3.6, h: 2.9, rise: 2.1, bay: 3, left: ['b', 'dsd'], right: ['sd', 'sdd'], closed: [false, true] });
  cloister(m, [[51, -82.4, .7], [51.5, -125, 1.4]], { half: 3.5, h: 2.7, rise: 2, bay: 3, left: 'b', right: 'sd', closed: [false, true] });
  return m.build('geunjeong-east');
}
/** 사정문: 행각보다 솟은 맞배지붕, 정면 3칸. */
export function sajeongmun(lib, place) {
  const m = new Mason(lib, place), y = .75;
  terrace(m, [-5.6, 5.6, -4.6, 4.6], -.8, y); for (const f of [south(4.7), north(-4.7)]) stairs(m, f, -4.2, 4.2, y, 0, { curb: .3 });
  hall(m, { y, pitch: .5, levels: [{ bays: [[3.1, 3.4, 3.1], [3.3, 3.3]], h: 3.9, r: .22, fill: ['o', 'o', 's', 's'], eave: 1.4, bracket: { kind: 'ik', height: .6, out: .45, tiers: 2 } }], roof: { rise: 3.4, gable: 0, over: .85, curl: .15, sweep: .1, eagle: 0, crest: .6, down: .4 }, dragon: 0 });
  if (m.fine) for (const [a, b] of [[-4.6, -1.9], [-1.5, 1.5], [1.9, 4.6]]) plankGate(m, a, b, y, y + 3);
  plaque(m, south(3.3), 0, y + 3.75, .5, 1.9, .7, '思政門');
  return m.build('sajeongmun');
}
