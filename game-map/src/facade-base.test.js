// 정본: [지도가 가진 것](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { baseTop, facadeSkirt } from './mapped/facade-grid.js';
import { assembleBuildings, assembleFoundations } from './world-real/buildings.js';
import { districtPalette } from './mapped/spatial.js';
import { windows } from './world-real/factory/exterior.js';

const ring = [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]];
const house = (heightM, floors, base) => ({ id: 'gis_buildings/1', source: 'gis_buildings', sourceId: 'gis_buildings/1', use: '단독주택', year: 1990, heightM, floors, baseY: 20, ring, holes: [],
  settings: { facade: { preset: 'brick-red', base: { finish: 'concrete', heightM: base, color: '#979690' } }, roof: { shape: 'flat' } } });
const tops = item => {
  const group = new Group(), facades = Array.from({ length: districtPalette.length + windows.length }, () => new MeshBasicMaterial()), roof = new MeshBasicMaterial();
  assembleBuildings(group, [item], { facades, roof, roofTile: roof });
  const out = {};
  for (const mesh of group.children) {
    mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    out[mesh.material === facades[districtPalette.length] ? 'base' : facades.includes(mesh.material) ? 'wall' : 'roof'] = [min.y - item.baseY, max.y - item.baseY];
  }
  return out;
};

test('낮은 건물의 기단은 벽을 다 덮지 않는다', () => {
  for (const [heightM, floors] of [[2.7, 1], [3, 1], [3.15, 4], [2.6, 2], [3.9, 1]]) {
    const { base, wall } = tops(house(heightM, floors, 3));
    assert.ok(Math.abs(base[1] - heightM / 3) < 1e-3, `${heightM}m 벽에 기단 ${base[1]}m`);
    assert.ok(wall[1] >= heightM - 1e-3);
  }
  assert.equal(baseTop(3, 9.6), 3);
  assert.equal(baseTop(2, 3.2), 2);
  assert.ok(Math.abs(baseTop(.5, 1.2) - .4) < 1e-9);
  assert.equal(baseTop(undefined, 6), .6);
});

test('기단을 낮춰도 비탈 아래쪽 땅까지 벽이 이어진다', () => {
  const item = house(3, 1, 3), slope = x => 20 - x * .4, group = new Group();
  assembleFoundations(group, [item], slope, new MeshBasicMaterial());
  const [mesh] = group.children;
  mesh.geometry.computeBoundingBox();
  assert.ok(mesh.geometry.boundingBox.min.y < slope(12));
  assert.ok(mesh.geometry.boundingBox.max.y > item.baseY - facadeSkirt);
  assert.ok(Math.abs(tops(item).base[0] + facadeSkirt) < 1e-5);
});
