// 정본: [묶음과 단계](../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BackSide, DoubleSide, FrontSide, Group, MeshStandardMaterial, Raycaster, Texture, Vector3 } from 'three';
import { assembleBuildings } from './world-real/buildings.js';
import { flatRoof } from './world-real/materials.js';

/** three.js 가 그림자 지도에 그리는 면. 정하지 않으면 한 면만 있는 재질은 반대쪽을 그린다(WebGLShadowMap.js). */
const drawnSide = ({ side, shadowSide }) => shadowSide ?? { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide }[side];
const sun = new Vector3(-.155, .786, .599).normalize();

for (const [name, turn] of [['바르게', false], ['거꾸로', true]]) test(`윤곽이 ${name} 적힌 건물의 평지붕 전체가 땅에 그림자를 드리운다`, () => {
  const [w, d, h] = [40, 30, 100], corners = [[0, 0], [0, d], [w, d], [w, 0], [0, 0]], ring = turn ? [...corners].reverse() : corners;
  const roof = flatRoof(new MeshStandardMaterial({ vertexColors: true }), new Texture()), facades = Array.from({ length: 12 }, () => new MeshStandardMaterial({ side: DoubleSide, shadowSide: FrontSide }));
  const group = new Group(), item = { id: 'tower', ring, holes: [], baseY: 0, heightM: h, point: [w / 2, d / 2] };
  assembleBuildings(group, [item], { roof, facades }, new Set());
  const casters = group.children.filter(mesh => mesh.castShadow);
  assert.ok(casters.length >= 2);
  for (const mesh of casters) mesh.material = new MeshStandardMaterial({ side: drawnSide(mesh.material) });
  const reach = h / sun.y, open = [];
  for (let x = 2; x < w; x += 6) for (let z = 2; z < d; z += 4) {
    // 그림자 지도처럼 해에서 땅으로 내려다본다.
    const eye = new Vector3(x - sun.x * reach, 0, z - sun.z * reach).addScaledVector(sun, 500);
    if (!new Raycaster(eye, sun.clone().negate(), 0, 499).intersectObjects(casters).length) open.push([x, z]);
  }
  assert.deepEqual(open, []);
});
