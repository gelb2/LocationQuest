// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import places from '../src/battle/argos-places.json' with { type: 'json' };
import { orderByRoad } from '../src/battle/argos-order.js';
import { decodeRoads } from '../src/battle/navigation-data.js';
import { cityGraph, cityRoute } from '../src/battle/navigation-graph.js';
import { epsg5186 } from '../src/mapped/tile-index.js';

const roads = decodeRoads(gunzipSync(readFileSync(new URL('../public/cities/seoul/navigation/roads.bin.gz', import.meta.url))));
const graph = cityGraph(roads), [west, north] = roads.grid;
const points = places.map(({ coords: { lat, lng } }) => {
  const [x, y] = epsg5186(lng, lat);
  return [x - west, north - y];
});
const distances = new Map(places.map(({ id }) => [id, new Map()]));
// 홍대입구에 들어가는 길과 나오는 길이 달라 두 방향을 따로 잰다.
for (let a = 0; a < places.length; a++) for (let b = 0; b < places.length; b++) {
  if (a === b) continue;
  const path = cityRoute(graph, points[a], points[b]);
  if (!path) throw new Error(places[a].id + ' → ' + places[b].id);
  let metres = 0;
  for (let i = 1; i < path.length; i++) metres += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  distances.get(places[a].id).set(places[b].id, metres);
}
const order = orderByRoad(places.map(({ id }) => id), (a, b) => distances.get(a).get(b));
writeFileSync(new URL('../src/battle/argos-long.json', import.meta.url), JSON.stringify(order, null, 2) + '\n');
console.log(order.join(' → '));
