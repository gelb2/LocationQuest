// 정본: [서울역사박물관](../../../../../../design/landmarks/MODERN-CANON.md#서울역사박물관)
// 남쪽 두 줄은 광장 차양과 높이가 비슷하다. 낮은 처마 뒤로 전시실 지붕이 한 번 더 솟는다.
import { face } from '../mason.js';
import { belt, cover, edges, metal, walls } from './parts-modern.js';

export const bottomRoof = 6.37;
export const topRoof = 14.23;

// 옛 사진에서도 폭 6m 안팎의 칸과 가로보가 보이는 쪽만 나눈다.
function grid(m, { f, length }, y, h, count, trim, split) {
  if (split) m.slab(f, 0, length, 9.73, 10.106, -.031, .125, trim, m.fine ? 'ftu' : 'f');
  for (let i = 0; i <= count; i++) {
    const u = i * length / count;
    m.slab(f, Math.max(0, u - .193), Math.min(length, u + .193), y, h, -.021, .171, trim, m.fine ? 'flr' : 'f');
  }
}

export function exhibitionWings(m, plan, stone, trim) {
  const base = plan.filter((_, i) => i !== 8 && i !== 9);
  const end = [.12 * (132.74 - 124.221) / (132.74 - 96.15), -124.221];
  base.splice(29, 0, end);
  const high = [[52.175, -124.221], [52.175, -108.556], ...plan.slice(4, 8), plan[10], plan[11],
    [79.73, -36.282], [79.79, -24.04], ...plan.slice(22, 31), end];
  const porch = e => e.i === 7, gap = e => e.i === 5;
  walls(m, base, -4.26, bottomRoof, stone, { skip: porch });
  cover(m, base, bottomRoof, '#c4c3bd');
  walls(m, high, bottomRoof, topRoof, stone, { skip: gap });
  cover(m, high, topRoof, '#d1cfcb');
  // 위층 벽과 아랫벽의 선이 같은 곳에서는 중간 띠만 돌린다.
  const againstWall = ({ i }) => (i >= 4 && i <= 8) || (i >= 19 && i <= 28);
  belt(m, base, bottomRoof - .047, bottomRoof + .588, .18, trim, porch, bottomRoof, againstWall);
  belt(m, high, topRoof - .077, topRoof + .62, .13, trim, undefined, topRoof);
  for (const e of edges(base)) {
    if (e.i < 4 || e.i > 21 || porch(e)) continue;
    const n = Math.round(e.length / (Math.abs(e.nx) < .5 ? 7.15 : 6));
    grid(m, e, -.987, bottomRoof, Math.max(1, n), trim, false);
  }
  for (const e of edges(high)) {
    // 광장에서 보이는 앞면과 남쪽을 향한 긴 벽, 서쪽 마당 북편의 벽.
    if (gap(e) || e.i > 16) continue;
    grid(m, e, bottomRoof, topRoof, Math.max(1, Math.round(e.length / (Math.abs(e.nx) < .5 ? 7.15 : 6))), trim, true);
  }
  const f = face(79.705, -36.282, 0, 1);
  const pane = m.finish('glass', '#9aaca2', .14, .18);
  m.slab(f, .15, 6.96, bottomRoof + .063, 14.196, .018, .076, pane, 'f');
  if (!m.fine) return;
  for (const u of [1.809, 3.547, 5.285]) m.slab(f, u - .063, u + .063, bottomRoof, topRoof, .054, .102, trim, 'flr');
}

// 서쪽 마당. 양 옆의 아랫보와 윗보 사이에 삼각 철골을 건다.
export function passage(m, cap, trim) {
  const a = -84.35, b = -48.22;
  m.box(17.86, 22.27, 7.31, 7.88, a, b, cap, 'fblrtu');
  m.box(17.75, 22.38, 10.684, 11.025, a, b, cap, 'fblrtu');
  for (const x of [18.01, 22.12]) {
    for (const y of [7.632, 10.412]) m.box(x - .226, x + .226, y, y + .381, a, b, trim, 'lrtu');
    if (!m.fine) continue;
    for (let i = 0; i < 12; i++) {
      const z = a + (b - a) * i / 12;
      const p = m.place([x, i % 2 ? 7.883 : 10.553, z]), q = m.place([x, i % 2 ? 10.553 : 7.883, z + (b - a) / 12]);
      m.parts.bar(p, q, .142, '#893137', { ...metal, sides: 4 });
    }
  }
}
