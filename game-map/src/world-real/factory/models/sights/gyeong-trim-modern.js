// 정본: [경교장](../../../../../../design/landmarks/MODERN-CANON.md#경교장)
// 정면 처마의 작은 받침, 현관 위 아치창과 동남쪽 돌출부에서 보이는 배수관과 난간.
import { face, front } from '../mason.js';
import { metal } from './parts-modern.js';

export function tracery(m, f, x) {
  // 아치의 윗변을 따라 올라가는 선과 아래 반원 두 개. 유리가 보이도록 띠로 만든다.
  function loop(u, v, radius, start, end, count) {
    const point = (a, d) => [u + d * Math.cos(a), v + d * Math.sin(a), -.128];
    for (let j = 0; j < count; j++) {
      const a = start + (end - start) * j / count, b = start + (end - start) * (j + 1) / count;
      m.leaf(f, [point(a, radius), point(b, radius), point(b, radius - .027), point(a, radius - .027)], '#e8e4de', metal);
    }
  }
  loop(x, 7.991, .446, 0, Math.PI, 14);
  for (const side of [-1, 1]) {
    loop(x + side * .269, 8.025, .119, 0, Math.PI, 8);
    loop(x + side * .212, 8.009, .197, 0, Math.PI, 9);
  }
}

function teeth(m, f, a, b, s) {
  const n = Math.floor((b - a) / .161);
  m.slab(f, a, b, 9.596, 9.824, .32, .414, s.base, 'flru');
  m.slab(f, a, b, 9.798, 9.892, .318, .518, s.light, 'flru');
  m.slab(f, a, b, 9.526, 9.602, .329, .495, s.light, 'flru');
  for (let i = 0; i < n; i++) {
    const u = a + (i + .5) * (b - a) / n;
    m.slab(f, u - .053, u + .053, 9.593, 9.808, .405, .484, s.white, 'flr');
  }
}

export function eastDetails(m, f, back, s) {
  m.slab(f, 1.11, 5.735, 5.662, 5.831, -.063, .14, s.light, 'flrtu');
  if (!m.fine) return;
  m.slab(f, 1.11, 5.735, 8.145, 8.278, -.059, .152, s.trim, 'flrtu');
  for (const u of [1.176, 5.678]) m.slab(f, u - .065, u + .065, 5.738, 8.197, -.057, .099, s.light, 'flr');
  teeth(m, front, -.426, 10.59, s);
  teeth(m, face(0, -.32, 0, 1), 10.594, 18.51, s);
  teeth(m, front, 18.514, 27.037, s);
  teeth(m, f, -.276, 5.683, s);
  teeth(m, back, 5.696, 15.894, s);
  for (const [plane, u] of [[f, .355], [back, 6.599]]) {
    const pos = (y, w) => m.place(m.on(plane, u, y, w));
    m.parts.bar(pos(.082, .187), pos(9.318, .187), .085, '#574f4e', { ...metal, sides: 7 });
    m.parts.bar(pos(9.298, .187), pos(9.598, .417), .108, '#665e54', { ...metal, sides: 7 });
    for (const y of [.383, 2.93, 5.348, 7.131, 9.204]) m.bar(plane, u, y, .171, [.216, .057, .353], '#48423b', metal);
  }
  const fence = '#3e3b39';
  for (const y of [.346, .953, 1.048]) m.bar(f, 3.377, y, 1.482, [6.097, .046, .049], fence, metal);
  for (let i = 0; i < 33; i++) {
    const u = .349 + i * .188;
    if (i % 8) m.bar(f, u, .647, 1.482, [.027, .637, .027], fence, metal);
    else m.bar(f, u, .114, 1.482, [.077, 1.913, .077], fence, metal);
  }
}
