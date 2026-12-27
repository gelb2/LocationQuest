// 정본: [윤동주문학관](../../../../../../design/landmarks/MODERN-CANON.md#윤동주문학관)
// 창의문로를 따라 정면을 잡는다. 기단 앞은 오른쪽으로 낮아지고 뒤편 두 물탱크는 언덕 속으로 들어간다.
import { Mason } from '../mason.js';
import { belt, cover, edges, wall, walls } from './parts-modern.js';
import { entrance } from './yoon-door-modern.js';
import { terrace } from './yoon-slate-modern.js';

const office = [[0, 0], [2.875, .01], [2.95, -3.81], [.32, -4.618]];
const hall = [[2.875, .01], [3.145, .01], [3.145, .436], [16.2, .436], [13.693, -10.165],
  [7.88, -10.51], [7.45, -9.85], [8.38, -9.81], [8.05, -6.43], [2.28, -7.06], [2.22, -5.85],
  [3.12, -5.52], [2.95, -3.81]];
const well = [[-3.1, -11.25], [6.49, -7.85], [7.45, -9.85], [7.88, -10.51], [8.87, -12.86], [-1.06, -16.36]];

function corner(m, s) {
  const low = 1.119, high = 1.768;
  for (const { i, f, length } of edges(office)) {
    if (i === 0 || i === 3) {
      const a = i === 0 ? .041 : length - .789;
      const b = i === 0 ? 1.581 : length - .041;
      wall(m, f, 0, length, .111, 3.887, s.white,
        [{ u0: a, u1: b, y0: low, y1: high, bars: [i === 0 ? 1 : 0, 0] }],
        { depth: .098, frame: '#848783', glass: '#516668' });
      m.slab(f, a - .065, b + .082, low - .053, low + .012, -.027, .104, s.edge, 'flrtu');
      if (m.fine) m.slab(f, a - .061, b + .084, high - .001, high + .035, -.033, .103, s.edge, 'flrtu');
      if (m.fine && i === 0) m.slab(f, .427, .793, .803, .984, -.031, .026, s.iron, 'flrtu');
    } else if (i === 2) m.slab(f, 0, length, .11, 3.887, -.154, 0, s.white, 'f');
  }
  cover(m, office, 3.887, '#dbdedb');
  belt(m, office, 3.868, 3.983, .008, s.white, undefined, 3.887);
  belt(m, office, 3.98, 4.01, .033, s.edge);
}

// 열린 우물 옛 탱크 벽은 밖이 콘크리트, 안이 밝은 회벽이다. 북서쪽 짧은 덮개 위에는 잔디가 난다.
function courtyard(m, s) {
  const top = 5.124;
  for (const { i, f, length } of edges(well)) {
    // 시인채와 맞붙는 78cm 구간은 실내 쪽과 두겁만 남긴다.
    m.slab(f, -.019, length + .019, -.287, top, -.229, 0, s.outer, i === 2 ? 'lrt' : 'flrt');
    m.slab(f, .08, length - .08, .109, top + .016, -.296, -.175, s.white, 'bt');
    m.slab(f, -.015, length + .015, top - .015, top + .071, -.309, .014, s.white, 'fbt');
    if (!m.fine || i === 2) continue;
    for (let u = .61; u < length; u += 1.31) {
      m.slab(f, u, u + .019, .147, top - .05, -.032, .012, s.seam, 'f');
    }
  }
  m.floor(well, .135, s.dusk);
  const a = [[-.983, -16.16], [3.139, -14.711], [2.71, -13.588], [-2.875, -11.311]];
  m.floor(a, 5.089, s.grass);
  walls(m, a, 4.93, 5.088, s.outer);
  m.poly([a[0], a[1], a[2]].map(([x, z]) => [x, 4.93, z]), s.dusk, [0, -1, 0]);
  m.poly([a[0], a[2], a[3]].map(([x, z]) => [x, 4.93, z]), s.dusk, [0, -1, 0]);
}

export function yoonDongJuLiteratureMuseum(lib, place = {}) {
  const [x, y, z] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [x, y + (place.args?.level ?? 0), z] });
  const s = {
    white: m.finish('stucco', '#f4f1e9', .118, .193),
    edge: m.finish('metal-cassette', '#aeafa9', .24, .25),
    iron: m.finish('metal-cassette', '#343637', .21, .28),
    slate: m.finish('stone', '#454343', .6, .43),
    outer: m.finish('concrete', '#a79e87', .56, .48),
    seam: m.finish('concrete', '#847d6b', .51, .54),
    dusk: m.finish('concrete', '#6d6a5f', .39, .47),
    grass: m.finish('stucco', '#7c8957', .59, .56),
  };
  walls(m, office, -2.913, .122, s.slate);
  walls(m, hall, -2.921, .124, s.slate);
  corner(m, s);
  walls(m, hall, .11, 5.483, s.white, { skip: e => e.i === 2 });
  cover(m, hall, 5.483, '#e1e3e0');
  belt(m, hall, 5.45, 5.612, .006, s.white, undefined, 5.483);
  belt(m, hall, 5.61, 5.655, .027, s.edge);
  entrance(m, s);
  terrace(m, s);
  courtyard(m, s);
  return m.build('Yoon Dong-ju Literature Museum');
}
