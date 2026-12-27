// 정본: [서울역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#서울역사박물관)
import { metal, sheet } from './parts-modern.js';

// 한쪽이 더 높은 곡면이다. 맞은편 창과 경사가 반대이고, 높은 전시실 쪽이 더 많이 솟는다.
export function longSkylight(m, a, b, z, height, slope, frame) {
  const span = b - a, depth = 3.56, lift = height > 10 ? 1.79 : 1.04;
  const at = v => slope > 0 ? Math.sin(v * Math.PI / 2) : Math.cos(v * Math.PI / 2);
  const p = (u, v, h = 0) => [a + span * u, height + .259 + lift * at(v) + h, z + depth * v];
  const base = (i, v) => [a + span * i, height - .038, z + depth * v];
  const n = m.fine ? 4 : 1;
  const step = 1 / n;
  const count = Math.round(span / 1.49);
  for (const i of [0, 1]) {
    const side = i ? 1 : -1;
    m.poly([base(0, i), base(1, i), p(1, i), p(0, i)], frame, [0, 0, side]);
    const end = Array.from({ length: n + 1 }, (_, j) => p(i, j / n));
    m.poly([base(i, 0), ...end, base(i, 1)], frame, [side, 0, 0]);
  }
  for (let j = 0; j < n; j++) {
    const v = j * step, next = v + step;
    sheet(m, [p(0, v), p(1, v), p(1, next), p(0, next)], slope > 0 ? '#a4adb1' : '#77838b', { rough: .32, metal: .21 });
    if (!m.fine) continue;
    for (let i = 0; i <= count; i++) {
      const w = (i === 0 || i === count ? .131 : .065) / span;
      const u = w + (1 - 2 * w) * i / count;
      const tone = i % 3 ? '#82877e' : '#bfc1b1';
      sheet(m, [p(u - w, v, .043), p(u + w, v, .043), p(u + w, next, .043), p(u - w, next, .043)], tone, metal);
    }
  }
  if (!m.fine) return;
  for (const v of [.02, .5, .98]) for (const s of [-1, 1]) {
    sheet(m, [p(0, v, .098), p(1, v, .098), p(1, v + s * .017, .006), p(0, v + s * .017, .006)], '#8c9083', metal);
  }
}
