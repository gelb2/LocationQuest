// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md)
// 조각과 현판은 벽의 가로·세로 좌표를 쓴다. 같은 유리·금속 메시 안에서 그린다.
import { painted } from './parts-modern.js';

/** 선으로 새긴 글씨. 좌표는 왼쪽 위가 (0, 0)인 10칸 모눈이다. */
export function inscription(m, f, rows, x, y, w, size, color, weight = .065) {
  const at = ([u, v]) => [x + u * size / 10, y + size * (1 - v / 10)];
  for (const row of rows) {
    for (let i = 1; i < row.length; i++) {
      const [a, b] = at(row[i - 1]), [c, d] = at(row[i]), L = Math.hypot(c - a, d - b);
      const t = size * weight / (2 * L), p = (c - a) * t, q = (d - b) * t;
      m.leaf(f, [[a - p + q, b - q - p, w], [c + p + q, d + q - p, w], [c + p - q, d + q + p, w], [a - p - q, b - q + p, w]], color, painted);
    }
  }
}

/** 아치에 물린 쐐기돌. 줄눈이 바깥으로 갈수록 넓어진다. */
export function voussoirs(m, f, u, y, w, rx, ry, band, depth, finish, { stones = 13, joint = .012, key = 0 } = {}) {
  const step = Math.PI / stones, gap = joint / Math.max(rx, ry) * .5;
  const at = (angle, delta) => [u + Math.cos(angle) * (rx + delta), y + Math.sin(angle) * (ry + delta)];
  for (let i = 0; i < stones; i++) {
    const a = i * step + gap, b = (i + 1) * step - gap;
    const peak = i * 2 === stones - 1 ? key : 0;
    const outer = [at(a, band + peak), at(b, band + peak)];
    const outline = [at(b, 0), at(a, 0), ...outer];
    const front = w + depth + peak * .35;
    m.sheet(f, outline.map(p => [...p, front]), finish, [0, 0, 1], { shade: 1 - .025 * (i % 3) });
    if (depth || peak) m.edge(f, outline, w, front, finish, true, false);
  }
}

/** 벽에 돋을새김한 오얏꽃. */
export function blossom(m, f, u, y, w, r, stone, core) {
  const round = (x, h, radius, count) => Array.from({ length: count }, (_, i) => {
    const a = 2 * Math.PI * i / count;
    return [x + Math.sin(a) * radius, h + Math.cos(a) * radius];
  });
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * .4;
    const loop = round(u + Math.sin(a) * r * .61, y + Math.cos(a) * r * .61, r * .39, 9);
    m.plate(f, loop, [], w + .04, stone, { rim: .04 });
    if (m.fine) for (const delta of [-.24, 0, .24]) {
      const at = a + delta;
      m.leaf(f, round(u + Math.sin(at) * r * .52, y + Math.cos(at) * r * .52, r * .062, 5).map(p => [...p, w + .05]), core, painted);
    }
  }
  m.plate(f, round(u, y, r * .23, 10), [], w + .055, stone, { rim: .055 });
}
