// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import places from './navigation-avoid.json' with { type: 'json' };
import { overRing } from './navigation-ring.js';

/** 길이에 더하는 값(m). 대흥동 안의 길은 토막마다, 홍대입구로 갈 때 피하는 자리는 지날 때마다 더한다. */
export const inside = 3000, gate = 1500;

/** 대흥동으로 가거나 대흥동에서 나올 때만 대흥동 안의 길을 쓰고, 홍대입구에는 신촌 북쪽으로 돌아 들어간다. 그 도시의 도로망이 아니면 없다. */
export function avoidance(nodes, edges, [west, north]) {
  const local = (x, y) => [x - west, north - y], ring = places.daeheung.map(([x, y]) => local(x, y)), hongdae = local(...places.hongdae);
  const costs = new Map();
  for (const [x, y, u, v] of places.gates) {
    const line = [local(x, y), local(u, v)];
    for (const edge of edges) if (overRing(nodes[edge.a], nodes[edge.b], line)) costs.set(edge, gate);
  }
  const inner = new Set(edges.filter(edge => overRing(nodes[edge.a], nodes[edge.b], ring)));
  if (!inner.size) return;
  const within = point => overRing(point, point, ring);
  return (from, to) => {
    const through = within(from) || within(to), arriving = Math.hypot(to[0] - hongdae[0], to[1] - hongdae[1]) < 30;
    return edge => (inner.has(edge) && !through ? inside : 0) + (arriving ? costs.get(edge) ?? 0 : 0);
  };
}
