// 정본: 남산 정상 부위별 정본 · 남산케이블카 하부 승차동
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { tileGrounds } from './world-real/tile-grounds.js';
import { seoulPlans, standsIn } from './world-real/seoul-landmarks.js';
import { cableHeight, drawSummit } from './world-real/namsan-summit.js';
import { namsanBuildings } from './world-real/namsan-buildings.js';
import { Parts } from './world-real/parts.js';
import { namsanTowerFrom } from './world-real/buildings.js';
import { towerSite } from './world-real/street-buildings/namsan-tower.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
function read(id) {
  const tile = tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    return [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz', root))))];
  })));
  const ground = tileGrounds(tile).terrainAt;
  const before = seoulPlans(tile, ground);
  tile.manifest.namsanTower = namsanTowerFrom(tile.manifest, index.grid, towerSite);
  return { tile, ground, before, plans: seoulPlans(tile, ground) };
}
const upper = read('-12_0'), lower = read('-13_0');
const station = lower.plans.find(p => p.name === '남산케이블카 하부 승차동');
const cable = upper.plans.find(p => p.kind === '케이블카');

test('남산 하부 승차동은 원본 5층 상가 하나만 대체하고 지붕 높이를 유지한다', () => {
  assert.ok(!lower.before.some(p => p.name === station.name));
  assert.deepEqual(standsIn([station], lower.tile.structures.buildings), ['gis_buildings/11140000070710:0']);
  const parts = new Parts(), [item] = station.shells;
  assert.equal(item.floors, 5);
  namsanBuildings[station.name].draw(parts, station.shells, lower.ground);
  assert.ok(parts.position.every(Number.isFinite));
  const top = parts.position.reduce((max, v, i) => i % 3 === 1 ? Math.max(max, v) : max, 0);
  assert.ok(Math.abs(top - item.baseY - item.heightM) < .01);
  console.log('하부 승차동 삼각형', parts.index.length / 3);
});

test('중간 지주 높이를 보존하고 두 선로가 하부 승차동 도르래에 닿는다', () => {
  const old = upper.before.find(p => p.kind === '케이블카');
  assert.equal(cableHeight(cable, cable.length * .32), cableHeight(old, old.length * .32));
  const [dx, dz] = cable.axis, [u, v] = station.axis;
  let clearance = Infinity;
  for (const lane of [-2.35, 2.35]) {
    for (let i = 0; i <= 550; i++) {
      const s = 6 + (cable.length - 6) * i / 550;
      const x = cable.point[0] + dx * s + dz * lane, z = cable.point[1] + dz * s - dx * lane;
      const h = cable.floor + cableHeight(cable, s);
      const terrain = x < -480 ? lower.ground(x + 960, z) : upper.ground(x, z);
      clearance = Math.min(clearance, h - terrain);
      if (i < 550) continue;
      const a = x + 960 - station.point[0], b = z - station.point[1];
      assert.ok(Math.abs(a * v - b * u - (1.263 - lane)) < .001);
      assert.ok(Math.abs(a * u + b * v - 3.746) < .001);
      assert.ok(Math.abs(h - station.floor - 16.34 - 1.26) < .001);
    }
  }
  assert.ok(clearance > 5);
  const parts = new Parts();
  for (const plan of upper.plans.filter(p => ['팔각정', '봉수대', '케이블카'].includes(p.kind))) drawSummit(parts, plan, upper.ground);
  assert.ok(parts.index.length / 3 <= 110000);
  console.log('선로와 지면 최소 간격', clearance, '정상 삼각형', parts.index.length / 3);
});
