// 정본: [대한의원 본관](../../../../../../design/landmarks/MODERN-CANON.md#대한의원-본관)
// 남쪽에서 볼 때 왼쪽은 서쪽이다. 1층 진료실과 양끝 박공 아래 창의 높이가 다르다.
import { Mason, face } from '../mason.js';
import { belt, cover, dome, drum, edges, hipRoof, holesAt, metal, opening, pediment, wall } from './parts-modern.js';
import { hospitalClock, finial, taegeuk } from './daehan-clock-modern.js';
import { cellar, wedges } from './daehan-court-modern.js';
import { carriagePorch } from './daehan-entry-modern.js';

const body = [[46.19, -15.81], [46.26, -.15], [37.92, 0], [37.81, -1.83], [29.85, -1.76], [29.83, -.98], [16.58, -.77], [16.5, -1.71], [8.94, -1.72], [8.59, -.03], [.23, -.01], [0, -15.66]];
const first = .816, second = 6.1, landing = 10.688, peak = 13.4;
const tone = '#6f6a65', copper = '#554a40';
const windows = { glass: '#697276', frame: '#c2beb4', depth: .275 };

function lintel(m, f, hole, s) {
  const { u0, u1, y0, y1, arch } = hole;
  if (!m.fine) return;
  if (arch) {
    wedges(m, f, hole, s);
  } else if (y0 > second) {
    m.slab(f, u0 - .3, u1 + .3, y1 + .158, y1 + .292, 0, .218, s.trim, 'flrtu');
    m.slab(f, u0 - .247, u1 + .247, y1 - .02, y1 + .157, -.06, .142, s.curb, 'flrtu');
    for (const u of [u0 - .122, u1 + .122]) {
      m.slab(f, u - .097, u + .097, y1 - .365, y1, 0, .103, s.trim, 'flru');
      m.slab(f, u - .109, u + .109, y1 - .114, y1, .076, .157, s.ochre, 'flru');
    }
  } else m.slab(f, u0 - .131, u1 + .131, y1, y1 + .21, -.07, .119, s.trim, 'flrtu');
}

function doubleWindow(m, f, length, s) {
  const c = length / 2;
  const holes = holesAt([c - .64, c + .64], [
    { w: 1.04, y0: 2.006, y1: 5.002, arch: .176, bars: [1, 3] },
    { w: 1.04, y0: 7.37, y1: 9.512, bars: [1, 2] },
  ]);
  holes.push(...holesAt([c - 2.61, c + 2.61], [{ w: .554, y0: 2.004, y1: 3.967, bars: [0, 1] }]));
  wall(m, f, 0, length, -1.57, landing, s.brick, holes, windows);
  m.slab(f, c - 1.48, c + 1.48, 9.52, 9.74, -.03, .22, s.trim, m.fine ? 'flrtu' : 'f');
  m.slab(f, c - 1.17, c + 1.17, 7.19, 7.37, -.03, .17, s.trim, m.fine ? 'flrtu' : 'f');
  for (const sign of [-1, 1]) {
    const u = c + 2.53 * sign;
    m.slab(f, u - .363, u + .363, 5.37, 11.53, 0, .35, s.brick, 'flrt');
    m.slab(f, u - .406, u + .406, 11.53, 12.12, 0, .414, s.trim, m.fine ? 'flrtu' : 'f');
    if (!m.fine) continue;
    m.slab(f, u - .38, u + .38, 5.22, 6.08, -.04, .393, s.curb, 'flrtu');
    for (const h of [10.12, 10.53, 11.41, 11.73]) m.slab(f, u - .401, u + .401, h, h + .103, -.03, .4, s.trim, 'flrtu');
  }
  if (!m.fine) return;
  for (const hole of holes) if (hole.y0 < second) lintel(m, f, hole, s);
  const arch = r => Array.from({ length: 15 }, (_, i) => [c - r * Math.cos(i * Math.PI / 14), 9.71 + r * Math.sin(i * Math.PI / 14)]);
  m.band(f, arch(.39), .179, arch(.579), .179, s.trim);
  m.edge(f, arch(.58), 0, .18, s.ochre, false, false);
  for (const d of [-1.21, 0, 1.21]) m.slab(f, c + d - .129, c + d + .129, 9.16, 9.53, .012, .15, s.trim, 'flru');
  m.slab(f, c - .128, c + .128, 10, 10.67, 0, .26, s.trim, 'flrtu');
}

// 북쪽은 지상층 현관의 중심과 탑의 중심이 58cm 어긋난다.
function northEntrance(m, f, length, holes, s) {
  const c = length - 23.82, w = '#935347';
  holes.push(...holesAt([39.18, 36.81, 34, 31.2, 28.89, 18.61, 16.33, 13.4].map(x => length - x), [
    { w: .94, y0: 1.61, y1: 4.18, arch: .118, bars: [1, 3] },
  ]));
  holes.push({ u0: c - 2.05, u1: c + 2.05, y0: .819, y1: 3.59, door: true, bars: [0, 0] });
  m.slab(f, c - 2.29, c + 2.29, -1.52, .829, -.05, 2.23, s.curb, 'flrt');
  const curve = (i, h, d) => {
    const a = (i / (m.fine ? 16 : 4) - .5) * Math.PI;
    return [c + 1.72 * Math.sin(a), 3.924 + .949 * Math.cos(a) + h, d];
  };
  const canopy = m.finish('metal-cassette', w, .43, .56);
  for (let i = 0; i < (m.fine ? 16 : 4); i++) {
    const path = h => [curve(i, h, -.04), curve(i + 1, h, -.04), curve(i + 1, h, 2.03), curve(i, h, 2.03)];
    m.sheet(f, path(.092), canopy, [0, 1, 0]);
    m.sheet(f, path(0), s.trim, [0, -1, 0]);
    if (!m.fine) continue;
    m.sheet(f, [curve(i, .092, 2.03), curve(i + 1, .092, 2.03), curve(i + 1, 0, 2.03), curve(i, 0, 2.03)], canopy, [0, 0, 1]);
  }
  for (const k of [-1, 1]) {
    const a = c + k * 1.76;
    m.slab(f, a - .46, a + .46, 3.92, 4.026, -.028, 2.03, canopy, 'ftulr');
    m.bar(f, a, 2.385, 1.85, [.123, 3.14, .123], w, metal);
    if (!m.fine) continue;
    const b = c + k * 2.67;
    m.bar(f, b, 1.43, 1.103, [.91, 1.54, .109], '#423a2a', metal);
    for (const y of [1.21, 1.49, 1.77, 1.97]) m.bar(f, b, y, 1.17, [.741, .026, .027], '#bea782', metal);
  }
  if (!m.fine) return;
  for (const i of [4, 8, 12]) {
    const [u, y] = curve(i, 0, 0);
    m.slab(f, u - .039, u + .039, y - .089, y + .04, -.017, 2.033, canopy, 'flru');
  }
  const panel = (a, b, y, h, ink, d) => m.leaf(f, opening(c + a, c + b, y, h).map(p => [...p, d]), ink, metal);
  for (const u of [-1.973, -1.1, 0, 1.1, 1.973]) panel(u - .063, u + .063, .825, 3.591, '#29292a', -.058);
  for (const h of [.86, 2.968, 3.476]) panel(-2.05, 2.05, h - .083, h + .085, '#242324', -.034);
  panel(-1.05, 1.05, 1.72, 1.861, '#25272a', -.053);
  panel(-1.028, 1.028, 3.056, 3.39, '#d9b98e', -.074);
}

function longWalls(m, s) {
  const rearCentres = [3.47, 5.79, 8.29, 10.89, 13.59, 16.34, 18.67, 22.14, 25.72, 28.48, 31.78, 34.59, 37.38, 39.85, 42.43, 44.87];
  for (const { f, length, i } of edges(body)) {
    if (i === 1 || i === 9) {
      doubleWindow(m, f, length, s);
      continue;
    }
    let holes = [];
    if (i === 3 || i === 7) {
      const centres = [1, 3, 5, 7].map(t => length * t / 8);
      holes = holesAt(centres, [{ w: .912, y0: 1.738, y1: 4.355, arch: .134, bars: [1, 3] },
        { w: .989, y0: 7.144, y1: 9.286, bars: [1, 2] }]);
      for (const h of holes) lintel(m, f, h, s);
    } else if (i === 0 || i === 10) {
      const east = i === 0;
      const centres = east ? [1.45, 3.44, 5.39, 8.62, 11.05, 13.64] : [1.66, 3.97, 6.56, 9.86, 11.92, 14.04];
      holes = holesAt(centres, [{ w: .931, y0: 7.12, y1: 9.262, bars: [1, 2] }]);
      if (east) {
        holes.push(...holesAt(centres.slice(0, 3), [{ w: .954, y0: .947, y1: 4.21, arch: .173, bars: [1, 3] }]));
        cellar(m, f, 0, 7.79, [], s);
      }
      for (const h of holes) lintel(m, f, h, s);
      if (m.fine) {
        const u = east ? 7.25 : 8.48;
        m.bar(f, u, 5.548, .237, [.12, 10.164, .119], '#584333', metal);
      }
    } else if (i === 11) {
      holes = holesAt(rearCentres.map(x => length - x), [{ w: .869, y0: 6.58, y1: 8.722, bars: [1, 2] }]);
      northEntrance(m, f, length, holes, s);
      if (m.fine) {
        for (const h of holes) if (!h.door) m.slab(f, h.u0 - .105, h.u1 + .105, h.y0 - .115, h.y0 + .018, -.18, .133, s.trim, 'flrt');
        for (const x of [1.76, 8.65, 13.85, 19.27, 25.47, 30.82, 36.15, 43.76]) {
          m.bar(f, x, 5.69, .203, [.094, 10.11, .109], '#564239', metal);
        }
      }
    } else if (i === 5) {
      for (const u of [2.1, length - 2.1]) {
        holes.push({ u0: u - .412, u1: u + .412, y0: 6.32, y1: 7.719, bars: [1, 1] });
        holes.push(...holesAt([u - .239, u + .239], [{ w: .315, y0: 9.216, y1: 10.02, bars: [0, 0] }]));
        pediment(m, f, u - .632, u + .632, 7.72, .363, s.trim, { out: .122, inner: s.brick, thick: .087 });
        m.slab(f, u - .56, u + .56, 9.087, 9.216, -.05, .126, s.trim, m.fine ? 'flrtu' : 'f');
      }
      if (!m.fine) holes.push({ u0: 5.5, u1: 7.78, y0: .84, y1: 4.21, door: true });
    }
    wall(m, f, 0, length, -1.57, landing, s.brick, holes, windows);
  }
  belt(m, body, -1.57, first, .23, s.curb);
  belt(m, body, second - .213, second, .16, s.trim, e => e.i === 11);
  belt(m, body, landing - .29, landing, .256, s.copper);
  if (!m.fine) return;
  belt(m, body, first, first + .115, .28, s.trim);
  for (const y of [second - .297, second - .11, 10.04, 10.331]) belt(m, body, y, y + .068, .216, s.trim, e => e.i === 11 && y < 7);
}

function eaves(m, s) {
  cover(m, body, landing, tone);
  hipRoof(m, .2, 46.2, -15.75, -1.73, landing, peak - landing, tone, { material: metal, over: .27, run: 7.22 });
  for (const x of [.22, 37.86]) {
    const f = face(x, -.01, 0, 1);
    hipRoof(m, x, x + 8.4, -8.43, -.17, landing, 1.96, tone, { material: metal, along: 'z', gable: true, end: s.brick, over: .16 });
    m.plate(f, [[0, landing], [8.4, landing], [8.4, 11.4], [6.31, 11.4], [4.2, 12.702], [2.09, 11.4], [0, 11.4]], [], .069, s.brick, { rim: .33, back: true });
    const line = [[0, 11.41], [2.08, 11.41], [4.2, 12.721], [6.32, 11.41], [8.4, 11.41]];
    m.band(f, line, .14, line.map(([u, y]) => [u, y + .144]), .14, s.trim);
    if (!m.fine) continue;
    m.edge(f, line.map(([u, y]) => [u, y + .144]), -.55, .14, s.copper, false, false);
    for (const sign of [-1, 1]) {
      const a = 4.2 + sign * 1.1;
      m.slab(f, a - .62, a + .62, 11.53, 11.66, -.07, .166, s.copper, 'flrtu');
    }
    m.slab(f, 3.914, 4.486, 10.456, 11.033, 0, .133, s.ochre, 'flrt');
    m.slab(f, 3.78, 4.62, 10.989, 11.132, 0, .19, s.trim, 'flrtu');
    finial(m, x + 4.2, -.109, 12.821, s.copper, 1.1);
  }
  for (const x of [7.26, 39.25]) {
    const z = -8.74;
    m.box(x - .364, x + .364, 12.88, 14.198, z - .36, z + .36, s.copper);
    if (!m.fine) continue;
    m.box(x - .432, x + .432, 14.18, 14.26, z - .45, z + .45, s.edge, 'fblrtu');
    dome(m, x, z, .389, 14.26, .276, copper, { sides: 10, rings: 3 });
    drum(m, x, z, .058, 0, 14.49, 14.915, s.copper, { sides: 6 });
    for (const { f } of edges([[x - .364, z - .36], [x + .364, z - .36], [x + .364, z + .36], [x - .364, z + .36]])) {
      for (let i = 0; i < 4; i++) {
        const y = 13.712 + i * .084;
        m.slab(f, .16, .57, y, y + .036, -.01, .04, s.edge, 'fu');
      }
    }
  }
  if (!m.fine) return;
  for (let i = 0; i <= 50; i++) {
    const x = 7.15 + .6398 * i;
    for (const z of [-16.02, -1.46]) m.parts.bar(m.place([x, peak + .018, -8.74]), m.place([x, landing + .019, z]), .035, '#353435', { ...metal, sides: 4 });
  }
  const f = face(23.24, -.622, 0, 1);
  for (const sign of [-1, 1]) {
    const u = sign * 4.13, a = sign * 3.047, b = sign * 6.67;
    m.slab(f, Math.min(a, b), Math.max(a, b), landing, 11.298, -.71, .029, s.copper, 'flrt');
    const profile = [[u - 1.04 * sign, 11.22], [u - .68 * sign, 11.853], [u - .39 * sign, 11.94], [u, 11.71], [u + .68 * sign, 11.22]];
    m.plate(f, profile, [], .131, s.copper, { rim: .42, back: true });
    taegeuk(m, f, u - .439 * sign, 11.542, .145, .242);
  }
}

export function daehanHospital(lib, place) {
  const m = new Mason(lib, place);
  const s = {
    brick: m.finish('brick', '#ac6047', .35, .47), trim: m.finish('stone', '#d4cbb9', .27, .38),
    curb: m.finish('stone-large', '#9c9284', .41, .45), ochre: m.finish('stone', '#c2ab83', .42, .4),
    copper: m.finish('metal-cassette', copper, .41, .43), cream: m.finish('stucco', '#f4ecda', .3, .27),
    edge: m.finish('metal-cassette', '#352d29', .44, .46),
  };
  longWalls(m, s);
  eaves(m, s);
  hospitalClock(m, s);
  carriagePorch(m, s);
  return m.build('daehan-hospital');
}
