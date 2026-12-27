// 정본: [서울역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#서울역사박물관)
import { face } from '../mason.js';
import { letters } from '../letters.js';
import { label } from './sight-name-modern.js';
import { drum, metal, painted, wall } from './parts-modern.js';

const line = depth => face(93.975 - depth, -66.265, 1, 0);
const front = line(0);
const cream = '#f5eddb', bronze = '#af8970';

function fascia(m, paint) {
  const dark = m.finish('metal-cassette', '#4b5662', .17, .21);
  for (const [left, right] of [[-11.36, -6.09], [-5.56, 5.56], [6.09, 11.36]]) {
    m.slab(front, left, right, 6.148, 6.96, -.135, .142, dark, 'flrtu');
  }
  if (!m.fine) return;
  label(m, front, '서울역사박물관', .69, 6.367, .197, .366, cream, .112, .102);
  label(m, front, 'SEOUL MUSEUM OF HISTORY', -8.053, 6.436, .205, .142, cream, .143, .122);
  let x = 6.38;
  for (const word of ['museum', 'seoul', 'go', 'kr']) {
    if (word !== 'museum') {
      m.leaf(front, [[x, 6.407, .197], [x + .029, 6.407, .197], [x + .029, 6.437, .197], [x, 6.437, .197]], cream, metal);
      x += .062;
    }
    x += letters(m, front, word, x, 6.407, .197, .203, cream, { gap: .088, finish: metal });
  }
  // 간판 왼쪽부터 박공과 지붕 두 개를 잇는 박물관 표지.
  const points = [[-2.731, 6.419], [-2.603, 6.419], [-2.39, 6.669], [-2.172, 6.419],
    [-2.023, 6.419], [-2.023, 6.567], [-1.94, 6.67], [-1.78, 6.67], [-1.691, 6.567],
    [-1.691, 6.419], [-1.456, 6.419], [-1.456, 6.687], [-1.097, 6.687], [-1.097, 6.419], [-.91, 6.419]];
  for (let i = 1; i < points.length; i++) {
    const [u, y] = points[i - 1], [v, h] = points[i];
    const scale = .047 / Math.hypot(v - u, h - y);
    const a = (y - h) * scale, b = (v - u) * scale;
    m.sheet(front, [[u - a, y - b, .224], [v - a, h - b, .224], [v + a, h + b, .224], [u + a, y + b, .224]], paint);
  }
}

function pot(m, u, z, size) {
  const [x, , v] = m.on(front, u, 0, z);
  const clay = m.finish('stone-rough', '#746254', .4, .58);
  drum(m, x, v, size * .54, size, .031, size * .947, clay, { sides: 10, cap: false });
  drum(m, x, v, size * 1.036, size * .97, size * .947, size * 1.12, clay, { sides: 10 });
  const green = m.finish('panel', '#52653d', .53, .48);
  for (let j = 0; j < 9; j++) {
    const a = Math.PI * 2 * j / 9, b = a + Math.PI * 2 / 9;
    const leaf = t => [x + size * .927 * Math.cos(t), size * 1.086, v + size * .927 * Math.sin(t)];
    const peak = [x + .34 * size * Math.cos(a), size * (1.393 + .33 * Math.sin(4 * a)), v + .32 * size * Math.sin(a)];
    m.poly([leaf(a), peak, leaf(b)], green, [Math.cos(a), .8, Math.sin(a)]);
    m.poly([leaf(b), peak, [x, size * 1.42, v]], green, [0, 1, 0]);
    if (j % 3) {
      const color = ['#f3e1bb', '#cea8ae', '#c6cadd'][j % 3];
      const [a, b, c] = peak;
      m.parts.flat([...m.place([a - .066, b, c]), ...m.place([a + .068, b, c + .013]), ...m.place([a, b + .072, c + .085])], color, painted);
    }
  }
}

function doors(m, trim, steel) {
  const f = line(6.866);
  const holes = [];
  for (let i = 0; i < 4; i++) {
    const u = (i - 2) * 5.851;
    holes.push({ u0: u + .129, u1: u + 5.722, y0: 3.228, y1: 6.033, bars: [1, 0] });
    holes.push({ u0: u + .152, u1: u + 5.699, y0: .032, y1: 2.575, bars: [5, 0], door: true, frame: bronze });
  }
  wall(m, f, -11.83, 11.83, .018, 6.132, steel, holes, { depth: .19, glass: '#829499', frame: '#625d51' });
  m.slab(f, -11.82, 11.82, 2.632, 3.183, -.066, .157, trim, 'fu');
  if (!m.fine) return;
  for (const c of [-2.926, 2.926]) {
    const u = c - .927;
    label(m, f, '들어가는 곳', c, 2.901, .208, .141, cream, .14);
    for (const a of [u, c, c + .927]) m.slab(f, a - .042, a + .042, .033, 2.63, -.14, .064, steel, 'flr');
    for (const s of [-1, 1]) m.slab(f, c + s * .143 - .02, c + s * .143 + .02, .75, 1.32, -.187, .041, trim, 'flrt');
  }
  // 각 출입문 바깥에 박물관 안내판이 선다.
  const sign = m.finish('panel', '#e2dfd8', .23, .26);
  const rail = m.finish('metal-cassette', '#5b6167', .17, .19);
  for (const [u, d] of [[-10.08, -5.29], [-9.28, -5.65], [4.63, -5.83], [5.26, -5.83], [10.35, -5.29]]) {
    m.slab(front, u - .35, u + .35, .029, .139, d - .327, d + .327, rail, 'flrt');
    m.slab(front, u - .311, u + .311, .033, 1.63, d - .036, d + .053, sign, 'flrt');
    m.slab(front, u - .305, u + .305, 1.163, 1.53, d + .052, d + .06, rail, 'f');
  }
}

export function entrance(m, trim, stone, cap) {
  const steel = m.finish('metal-cassette', '#74353d', .15, .27);
  const soffit = m.finish('panel', '#c4bfb3', .21, .29);
  // 안쪽 바닥과 현관 위의 얇은 지붕을 서쪽 벽에 물린다.
  m.slab(front, -18.307, 18.16, -3.74, .052, -7.42, .59, cap, 'flrt');
  m.slab(front, -18.307, 18.16, 6.095, 7.309, -7.35, .092, trim, 'flrtu');
  m.slab(front, -11.59, 11.59, 6.072, 6.13, -7.19, -.097, soffit, 'fu');
  for (const s of [-1, 1]) {
    const left = s < 0 ? -18.307 : 11.615, right = s < 0 ? -11.615 : 18.16;
    m.slab(front, left, right, .023, 6.132, -7.386, .043, stone, 'flr');
    const panel = m.finish('panel', s < 0 ? '#669abc' : '#dcdad5', .14, .18);
    m.slab(front, left + .196, right - .196, .031, 6.014, -.016, .136, panel, 'flrtu');
    const a = s * 11.59;
    m.slab(front, a - .104, a + .104, 2.62, 2.975, -6.93, -.13, trim, 'flr');
  }
  for (const u of [-17.795, -11.614, -5.837, 5.837, 11.614, 17.795]) {
    m.slab(front, u - .272, u + .272, .016, 7.026, -.413, .224, trim, 'flrt');
    if (!m.fine) continue;
    for (const d of [-.272, .23]) m.slab(front, u + d, u + d + .042, .028, 7.105, .215, .267, steel, 'flr');
    m.slab(front, u - .272, u + .272, .016, .211, -.462, .273, steel, 'flrt');
  }
  for (const u of [-5.851, 5.851]) m.slab(front, u - .246, u + .246, .024, 6.127, -6.998, -6.48, trim, 'flr');
  fascia(m, trim);
  doors(m, trim, steel);
  if (!m.fine) return;
  for (let j = 0; j < 7; j++) {
    const z = -j - .41;
    m.slab(front, -11.31, 11.31, 6.055, 6.093, z - .017, z, steel, 'u');
  }
  for (let i = -7; i <= 7; i++) {
    const u = i * 1.463;
    m.slab(front, u - .014, u + .014, 6.051, 6.092, -6.861, -.081, steel, 'u');
    if (i % 2) for (const v of [-.857, -2.875, -4.87]) {
      m.leaf(front, [[u - .117, 6.044, v], [u + .112, 6.044, v], [u + .112, 6.044, v + .09], [u - .117, 6.044, v + .09]], cream, metal);
    }
  }
  for (const u of [-6.72, -5.86, -5.06, -.84, .16, 1.08, 5.24, 6.22]) pot(m, u, -.264, u === .16 ? .49 : .397);
  m.slab(front, -18.244, 18.244, 7.108, 7.242, -.03, .221, steel, 'flrtu');
}
