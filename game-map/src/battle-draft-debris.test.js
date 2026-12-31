// 정본: [네 가지 붕괴](../../design/BATTLE-CANON.md#파괴)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Object3D, Vector3 } from 'three';

const stubs = new Map([
  ['../scene.js', `import { Scene } from '${import.meta.resolve('three')}'; export const scene = new Scene();`],
  ['../audio/index.js', 'export const audio = { playBuildingCollapse() {}, playBuildingChip() {} };'],
  ['../field/hook.js', 'export const field = {};'],
  ['../late.js', 'export const late = { camShake: 0, clouds: [], spawnSprite(s) { this.clouds.push([s.pos.toArray(), s.vel.toArray(), s.color, s.life]); } };'],
  ['../tank/hull.js', 'export const tankRoot = {};'],
  ['./terrain.js', 'export const ground = {}, sampleTerrainHeight = () => 1.125;'],
]);
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const hooks = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/world/buildings.js') && stubs.has(id))
      return { shortCircuit: true, url: url(stubs.get(id)) };
    return next(id, context);
  },
});
globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
const world = await import('../../game-mode/src/world/buildings.js').finally(() => { hooks.deregister(); delete globalThis.document; });
const { late } = await import(url(stubs.get('../late.js')));
const { scene } = await import(url(stubs.get('../scene.js')));
const { addRefBuilding, resetBuildings, damageBuilding, collapseBuilding, refBuildings, fallingTiers, fracturedChunks, concreteDebris } = world;
const home = addRefBuilding(-8, 3, 16, 24, 14, 'limestone');
scene.add(refBuildings);
const at = new Vector3(1, 2, 3), push = new Vector3(3, 1, 2);
const transform = mesh => [mesh.position.toArray(), mesh.quaternion.toArray(), mesh.scale.toArray(), mesh.castShadow, mesh.receiveShadow, mesh.material?.color.getHex()];
const flying = part => [transform(part.mesh), part.vel.toArray(), part.angVel.toArray(), part.life, part.sizeY, part.halfH, part.delay];

function collapse(mode) {
  resetBuildings();
  late.clouds.length = 0;
  let seed = 17, calls = 0;
  const saved = Math.random;
  Math.random = () => { calls++; return (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296; };
  try {
    damageBuilding(home, 46, at, push);
    const breach = home.craters[0].children.map(transform);
    home.pivot.rotation.z = -.07;
    collapseBuilding(home, push, at, mode);
    scene.updateMatrixWorld();
    const sample = [breach, home.rubbleMesh.children.map(transform), fallingTiers.map(ft => [
      transform(ft.grp), ft.vel.toArray(), ft.toppleAxis.toArray(), ft.grp.children.map(transform),
    ]), fracturedChunks.map(flying), concreteDebris.map(flying), late.clouds];
    return [calls, createHash('sha256').update(JSON.stringify(sample)).digest('hex')];
  } finally {
    Math.random = saved;
    for (const db of concreteDebris) db.recycle?.();
    concreteDebris.length = 0;
  }
}

const reference = {
  cake: [924, '68f5a9a5ae033ffc71db91683aab14c05986850f0d89404697b54eaa88310be8'],
  scatter: [1716, '35f78a2474d02495084faea9355b02953bcce1042db8354794ea60688a62c4f8'],
  shatter: [1947, '99663fa9aaa071c5479e1d74573195a514a77ae2ceefd004d827adab0172f349'],
  topple: [1702, '3ad77bc9d3bc21f58c5290ad42b451bd09d8a0204e3243f3f3893d5bc938729a'],
};

for (const mode of Object.keys(reference)) test('독립 시안 ' + mode + ' 붕괴와 초기화에서 도형·파편·난수 순서를 보존한다', () => {
  const first = collapse(mode);

  assert.deepEqual(first, reference[mode]);
  assert.deepEqual(collapse(mode), first);
});

test('독립 전투에서 붕괴·재시작 중 장면 연결과 표적 수는 일정하고 부서진 층은 원래 표적으로 돌아간다', t => {
  resetBuildings();
  const { aimableObjects, isWorldVisible } = world;
  const targets = aimableObjects.slice();
  const add = t.mock.method(Object3D.prototype, 'add');
  const remove = t.mock.method(Object3D.prototype, 'remove');
  const copy = t.mock.method(Object3D.prototype, 'clone');
  const cloneVector = t.mock.method(Vector3.prototype, 'clone');
  for (const mode of Object.keys(reference)) {
    collapse(mode);
    assert.equal(aimableObjects.length, targets.length);
    assert.equal(home.mounds.active, 1);
    assert.equal(home.scars.active, 0);
    assert.equal(home.chunks.active, fracturedChunks.length);
    assert.equal(home.chunks.overflow, 0);
    assert.ok(home.rubbleMesh.visible);
    for (const part of fallingTiers) {
      const moving = part.pieces.filter(piece => piece.at >= 0);
      for (const { at, mesh, source } of moving) {
        assert.equal(aimableObjects[at], mesh);
        assert.equal(mesh.geometry, source.geometry);
        assert.equal(mesh.material, source.material);
        assert.ok(isWorldVisible(mesh));
        assert.equal(isWorldVisible(source), false);
      }
    }
    const used = [...fallingTiers, ...fracturedChunks];
    const mound = home.rubbleMesh;
    resetBuildings();
    assert.equal(home.mounds.active + home.chunks.active + home.scars.active, 0);
    assert.equal(mound.visible, false);
    for (const item of used) assert.equal((item.grp ?? item.mesh).visible, false);
    for (const tier of home.tiers) assert.equal(tier.flight.active, 0);
    for (const [i, target] of targets.entries()) assert.equal(aimableObjects[i], target);
  }
  assert.deepEqual([add, remove, copy, cloneVector].map(method => method.mock.callCount()), [0, 0, 0, 0]);
});
