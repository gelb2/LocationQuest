// 정본: [하천의 벽](../../design/TERRAIN-DATA-CANON.md#하천의-벽)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { atWater, sunkIn } from './mapped/water-walls.js';
import { waterLevel } from './mapped/water-level.js';
import { bankJoinSteps } from './world-real/bank-join.js';
import { drain } from './world-real/steps.js';
import { assembleWalls } from './world-real/street-walls.js';

const bounds = [-200, -200, 200, 200], material = () => new THREE.MeshStandardMaterial();
const box = (west, north, east, south) => [[west, north], [east, north], [east, south], [west, south], [west, north]];

/** A brook 5 m wide between streets, from z = -40 to 40. */
function brookWallsOf(fences, recordedOnly) {
  const data = {
    manifest: { bounds, originWgs84: [127, 37] }, mobility: { bridges: [] }, street: { fences },
    elevation: { waterY: 10, origin: bounds.slice(0, 2), pitch: 400, cols: 2, rows: 2, heights: [10, 10, 10, 10] },
    surface: { water: [{ id: 'brook:0', role: 'stream', ring: box(-2.5, -40, 2.5, 40), holes: [] }] },
  };
  const group = new THREE.Group();
  drain(bankJoinSteps(group, data, () => 10, material(), material(), undefined, undefined, recordedOnly));
  const mesh = group.getObjectByName('Brook walls'), at = mesh?.geometry.attributes.position;
  return at ? Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getZ(i)]) : [];
}

test('a brook wall in Seoul stands only along a recorded retaining wall or embankment', () => {
  assert.ok(brookWallsOf([], false).length, 'without the rule the code walls the brook');
  assert.equal(brookWallsOf([], true).length, 0);
  for (const role of ['retaining_wall', 'revetment']) {
    const walls = brookWallsOf([{ id: role, role, path: [[4, -40], [4, 0]] }], true);
    assert.ok(walls.length);
    assert.ok(walls.every(([x, z]) => x > 0 && z < 6), role + ' walls its own side and length only');
  }
  assert.equal(brookWallsOf([{ id: 'far', role: 'retaining_wall', path: [[9, -40], [9, 40]] }], true).length, 0, 'a wall 6.5 m away is another line');
  assert.equal(brookWallsOf([{ id: 'across', role: 'retaining_wall', path: [[-20, 0], [20, 0]] }], true).length, 0, 'a wall across the brook holds no bank');
  assert.equal(brookWallsOf([{ id: 'garden', role: 'garden_wall', path: [[4, -40], [4, 40]] }], true).length, 0, 'a garden wall is no bank');
});

test('a wall wholly inside the water is not drawn, and one on the shore stays', () => {
  const water = [{ id: 'river:0', ring: box(-30, -20, 30, 20), holes: [] }];
  const drawn = (path, roadSurfaces = []) => {
    const group = new THREE.Group();
    assembleWalls(group, [{ id: 'w', role: 'retaining_wall', heightM: 1, path }], () => 0, roadSurfaces, { garden: material(), concrete: material(), sunk: sunkIn(water, bounds) }, () => false);
    const mesh = group.getObjectByName('Street walls'), matrix = new THREE.Matrix4();
    return Array.from({ length: mesh?.count ?? 0 }, (_, i) => { mesh.getMatrixAt(i, matrix); return Math.hypot(matrix.elements[0], matrix.elements[2]); }).reduce((sum, length) => sum + length, 0);
  };
  assert.equal(drawn([[-16, 0], [16, 0]]), 0, 'in the middle of the river');
  assert.equal(drawn([[-16, 20], [16, 20]]), 32, 'on the shore line');
  assert.equal(drawn([[-16, 19.9], [16, 19.9]]), 32, 'astride the shore line');
  assert.equal(drawn([[0, 8], [0, 40]]), 24, 'from the river to the land: the piece wholly in the water goes');
  assert.equal(drawn([[-16, 0], [16, 0]], [{ role: 'road', ring: box(-30, -5, 30, 5), holes: [] }]), 32, 'the barrier of a road over the water stays');
});

test('서울의 벽 기록이 없는 개울은 둑 깊이 0.7m, 벽 기록 옆은 2.1m 낮게 흐른다', () => {
  const heights = Array(81 * 81).fill(10), depth = (fences, recordedWalls = true) => 10 - waterLevel({ manifest: { originWgs84: [127, 37.5], bounds: [-480, -480, 480, 480], recordedWalls }, mobility: { bridges: [], roads: [] }, street: { fences },
    elevation: { waterY: 5, cols: 81, rows: 81, pitch: 12, origin: [-480, -480], heights }, surface: { water: [], riverZone: [] } })(0, 0);
  const wall = [{ role: 'retaining_wall', path: [[3, -50], [3, 50]] }], far = [{ role: 'retaining_wall', path: [[40, -50], [40, 50]] }];
  assert.ok(Math.abs(depth([]) - .7) < 1e-9, String(depth([])));
  assert.ok(Math.abs(depth(far) - .7) < 1e-9);
  assert.ok(Math.abs(depth(wall) - 2.1) < 1e-9);
  assert.ok(Math.abs(depth([], false) - 2.1) < 1e-9, '광주시는 그대로다');
});

test('제방·호안의 돌은 물가 6m 안에만 놓이고 둔치 위의 둑 선에는 놓이지 않는다', () => {
  const near = atWater([{ id: 'w', ring: [[-10, -50], [0, -50], [0, 50], [-10, 50], [-10, -50]], holes: [] }], [-480, -480, 480, 480]);
  const stones = x => {
    const group = new THREE.Group();
    assembleWalls(group, [{ id: 'bank', role: 'revetment', path: [[x, -40], [x, 40]] }], () => 0, [], { garden: new THREE.MeshBasicMaterial(), concrete: new THREE.MeshBasicMaterial(), stonesAt: near });
    return group.children.find(({ name }) => name === 'Bank stones')?.count ?? 0;
  };
  assert.ok(stones(2) > 50);
  assert.equal(stones(20), 0);
});
