// 정본: [대한민국역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#대한민국역사박물관)
// 광장에서 볼 때 왼쪽 통로를 ㄱ자형 본관 아래에 뚫는다. 오른쪽 출입문의 차양과 계단의 윗참 높이는 다르다.
import { face, front } from '../mason.js';
import { wall, metal } from './parts-modern.js';

function colonnade(m, pale, dark) {
  for (const x of [1.123, 6.786]) {
    m.box(x - .404, x + .404, -1.74, 12.324, -1.647, -.758, pale, 'fblr');
    if (!m.fine) continue;
    for (const d of [-.371, .371]) m.box(x + d - .035, x + d + .035, .663, 12.328, -.78, -.682, dark, 'flr');
    for (let i = 0; i < 7; i++) {
      m.box(x - .414, x + .414, .92 + i * 1.57, .947 + i * 1.57, -1.676, -.73, dark, 'flr');
    }
    m.box(x - .467, x + .467, 11.958, 12.304, -1.692, -.691, pale, 'fblru');
  }
  m.box(.164, 12.485, 12.072, 12.84, -2.13, -.498, dark, 'flru');
  m.box(.33, 5.86, 5.394, 5.933, -2.85, -.681, pale, 'fblrtu');
  m.box(.182, 2.105, -1.483, 5.933, -4.112, -.447, pale);
  m.box(.31, 1.62, -1.48, 3.573, -19.46, -3.99, dark);
}

function stairs(m, stone, rail) {
  const top = 3.73, start = .86, far = -11.56, bottom = -.61, sides = [1.7, 12.21];
  const n = m.fine ? 24 : 6;
  m.box(1.624, 12.23, -1.6, start, bottom - .04, .074, stone);
  for (let i = 0; i < n; i++) {
    const v = start + (top - start) * (i + 1) / n;
    const near = bottom + (far - bottom) * i / n;
    m.box(sides[0], sides[1], -1.66, v, near + (far - bottom) / n - .026, near, stone, 'flrt');
  }
  m.box(1.63, 12.39, -1.64, top, -20.16, far + .02, stone);
  if (!m.fine) return;
  for (const x of [2.08, 6.494, 11.746]) {
    const at = t => [x, start + (top - start) * t, bottom + (far - bottom) * t];
    for (let i = 0; i < 8; i++) {
      const [u, v, z] = at(i / 7);
      m.box(u - .038, u + .038, v - .119, v + .912, z - .042, z + .042, rail, 'fblrt');
    }
    const p = t => { const [u, v, z] = at(t); return m.place([u, v + .898, z]); };
    m.parts.bar(p(0), p(1), .051, '#828785', { ...metal, sides: 5 });
  }
}

function door(m, pale, dark) {
  const f = face(0, -4.39, 0, 1);
  const holes = [];
  for (let j = 0; j < 4; j++) {
    const x = 30.24 + j * 5.891;
    holes.push({ u0: x + .14, u1: x + 5.76, y0: .47, y1: 3.163, door: true, bars: [4, 1] });
    holes.push({ u0: x + .14, u1: x + 5.76, y0: 3.59, y1: 6.088, bars: [3, 0] });
  }
  wall(m, f, 29.98, 54.107, .354, 6.497, dark, holes, { frame: '#85857c', glass: '#637276', depth: .17 });
  m.slab(f, 30.009, 54.104, -1.64, .425, -2.882, 4.982, pale, 'flrt');
  m.slab(f, 29.98, 54.107, .36, 6.45, -3.01, .002, dark, 'lr');
  m.box(28.987, 51.613, 3.361, 3.713, -4.501, 2.465, pale, 'fblrtu');
  m.box(29.042, 51.578, 3.294, 3.366, -4.477, 2.498, dark, 'flru');
  for (let j = 0; j < 4; j++) {
    const x = 36.027 + 5.891 * j;
    m.box(x - .38, x + .38, -1.536, 6.408, -2.28, -1.31, pale, 'fblr');
    if (m.fine) {
      for (const d of [-.333, .333]) m.box(x + d - .028, x + d + .028, .391, 6.358, -1.389, -1.24, dark, 'flr');
      m.box(x - .446, x + .446, 5.893, 6.383, -2.31, -1.239, pale, 'fblru');
      m.box(x - .421, x + .421, .378, .648, -2.33, -1.27, dark, 'fblrt');
    }
  }
  if (!m.fine) return;
  for (const x of [36.02, 38.82, 41.62, 44.42]) {
    m.slab(f, x - 1.304, x + 1.306, 2.679, 2.804, -.152, .077, pale, 'flru');
    for (const u of [x - 1.23, x, x + 1.23]) m.slab(f, u - .061, u + .061, .42, 2.714, -.154, .102, pale);
    for (const u of [x - .168, x + .168]) m.slab(f, u - .028, u + .028, 1.04, 1.456, -.174, .059, pale, 'flrtu');
  }
}

export function streetLevel(m, base, pale, strip) {
  const wallFace = face(0, -.378, 0, 1);
  const holes = [{ u0: 19.318, u1: 23.632, y0: .675, y1: 6.228, bars: [4, 1] }];
  wall(m, wallFace, 12.057, 30.743, -1.74, 6.522, base, holes, { glass: '#acbdb8', frame: '#d2d8d2' });
  m.slab(wallFace, 12.057, 30.743, -1.74, 6.522, -8.197, 0, base, 'lr');
  m.box(19.117, 23.765, -.793, .799, -.667, -.091, strip);
  m.box(12.057, 55.372, -1.86, 6.418, -23.876, -7.092, base, 'fblr');
  m.box(1.46, 12.536, -1.85, 12.633, -23.834, -19.859, strip, 'fblr');
  m.box(12.001, 55.307, 6.259, 6.664, -23.68, .387, pale, 'fblru');
  m.box(.085, 12.564, 12.278, 13.344, -23.798, .277, strip, 'fblru');
  // 남쪽 끝은 층별 안내도에서 바깥으로 열린다. 맨 끝의 기둥 뒤가 비어 있다.
  for (const z of [-5.89, -11.83, -17.72, -23.05]) {
    m.box(58.417, 59.278, -1.74, 6.437, z - .467, z + .467, pale, 'fblr');
  }
  m.box(55.28, 60.363, 6.31, 6.714, -23.881, .341, pale, 'fblru');
  colonnade(m, pale, strip);
  stairs(m, base, strip);
  door(m, pale, strip);
}
