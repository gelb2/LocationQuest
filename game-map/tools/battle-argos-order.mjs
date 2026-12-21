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
for (let a = 0; a < places.length; a++) for (let b = a + 1; b < places.length; b++) {
  const path = cityRoute(graph, points[a], points[b]);
  if (!path) throw new Error(places[a].id + ' → ' + places[b].id);
  let metres = 0;
  for (let i = 1; i < path.length; i++) metres += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  distances.get(places[a].id).set(places[b].id, metres);
  distances.get(places[b].id).set(places[a].id, metres);
}
const order = orderByRoad(places.map(({ id }) => id), (a, b) => distances.get(a).get(b));
writeFileSync(new URL('../src/battle/argos-long.json', import.meta.url), JSON.stringify(order, null, 2) + '\n');
console.log(order.join(' → '));
