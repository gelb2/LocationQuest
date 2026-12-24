// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 탱크 둘레 조각들의 차도를 한 길로 잇는다. 잇는 규칙은 지도의 walkingNetwork 그대로이고, 건물과 물에 걸리는 구간과 끊긴 다리는 뺀다.
// 수백 밀리초가 걸리므로 화면을 멈추지 않게 따로 돈다.
import { areaIndex } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { boxIndex, boxOf } from '../mapped/area-index.js';
import { roadSpawns } from './road-spawn.js';
import { deckLines } from './deck-line.js';
import { linksUnder } from './deck-under.js';
import { networkBuffers, packNetwork } from './road-net.js';
import { walkingNetwork } from '../mapped/walking-route.js';

/** 고가를 길에 더한다. 이어지는 고가는 끝과 끝이 만나고, 땅에 닿은 끝만 25m 안의 가장 가까운 길과 만난다. */
function raise(nodes, links, strips) {
  const ground = links.length, ends = [];
  for (const { points, down } of strips) {
    const first = nodes.length;
    points.forEach((point, i) => { nodes.push(point); if (i) links.push(first + i - 1, first + i, Math.hypot(point[0] - points[i - 1][0], point[1] - points[i - 1][1])); });
    ends.push([first, down[0]], [nodes.length - 1, down[1]]);
  }
  ends.forEach(([a, down], i) => {
    const [x, z, y] = nodes[a];
    for (const [b] of ends.slice(i + 1)) if (Math.hypot(nodes[b][0] - x, nodes[b][1] - z) < 4 && Math.abs(nodes[b][2] - y) < 1.5) links.push(a, b, Math.hypot(nodes[b][0] - x, nodes[b][1] - z));
    if (!down) return;
    let best, least = 25;
    for (let k = 0; k < ground; k += 3) {
      const [ax, az] = nodes[links[k]], dx = nodes[links[k + 1]][0] - ax, dz = nodes[links[k + 1]][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), gap = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (gap < least) { least = gap; best = [k, ax + dx * t, az + dz * t]; }
    }
    if (!best) return;
    const on = nodes.push([best[1], best[2]]) - 1;
    links.push(a, on, least);
    for (const b of [links[best[0]], links[best[0] + 1]]) links.push(on, b, Math.hypot(nodes[b][0] - best[1], nodes[b][1] - best[2]));
  });
}

const longest = 40; // 한 구간의 가장 긴 길이(m). 다리 하나를 한 구간으로 두면 길목이 멀어 상판에 적이 나올 자리가 없다.
const empty = () => ({ roads: [], bridges: [], strips: [], broken: [], buildings: [], water: [] });
let gathered = empty();

onmessage = ({ data: { id, part, widths } }) => {
  if (part) {
    for (const name in part) for (const row of part[name]) gathered[name].push(row);
    return;
  }
  const { roads, bridges, strips, broken, buildings, water } = gathered;
  gathered = empty();
  const built = boxIndex(buildings.map(ring => [...boxOf({ ring }, 1), { ring, holes: [] }])), wet = areaIndex(water.map(ring => ({ ring, holes: [] }))), decks = areaIndex(bridges), gone = areaIndex(broken.map(ring => ({ ring, holes: [] })));
  const blocked = (x, z) => gone(x, z) || wet(x, z) && !decks(x, z) || built(x, z).some(([, , , , shape]) => containsPoint(shape, [x, z]) || edgeDistance(shape, x, z) < .4);
  const out = {}, wide = bridges.filter(deck => deck.widthM >= 8);
  const lines = deckLines(wide, roads, (x, z) => Boolean(decks(x, z)), blocked);
  for (const [name, width] of Object.entries(widths)) {
    const { nodes, edges } = walkingNetwork({ roads: [...roads, ...lines].filter(road => road.widthM >= width), bridges: wide });
    const links = [];
    for (let a = 0, count = nodes.length; a < count; a++) for (const [b, length] of edges[a]) {
      if (b < a) continue;
      const [ax, az] = nodes[a], dx = nodes[b][0] - ax, dz = nodes[b][1] - az, n = Math.max(1, Math.ceil(length / 1.5));
      let bad = false;
      for (let i = 0; i <= n && !bad; i++) bad = blocked(ax + dx * i / n, az + dz * i / n);
      if (bad) continue;
      const pieces = Math.max(1, Math.ceil(length / longest));
      for (let i = 1, from = a; i <= pieces; i++) { const to = i === pieces ? b : nodes.push([ax + dx * i / pieces, az + dz * i / pieces]) - 1; links.push(from, to, length / pieces); from = to; }
    }
    const above = new Float64Array(links.length / 3).fill(NaN), low = linksUnder(nodes, links, wide, wet, above);
    raise(nodes, links, strips.filter(strip => strip.widthM >= width));
    const under = new Uint8Array(links.length / 3);
    under.set(low);
    out[name] = packNetwork({ nodes, links, under, spawns: name === 'civil' ? undefined : roadSpawns(nodes, links, above) });
  }
  postMessage({ id, out }, Object.values(out).flatMap(networkBuffers));
};
