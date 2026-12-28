// 정본: [자료값과 표현값](../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { outward } from './mapped/building-settings.js';
import { containsPoint } from './mapped/polygon-coverage.js';
import { districtPalette } from './mapped/spatial.js';
import { buildingSteps } from './world-real/buildings.js';
import { windows } from './world-real/factory/exterior.js';
import { wallFrame } from './world-real/street-buildings/exterior-geometry.js';
import { pilotisCars, pilotisItems, pilotisSteps } from './world-real/factory/pilotis.js';
import { drain } from './world-real/steps.js';
import { sharedFaces } from '../../verification/pilotis-joint.mjs';

const near = ([ax, az], [bx, bz], x, z) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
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
  item.ring = outward(item).ring;
  const raised = pilotisItems([item]), group = new Group(), paint = () => new MeshBasicMaterial(), facades = Array.from({ length: districtPalette.length + windows.length }, paint), roof = paint(), stone = paint();
  drain(buildingSteps(group, raised, { facades, roof, roofTile: roof }));
  const walls = group.children.filter(mesh => facades.includes(mesh.material)), under = new Group();
  under.cars = [];
  drain(pilotisSteps(under, raised, stone));
  assert.ok(walls.length && under.children.length);
  assert.deepEqual(sharedFaces(walls, under.children), []);
});

for (const [name, ring] of Object.entries(rings)) test(`${name} 필로티는 비탈에서 땅을 딛고 윤곽 안에 선다`, () => {
  const item = outward({ id: 'gis_buildings/1', source: 'gis_buildings', sourceId: 'gis_buildings/1', use: '다세대주택', year: 2010, heightM: 16.25, floors: 6, baseY: 20, ring, holes: [], point: [5, 5], settings });
  const middle = ring.slice(1).reduce((sum, [x]) => sum + x, 0) / (ring.length - 1), land = x => 20 + (x - middle) * .06, under = new Group();
  under.cars = [];
  drain(pilotisSteps(under, pilotisItems([item]), new MeshBasicMaterial(), { ground: land }));
  let feet = 0;
  for (const { geometry: { attributes: { position: p }, index } } of under.children) for (let i = 0, count = index?.count ?? p.count; i < count; i += 3) {
    const face = [0, 1, 2].map(k => { const at = index ? index.getX(i + k) : i + k; return [p.getX(at), p.getY(at), p.getZ(at)]; }), low = Math.min(...face.map(q => q[1])), high = Math.max(...face.map(q => q[1]));
    if (high > 22.55) continue;
    for (const [x, y, z] of face) {
      assert.ok(containsPoint({ ring: item.ring, holes: [] }, [x, z]) || item.ring.some((b, k) => k && wallFrame(item.ring[k - 1], b).length > 0 && near(item.ring[k - 1], b, x, z) < .1), `${x} ${z}`);
      // 기둥과 벽은 천장 밑에서 땅까지 한 번에 내려온다. 차양처럼 매달린 것은 높이가 0.4 m보다 낮다.
      if (high - low > .4 && y < low + .01) { feet++; assert.ok(y <= land(x) + .01, `${y} ${land(x)}`); }
    }
  }
  assert.ok(feet > 20);
  for (const [x, y] of under.cars) assert.ok(Math.abs(y - land(x)) < .12);
});

test('기둥 밑에 세운 차는 그림자를 받기만 한다', () => {
  const group = new Group();
  pilotisCars(group, [[0, 0, 0, 0, 0, 'sedan'], [3, 0, 0, 0, 1, 'suv']]);
  assert.deepEqual(group.children.map(({ castShadow, receiveShadow }) => [castShadow, receiveShadow]), [[false, true], [false, true]]);
});
