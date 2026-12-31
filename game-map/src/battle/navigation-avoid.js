// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import places from './navigation-avoid.json' with { type: 'json' };
import { overRing, segmentOverRing } from './navigation-ring.js';

/** 길이에 더하는 값(m). 대흥동 안의 길은 토막마다, 홍대입구로 갈 때 피하는 자리는 지날 때마다 더한다. */
export const inside = 3000, gate = 1500;

/** 대흥동으로 가거나 대흥동에서 나올 때만 대흥동 안의 길을 쓰고, 홍대입구에는 신촌 북쪽으로 돌아 들어간다. 그 도시의 도로망이 아니면 없다. */
export function avoidance(nodes, links, lengths, [west, north]) {
  const local = (x, y) => [x - west, north - y], ring = places.daeheung.map(([x, y]) => local(x, y)), hongdae = local(...places.hongdae);
  const gates = places.gates.map(([x, y, u, v]) => [local(x, y), local(u, v)]);
  const flags = new Uint8Array(lengths.length);
  let hasInner = false;
  for (let edge = 0; edge < lengths.length; edge++) {
    if (!lengths[edge]) continue;
    const a = links[edge * 3] * 2, b = links[edge * 3 + 1] * 2;
    const ax = nodes[a], az = nodes[a + 1], bx = nodes[b], bz = nodes[b + 1];
    if (segmentOverRing(ax, az, bx, bz, ring)) { flags[edge] |= 1; hasInner = true; }
    if (gates.some(line => segmentOverRing(ax, az, bx, bz, line))) flags[edge] |= 2;
  }
  if (!hasInner) return;
  const within = point => overRing(point, point, ring);
  return (from, to) => {
    const through = within(from) || within(to), arriving = Math.hypot(to[0] - hongdae[0], to[1] - hongdae[1]) < 30;
    return edge => ((flags[edge] & 1) && !through ? inside : 0) + (arriving && (flags[edge] & 2) ? gate : 0);
  };
}
