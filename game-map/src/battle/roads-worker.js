// 정본: [광주 지도 전투](../../../game-mode/README.md#광주-지도-전투)
// 탱크 둘레 조각들의 차도를 한 길로 잇는다. 잇는 규칙은 지도의 walkingNetwork 그대로이고, 건물과 물에 걸리는 구간과 끊긴 다리는 뺀다.
// 수백 밀리초가 걸리므로 화면을 멈추지 않게 따로 돈다.
import { areaIndex } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { boxIndex, boxOf } from '../mapped/area-index.js';
import { walkingNetwork } from '../mapped/walking-route.js';

onmessage = ({ data: { id, roads, bridges, broken, buildings, water, widths } }) => {
  const built = boxIndex(buildings.map(ring => [...boxOf({ ring }, 1), { ring, holes: [] }])), wet = areaIndex(water.map(ring => ({ ring, holes: [] }))), decks = areaIndex(bridges), gone = areaIndex(broken.map(ring => ({ ring, holes: [] })));
  const blocked = (x, z) => gone(x, z) || wet(x, z) && !decks(x, z) || built(x, z).some(([, , , , shape]) => containsPoint(shape, [x, z]) || edgeDistance(shape, x, z) < .4);
  const out = {};
  for (const [name, width] of Object.entries(widths)) {
    const { nodes, edges } = walkingNetwork({ roads: roads.filter(road => road.widthM >= width), bridges: bridges.filter(deck => deck.widthM >= 8) });
    const links = [];
    for (let a = 0; a < nodes.length; a++) for (const [b, length] of edges[a]) {
      if (b < a) continue;
      const [ax, az] = nodes[a], dx = nodes[b][0] - ax, dz = nodes[b][1] - az, n = Math.max(1, Math.ceil(length / 1.5));
      let bad = false;
      for (let i = 0; i <= n && !bad; i++) bad = blocked(ax + dx * i / n, az + dz * i / n);
      if (!bad) links.push(a, b, length);
    }
    out[name] = { nodes, links };
  }
  postMessage({ id, out });
};
