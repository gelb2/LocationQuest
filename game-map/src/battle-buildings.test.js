// 정본: [광주 지도 전투](../../game-mode/README.md#광주-지도-전투)
// 광주 조각 556개의 건물을 모두 짓고, 무너질 때 지울 삼각형이 없는 건물이 한 채도 없는지 센다. 전용 모형을 더하며 주인을 빠뜨리면 여기서 걸린다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MeshStandardMaterial } from 'three';
import { recordedWorks } from './mapped/record-cover.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { groundSampler } from './mapped/spatial.js';
import { assembleBuildings } from './world-real/buildings.js';
import { ownership } from './world-real/geometry.js';
import { assembleGreenhouses } from './world-real/greenhouses.js';
import { hanokPlans, assembleOldTown, inGate } from './world-real/hanok.js';
import { ownModels } from './world-real/street-buildings/own-models.js';

// 간판 글자는 화면의 캔버스에 쓴다. 여기서는 삼각형만 세므로 아무것도 그리지 않는 캔버스를 준다.
const pen = new Proxy({}, { get: (own, key) => own[key] ?? (() => ({ width: 1, addColorStop() {}, data: [] })), set: (own, key, value) => { own[key] = value; return true; } });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) };

const root = new URL('../public/tiles/', import.meta.url), read = path => JSON.parse(readFileSync(new URL(path, root))), index = read('index.json');
const sceneOf = id => tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`)])));
const mats = { roof: { key: 'roof' }, roofTile: { key: 'tile' }, facades: Array.from({ length: 12 }, (_, i) => ({ key: i })), street: { map: null, normalMap: null }, hallRoof: new MeshStandardMaterial(), fortress: new MeshStandardMaterial() };
const collect = () => ({ meshes: [], add(...list) { this.meshes.push(...list); } });

test('광주의 건물은 모두 부술 수 있다', { timeout: 600_000 }, () => {
  const missing = [], kinds = {}; let all = 0;
  ownership.on = true;
  try {
    for (const id of Object.keys(index.tiles)) {
      const data = sceneOf(id), { buildings } = data.structures, ground = groundSampler(data.elevation), owned = new Set(), group = collect();
      const halls = hanokPlans(data, ground), gates = new Set(halls.map(plan => plan.id)), works = recordedWorks(data), models = ownModels(data);
      const special = item => item.roof === 'hanok' || item.role === 'greenhouse' || works.has(item.id) || gates.has(item.id) || models.some(({ plan }) => plan.item.id === item.id);
      assembleBuildings(group, buildings, mats, new Set(buildings.filter(special).map(item => item.id)));
      for (const { draw } of models) draw(group, mats);
      if (buildings.some(item => item.roof === 'hanok')) assembleOldTown(group, data, ground, mats, new Set(gates), inGate(halls));
      for (const mesh of group.meshes) for (const [owner, , count] of mesh.geometry?.userData.owners ?? []) if (count) owned.add(owner);
      const green = collect();
      assembleGreenhouses(green, buildings);
      // 온실은 한 채가 인스턴스 하나, 성문은 자기 모형 하나, 승강장은 주인 없는 삼각형을 윤곽으로 지운다(battle/models.js).
      const houses = buildings.filter(item => item.role === 'greenhouse'), whole = houses.length === (green.meshes[0]?.count ?? 0);
      for (const item of buildings) {
        all++;
        const kind = models.find(({ plan }) => plan.item.id === item.id)?.name ?? (item.role === 'greenhouse' ? '온실' : gates.has(item.id) ? '성문' : works.has(item.id) ? '승강장' : item.roof === 'hanok' ? '한옥' : '보통');
        kinds[kind] = (kinds[kind] ?? 0) + 1;
        if (!(owned.has(item.id) || kind === '온실' && whole || kind === '성문' || kind === '승강장')) missing.push(`${id} ${item.id} ${kind}`);
      }
    }
  } finally { ownership.on = false; ownership.id = undefined; }
  assert.deepEqual(missing.slice(0, 20), [], `부술 수 없는 건물 ${missing.length}채`);
  assert.ok(all > 60_000);
  for (const kind of ['참조은병원', '광주종합터미널', 'GA타워', '한옥', '성문', '온실']) assert.ok(kinds[kind], kind + ' 을 세지 못했다');
});
