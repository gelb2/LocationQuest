// 정본: [세운전자상가](../../../../../../design/landmarks/MODERN-CANON.md#세운전자상가)
// 아래층을 비워 청계천에서 안쪽 계단실과 보가 보인다.
import { face } from '../mason.js';
import { holesAt, metal, opening, wall } from './parts-modern.js';
import { address, south } from './sewoon-shops-modern.js';

const glass = '#718389', steel = '#d4d4c7', ink = '#706956';
const pane = { rough: .14, metal: .3, glow: -.021 };

function lab(m, s) {
  const f = face(20.91, -107.53, 0, -1);
  const axes = [-14.56, -4.847, 4.847, 14.56];
  // 3층을 지나는 가로 보와 그 위의 가로창 세 칸.
  m.slab(f, -14.8, 14.8, 13.81, 14.34, -8.84, 0, s.rim, 'flru');
  m.slab(f, -14.68, 14.68, 14.25, 19.61, -8.84, -.29, s.concrete, 'lr');
  m.slab(f, -14.8, 14.8, 19.48, 19.81, -8.84, 0, s.rim, 'flrt');
  // 양쪽 실 사이 천장이 낮아지는 중앙부.
  m.slab(f, -14.71, 14.71, 14.26, 19.52, -.23, -.021, s.rim, 'lr');
  const row = holesAt([-9.7, 0, 9.7], [{ w: 9.11, y0: 16.124, y1: 17.354, bars: [0, 0], pane: 'lab' }]);
  wall(m, f, -14.78, 14.78, 14.327, 19.5, s.rim, row, { depth: .157, glass, frame: steel });
  for (const [i, u] of axes.entries()) {
    const r = i === 0 || i === 3 ? .244 : .273;
    m.slab(f, u - r, u + r, 8.02, 19.836, -.414, .119, s.rim, m.fine ? 'flrt' : 'flr');
    m.slab(f, u - r, u + r, 13.41, 13.89, -8.79, -.399, s.rim, 'lru');
  }
  if (!m.fine) return;
  for (const y of [15.415, 18.979]) m.slab(f, -14.55, 14.55, y, y + .116, -.066, .066, s.curb, 'fu');
  for (const c of [-9.7, 0, 9.7]) {
    for (let i = -4; i <= 4; i++) {
      const u = c + i * 1.112;
      m.bar(f, u, 16.738, -.06, [i % 2 ? .05 : .115, 1.25, .096], steel, metal);
    }
    for (const d of [-1, 1]) {
      const u = c + d * 1.57;
      m.slab(f, u - .183, u + .183, 13.528, 13.835, -8.65, -.277, s.concrete, 'flru');
    }
  }
  m.slab(f, -2.559, 2.559, 17.365, 19.799, -.028, .108, s.concrete, 'flrt');
  for (const [label, y, size] of [['세운상가', 18.345, 1.102], ['SEWOON PLAZA', 17.565, .493]]) {
    address(m, f, label, .058, y - .037, .134, size, '#716c5f', .172);
    address(m, f, label, 0, y, .18, size, '#fffbee', .148, true);
  }
  address(m, f, 'FAB LAB SEOUL', -9.66, 17.886, .12, .413, ink, .112);
  address(m, f, 'INSTITUTE', 11.32, 17.884, .12, .314, ink, .095);
}

function upper(m, s) {
  const f = face(20.91, -100.2, 0, -1);
  m.slab(f, -9.868, 9.868, 19.733, 30.82, -3.71, -.006, s.concrete, 'lrt');
  const holes = holesAt([-3.16, 3.16], [{ w: 2.14, y0: 21.727, y1: 22.978, bars: [1, 0] },
    { w: 2.14, y0: 24.891, y1: 26.115, bars: [1, 0] }]);
  holes.push(...holesAt([8.18], [{ w: 1.791, y0: 21.573, y1: 23.121, bars: [2, 0] },
    { w: 1.791, y0: 24.852, y1: 26.189, bars: [1, 0] }]));
  holes.push(...holesAt([-3.16], [{ w: 2.14, y0: 28.171, y1: 29.207, bars: [1, 0] }]));
  holes.push(...holesAt([3.16], [{ w: 2.14, y0: 29.468, y1: 30.223, bars: [1, 0] }]));
  wall(m, f, -9.868, 9.868, 19.733, 30.817, s.sand, holes, { glass: '#445254', frame: '#8b887c' });
  const back = face(20.91, -96.49, 0, 1);
  m.slab(back, -9.868, 9.868, 26.58, 30.82, -.02, 0, s.concrete, 'f');
  const wallEnd = face(20.91, -98.93, 0, -1);
  for (const d of [-1, 1]) {
    const u = d * 11.858;
    for (const y of [21.302, 23.606]) {
      m.slab(wallEnd, u - 1.79, u + 1.79, y, y + 1.766, -.04, .033, s.vent, 'f');
      if (!m.fine) continue;
      for (let j = -7; j <= 7; j++) {
        const x = u + j * .232;
        m.slab(wallEnd, x - .027, x + .026, y, y + 1.766, .025, .057, s.clay, 'f');
      }
    }
  }
  const centre = face(20.91, -102.74, 0, -1);
  m.slab(centre, -2.23, 2.23, 8.05, 31.14, -2.782, 0, s.ochre, 'flrt');
  m.slab(centre, -1.439, 1.439, 8.122, 13.904, -.026, .078, s.rim, 'flr');
  for (const d of [-1, 1]) {
    const c = 1.846 * d;
    m.slab(centre, c - .262, c + .262, 8.08, 31.11, -.05, .037, s.vent, 'f');
    m.slab(centre, d * 2.149 - .099, d * 2.149 + .099, 8.07, 31.529, -.342, .14, s.sand, 'flrt');
    if (!m.fine) continue;
    const band = (y, mat) => m.slab(centre, c - .319, c + .319, y, y + .109, .009, .168, mat, 'fu');
    for (let i = 0; i < 12; i++) band(8.47 + i * .426, s.rim);
    for (let i = 0; i < 22; i++) band(19.51 + i * .535, s.ochre);
    for (const u of [d * 1.49, d * 2.069]) m.slab(centre, u - .043, u + .043, 19.8, 31.16, .024, .188, s.ochre, 'flr');
  }
  if (!m.fine) return;
  for (const y of [22.928, 26.228, 29.41]) m.slab(f, -9.868, 9.868, y, y + .051, -.026, .048, s.curb, 'fu');
  for (let i = 0; i < 5; i++) {
    const y = 20.36 + i * 2.34;
    m.slab(centre, -1.505, 1.505, y, y + .047, -.027, .048, s.vent, 'fu');
  }
  m.slab(f, 7.86, 8.633, 24.302, 24.934, -.038, .723, s.rim, 'flrtu');
  for (let i = 0; i < 6; i++) m.slab(f, 7.93, 8.566, 24.369 + i * .083, 24.412 + i * .083, .701, .741, s.vent, 'f');
}

export function gallery(m, s) {
  lab(m, s);
  upper(m, s);
  const rear = face(20.91, -98.93, 0, -1);
  for (const x of [-12.364, -7.831, 7.831, 12.364]) {
    m.leaf(rear, opening(x - 1.33, x + 1.33, 9.11, 11.87).map(p => [...p, .082]), glass, pane);
    if (m.fine) m.bar(rear, x, 10.45, .103, [.099, 2.76, .078], steel, metal);
  }
  if (m.fine) {
    const pos = (u, y) => m.place(m.on(south, u, y, -4.518));
    const line = [pos(2.22, 13.777), pos(2.97, 13.094), pos(3.582, 12.933), pos(4.04, 13.238), pos(4.784, 13.772)];
    for (let i = 1; i < line.length; i++) m.parts.bar(line[i - 1], line[i], .066, '#2c3334', { sides: 6, ...metal });
  }
}
