// 정본: 남산의 두 공원 안내도와 놀이시설
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { parkMaps } from '../tools/namsan-park-maps.mjs';
import { readJson } from './mapped/load-scene.js';
import { loadTileIndex, loadTile, tileScene } from './mapped/load-tiles.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { groundsPlans } from './world-real/grounds.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { playArea } from './world-real/namsan-parks.js';
import maps from './world-real/namsan-park-maps.json' with { type: 'json' };

test('두 공원 안내도가 지도 조각과 일치하고 없는 강을 넣지 않는다', async () => {
  assert.deepEqual(maps, await parkMaps());
  for (const { layers } of Object.values(maps)) {
    assert.equal(layers.water.length, 0);
    assert.ok(layers.roads.length && layers.green.length && layers.buildings.length);
  }
  assert.ok(maps.남산공원.layers.paths.length > 0);
});

test('소월길 놀이시설은 공원 경계 안에서 건물과 차도를 피한다', async () => {
  const base = new URL('../public/cities/seoul/', import.meta.url).href;
  const opts = { fetcher: async url => new Response(await readFile(new URL(url))) };
  const id = '-12_1', index = await loadTileIndex(base, opts);
  const { bytes } = await loadTile(base, index, id, opts);
  const data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([k, v]) => [k, readJson(v)])));
  const ground = tileGrounds(data).terrainAt;
  assert.ok(!groundsPlans(data, ground, true).some(p => p.localPark));
  data.manifest.namsanTower = [0, 0];
  const plans = groundsPlans(data, ground, true).filter(p => p.localPark);
  assert.deepEqual(plans.map(p => p.name).sort(), Object.keys(maps).sort());
  const park = data.surface.green.find(p => p.sourceId === 'osm/way/878546385');
  const plan = plans.find(p => p.name === '소월길어린이공원');
  const positions = playArea(plan, ground).position;
  const obstacles = [...data.structures.buildings, ...data.street.roadSurfaces];
  assert.ok(positions.length > 0 && positions.every(Number.isFinite));
  const zones = new Set();
  for (let i = 0; i < positions.length; i += 3) {
    const u = positions[i], v = positions[i + 2];
    const pt = [plan.point[0] + u, plan.point[1] + v];
    assert.ok(containsPoint(park, pt), String(pt));
    assert.ok(!obstacles.some(s => containsPoint(s, pt)), String(pt));
    zones.add(u > 14 ? '그네' : v > -5 ? '음수대' : '조합놀이대');
  }
  assert.equal(zones.size, 3);
});
