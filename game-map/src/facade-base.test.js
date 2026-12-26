// 정본: [지도가 가진 것](../../design/TERRAIN-DATA-CANON.md)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, MeshBasicMaterial } from 'three';
import { facadeSkirt } from './mapped/facade-grid.js';
import { pilotisItems } from './world-real/factory/pilotis.js';
import { baseTop, groundGlass, plates, shutWindows } from './world-real/factory/base-course.js';
import { assembleFoundations, buildingSteps } from './world-real/buildings.js';
import { districtPalette } from './mapped/spatial.js';
import { bayOf, skinOf, windows } from './world-real/factory/exterior.js';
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
  // 벽마다 기단의 윗면. 삼각형 둘이 벽 하나다. 잘린 창을 막는 판은 밑이 기단 위에 있다.
  tops.plates = 0;
  for (let i = 0; i < base.count; i += 6) {
    if (Math.min(...[0, 1, 2, 3, 4, 5].map(k => base.getY(i + k))) > item.baseY) { tops.plates++; continue; }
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

const frames = (item, ground) => {
  const { frame } = drain(facadePropSteps([item], new Set(), () => false, { ground, built: () => undefined, street: () => undefined }));
  return Array.from({ length: frame.length / 7 }, (_, i) => frame.slice(i * 7, i * 7 + 7));
};
const shutOf = (item, k, ground) => shutWindows(item, item.ring[k], item.ring[k + 1], rectOf(item), bayOf(item, skinOf(item).exterior), false, ground);

test('오르막 땅에 잘린 창만 하나씩 막고 나머지 창은 창틀과 함께 남긴다', () => {
  for (const floors of [2, 4]) {
    // 북쪽 벽(x가 0에서 12)의 동쪽 끝에서만 땅이 창턱 위로 오른다.
    const item = house(3.2 * floors, floors, .5), [sill] = groundGlass(item, rectOf(item)), land = x => 20 + Math.max(0, x - 8.5) / 3.5 * (sill + .7);
    const shut = shutOf(item, 0, land), flat = frames(item, () => 20), steep = frames(item, land), low = list => list.filter(([, y, z]) => z < .5 && y < 20 + 2.8);
    assert.ok(shut.length > 0 && shut.length < low(flat).length);
    assert.equal(low(steep).length, low(flat).length - low(flat).filter(([x]) => shut.some(([a, b]) => a < x && x < b)).length);
    assert.ok(low(steep).length > 0);
    assert.ok(draw(item, land).plates > 0);
    for (const top of draw(item, land).values()) assert.ok(top <= sill + 1e-3);
  }
});

test('평평한 땅에서는 막는 창이 없고, 다 묻힌 창에는 판을 대지 않는다', () => {
  const item = house(6.4, 2, .5);
  assert.equal(shutOf(item, 0, () => 20).length, 0);
  assert.equal(draw(item, () => 20).plates, 0);
  const buried = shutOf(item, 0, () => 24);
  assert.ok(buried.length && buried.every(([, , hidden]) => hidden));
  assert.deepEqual(plates(buried, 12), []);
  assert.deepEqual(plates([[1, 2, false], [2.4, 3, false], [5, 6, false]], 6), [[.9, 3.1], [4.9, 6]]);
});

test('기단이 1층 창을 거의 다 가린 건물에는 1층 창틀이 없다', () => {
  const covered = house(16, 5, 3), bare = house(16, 5, .6), ground = item => frames(item, () => 20).filter(([, y]) => y < 20 + 2.8).length;
  assert.equal(ground(covered), 0);
  assert.ok(ground(bare) > 0);
  assert.equal(frames(covered, () => 20).length, frames(bare, () => 20).length - ground(bare));
});

test('기단이 1층 창의 아래쪽만 덮으면 창틀과 띠창의 창살이 기단 윗면에서 시작해 유리 위 끝에서 끝난다', () => {
  for (const [preset, kinds] of [['brick-red', ['frame']], ['tile-beige', ['rim']], ['stone-dark', ['fin', 'band']]]) {
    const at = base => { const item = house(16, 5, base); item.settings.facade.preset = preset; return item; }, [sill, head] = groundGlass(at(.6), rectOf(at(.6))), top = (sill + head) / 2;
    const ground = base => { const lists = drain(facadePropSteps([at(base)], new Set(), () => false, { ground: () => 20, built: () => undefined, street: () => undefined })); return kinds.map(kind => Array.from({ length: lists[kind].length / 7 }, (_, i) => lists[kind].slice(i * 7, i * 7 + 7)).filter(([, y]) => y < 20 + head)); };
    const open = ground(sill - .1), covered = ground(top);
    for (const [k, kind] of kinds.entries()) {
      assert.ok(covered[k].length > 0, `${preset} ${kind}`);
      assert.equal(covered[k].length, open[k].length);
      for (const [, y, , , , tall] of covered[k]) assert.ok(Math.abs(y - 20 - top) < .01 && Math.abs(y + tall - 20 - head) < .02, `${preset} ${kind}: ${y - 20}m부터 ${tall}m, 기단 ${top}m, 유리 위 끝 ${head}m`);
    }
  }
});

test('길을 보는 필로티의 2층에도 창틀이 있다', () => {
  const item = { ...house(16.25, 6, 3), year: 2010 }, [raised] = pilotisItems([{ ...item, settings: { ...item.settings, entrance: { type: 'pilotis' } } }]);
  const { frame } = drain(facadePropSteps([raised], new Set(), () => false, { ground: () => 20, built: () => undefined, street: () => ({}) }));
  const first = Array.from({ length: frame.length / 7 }, (_, i) => frame.slice(i * 7, i * 7 + 7)).filter(([, y]) => y < 26);
  for (const side of [([, , z]) => z < .5, ([, , z]) => z > 8.5, ([x]) => x < .5, ([x]) => x > 11.5]) assert.ok(first.some(side));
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
