// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Group } from 'three';
import { indoors, regionLight } from './lighting.js';
import { tileBuildingSteps } from './world-real/tile-buildings.js';

test('밤이 되면 전용 모형의 창에 불이 켜지고 낮에는 꺼진다', () => {
  let profile;
  const group = new Group(), item = { id: '집', sourceId: '집', baseY: 0 };
  const tile = { data: { structures: { buildings: [item] } }, terrainAt: () => 0, partModels: [{ item, made: { parts: new BufferGeometry() } }], light: [], tick: [], use: { model() {}, drawn() {}, list: () => [] } };
  for (const _ of tileBuildingSteps(group, tile, { shapes: { shells: [] }, mats: { facades: [] }, replaced: new Set(), modelled: new Set(['집']), civic: [], profile: () => profile, stands: () => [] }));
  const { dusk } = group.children.find(({ name }) => name === 'Parts model 집').material.userData;
  const at = name => { profile = regionLight(name); for (const set of tile.light) set(); return dusk.value; };
  assert.equal(at('day'), 0);
  assert.ok(at('night') > .5, `밤의 값이 ${dusk.value}이다`);
  assert.equal(dusk.value, profile.glow);
  // 겨울 낮처럼 해가 덜 드는 장면에서 간판은 켜지지만 창은 켜지지 않는다.
  profile = { ...regionLight('day'), lit: .3 };
  for (const set of tile.light) set();
  assert.ok(indoors(profile) > .5);
  assert.equal(dusk.value, 0);
});
