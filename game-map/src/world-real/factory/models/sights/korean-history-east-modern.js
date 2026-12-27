// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
// 설계 사진에서 본 동쪽 주차장 쪽 외벽. 저층 돌벽, 반투명한 전시실, 옥상 화단을 분리한다.
import { face } from '../mason.js';
import { wall } from './parts-modern.js';

const back = face(62.84, -46.171, .02625, -.999655);
const side = face(63.26, -23.02, 1, 0);
const tower = face(48.51, -32.91, 1, 0);
const rail = { rough: .2, metal: .3, glow: -.1 };

function fence(m, f, a, b, y, rim) {
  if (!m.fine) return;
  m.slab(f, a, b, y + .839, y + .911, -.207, -.034, rim, 'flrt');
  const n = Math.floor((b - a) / 1.48);
  for (let j = 0; j <= n; j++) {
    const u = a + (b - a) * j / n;
    m.slab(f, u - .033, u + .033, y - .051, y + .85, -.184, -.069, rim, 'flr');
  }
}

export function easternWall(m, base, pale, strip) {
  const cuts = [[1.54, 9.72], [13.64, 19.47], [21.58, 30.1]];
  const holes = cuts.map(([u, v]) => ({ u0: u, u1: v, y0: 4.933, y1: 6.11, bars: [3, 0] }));
  for (const [u, v] of [[2.64, 4.84], [6.78, 9.607], [14.94, 18.36]]) {
    holes.push({ u0: u, u1: v, y0: .077, y1: 4.192, door: true, bars: [1, 1] });
  }
  wall(m, back, -.035, 47.71, -1.74, 8.068, base, holes, { glass: '#353a3b', frame: '#8e8981', depth: .203 });
  m.slab(back, -.035, 47.71, -1.74, 8.068, -.728, 0, base, 'lrt');
  const end = [[.34, 4.55, 3.83, 6.18], [13.53, 21.21, 4.95, 6.14]].map(([u0, u1, y0, y1]) => ({ u0, u1, y0, y1, bars: [3, 0] }));
  for (let i = 0; i < 3; i++) end.push({ u0: 10.599 + 1.731 * i, u1: 11.481 + 1.731 * i, y0: .63, y1: 3.74, bars: [0, 1] });
  wall(m, side, 0, 23.284, -1.81, 8.065, base, end, { glass: '#354346', frame: '#999993', depth: .186 });
  m.slab(side, 0, 23.284, -1.81, 8.065, -.538, 0, base, 'lrt');
  m.slab(back, .14, 47.502, 4.335, 4.52, -.019, .092, strip, 'flrtu');
  for (let j = 0; j <= 3; j++) {
    const y = j === 3 ? 16.733 : 8.031 + j * 2.91;
    m.slab(tower, -.28, 13.596, y, y + .169, -.958, .24, pale, 'flrtu');
    m.slab(back, 14.91, 47.699, y, y + .17, -1.578, .311, pale, 'flrtu');
    if (j === 3) continue;
    for (const [f, a, b] of [[tower, .016, 13.18], [back, 15.107, 47.35]]) {
      m.slab(f, a, b, y + .17, y + 2.917, f === tower ? -.47 : -.869, .016, pale, 'lr');
      m.leaf(f, [[a, y + .162, .02], [b, y + .162, .02], [b, y + 2.922, .02], [a, y + 2.922, .02]], '#9eb7ba', rail);
      if (m.fine) for (let x = a; x < b; x += .823) m.slab(f, x, x + .067, y + .16, y + 2.922, .006, .155, pale, 'flr');
    }
  }
  fence(m, tower, .14, 13.167, 16.905, strip);
  fence(m, back, 15.232, 47.367, 16.902, strip);
  fence(m, side, .421, 22.991, 8.102, strip);
  const planting = m.finish('panel', '#687650', .39, .21);
  for (let i = 0; i < 3; i++) {
    const z = -38.297 + i * 1.553;
    m.box(17.02, 45.42, 16.952, 17.13 + i * .081, z, z + .81, planting);
  }
  m.box(48.32, 62.43, 7.966, 8.119, -44.99, -24.538, planting);
}
