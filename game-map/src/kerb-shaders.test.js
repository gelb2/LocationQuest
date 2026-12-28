// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 조각이 짓는 경계석이 로딩에서 엮은 셰이더를 쓰는지 본다. 셰이더의 수와 열쇠는 진짜 three.js 가 준다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { makeDetailRange } from './world-real/detail-range.js';
import { unsent } from './world-real/detail-range/boxes.js';
import { limitReach } from './world-real/draw-reach.js';
import { plainLand } from './world-real/plain-land.js';
import { roadEdges } from './world-real/road-edges.js';
import { drain } from './world-real/steps.js';
import { rehearseGround, tileWarmth } from './world-real/tile-warm.js';

const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
/** 차도 하나와 그 옆의 보도 하나. */
const data = { mobility: { roads: [] }, surface: { water: [] }, street: { crosswalks: [], fences: [], roadSurfaces: [{ role: 'road_surface', ring: box(0, -6, 12, 0), holes: [] }, { role: 'sidewalk', ring: box(0, 0, 12, 3), holes: [] }] } };

/** 땅의 대역을 준비한 뒤 경계석을 짓고 준비한다. `sampled` 면 대역에 경계석의 재질을 함께 넣는다. */
async function run(t, sampled) {
  const closing = [], gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(44, 1, .5, 900), output = new T.WebGLRenderTarget(8, 8);
  t.after(() => { for (const work of closing.reverse()) work(); output.dispose(); renderer.dispose(); });
  scene.add(sun, sun.target); camera.updateMatrixWorld();
  const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => closing.push(work) } }), reach = limitReach(new T.Group());
  async function programs(meshes) {
    for (const mesh of meshes) mesh.layers.enable(0);
    await warm(meshes, camera, output, work => work(), () => false);
    return [...renderer.info.programs];
  }
  // 재질의 설정은 materials.js 의 `groundOptions` 와 `kerb` 를 따른다.
  const lands = Object.fromEntries(['terrain', 'terrainSolid', 'terrainPlain', 'terrainSolidPlain', 'wetBank'].map(name => [name, new T.MeshStandardMaterial({ name, vertexColors: true })]));
  const kerb = plainLand(new T.MeshStandardMaterial({ color: '#a5a298', roughness: .88, side: T.DoubleSide })), sample = rehearseGround(lands, sampled ? kerb : undefined);
  let gone = 0;
  kerb.addEventListener('dispose', () => gone++);
  reach.add(sample.group);
  const ready = await programs([...sample.group.children]);

  const tile = new T.Group();
  drain(roadEdges(data, () => 0)(tile, { kerb, fixtures: new T.MeshStandardMaterial() }));
  makeDetailRange(tile, { kept() {}, packed: true, boxes: unsent });
  reach.add(tile);
  const stones = tile.children.filter(({ name }) => name === 'Road kerbs');
  assert.ok(stones.length > 0 && stones.every(({ geometry }) => geometry.attributes.position.count > 0), '경계석이 섰다');
  const late = (await programs(stones)).filter(program => !ready.includes(program));
  return { sample, kerb, stones, ready, late, used: renderer.properties.get(kerb).currentProgram, gone: () => gone };
}

test('조각의 경계석은 땅의 대역과 함께 엮은 셰이더를 쓰고, 늦게 엮는 것이 1개에서 0개가 된다', async t => {
  const without = await run(t, false), { sample, kerb, stones, ready, late, used, gone } = await run(t, true);
  assert.equal(without.late.length, 1, '대역이 없으면 경계석이 설 때 하나를 엮는다');
  assert.match(without.late[0].cacheKey, /\|plain-land\|reach$/);
  assert.deepEqual(late, [], '대역이 있으면 새로 엮지 않는다');
  assert.equal(ready.length, without.ready.length + 1, '대역을 위해 더 엮는 셰이더는 하나다');
  assert.ok(ready.includes(used) && used.cacheKey === without.late[0].cacheKey, '미리 엮은 것이 늦게 엮이던 바로 그 셰이더다');

  const stand = sample.group.children.at(-1), [land] = sample.group.children;
  assert.equal(stand.material, kerb);
  assert.equal(stand.geometry, land.geometry, '도형과 버퍼를 새로 만들지 않는다');
  assert.ok(!stand.userData.ringed && !sample.group.visible);
  for (const stone of stones) {
    assert.equal(stone.material, kerb);
    assert.equal(stand.name, stone.name, '대역은 도로의 경계석과 이름이 같다');
    assert.deepEqual([stone.type, stone.castShadow, stone.receiveShadow, Boolean(stone.geometry.attributes.normal), Boolean(stone.userData.ringed)], [stand.type, stand.castShadow, stand.receiveShadow, Boolean(stand.geometry.attributes.normal), false]);
  }
  sample.dispose();
  assert.equal(gone(), 0, '조각이 함께 쓰는 재질은 지우지 않는다');
});
