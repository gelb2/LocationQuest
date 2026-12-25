// 서울 지도에 서는 다리·고가·육교를 하나도 빠뜨리지 않고 적는다. 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node verification/bridge-truth/decks.mjs <쓸 파일.ndjson> [--no-roads]
//
// 조각을 여는 순서(고가 → 터널 → 다리)와 함수가 게임과 같다. 한 줄이 상판 조각 하나다. 좌표는 EPSG:5186(동, 북), 높이는 해발 m.
// lanes는 그 상판에 그리는 차선 줄기다. --no-roads는 도로망에서 구운 차선(deck-roads.json)을 넣지 않은 상태로 적는다.
// layer: bridge(조각의 다리 자료) · strip(고가와 다리 상판) · footbridge(보도육교)
import { createWriteStream, existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { deckKey, withBridges } from '../../game-map/src/mapped/bridge-grade.js';
import { deckLanes } from '../../game-map/src/mapped/deck-roads.js';
import { areaIndex } from '../../game-map/src/mapped/area-index.js';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { withTunnels } from '../../game-map/src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../game-map/src/mapped/viaducts.js';
import { groundSampler } from '../../game-map/src/mapped/spatial.js';

const base = new URL('../../game-map/', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', base);
const json = path => JSON.parse(readFileSync(new URL(path, base)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles))), { size, west, north } = index.grid;
const paving = json('src/world-real/tunnel-paving.json'), tunnels = json('src/world-real/tunnel-records.json'), settled = json('src/world-real/bridges.json'), roads = json('src/world-real/deck-roads.json'), plain = process.argv.includes('--no-roads');
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const out = createWriteStream(process.argv[2]), count = {};
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
  const made = new URL(`src/world-real/viaducts/${id}.json`, base);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withTunnels(data, paving[id], tunnels[id]);
  withBridges(data, plain ? { ...settled[id], roads: undefined } : { ...settled[id], roads: settled[id]?.roads ?? roads[id] });
  const [east, south] = id.split('_').map(Number), x0 = west + (east + .5) * size, y0 = north - (south + .5) * size;
  const put = ([x, z]) => [+(x0 + x).toFixed(2), +(y0 - z).toFixed(2)], ground = groundSampler(data.elevation), wet = areaIndex(data.surface.water);
  const write = row => { count[row.layer] = (count[row.layer] ?? 0) + 1; out.write(JSON.stringify({ tile: id, ...row }) + '\n'); };
  const under = points => points.map(([x, z]) => +ground(x, z).toFixed(2)), waters = points => [...new Set(points.map(([x, z]) => wet(x, z)).filter(Boolean).map(item => item.sourceId ?? item.id))];
  const inner = deck => { const xs = deck.ring.map(p => p[0]), zs = deck.ring.map(p => p[1]), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], step = Math.max(2, Math.hypot(box[2] - box[0], box[3] - box[1]) / 40), hit = areaIndex([deck]), found = []; for (let x = box[0]; x <= box[2]; x += step) for (let z = box[1]; z <= box[3]; z += step) if (hit(x, z)) found.push([x, z]); return found.length ? found : deck.ring; };
  for (const deck of data.mobility.bridges) {
    const at = inner(deck), g = under(at).toSorted((a, b) => a - b);
    write({ layer: 'bridge', key: deckKey(deck), role: deck.role, name: deck.name, width: deck.widthM, y: deck.deckY, stones: deck.stones, crossesWater: deck.crossesWater, ring: deck.ring.map(put), holes: deck.holes.map(hole => hole.map(put)), ground: [g[0], g[g.length >> 1], g.at(-1)], water: waters(at), lanes: deckLanes(deck).map(({ widthM, oneway, path }) => ({ width: widthM, oneway: Boolean(oneway), line: path.map(put) })) });
  }
  for (const [at, strip] of (data.viaducts?.strips ?? []).entries()) {
    const rows = sections(strip), line = rows.map(({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]);
    const fine = line.flatMap((p, i) => { if (!i) return [p]; const q = line[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 4)); return Array.from({ length: n }, (_, k) => [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]); });
    write({ layer: 'strip', key: strip.id, at, kind: strip.kind, foot: strip.foot ?? 0, name: strip.name, lanes: strip.lanes, oneway: strip.oneway, from: strip.from, line: rows.map(({ l, r, y }) => [...put(l), ...put(r), +y.toFixed(2)]), ground: under(line), water: waters(fine) });
  }
  for (const item of data.street.footbridges ?? []) write({ layer: 'footbridge', key: item.id ?? item.sourceId, name: item.name, width: item.widthM, y: item.deckY, path: item.path.map(put) });
}
out.end(() => console.log(JSON.stringify(count)));
