// 정본: [경교장](../../../../../../design/landmarks/MODERN-CANON.md#경교장)
// 앞면 서쪽은 다섯 칸, 동쪽은 세 칸이다. 가운데 현관과 다섯 아치가 양 끝보다 물러서 있다.
import { Mason, face, front } from '../mason.js';
import { belt, column, metal, walls } from './parts-modern.js';
import { bow, plinth, sconce, windowRow, windowWall } from './gyeong-window-modern.js';
import { eastDetails, tracery } from './gyeong-trim-modern.js';
import { gyeongRoof } from './gyeong-roof-modern.js';

const ring = [
  [.12, 0], [.12, -14.79], [6.97, -14.79], [6.97, -11.75], [19.35, -11.75],
  [19.35, -15.875], [28.01, -15.875], [28.01, -6.38], [26.45, -6.051], [26.45, 0],
  [18.82, 0], [18.82, -.32], [10.335, -.32], [10.335, 0],
];

function frontBays(m, s) {
  const floor = windowRow([1.904, 8.632], 1.722, 4.107, .701, 'side');
  const five = windowRow([2.365, 3.823, 5.281, 6.739, 8.197], 6.015, 8.361, 1.053, 'high');
  const three = windowRow([21.171, 22.638, 24.105], 5.987, 8.332, 1.033, 'high');
  windowWall(m, front, .12, 10.335, floor.concat(five), s);
  windowWall(m, front, 18.82, 26.45, three, s);
  for (const [a, b] of [[.12, 10.335], [18.82, 26.45]]) plinth(m, front, a, b, s);
  bow(m, 5.281, s); bow(m, 22.638, s);
  for (const x of [.806, 9.678, 19.582, 25.596]) sconce(m, front, x, 7.892);
  for (const row of [five, three]) {
    const a = row[0].u0 - .174, b = row.at(-1).u1 + .174;
    m.slab(front, a, b, 5.751, 5.917, -.028, .151, s.light, 'ftu');
    if (!m.fine) continue;
    m.slab(front, a - .037, b + .037, 8.415, 8.544, -.029, .124, s.light, 'flrtu');
    for (const u of [a, b]) m.slab(front, u - .072, u + .072, 5.908, 8.448, -.014, .098, s.light, 'flr');
    for (const {u0, u1} of row) {
      for (const u of [u0 + .087, u1 - .087]) m.slab(front, u - .039, u + .039, 6.012, 8.339, -.185, -.098, s.white, 'flr');
    }
  }
}

function fan(m, f, x, s) {
  const line = r => Array.from({length: m.fine ? 13 : 6}, (_, i) => {
    const t = Math.PI * i / (m.fine ? 12 : 5);
    return [x + Math.cos(t) * r, 7.992 + Math.sin(t) * r];
  });
  m.band(f, line(.491), .041, line(.722), .041, s.trim);
  if (!m.fine) return;
  m.band(f, line(.623), .073, line(.662), .073, s.white);
  m.band(f, line(.407), -.053, line(.482), -.053, s.white);
  m.band(f, line(.41), -.167, line(.41), -.043, s.white);
  m.slab(f, x - .572, x + .572, 7.892, 8.017, -.182, .081, s.white, 'ftu');
  for (const dx of [-.515, .515]) {
    m.slab(f, x + dx - .118, x + dx + .118, 7.813, 7.953, -.057, .126, s.light, 'flrtu');
    m.slab(f, x + dx - .075, x + dx + .075, 5.762, 7.827, -.021, .059, s.light, 'flr');
  }
  tracery(m, f, x);
  for (let i = 1; i <= 3; i++) {
    const a = Math.PI * i / 4;
    const p = m.place(m.on(f, x, 7.985, -.141));
    const q = m.place(m.on(f, x + .458 * Math.cos(a), 7.992 + .458 * Math.sin(a), -.141));
    m.parts.bar(p, q, .019, '#e2ded7', { sides: 4, ...metal });
  }
  for (let i = 1; i < 4; i++) {
    const y = 5.818 + i * .535;
    m.slab(f, x - .415, x + .415, y, y + .029, -.189, -.143, s.white, 'ft');
  }
}

// 대장 지면이 출입구 쪽으로 낮아진다. 계단 하부의 수직면을 지면 아래까지 내린다.
function flight(m, f, a, b, w, finish, count, depth, top, rise) {
  const n = m.fine ? count : 1, step = count * depth / n;
  for (let i = 0; i < n; i++) {
    m.slab(f, a, b, -2.416, top - rise * i, w + i * step, w + (i + 1) * step, finish, 'flrt');
  }
}

function entry(m, s) {
  const centre = 14.579, f = face(0, -.32, 0, 1);
  const arch = windowRow([11.184, 12.881, centre, 16.276, 17.973], 5.814, 8.486, .988, 'fan');
  const door = { u0: 12.721, u1: 16.437, y0: .637, y1: 4.047, door: true, bars: [0, 0] };
  const lights = windowRow([11.351, 17.807], .85, 4.008, 1.224, 'entrance');
  windowWall(m, f, 10.335, 18.82, lights.concat(door, arch.map(k => ({ ...k, arch: .494 }))), s);
  for (const {u0, u1} of arch) fan(m, f, (u0 + u1) / 2, s);
  const passage = [[10.313, -.321], [18.891, -.321], [18.891, 3.829], [17.085, 4.309], [12.04, 4.309], [10.313, 3.829]];
  walls(m, passage, -2.29, .42, s.base);
  m.floor(passage, .424, s.trim);
  flight(m, front, 12.076, 17.081, 4.298, s.trim, 3, .37, .425, .208);
  m.box(12.537, 16.631, .392, .64, -.481, .599, s.base);
  for (const u of [12.454, 16.711]) {
    m.box(u - .449, u + .449, .387, .704, 3.328, 4.226, s.trim);
    column(m, u, 3.777, .7, 4.522, .36, s.light, { sides: 16, head: false });
    if (m.fine) {
      m.box(u - .412, u + .412, 4.298, 4.509, 3.371, 4.183, s.white);
      m.box(u - .448, u + .448, .694, .787, 3.329, 4.225, s.base);
    }
  }
  m.box(10.079, 18.992, 4.442, 5.406, -.446, 4.024, s.light, 'fblrtu');
  m.box(9.978, 19.089, 5.382, 5.573, -.424, 4.128, s.trim);
  m.slab(f, 12.664, 16.494, .605, 1.291, -.218, .146, s.wood, 'flrtu');
  if (m.fine) {
    for (let j = 0; j < 26; j++) {
      const u = 10.12 + j * .348;
      m.slab(front, u, u + .029, 4.492, 5.374, 4.016, 4.033, s.trim, 'flr');
    }
    m.slab(front, 10.047, 19.024, 4.828, 4.897, 4.013, 4.066, s.trim, 'ftu');
    m.bar(front, centre, 4.383, 3.727, [.444, .107, .537], '#66503d', metal);
    for (const u of [12.672, 13.536, centre, 15.622, 16.486]) {
      const w = u === centre ? .065 : .103;
      m.slab(f, u - w, u + w, .627, 4.082, -.188, .083, s.wood, 'flr');
    }
    for (const y of [1.315, 3.311, 4.021]) m.slab(f, 12.597, 16.561, y - .067, y + .068, -.175, .048, s.wood, 'ftu');
    for (const dx of [-.15, .15]) m.bar(f, centre + dx, 1.737, .078, [.053, .424, .082], '#ac8044', metal);
  }
}

function east(m, s) {
  const left = face(26.45, 0, 1, 0), right = face(28.01, 0, 1, 0);
  const door = { u0: 7.178, u1: 9.067, y0: .795, y1: 4.014, door: true, bars: [1, 0] };
  const upper = windowRow([11.323, 12.939, 14.547], 5.834, 8.169, 1.225, 'high');
  windowWall(m, left, 0, 6.051, [
    ...windowRow([1.828, 3.416, 5.002], 1.747, 4.076, .949, 'low'),
    ...windowRow([1.953, 3.424, 4.895], 5.821, 8.095, 1.019, 'high'),
  ], s);
  eastDetails(m, left, right, s);
  windowWall(m, right, 6.38, 15.875, [
    door, ...windowRow([8.131], 5.879, 8.069, 1.842, 'high'),
    ...windowRow([11.36, 12.822, 14.311], 1.581, 3.873, 1.175, 'low'), ...upper,
  ], s);
  plinth(m, left, 0, 6.051, s);
  plinth(m, right, 6.38, 7.15, s);
  plinth(m, right, 9.105, 15.875, s);
  m.slab(right, 6.969, 9.329, 4.174, 4.371, -.036, .534, s.base, 'flrtu');
  m.slab(right, 7.101, 9.143, .794, 1.792, -.211, .126, s.wood, 'flrtu');
  flight(m, right, 7.001, 9.224, -.003, s.trim, 4, .288, .796, .219);
  if (!m.fine) return;
  sconce(m, right, 9.684, 3.342);
  m.slab(right, 7.133, 9.093, 2.876, 2.971, -.164, .067, s.wood, 'ft');
  for (const u of [7.175, 8.118, 9.073]) m.slab(right, u - .041, u + .041, .78, 4.03, -.179, .046, s.wood, 'flr');
  for (const {u0, u1} of upper) {
    for (let k = 1; k < 14; k++) {
      const y = 5.841 + k * .165;
      m.slab(right, u0, u1, y, y + .035, -.185, -.017, s.wood, 'ft');
    }
  }
  m.slab(right, 10.341, 15.377, 8.197, 8.291, -.078, .121, s.trim, 'flr');
}

export function gyeonggyojang(lib, place = {}) {
  const [x, y, z] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [x, y + (place.args?.level ?? 0), z] });
  const s = {
    stone: m.finish('long-brick', '#ddcfb8', .21, .32),
    base: m.finish('stone', '#9b9186', .47, .48),
    trim: m.finish('stone-large', '#c4b7a5', .34, .41),
    light: m.finish('concrete', '#ede6da', .22, .33),
    white: m.finish('stucco', '#f9f3eb', .21, .31),
    wood: m.finish('wood', '#85533b', .24, .32),
  };
  walls(m, ring, -2.42, 9.717, s.stone, { skip: ({i}) => [6, 8, 9, 11, 13].includes(i) });
  belt(m, ring, -2.415, 1.437, .128, s.trim, e => e.i > 5);
  m.floor(ring, 9.691, s.trim);
  belt(m, ring, 9.377, 9.572, .195, s.trim);
  belt(m, ring, 9.546, 9.777, .382, s.light);
  frontBays(m, s);
  entry(m, s);
  east(m, s);
  gyeongRoof(m, s.light, s.base);
  return m.build('Gyeonggyojang');
}
