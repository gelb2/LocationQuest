// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
import { range } from './timber-palace.js';

/** 전돌 벽의 구멍 안에서만 창살이 이어지도록 다각형을 창살 두께만큼 자른다. */
function moonLattice(m, f, u, y, rim, full) {
  const panel = (points, w, hex) => m.leaf(f, points.map(([x, h]) => [u + x, y + h, w]), hex);
  panel(rim, .18, '#b9c0ac');
  const cut = (list, dx, dy, stop) => {
    const next = [], gap = ([x, h]) => dx * x + dy * h - stop;
    for (let i = 0; i < list.length; i++) {
      const p = list[i], q = list[(i + 1) % list.length], a = gap(p), b = gap(q);
      if (a <= 0) next.push(p);
      if (a * b < 0) next.push(p.map((v, k) => v + (q[k] - v) * a / (a - b)));
    }
    return next;
  };
  const bar = (dx, dy, t, half, w, hex) =>
    panel(cut(cut(rim, dx, dy, t + half), -dx, -dy, half - t), w, hex);
  if (m.fine) {
    for (const s of [-1, 1]) for (let i = -6; i <= 6; i++) bar(1, s, i * .3, .018, .21 + s * .008, '#456755');
    for (const s of [-1, 1]) bar(1, 0, s * (full ? .64 : .45), .022, .23, '#385646');
    for (const s of full ? [-1, 0, 1] : [1]) bar(0, 1, s * (full ? .64 : .41), .022, .24, '#385646');
  }
  bar(1, 0, 0, .047, .25, '#304d43');
}

/** 집옥재 북벽 가운데 만월창, 양옆 두 칸씩 반월창. 창틀 두께만큼 벽을 비우고 안쪽에 창을 단다. */
export function libraryWall(m, f, X, base, brick) {
  const stone = m.finish('stone', '#d2c9b6', .25, .34), arch = m.finish('long-brick', '#b87755', .31, .32);
  const high = base + 4.3, depth = .32, out = m.fine ? .45 : .38, holes = [];
  for (const u of [-5.95, -3.15, 0, 3.15, 5.95]) {
    const full = u === 0, r = full ? 1.32 : .91, R = r + .18, y = base + (full ? 2.15 : 2.04);
    const n = m.fine ? 20 : full ? 8 : 6;
    const ring = range(n + 1, i => [Math.cos(i * Math.PI / n), Math.sin(i * Math.PI / n)]);
    const circle = full ? [...ring, ...ring.slice(1, -1).map(([x, h]) => [-x, -h])] : ring;
    const hole = circle.map(([x, h]) => [u + R * x, y + R * h]);
    if (!full) hole.push([u - R, y - .18], [u + R, y - .18]);
    holes.push(hole);
    const rim = circle.map(([x, h]) => [x * r, h * r]);
    moonLattice(m, f, u, y, rim, full);
    for (const side of full ? [1, -1] : [1]) {
      const material = full && side > 0 ? arch : stone;
      const point = (i, rad, w) => [u + rad * ring[i][0], y + side * rad * ring[i][1], w];
      for (let i = 0; i < n; i++) {
        const a = point(i, R, depth), b = point(i + 1, R, depth);
        const [x, h] = ring[i].map((v, k) => v + ring[i + 1][k]);
        // 멀리서는 돌테 바깥 모서리를 벽과 이은 비탈면으로 줄인다. 안쪽 두께는 남긴다.
        const edge = m.fine ? out : depth;
        m.sheet(f, [point(i, R, edge), point(i + 1, R, edge), point(i + 1, r, out), point(i, r, out)], material);
        if (m.fine) m.sheet(f, [a, b, point(i + 1, R, out), point(i, R, out)], material, [x, h * side, 0]);
        m.sheet(f, [point(i, r, .18), point(i + 1, r, .18), point(i + 1, r, out), point(i, r, out)], material, [-x, -h * side, 0]);
      }
    }
    if (!full) {
      m.slab(f, u - R, u + R, y - .18, y, .18, out, stone, 'flru');
      m.slab(f, u - r, u + r, y - .18, y, .18, out, stone, 't');
      if (!m.fine) for (const s of [-1, 1]) {
        const end = u + s * R;
        m.sheet(f, [[end, y, depth], [end, y, out], [u + s * r, y, out]], stone, [0, 1, 0]);
      }
    }
  }
  m.plate(f, [[-X, base], [X, base], [X, high], [-X, high]], holes, depth, brick);
}
