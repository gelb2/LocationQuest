// 정본: [신세계백화점 본점 본관](../../../../../../design/landmarks/MODERN-CANON.md#신세계백화점-본점-본관)
// 벽면 좌표로 놓는 둥근 시계. 테두리와 안쪽 턱은 두께가 있다. 시각은 대조한 사진에 맞춰 고정한다.
import { metal, painted } from './parts-modern.js';

const roman = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const paths = { I: [[0, 1, 0, 0]], V: [[-.28, 1, 0, 0], [0, 0, .28, 1]], X: [[-.27, 1, .27, 0], [-.27, 0, .27, 1]] };

export function dial(m, f, cx, cy, depth, r, minutes, {
  rim = '#3f3730', paper = '#efebde', ink = '#211f1b', marks = 'ticks', minuteTicks = false,
} = {}) {
  const n = m.fine ? 40 : 12, tau = Math.PI * 2;
  const pt = (a, d, dx = 0) => [cx + r * (d * Math.sin(a) + dx * Math.cos(a)), cy + r * (d * Math.cos(a) - dx * Math.sin(a))];
  const loop = d => Array.from({ length: n }, (_, i) => pt(i * tau / n, d));
  const disc = (d, z, color, finish) => m.leaf(f, loop(d).map(v => [...v, depth + z]), color, finish);
  const panel = (a, x0, x1, lo, hi, z, color = ink) => {
    m.leaf(f, [pt(a, lo, x0), pt(a, hi, x0), pt(a, hi, x1), pt(a, lo, x1)].map(v => [...v, depth + z]), color, painted);
  };
  if (!m.fine) { disc(1, .015, rim, metal); disc(.84, .045, paper, painted); return; }
  const ring = loop(1), inner = loop(.87);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const [p, q, z] of [[ring[i], ring[j], -.035], [inner[j], inner[i], .04]]) {
      const u = f.tx * (q[1] - p[1]), v = f.tz * (q[1] - p[1]), out = [u, p[0] - q[0], v];
      const ends = [m.on(f, ...p, depth + z), m.on(f, ...q, depth + z), m.on(f, ...q, depth + .14), m.on(f, ...p, depth + .14)];
      // 인덱스 순서가 시계 방향이므로 바깥 고리에서는 법선을 뒤집는다.
      const wall = m.finish('concrete', rim, .23, .27);
      m.poly(ends, wall, out.map(t => -t));
    }
    m.leaf(f, [ring[i], ring[j], inner[j], inner[i]].map(p => [...p, depth + .14]), rim, metal);
  }
  disc(.877, .042, paper, painted);
  for (let h = 0; h < 12; h++) {
    const a = h * tau / 12;
    if (minuteTicks) for (let j = 1; j < 5; j++) panel(a + j * tau / 60, -.006, .006, .794, .832, .054);
    if (marks === 'ticks') panel(a, -.023, .023, .644, .827, .055);
    else {
      const text = marks === 'four' && h === 4 ? 'IIII' : roman[h];
      for (let i = 0; i < text.length; i++) {
        const u = (i - (text.length - 1) / 2) * .116;
        const point = (x, y) => pt(a, .60 + .203 * y, u + .175 * x);
        for (const [x0, y0, x1, y1] of paths[text[i]]) {
          const [x, y] = point(x0, y0), [s, t] = point(x1, y1);
          const k = .011 * r / Math.hypot(x - s, y - t), dx = k * (t - y), dy = k * (x - s);
          m.leaf(f, [[x - dx, y - dy], [s - dx, t - dy], [s + dx, t + dy], [x + dx, y + dy]].map(p => [...p, depth + .06]), ink, painted);
        }
      }
    }
  }
  for (const [period, size, l, z] of [[720, .035, .52, .078], [60, .024, .77, .092]]) {
    const a = tau * minutes / period;
    m.leaf(f, [pt(a, -.125, size), pt(a, .22, size), pt(a, l), pt(a, .22, -size), pt(a, -.125, -size)].map(p => [...p, z + depth]), ink, metal);
  }
  disc(.058, .103, ink, metal);
}
