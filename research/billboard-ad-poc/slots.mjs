// 정본: [광고판 연동 기록](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md#광고-자리-후보)
// 지도 조각 자료에서 광고 자리 후보를 센다. 지도 화면과 같은 함수(tileScene, stopSites)로 정류장 쉘터를 고른다.
// 사용: node research/billboard-ad-poc/slots.mjs [조각 폴더] [결과 JSON]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { stopSites } from '../../game-map/src/mapped/stop-sites.js';
import { isTrading } from '../../game-map/src/world-real/ground-floor.js';

const base = resolve(process.argv[2] ?? 'game-map/public/tiles');
const output = process.argv[3] && resolve(process.argv[3]);
const index = JSON.parse(readFileSync(resolve(base, 'index.json'), 'utf8'));
// 쉘터 광고 상자의 앞뒤 면: bus-stops.js의 `both(1.97, .082, { size: [.98, 1.6] })`.
const poster = { width: .98, height: 1.6, faces: 2, centreY: 1.18 };

const toWgs = ([lon, lat], [x, z]) => [
  +(lon + x / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6), +(lat - z / 110574).toFixed(6)];

const tiles = [];
let stops = 0, roofed = 0, shopBuildings = 0, shopNames = 0;
for (const [id, entry] of Object.entries(index.tiles)) {
  const layers = {};
  for (const name of tileLayers) {
    const digest = entry.layers[name][0].slice(0, 12);
    // 서울 타일은 큰 레이어를 gzip으로 둔다(.json.gz).
    const file = resolve(base, id, `${name}-${digest}.json`);
    layers[name] = JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));
  }
  const data = tileScene(index, id, layers);
  const sites = stopSites(data);
  const shelters = sites.filter(stop => stop.roofed);
  const trading = data.structures.buildings.filter(isTrading);
  stops += sites.length;
  roofed += shelters.length;
  shopBuildings += trading.length;
  shopNames += trading.reduce((sum, item) => sum + (item.shops?.length ?? 0), 0);
  if (shelters.length) tiles.push({ id, shelters: shelters.map(stop => ({
    name: stop.name ?? null, number: stop.number ?? null, wgs84: toWgs(entry.center, stop.point) })) });
}
tiles.sort((a, b) => b.shelters.length - a.shelters.length);
const perTile = tiles.map(tile => tile.shelters.length);
const result = {
  observedAt: new Date().toISOString(), base, revision: index.revision ?? null, tileCount: Object.keys(index.tiles).length,
  poster, stops, roofed, faces: roofed * poster.faces, tilesWithShelter: tiles.length,
  shelterPerTile: { max: Math.max(0, ...perTile), median: perTile.length ? perTile.sort((a, b) => a - b)[perTile.length >> 1] : 0 },
  excluded: { shopBuildings, shopNames }, tiles,
};
if (output) writeFileSync(output, JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify({ ...result, tiles: result.tiles.slice(0, 5) }, null, 1));
