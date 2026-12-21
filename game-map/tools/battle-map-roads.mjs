// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tileOf } from '../src/mapped/tile-index.js';
import { roadIsFootpath } from '../src/mapped/road-roles.js';

const root = new URL('../public/', import.meta.url);
function read(url) {
  return JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(url.href + '.gz'))));
}
for (const path of ['', 'cities/seoul/']) {
  const base = new URL(path, root), index = read(new URL('tiles/index.json', base)), { size } = index.grid;
  const roads = [], bridges = new Map();
  for (const [id, entry] of Object.entries(index.tiles)) {
    const [col, row] = tileOf(id), ox = (col + .5) * size, oz = (row + .5) * size;
    const data = read(new URL(`tiles/${id}/mobility-${entry.layers.mobility[0].slice(0, 12)}.json`, base)).data;
    const points = line => line.flatMap(([x, z]) => [Math.round(x + ox), Math.round(z + oz)]);
    for (const road of data.roads) {
      if (road.widthM < 16 || roadIsFootpath(road)) continue;
      for (const line of road.centerlines ?? []) if (line.length > 1) roads.push(points(line));
    }
    for (const bridge of data.bridges) {
      const name = bridge.name?.trim();
      if (!name || !/(대교|교)$/.test(name) || /철교|철도|육교/.test(name) || bridge.widthM < 9 || roadIsFootpath(bridge)) continue;
      const line = bridge.endpoints ?? bridge.ring;
      if (line.length < 2) continue;
      const ring = points(line), box = bridges.get(name) ?? [Infinity, Infinity, -Infinity, -Infinity, 0];
      for (let i = 0; i < ring.length; i += 2) {
        box[0] = Math.min(box[0], ring[i]); box[1] = Math.min(box[1], ring[i + 1]);
        box[2] = Math.max(box[2], ring[i]); box[3] = Math.max(box[3], ring[i + 1]);
      }
      box[4] = Math.max(box[4], bridge.widthM);
      bridges.set(name, box);
      if (bridge.endpoints && bridge.widthM >= 16) roads.push(ring);
    }
  }
  const names = [...bridges].map(([name, [a, b, c, d, width]]) =>
    [name, Math.round((a + c) / 2), Math.round((b + d) / 2), Math.round(Math.max(width, Math.hypot(c - a, d - b)))])
    .sort((a, b) => b[3] - a[3]);
  writeFileSync(new URL('navigation/map-roads.json.gz', base), gzipSync(JSON.stringify({ roads, bridges: names }), { level: 9 }));
}
