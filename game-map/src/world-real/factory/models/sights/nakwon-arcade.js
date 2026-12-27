// 정본: [낙원상가](../../../../../../design/landmarks/MODERN-CANON.md#낙원상가)
// 1층에서 삼일대로 두 줄과 인사동5길, 돈화문로11길이 만난다. 상가층과 주거층을 따로 올린다.
import { ShapeUtils, Vector2 } from 'three';
import { Mason } from '../mason.js';
import { musicEntry } from './nakwon-east-modern.js';
import { ends } from './nakwon-front-modern.js';
import { flats } from './nakwon-apartment-modern.js';
import { studios } from './nakwon-underpass-modern.js';
import { belt, cover, hipRoof, metal, skylight, walls, wing } from './parts-modern.js';

const shops = [[63.96, -116.49], [72.86, -100.91], [74.39, -100.68], [73.99, -98.77], [75.74, -98.29], [92.69, -69.03], [89.03, -53.81], [58.9, -61.57], [57.93, -58.23], [55.35, -57.66], [48.78, -54.51], [46.6, -52.87], [42.29, -53.86], [38.93, -36.17], [38.5, -35.95], [33.59, -15.09], [33.89, -14.92], [30.13, 0], [22.86, -1.48], [22.26, -.2], [7.4, -3.59], [7.03, -5.21], [0, -6.88], [3.41, -21.99], [3.98, -22.03], [8.72, -42.65], [8.5, -43.08], [11.88, -57.77], [16.97, -85.89], [17.52, -88.21], [22.97, -111.61], [24.81, -111.18], [26.04, -118.03], [26.72, -124.09], [16.61, -158.03], [44.81, -167.31], [56.06, -133.53]];
const cinema = [[.35, -6.95], [30.02, -.29], [39.88, -42.09], [9.87, -48.84]];
const north = [[15.1, -75.8], [26.72, -124.09], [16.61, -158.03], [44.81, -167.31], [56.06, -133.53], [63.96, -116.49], [92.69, -69.03], [89.03, -53.81], [58.9, -61.57], [46.6, -52.87], [42.29, -53.86], [44.8, -68.77]];
const open = 6.45;
const support = [
  [[2.45, -10.65], [12.97, -56.89], 6],
  [[16.1, -73.95], [27.89, -119.27], 6],
  [[26.74, -127.43], [19.1, -153.17], 4],
  [[54.82, -134], [53.41, -138.26], 1],
  [[64.62, -112.64], [89.98, -69.39], 6],
  [[55.65, -67.41], [89.07, -61.16], 4],
  [[30.01, -3.85], [30.81, -6.54], 1],
];

// 지붕의 중정과 상가 밑면. 눈에 보이는 쪽이 위인지 아래인지에 맞춰 면을 돌린다.
function deck(m, ring, holes, y, stone, side) {
  const pts = [ring, ...holes].flat();
  const [edge, ...inside] = [ring, ...holes].map(loop => loop.map(([x, z]) => new Vector2(x, z)));
  for (const tri of ShapeUtils.triangulateShape(edge, inside)) {
    m.poly(tri.map(i => [pts[i][0], y, pts[i][1]]), stone, [0, side, 0]);
  }
}

// 모서리를 따라 간격을 나누며 교차로에서 기둥 줄을 끊는다.
function ground(m, concrete, shoe) {
  deck(m, shops, [], open, concrete, -1);
  for (const [[a, b], [c, d], n] of support) for (let j = 0; j <= n; j++) {
    const x = a + (c - a) * j / n, z = b + (d - b) * j / n;
    const size = r => [x - r, x + r, z - r, z + r];
    m.block(size(.42), -1.53, size(.42), open, concrete);
    if (m.fine) {
      m.block(size(.58), -1.53, size(.54), .81, shoe, 'fblrt');
      m.block(size(.42), open - .93, size(.73), open, concrete);
    }
  }
}

function apartments(m, pale, edge) {
  const u = new Mason(m.lib, { at: m.place([15.04, 0, -76.76]), turn: Math.atan2(m.sin, m.cos) - .226, fine: m.fine, wall: m.wall, parts: m.parts });
  const box = (x, z, w, d) => [[x, z], [x + w, z], [x + w, z - d], [x, z - d]];
  const side = box(0, 0, 52.8, 31);
  deck(u, side, [], 17.58, pale, -1);
  // 윗층 벽이 같은 윤곽에서 이어져 띠 뒤에 또 벽을 두지 않는다.
  walls(u, side, 17.58, 21, pale);
  belt(u, side, 20.9, 21.16, .12, edge);
  const court = box(13.1, -12.67, 16.98, 6.31);
  walls(u, side, 21, 49.37, pale, { skip: e => e.i === 0 });
  flats(u, pale, edge);
  belt(u, side, 49.34, 49.89, .13, edge, undefined, 49.37);
  deck(u, side, [court], 49.37, edge, 1);
  // 중정 벽은 안쪽을 향한다.
  for (let i = 0; i < 4; i++) {
    const [x, z] = court[i], [s, t] = court[(i + 1) % 4];
    u.poly([[x, 29.52, z], [s, 29.52, t], [s, 49.37, t], [x, 49.37, z]], pale, [t - z, 0, x - s]);
  }
  cover(u, court, 29.52, '#8d8371');
  // 9층부터 가운데가 뚫려 있고 옥상에는 길쭉한 유리 지붕이 걸쳐 있다.
  const head = box(29.91, -8.21, 12.9, 13.18);
  wing(u, head, 49.33, 52.21, pale, '#b4afa1', { cap: edge, lip: .22 });
  wing(u, box(30.19, -8.49, 12.31, 12.75), 52.17, 55.1, pale, '#bdbbae', { cap: edge, lip: .32 });
  skylight(u, 13.1, 30.08, -18.98, -12.67, 49.31, 49.83, edge, { nx: 10, nz: 3, slope: .59, color: '#798684' });
  u.box(8.8, 13.34, 49.29, 50.22, -17.7, -13.9, edge);
}

export function nakwonArcade(lib, place = {}) {
  const m = new Mason(lib, place);
  const concrete = m.finish('concrete', '#b9b4a5', .46, .51), rim = m.finish('concrete', '#d9d4c6', .42, .4);
  const base = m.finish('stone-rough', '#827968', .56, .57), pale = m.finish('tile', '#d5d0c3', .4, .42);
  ground(m, concrete, base);
  studios(m, base, rim);
  walls(m, shops, open, 14.15, concrete, { skip: e => (e.i >= 17 && e.i <= 21) || e.i === 34 });
  // 돌출부 가운데에서 하부 띠를 끊어 두 줄짜리 간판의 아래 글자를 가리지 않는다.
  belt(m, shops, open, open + .52, .17, rim, e => e.i >= 18 && e.i <= 20);
  cover(m, shops, 14.15, '#a49b85');
  deck(m, north, [], 14.15, rim, -1);
  deck(m, cinema, [], 14.08, concrete, -1);
  wing(m, north, 14.15, 17.629, rim, '#c1c0b1', { cap: rim, lip: .2, skip: e => e.i === 2 });
  wing(m, cinema, 14.08, 23.332, concrete, '#a7a292', { cap: rim, lip: .23 });
  ends(m, rim);
  musicEntry(m, rim);
  // 공연장 초록 바닥과 흰색 영화관 지붕의 접힌 이음.
  const terrace = [[22.37, -49.14], [32.98, -46.67], [36.56, -64.32], [23.99, -67.31]];
  m.floor(terrace, 14.231, m.finish('concrete', '#657851', .32, .37));
  const roof = new Mason(lib, { at: m.place([.35, 0, -6.95]), turn: Math.atan2(m.sin, m.cos) - .224, fine: m.fine, wall: m.wall, parts: m.parts });
  hipRoof(roof, 0, 30.47, -42.81, 0, 23.332, 1.32, '#dcdad1', { over: .1, material: metal, gable: true, end: rim });
  if (m.fine) {
    const trim = roof.finish('metal-roof', '#a8a797', .28, .24);
    for (let i = 1; i < 8; i++) {
      const v = -i * 5.34;
      for (const end of [-.09, 30.56]) {
        const peak = 15.235;
        roof.poly([[end, 23.355, v], [end, 23.355, v + .12], [peak, 24.677, v + .12], [peak, 24.677, v]], trim, [0, 1, 0]);
      }
    }
  }
  apartments(m, pale, rim);
  return m.build('Nakwon Arcade');
}
