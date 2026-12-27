// 정본: [신세계백화점 본점 본관](../../../../../../design/landmarks/MODERN-CANON.md#신세계백화점-본점-본관)
import { letters } from '../letters.js';
import { sheet } from './parts-modern.js';

// 현관을 올려다본 사진에서 가운데 두 기둥과 양끝의 돌벽에 두 겹으로 말린 까치발이 붙는다.
function corbel(m, f, stone, shade, trim) {
  m.slab(f, -.239, .239, 3.29, 4.45, -.23, .415, stone, 'flrtu');
  if (!m.fine) {
    m.slab(f, -.216, .216, 3.86, 4.42, .32, .753, trim, 'flru');
    return;
  }
  m.slab(f, -.283, .283, 4.288, 4.432, .018, .809, trim, 'flrtu');
  m.slab(f, -.21, .21, 3.421, 4.321, .248, .583, trim, 'flru');
  // 두루마리의 축은 벽과 나란하다. 양끝의 동심원을 깎고 가운데 띠를 한 단 내민다.
  function scroll(y, w, r) {
    const at = (i, u, k) => [u, y + r * k * Math.sin(Math.PI * i / 6), w + r * k * Math.cos(Math.PI * i / 6)];
    for (let i = 0; i < 12; i++) {
      const a = (i + .5) * Math.PI / 6;
      for (const [t, k] of [[.229, 1], [.057, 1.063]]) {
        m.sheet(f, [at(i, -t, k), at(i, t, k), at(i + 1, t, k), at(i + 1, -t, k)], trim, [0, Math.sin(a), Math.cos(a)]);
      }
      for (const sign of [-1, 1]) {
        const s = .229 * sign, t = .248 * sign, normal = [sign, 0, 0];
        m.sheet(f, [at(i, s, 1), at(i + 1, s, 1), at(i + 1, t, .71), at(i, t, .71)], stone, normal);
        m.sheet(f, [at(i, t, .71), at(i + 1, t, .71), at(i + 1, s, .47), at(i, s, .47)], shade, normal);
        m.sheet(f, [at(i, s, .47), at(i + 1, s, .47), [t, y, w]], trim, normal);
      }
    }
  }
  scroll(4.081, .604, .223);
  scroll(3.575, .547, .157);
  for (let i = 0; i < 3; i++) {
    const u = (i - 1) * .128;
    m.sheet(f, [[u - .069, 3.815, .579], [u, 3.714, .595], [u + .069, 3.815, .579], [u, 3.89, .599]], shade, [0, 0, 1]);
    m.slab(f, u - .036, u + .036, 3.794, 3.856, .571, .638, trim, 'flrtu');
  }
}

function downlight(m, f) {
  const ring = (i, r, y) => m.on(f, r * Math.cos(i * Math.PI / 4), y, .51 + r * Math.sin(i * Math.PI / 4));
  const rim = { rough: .46, metal: .32 }, lamp = { rough: .37, glow: .68 };
  for (let i = 0; i < 8; i++) {
    sheet(m, [ring(i, .153, 4.385), ring(i + 1, .153, 4.385), ring(i + 1, .107, 4.348), ring(i, .107, 4.348)], '#544841', rim, [0, -1, 0]);
    sheet(m, [ring(i, .107, 4.348), ring(i + 1, .107, 4.348), ring(i, 0, 4.275)], '#e9d6ab', lamp, [0, -1, 0]);
  }
}

export function entranceFascia(m, at, tangent, stone, base, trim) {
  const count = m.fine ? 24 : 12;
  function band(y0, y1, back, outer, finish) {
    for (let i = 0; i < count; i++) {
      const a = 7.55 * (i / count - .5), b = a + 7.55 / count, f = tangent((a + b) / 2);
      const p = (u, y, w) => { const [x, z] = at(u, w); return [x, y, z]; };
      m.poly([p(a, y0, outer), p(b, y0, outer), p(b, y1, outer), p(a, y1, outer)], finish, [f.nx, 0, f.nz]);
      for (const [y, s] of [[y0, -1], [y1, 1]]) {
        m.poly([p(a, y, back), p(b, y, back), p(b, y, outer), p(a, y, outer)], finish, [0, s, 0]);
      }
      if (!i || i === count - 1) {
        const u = i ? b : a, n = tangent(u), sign = i ? 1 : -1;
        m.poly([p(u, y0, back), p(u, y0, outer), p(u, y1, outer), p(u, y1, back)], finish, [sign * n.tx, 0, sign * n.tz]);
      }
    }
  }
  band(4.38, 6.65, -.236, .791, stone);
  band(4.615, 4.724, .779, .923, trim);
  if (m.fine) {
    band(5.103, 5.191, .771, .876, base);
    band(5.178, 5.228, .785, .898, trim);
    band(6.443, 6.497, .77, .889, base);
    band(6.481, 6.639, .772, .932, trim);
    for (const u of [-2.92, -2.18, -.51, .51, 2.18, 2.92]) downlight(m, tangent(u));
    for (const [i, c] of [...'SHINSEGAE'].entries()) {
      const f = tangent((i - 4) * .414);
      letters(m, f, c, -.155, 5.768, .824, .496, '#302d35', { thick: .148, finish: { rough: .59, metal: .29 } });
      letters(m, f, c, -.17, 5.797, .88, .496, '#504c56', { thick: .127, finish: { rough: .4, metal: .47 } });
    }
  }
  for (const u of [-3.43, -1.55, 1.55, 3.43]) corbel(m, tangent(u), stone, base, trim);
}
