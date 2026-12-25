// 정본: [지도가 가진 것](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { facadeSkirt } from './mapped/facade-grid.js';
import { pilotisItems } from './world-real/factory/pilotis.js';
import { baseTop, buriedGlass, groundGlass } from './world-real/factory/base-course.js';
import { assembleFoundations, buildingSteps } from './world-real/buildings.js';
import { districtPalette } from './mapped/spatial.js';
import { skinOf, windows } from './world-real/factory/exterior.js';
import { kindById } from './world-real/factory/window-geometry.js';
import { facadePropSteps } from './world-real/facade-props.js';
import { drain } from './world-real/steps.js';

const ring = [[0, 0], [12, 0], [12, 9], [0, 9], [0, 0]];
const house = (heightM, floors, base) => ({ id: 'gis_buildings/1', source: 'gis_buildings', sourceId: 'gis_buildings/1', use: '단독주택', year: 1990, heightM, floors, baseY: 20, ring, holes: [],
  settings: { facade: { preset: 'brick-red', base: { finish: 'concrete', heightM: base, color: '#979690' } }, roof: { shape: 'flat' } } });
const rectOf = item => kindById(skinOf(item).exterior.window).rect;
const draw = (item, ground) => {
  const group = new Group(), facades = Array.from({ length: districtPalette.length + windows.length }, () => new MeshBasicMaterial()), roof = new MeshBasicMaterial();
  drain(buildingSteps(group, [item], { facades, roof, roofTile: roof }, undefined, ground));
  const base = group.children.find(mesh => mesh.material === facades[districtPalette.length]).geometry.attributes.position, tops = new Map();
  // 벽마다 기단의 윗면. 삼각형 둘이 벽 하나다.
  for (let i = 0; i < base.count; i += 6) {
    const at = Array.from({ length: 6 }, (_, k) => [base.getX(i + k), base.getY(i + k) - item.baseY, base.getZ(i + k)]), mid = axis => (Math.min(...at.map(p => p[axis])) + Math.max(...at.map(p => p[axis]))) / 2;
    tops.set(mid(0) < 1 ? 'west' : mid(0) > 11 ? 'east' : mid(2) < 1 ? 'north' : 'south', Math.max(...at.map(p => p[1])));
    assert.ok(Math.abs(Math.min(...at.map(p => p[1])) + facadeSkirt) < 1e-4, '기단의 밑은 그대로다');
  }
  return tops;
};

test('1·2층 건물의 기단은 1층 창턱을 넘지 않는다', () => {
  for (const [heightM, floors] of [[2.7, 1], [3.9, 1], [6.4, 2], [5.6, 2]]) {
    const item = house(heightM, floors, 3), [sill] = groundGlass(item, rectOf(item));
    for (const [side, top] of draw(item)) assert.ok(top <= sill + 1e-3 && top > .2, `${heightM}m ${floors}층 ${side} 기단 ${top}m, 창턱 ${sill}m`);
  }
  assert.equal(baseTop(3, { heightM: 9.6, floors: 3 }, undefined), 3);
  assert.ok(Math.abs(baseTop(3, { heightM: 3.15, floors: 4 }, undefined) - 1.05) < 1e-9);
  assert.equal(baseTop(.5, house(3.2, 1), undefined), .5);
});

test('오르막 땅이 창을 자르는 벽만 기단이 창을 막고, 그 벽의 1층에는 창틀이 없다', () => {
  const item = house(6.4, 2, 3), rect = rectOf(item), [sill, head] = groundGlass(item, rect), slope = x => 20 + Math.max(0, 1 - x) * (sill + .5);
  const tops = draw(item, slope);
  assert.ok(tops.get('west') > head, `서쪽 기단 ${tops.get('west')}m, 창 위 ${head}m`);
  for (const side of ['east', 'north', 'south']) assert.ok(tops.get(side) <= sill + 1e-3 || buriedGlass(item, ...({ north: [ring[0], ring[1]], south: [ring[2], ring[3]] })[side], rect, slope));
  const framed = ground => {
    const lists = drain(facadePropSteps([item], new Set(), () => false, { ground, built: () => undefined, street: () => [] }));
    return Object.entries(lists).filter(([kind]) => kind !== 'pipe').flatMap(([, values]) => Array.from({ length: values.length / 7 }, (_, i) => values.slice(i * 7, i * 7 + 7))).filter(([x, y]) => x < .3 && y < item.baseY + 2.8).length;
  };
  assert.ok(framed(() => 20) > 0);
  assert.equal(framed(slope), 0);
});

test('필로티로 들어 올린 벽에는 기단이 없다', () => {
  const item = house(16.25, 6, 3), [raised] = pilotisItems([{ ...item, settings: { ...item.settings, entrance: { type: 'pilotis' } } }]);
  assert.ok(raised.pilotis);
  const group = new Group(), facades = Array.from({ length: districtPalette.length + windows.length }, () => new MeshBasicMaterial()), roof = new MeshBasicMaterial();
  drain(buildingSteps(group, [raised], { facades, roof, roofTile: roof }, undefined, () => item.baseY));
  assert.ok(!group.children.some(mesh => mesh.material === facades[districtPalette.length]));
});

test('기단을 낮춰도 비탈 아래쪽 땅까지 벽이 이어진다', () => {
  const item = house(3, 1, 3), slope = x => 20 - x * .4, group = new Group();
  assembleFoundations(group, [item], slope, new MeshBasicMaterial());
  const [mesh] = group.children;
  mesh.geometry.computeBoundingBox();
  assert.ok(mesh.geometry.boundingBox.min.y < slope(12));
  assert.ok(mesh.geometry.boundingBox.max.y > item.baseY - facadeSkirt);
});
