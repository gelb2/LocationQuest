// 정본: [하천의 벽](../../design/TERRAIN-DATA-CANON.md#하천의-벽)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { sunkIn } from './mapped/water-walls.js';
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
