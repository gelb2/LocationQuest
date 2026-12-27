// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 절단 조각 칸이 다른 건물의 잔해로 다 찼을 때도, 새로 무너지는 큰 건물의 모든 층에 벽이 걸리는지 실제 모형으로 본다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { battle, seedRandom } from '../../verification/cut-alloc/fixture.mjs';
import { soup } from './battle/cut.js';
import { partsHash } from './mapped/building-settings.js';
import { partsModel } from './world-real/factory/index.js';
import { smallParts } from './world-real/small-attributes.js';

seedRandom();
const site = await battle(), { field, cut } = site;
Object.assign(field, { puff() {}, grain() {}, crack() {} });
const city = new URL('../public/cities/seoul/', import.meta.url), bare = new T.MeshStandardMaterial(), wall = new T.MeshStandardMaterial();
const read = (dir, name) => JSON.parse(gunzipSync(readFileSync(new URL(readdirSync(new URL(dir, city)).find(file => name.test(file)), new URL(dir, city)))));

/** 조각 `id` 의 전용 모형 `key` 를 지도가 짓는 것과 같이 만들어 세운다. */
function stand(id, key) {
  const item = read(`tiles/${id}/`, /^structures-.*\.json\.gz$/).data.buildings.find(item => item.id === key);
  const hash = partsHash(read('buildings/tiles/', new RegExp(`^${id}-`)).buildings[item.sourceId]);
  const made = partsModel(read('buildings/models/', new RegExp(`^${hash}\\.`)), { outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors });
  smallParts(made.parts);
  const tile = site.open(id, [{ ...item, baseY: 0 }]), [b] = tile.houses;
  tile.group = new T.Group();
  b.model = [[made.parts, bare], [made.wall, wall]].filter(([geometry]) => geometry).map(([geometry, material]) => ({ from: soup({ geometry, material }), material }));
  for (const { from } of b.model) for (let i = 1; i < from.position.length; i += 3) b.h = Math.max(b.h, from.position[i]);
  b.isTall = b.h > 16;
  b.special = true;
  return b;
}
/** 층마다 걸린 조각의 삼각형 수와 덮는 상자. */
const storeys = b => b.tiers.map(({ grp }) => {
  const box = new T.Box3();
  for (const mesh of grp.userData.cuts) box.union(mesh.geometry.boundingBox);
  return [grp.userData.cuts.reduce((sum, mesh) => sum + mesh.geometry.drawRange.count, 0) / 3, ...box.min, ...box.max];
});
const push = new T.Vector3(1, 0, 0);
/** 맞힌 뒤 다 떼어 내고 `more` 프레임을 더 돌린다. */
function fell(b, more = 0) {
  field.beforeCollapse(b, push, new T.Vector3(b.x, 2, b.z));
  for (let i = 0; !b.group && i < 60; i++) site.step(1);
  assert.ok(b.group);
  site.step(more);
}

const hall = ['평화의전당', '-6_-5', 'gis_buildings/11230000232350:0'];
const others = [['국회의사당', '-19_3', 'gis_buildings/11560000261600:0'], ['롯데월드몰', '-2_5', 'ngii/B0010000000RHQV16:0'], ['KBS홀', '-19_3', 'gis_buildings/11560000254080:0'], hall];
for (const [name, id, key] of others) test(`${name}: 칸이 다 찼을 때 맞아도 층마다 벽이 모두 걸린다`, t => {
  t.after(() => field.restoreBuildings());
  // 먼저 무너져 칸을 채우는 건물. 평화의전당은 혼자서 칸을 거의 다 쓴다.
  const [, crowdId, crowdKey] = name === '평화의전당' ? ['한화', '-7_-3', 'gis_buildings/11230000138760:0'] : hall;
  const b = stand(id, key);
  fell(b);
  const whole = storeys(b);
  assert.ok(whole.length > 1 && whole.every(([triangles]) => triangles > 0), JSON.stringify(whole));
  field.restoreBuildings();
  const before = cut.cutEvictions(), crowd = stand(crowdId, crowdKey), again = stand(id, key);
  fell(crowd, 20);
  assert.ok(cut.cutCounts().some(({ kind, room, active }) => kind === 'detail' && room === 4200 && active > 30), JSON.stringify(cut.cutCounts().filter(bin => bin.kind === 'detail')));
  fell(again);
  assert.deepEqual(storeys(again), whole, `${name}: 빠진 층이 있다`);
  const after = cut.cutEvictions();
  assert.ok(Object.keys(after).some(kind => after[kind] > before[kind]), '칸이 모자라지 않아 견줄 것이 없다');
});
