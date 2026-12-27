// 정본: [남대문로 한국전력공사 사옥](../../../../../../design/landmarks/MODERN-CANON.md#남대문로-한국전력공사-사옥)
// 창을 가리지 않도록 서쪽 상호와 옆길 표기를 각각 같은 높이의 처마 아래에 둔다.
import { letters } from '../letters.js';
import { metal, painted } from './parts-modern.js';

const bronze = '#866a40', shade = '#3a3228', gold = '#c0a169';
function relief(m, f, text, u, y, z, h, gap) {
  const opts = { finish: metal, gap, thick: .117 };
  letters(m, f, text, u + .047, y - .041, z, h, shade, opts);
  letters(m, f, text, u, y, z + .035, h, gold, opts);
}

export function electricSign(m, f, length, north) {
  if (!m.fine) return;
  if (!north) {
    relief(m, f, '한국전력', .684, 19.35, .096, .62, .71);
    return;
  }
  const c = length - 4.926;
  for (const [u, v, radius, hue] of [[c + .045, 19.598, .843, shade], [c, 19.648, .796, '#d8d5cd']]) {
    const z = hue === shade ? .09 : .116;
    const rim = Array.from({ length: 18 }, (_, i) => {
      const a = Math.PI * i / 9, x = Math.cos(a) * radius;
      return [u + x, v + Math.sin(a) * .34 + x * .144, z];
    });
    m.leaf(f, rim, hue, metal);
  }
  relief(m, f, 'KEPCO', c + .878, 19.349, .096, .842, .101);
}

export function entrances(m, f, c, opening, north, s) {
  const sign = north ? 2.793 : 3.619;
  const half = north ? 4.419 : 4.032, reach = north ? 1.529 : 1.268, crown = north ? 4.731 : 4.821;
  m.slab(f, c - half, c + half, 4.197, crown, -.217, reach, s.ledge, 'flrtu');
  m.slab(f, c - 2.3, opening.u0, -2.037, 4.24, 0, .381, s.ledge, 'flr');
  m.slab(f, opening.u1, c + 2.3, -2.037, 4.24, 0, .381, s.ledge, 'flr');
  const plaque = north ? s.ledge : s.frame;
  m.slab(f, opening.u0 - .319, opening.u1 + .319, opening.y1 - .009, 4.232, -.056, .291, plaque, 'flru');
  m.slab(f, opening.u0, opening.u1, -2.052, .117, -.182, .371, s.sill, 'flrt');
  if (!m.fine) return;
  m.slab(f, c - half - .035, c + half + .035, crown - .071, crown + .057, -.153, reach + .031, s.ledge, 'flrtu');
  for (const y of [1.414, 2.183]) if (y < opening.y1) m.slab(f, opening.u0, opening.u1, y, y + .055, -.177, -.104, s.frame, 'ft');
  for (const side of [-1, 1]) {
    const u = c + side * (north ? 1.079 : 1.126);
    m.slab(f, u - .047, u + .047, .092, opening.y1, -.203, .056, s.frame, 'flrt');
    m.bar(f, c + side * .118, 1.109, -.06, [.038, .516, .104], bronze, metal);
    for (const delta of (north ? [2.836, 3.534] : [2.774, 3.233])) {
      const x = c + side * delta;
      m.slab(f, x - .16, x + .16, 3.811, 4.205, -.011, .526, s.ledge, 'flru');
      m.slab(f, x - .183, x + .183, 4.095, 4.208, -.026, .777, s.ledge, 'flru');
    }
    // 아래층에만 나타나는 접이식 철제 격자.
    const a = side < 0 ? opening.u0 : u, b = side > 0 ? opening.u1 : u;
    for (let j = 0; j <= 8; j++) {
      const v = a + (b - a) * j / 8;
      m.slab(f, v - .012, v + .012, .115, opening.y1, -.071, -.019, s.ledge, 'f');
    }
    for (let y = .238; y < opening.y1; y += .189) m.slab(f, a, b, y, y + .028, -.055, -.018, s.ledge, 'f');
  }
  if (north) {
    for (const [text, y, size] of [['한국전력', sign + .349, .287], ['서울본부', sign, .203]]) {
      letters(m, f, text, c - size * 2, y, .349, size, bronze, { gap: .107, finish: metal });
    }
    for (const u of [-1.604, -.52, .52, 1.604]) m.bar(f, c + u, 4.184, .793, [.134, .092, .14], '#56564f', painted);
    return;
  }
  relief(m, f, '한국전력 서울본부', c - 1.806, sign, .312, .361, .171);
}
