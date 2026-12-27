// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// 생활관은 언덕 아래의 2층 건물이다. 2층까지 이어진 벽을 짧은 아랫지붕이 한 바퀴 돈다.
import { face } from '../mason.js';
import { tileRoofer } from './hanok-modern.js';
import { frameHouse } from './ihwa-timber-modern.js';
import { belt, stairs, wall, walls } from './parts-modern.js';

const x0 = 1.176, x1 = 12.604, z0 = -14.27, z1 = -.793;
const outer = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];

function roofs(m) {
  const trim = { paintedEdge: true, wood: '#e2dfd7', edge: '#fffef8', tile: '#84898d', roll: '#81878b', ridge: '#9ca1a4', curl: .18 };
  const high = tileRoofer(m, 6.44, 2.52, trim);
  const a = [-.51, -.41], b = [13.026, -.19], c = [12.94, -15.087], d = [-.51, -15.46];
  const p = [6.41, -6.31], q = [6.41, -9.65];
  high.pitch(a, b, p, p, { hip: true });
  high.pitch(b, c, p, q);
  high.pitch(c, d, q, q, { hip: true });
  high.pitch(d, a, q, p);
  high.crest(p, q, .096);
  const low = tileRoofer(m, 3.5, .864, trim);
  const eaves = [[-.82, .17], [13.52, .48], [13.52, -15.67], [-.82, -15.67]];
  const inner = [[1.346, -1.073], [12.5, -1.073], [12.5, -14.134], [1.346, -14.134]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    low.pitch(eaves[i], eaves[j], inner[i], inner[j], { hip: i % 2 === 0 });
  }
}

function glazing({ m, chalk, panel, wood }, f, a, b, windows) {
  const opts = { depth: .144, glass: '#565e60', frame: '#5b4f43', rooms: 'quiet' };
  const holes = windows.map(([u0, u1, y0, y1, door]) => ({
    u0, u1, y0, y1, door, pane: y0 > 4 ? 'upper' : 'lower', bars: [door ? 1 : 3, 0],
  }));
  wall(m, f, a, b, .46, 6.683, chalk, holes, opts);
  if (!m.fine) return;
  for (const { u0, u1, y0, y1, door } of holes) {
    for (const u of [u0, u1]) m.slab(f, u - .046, u + .046, y0 - .037, y1 + .046, -.132, .032, wood, 'flr');
    for (const y of [y0, y1]) m.slab(f, u0, u1, y - .049, y + .049, -.136, .038, panel, 'ftu');
    if (door) {
      const u = (u0 + u1) * .5;
      for (const h of [-.084, .084]) {
        m.slab(f, u + h - .011, u + h + .011, 1.68, 1.95, -.11, .026, panel, 'flrtu');
      }
    } else {
      for (let i = 1; i < 12; i++) {
        if (i % 3 === 0) continue;
        const u = u0 + (u1 - u0) * i / 12;
        m.slab(f, u - .009, u + .009, y0, y1, -.123, -.072, panel, 'f');
      }
    }
  }
}

export function ihwajangLivingHall(lib, place = {}) {
  const parts = frameHouse(lib, place);
  const { m, dark, chalk, stone } = parts;
  const south = face(0, z1, 0, 1), east = face(x1, 0, 1, 0), west = face(x0, 0, -1, 0);
  walls(m, outer, -2.84, .46, dark);
  belt(m, outer, .34, .523, .053, stone);
  glazing(parts, south, x0, x1, [
    [2.727, 5.348, 1.418, 3.018], [6.67, 8.162, .863, 3.048, true], [8.966, 11.574, 1.429, 3.074],
    [4.25, 6.62, 4.827, 6.1], [9.342, 11.619, 4.732, 6.019],
  ]);
  glazing(parts, east, -z1, -z0, [[2.27, 3.457, 4.808, 6.03], [7.96, 9.231, 4.808, 6.03]]);
  glazing(parts, west, z0, z1, [[-12.616, -9.925, .62, 2.217]]);
  wall(m, face(0, z0, 0, -1), -x1, -x0, .46, 6.683, chalk);
  m.floor(outer, 6.659, chalk);
  belt(m, outer, 3.213, 3.391, .207, stone);
  belt(m, outer, 6.165, 6.313, .191, stone);
  const drain = m.finish('metal-cassette', '#696158', .28, .47);
  m.slab(south, 8.691, 8.81, .38, 3.486, .014, .145, drain, 'flr');
  m.slab(south, 7.937, 8.105, 4.209, 6.458, .014, .145, drain, 'flr');
  m.slab(south, 5.424, 5.547, .38, 3.492, .014, .145, drain, 'flr');
  for (const z of [-9.788, -2.769]) m.slab(west, z - .056, z + .056, .388, 3.508, .007, .126, drain, 'flr');
  if (m.fine) {
    for (const h of [.6, 1.57, 2.69, 3.167, 4.588, 5.638]) {
      const u = h < 4 ? 8.75 : 8.02;
      m.slab(south, u - .113, u + .113, h, h + .066, -.017, .165, drain, 'flrtu');
    }
  }
  m.box(4.54, 9.48, -2.627, .47, -.876, .63, stone);
  stairs(m, south, 6.495, 8.36, .45, .864, 0, stone, { n: 3, tread: .289 });
  roofs(m);
  return m.build('Living Hall, Ihwajang');
}
