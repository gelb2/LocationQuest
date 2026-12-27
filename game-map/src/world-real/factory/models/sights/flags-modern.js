// 정본: [독립문](../../../../../../design/landmarks/MODERN-CANON.md#독립문)
// 태극과 네 괘. 태극은 반원 두 쌍을 곡선의 경계에서 접합한다.
import { painted } from './parts-modern.js';

export function flag(m, f, x, y, w, size, color, { raised, inset, tilt = Math.atan2(2, 3), trigrams = [0, 5, 2, 7] } = {}) {
  const c = Math.cos(tilt), s = Math.sin(tilt), r = size * .25;
  const ink = (points, fill = color) => m.leaf(f, points.map(([u, v]) => [x + u, y + v, w]), fill, painted);
  const count = m.fine ? 24 : 8;
  const at = (a, h) => [r * (a * c + h * s), r * (h * c - a * s)];
  const inner = a => Math.sqrt(Math.max(0, .25 - (a - .5) ** 2));
  for (let i = 0; i < count; i++) {
    const a = Math.cos(i * Math.PI / count), b = Math.cos((i + 1) * Math.PI / count);
    const l = Math.sin(i * Math.PI / count), h = Math.sin((i + 1) * Math.PI / count);
    const lo = Math.abs(a) < 1e-6 ? 0 : Math.sign(a) * inner(Math.abs(a));
    const hi = Math.abs(b) < 1e-6 ? 0 : Math.sign(b) * inner(Math.abs(b));
    ink([at(a, lo), at(a, l), at(b, h), at(b, hi)], raised);
    ink([at(a, -l), at(a, lo), at(b, hi), at(b, -h)], inset);
  }
  if (!m.fine) return;
  let index = 0;
  for (const dy of [1, -1]) for (const dx of [-1, 1]) {
    const mask = trigrams[index++];
    const xy = (u, v) => [dx * c * v - dy * s * u, dy * s * v + dx * c * u];
    for (let i = 0; i < 3; i++) {
      const d = r * (1.5 + i * .25);
      const bar = (a, b) => ink([xy(a, d), xy(b, d), xy(b, d + r / 6), xy(a, d + r / 6)]);
      if (mask & (1 << i)) { bar(-r / 2, -r / 24); bar(r / 24, r / 2); }
      else bar(-r / 2, r / 2);
    }
  }
}
