import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readJson } from '../../game-map/src/mapped/load-scene.js';
import { loadTileIndex, loadTile, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';
import { towerSite } from '../../game-map/src/world-real/street-buildings/namsan-tower.js';
import { prepareNamsanBuildings } from '../../game-map/src/world-real/buildings.js';
import { civicPlans } from '../../game-map/src/world-real/civic.js';
import { hanokPlans, villagePlan } from '../../game-map/src/world-real/hanok.js';
import { seoulPlans } from '../../game-map/src/world-real/seoul-landmarks.js';
import { tileGrounds } from '../../game-map/src/world-real/tile-grounds.js';

export async function inspect(pictures) {
  const base = new URL('../../game-map/public/cities/seoul/', import.meta.url).href;
  const opts = { fetcher: async url => new Response(await readFile(new URL(url))) };
  const index = await loadTileIndex(base, opts);
  const { size, west, north } = index.grid;
  const [tx, ty] = towerSite;
  // Keep coverage of both the original mission centre and the shaft itself.
  const centers = [towerSite, epsg5186(126.988232, 37.551317)];
  const near = (x, y, margin = 0) => centers.some(([u, v]) => Math.max(Math.abs(x - u), Math.abs(y - v)) < 1000 + margin);
  const ids = new Set(), generic = {}, buildings = [];
  for (const [id, p] of pictures) {
    const [x, y] = epsg5186(p.longitude, p.latitude);
    const tile = Math.floor((x - west) / size) + '_' + Math.floor((north - y) / size);
    assert.ok(index.tiles[tile], id + ' 촬영 지점이 지도 밖입니다.');
    ids.add(tile);
    Object.assign(p, { x, y, tile });
  }
  for (const id of Object.keys(index.tiles)) {
    const [a, b] = id.split('_').map(Number);
    const x = west + (a + .5) * size, y = north - (b + .5) * size;
    if (near(x, y, size / 2)) ids.add(id);
  }
  for (const id of ids) {
    const { bytes } = await loadTile(base, index, id, opts);
    const data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, readJson(v)])));
    const [a, b] = data.manifest.anchor;
    const x = west + a, y = north - b;
    data.manifest.namsanTower = [tx - x, y - ty];
    prepareNamsanBuildings(data);
    for (const b of data.structures.buildings) {
      const px = x + b.point[0], py = y - b.point[1];
      if (b.source === 'gis_buildings' && near(px, py))
        buildings.push([b.sourceId.split('/')[1], px, py, b.floors, b.heightM, b.heightQuality]);
    }
    const ground = tileGrounds(data).terrainAt, models = seoulPlans(data, ground);
    for (const f of civicPlans(data, ground, true, models, hanokPlans(data, ground), villagePlan(data))) {
      if (f.custom) continue;
      for (const [key, p] of pictures) {
        if (p.name === f.name && Math.hypot(p.x - x - f.origin[0], p.y - y + f.origin[1]) < 2)
          generic[key] = [p.name, f.look.style];
      }
    }
  }
  return { tiles: [...ids].sort(), buildings, generic };
}
