// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { districtPalette } from './mapped/spatial.js';
import { buildingSteps } from './world-real/buildings.js';
import { windows } from './world-real/factory/exterior.js';
import { pilotisItems, pilotisSteps } from './world-real/factory/pilotis.js';
import { drain } from './world-real/steps.js';
import { sharedFaces } from '../../verification/pilotis-joint.mjs';

const settings = { facade: { preset: 'brick-red', base: { finish: 'stone-rough', heightM: 3, color: '#979690' } }, roof: { shape: 'flat' }, entrance: { type: 'pilotis' } };
const rings = {
  네모: [[0, 0], [0, 10], [14, 10], [14, 0], [0, 0]],
  기역자: [[0, 0], [0, 16], [8, 16], [8, 8], [18, 8], [18, 0], [0, 0]],
  // 강남역의 gis_buildings/11680000147180:0. 짧은 턱과 직각이 아닌 모서리가 있다.
  강남역: [[-446.4, 258.29], [-446.54, 257.41], [-439.7, 254.66], [-439.01, 254.6], [-437.51, 257.5], [-436.54, 257.22], [-431.65, 269.75], [-432.51, 270.19], [-431.45, 273.44], [-432.09, 273.79], [-432.23, 273.47], [-439.54, 276.13], [-439.89, 275.47], [-449.28, 279.32], [-455.94, 262], [-446.4, 258.29]],
  // 폭이 좁아 현관 차양이 바깥 벽에 닿던 gis_buildings/11590000319480:0.
  '좁은 건물': [[-159.05, 68.73], [-152.05, 65.77], [-150.06, 70.49], [-150.19, 70.54], [-148.37, 74.85], [-150.8, 75.88], [-151.14, 75.07], [-153, 75.16], [-153.11, 74.9], [-154.78, 75.6], [-154.53, 76.18], [-155.7, 76.68], [-159.05, 68.73]],
};

for (const [name, ring] of Object.entries(rings)) test(`${name} 필로티의 기둥과 보는 들어 올린 벽과 같은 면에 겹치지 않는다`, () => {
  const item = { id: 'gis_buildings/1', source: 'gis_buildings', sourceId: 'gis_buildings/1', use: '다세대주택', year: 2010, heightM: 16.25, floors: 6, baseY: 20, ring, holes: [], point: [5, 5], settings };
  const raised = pilotisItems([item]), group = new Group(), paint = () => new MeshBasicMaterial(), facades = Array.from({ length: districtPalette.length + windows.length }, paint), roof = paint(), stone = paint();
  drain(buildingSteps(group, raised, { facades, roof, roofTile: roof }));
  const walls = group.children.filter(mesh => facades.includes(mesh.material)), under = new Group();
  under.cars = [];
  drain(pilotisSteps(under, raised, stone));
  assert.ok(walls.length && under.children.length);
  assert.deepEqual(sharedFaces(walls, under.children), []);
});
