import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { BoxGeometry, Frustum, Matrix4, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, Vector3 } from 'three';
import { flyingDebris } from '../../game-mode/src/effects/debris.js';
import { makeBatches } from './battle/batch.js';

function fixture() {
  const sources = { debrisGeo: new BoxGeometry(), rebarGeo: new BoxGeometry(), rebarMat: new MeshBasicMaterial(), rubbleMat: new MeshBasicMaterial() };
  const heavy = new MeshBasicMaterial(), light = new MeshBasicMaterial(), scrap = new BoxGeometry();
  const active = [], registered = [], detached = [], clean = [];
  const batches = makeBatches({ draw() {} });
  for (const material of [heavy, light]) batches.reserve(scrap, material, 128);
  for (const cast of [true, false]) {
    batches.reserve(sources.debrisGeo, sources.rubbleMat, 512, cast);
    batches.reserve(sources.rebarGeo, sources.rebarMat, 512, cast);
  }
  const scene = {
    add(mesh) { registered.push(mesh); batches.add(mesh); },
    remove(mesh) { detached.push(mesh); batches.remove(mesh); },
  };
  const effects = flyingDebris(scene, active, sources), p = new Vector3(4, 5, -8), zero = new Vector3();
  function prepare() { effects.prepare(Object.assign([heavy, light], { scrap }), { defer: fn => clean.push(fn) }); }
  prepare();
  return {
    active, registered, detached, clean, prepare, effects, batches,
    light: () => effects.wreck(p, false, scrap, light),
    heavy: () => effects.wreck(p, true, scrap, heavy),
    bridge: () => effects.building(4, 5, -8, 7, 1.5, 10, 24, zero),
  };
}

test('쇳조각과 교량 파편의 수량·그림자·속도·수명을 반납 뒤에도 유지한다', () => {
  const game = fixture();
  // 풀 적용 전 cbaaeeba의 spawnWreckDebris와 spawnBuildingDebris를 같은 입력으로 실행한 결과.
  for (const [spawn, count, randoms, expected] of [
    [game.light, 5, 100, '85f4c789547a0c2957c448d4f7b036a8765f4a74e14c2228b5f6b50da4fe0ec2'],
    [game.heavy, 7, 140, '72ca7589bb0c997b7f8dd74063b5710b4a87af3c59b51a9fdb6b98ce1c4b4556'],
    [game.bridge, 24, 472, 'ca37b361461d3459794f07912b1ac72761348b31bbf636e92df16b3a7554fd9c'],
  ]) {
    const issued = new Set();
    for (let round = 0; round < 2; round++) {
      const original = Math.random;
      let seed = 17, calls = 0;
      Math.random = () => { calls++; return (seed = seed * 16807 % 2147483647) / 2147483647; };
      try { spawn(); } finally { Math.random = original; }
      assert.equal(calls, randoms);
      assert.equal(game.active.length, count);
      const values = game.active.map(({ mesh: m, vel, angVel, age, life, sizeY }) =>
        [m.position, m.scale, m.rotation.toArray(), m.castShadow, vel, angVel, age, life, sizeY]);
      assert.equal(createHash('sha256').update(JSON.stringify(values)).digest('hex'), expected);
      while (game.active.length) {
        const entry = game.active.pop();
        if (round) assert.ok(issued.has(entry));
        issued.add(entry);
        entry.age = 8; entry.mesh.rotation.set(.4, .7, .3);
        entry.recycle();
        entry.recycle();
        assert.equal(entry.mesh.visible, false);
      }
    }
  }
  assert.equal(game.registered.length, 448);
  assert.equal(game.detached.length, 0);
  assert.ok(game.effects.counts().every(bin => bin.active === 0 && bin.overflow === 0));
  game.clean.pop()();
});

test('고갈되면 같은 종류의 가장 오래된 조각만 덮고, 이전 전투를 닫아도 포탑과 새 조각은 남긴다', () => {
  const game = fixture(), turret = { mesh: {} };
  game.active.push(turret);
  game.light();
  const first = game.active[1];
  for (let i = 1; i < 26; i++) game.light();
  assert.equal(game.active.at(-2), first);
  for (let i = 0; i < 19; i++) game.heavy();
  for (let i = 0; i < 9; i++) game.bridge();
  assert.deepEqual(game.effects.counts().map(bin => [bin.active, bin.overflow]),
    [[128, 5], [128, 2], [56, 7], [104, 13], [8, 1], [24, 3]]);
  assert.equal(new Set(game.active).size, 449);
  assert.equal(game.active.length, 449);
  assert.equal(game.registered.length, 448);
  assert.equal(game.detached.length, 0);
  game.batches.sync();
  assert.equal(game.batches.meshes().reduce((n, mesh) => n + mesh.count, 0), 448);
  game.prepare();
  game.light();
  const next = game.active.slice(-5);
  game.clean.shift()();
  assert.deepEqual(game.active, [turret, ...next]);
  assert.equal(game.detached.length, 448);
  game.clean.shift()();
  assert.deepEqual(game.active, [turret]);
  assert.equal(game.detached.length, 896);
});

test('바닥 잔해의 표시 공간을 재사용해도 탱크가 미는 좌표와 크기·외벽 색이 남는다', () => {
  const draws = [], batches = makeBatches({ draw: mesh => draws.push(mesh) });
  const geometry = new BoxGeometry(), material = new MeshBasicMaterial();
  batches.reserve(geometry, material, 2, true, false, 2);
  const ground = batches.rubblePool(2), original = { scraps: [], points: [] }, next = { scraps: [], points: [] };
  const shade = [.4, .3, .2], source = new Mesh(geometry, material);
  source.position.set(7.1, 12, -8); source.rotation.set(1, .2, -.6); source.scale.set(.5, 3, .8);
  ground.put(original, geometry, material, source, shade);
  source.updateMatrixWorld();
  const expected = Float32Array.from(source.matrixWorld.elements);
  batches.sync();
  const target = draws.find(mesh => mesh.visible);
  assert.deepEqual(target.instanceMatrix.array.slice(0, 16), expected);
  const version = target.instanceMatrix.version;
  batches.sync();
  assert.equal(target.instanceMatrix.version, version);
  source.position.x = 10;
  ground.put(original, geometry, material, source, shade);
  source.position.x = 22;
  ground.put(next, geometry, material, source, shade);
  assert.deepEqual(original.points.slice(0, 5), [7.1, 12, -8, .8, shade]);
  assert.equal(original.scraps[0], null);
  ground.erase(original, 0);
  ground.erase(original, 1);
  ground.clear(original);
  batches.sync();
  assert.equal(target.count, 1);
  assert.equal(target.instanceMatrix.array[12], 22);
  assert.equal(ground.counts().overflow, 1);
  assert.equal(ground.counts().active, 1);
  ground.dispose();
  batches.sync();
  assert.equal(target.visible, false);
  assert.equal(ground.counts().active, 0);
});

test('묶음 예산을 넘으면 같은 버퍼의 앞자리만 교체하고 장면과 형상을 늘리지 않는다', () => {
  const draws = [], batches = makeBatches({ draw: mesh => draws.push(mesh) });
  const geometry = new BoxGeometry(), material = new MeshBasicMaterial();
  batches.reserve(geometry, material, 2);
  const buffer = draws[0].instanceMatrix;
  for (let i = 1; i <= 3; i++) {
    const mesh = new Mesh(geometry, material);
    mesh.position.x = i;
    batches.add(mesh);
  }
  batches.sync();
  assert.equal(draws.length, 2);
  assert.equal(draws[0].instanceMatrix, buffer);
  assert.equal(draws[0].count, 2);
  assert.deepEqual([buffer.array[12], buffer.array[28]], [3, 2]);
  assert.deepEqual(batches.overflows().map(({ size, peak }) => [size, peak]), [[2, 3]]);
});

test('도로 원형의 마지막 루트를 반납한 뒤 그 배치만 한 번 정리한다', () => {
  const draws = [], batches = makeBatches({ draw: mesh => draws.push(mesh) });
  const geometry = new BoxGeometry(), shared = new BoxGeometry(), material = new MeshBasicMaterial();
  batches.reserve(geometry, material, 2);
  batches.reserve(shared, material, 2);
  let disposed = 0;
  for (const object of [...draws, geometry, material, shared]) object.addEventListener('dispose', () => disposed++);
  const part = new Mesh(geometry, material);
  batches.add(part);
  assert.equal(batches.releaseGeometry(geometry), false);
  assert.equal(disposed, 0);
  batches.remove(part);
  assert.equal(batches.releaseGeometry(geometry), true);
  assert.equal(batches.releaseGeometry(geometry), true);
  assert.equal(disposed, 2);
  assert.deepEqual(batches.meshes(), draws.slice(2));
});

test('준비가 끝난 뒤 등록하지 않은 파편은 고정 행렬이나 활성 파편을 바꾸지 않는다', () => {
  const draws = [], batches = makeBatches({ draw: mesh => draws.push(mesh) });
  const geometry = new BoxGeometry(), material = new MeshBasicMaterial(), other = new MeshBasicMaterial();
  const ground = batches.rubblePool(1), a = {scraps: [], points: []};
  const transform = new Mesh(geometry, material);
  batches.reserve(geometry, material, 1, true);
  batches.finishPreparation();
  ground.put(a, geometry, material, transform);
  const held = a.scraps[0], before = batches.inventory();
  assert.throws(() => ground.put(a, geometry, other, transform), /로딩에 빠진/);
  assert.throws(() => batches.add(transform), /전투 중/);
  assert.deepEqual(batches.inventory(), before);
  assert.equal(a.scraps[0], held);
  assert.equal(ground.counts().overflow, 0);
  // 움직이는 묶음과 그 그림자, 멈춘 묶음이다.
  assert.equal(draws.length, 3);
  batches.beginPreparation();
  batches.reserve(geometry, other, 1, true);
  assert.equal(draws.length, 6);
});

test('큰 잔해 묶음은 넘치는 몫만 여분 묶음을 빌리고, 가장 많은 때에도 모든 잔해를 한 번씩 그린다', () => {
  const draws = [], batches = makeBatches({ draw: mesh => draws.push(mesh) });
  const geometry = new BoxGeometry(), most = 1000, looks = [0, 1, 2].map(() => new MeshBasicMaterial());
  for (const material of looks) batches.reserve(geometry, material, 48, true, false, most);
  const ground = batches.rubblePool(most);
  batches.preparePages(4);
  batches.finishPreparation();
  const made = draws.length, places = draws.reduce((sum, mesh) => sum + mesh.instanceMatrix.count, 0);
  assert.equal(places, 3 * (48 * 2 + 256) + 4 * 256);
  const source = new Mesh(geometry), pile = { scraps: [], points: [] };
  const shown = material => draws.filter(mesh => mesh.visible && mesh.material.id === material.id)
    .flatMap(mesh => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12])).sort((a, b) => a - b);
  for (const material of looks) {
    for (let i = 0; i < most; i++) { source.position.x = i; ground.put(pile, geometry, material, source); }
    batches.sync();
    assert.deepEqual(shown(material), Array.from({ length: most }, (_, i) => i));
    assert.equal(batches.pageCounts().active, 3);
    for (const other of looks) if (other !== material) assert.equal(shown(other).length, 0);
    ground.clear(pile);
  }
  batches.sync();
  assert.equal(batches.pageCounts().active, 0);
  assert.equal(draws.some(mesh => mesh.visible), false);
  assert.equal(draws.length, made);
  assert.deepEqual(batches.overflows(), []);
});

test('멈춘 잔해 묶음은 모든 조각을 감싸는 공을 가져 화면 밖이면 건너뛰고, 보이는 조각은 하나도 빠뜨리지 않는다', () => {
  const batches = makeBatches({ draw() {} }), box = new BoxGeometry(), rubble = new MeshBasicMaterial();
  batches.reserve(box, rubble, 64, true, false, 2048);
  batches.preparePages(8);
  const pool = batches.rubblePool(1200), owner = { points: [], scraps: [] }, at = new Object3D(), corner = new Vector3(), matrix = new Matrix4();
  for (let i = 0; i < 1200; i++) {
    at.position.set(i * .5, i % 3, Math.sin(i) * 6);
    at.scale.set(1 + i % 5, .4, 2);
    at.rotation.set(i, i * 2, i * 3);
    pool.put(owner, box, rubble, at, 0);
  }
  batches.sync();
  const pages = batches.meshes().filter(mesh => mesh.visible), camera = new PerspectiveCamera(50, 1, .1, 3000), frustum = new Frustum();
  assert.equal(pages.reduce((sum, mesh) => sum + mesh.count, 0), 1200);
  for (const mesh of pages) {
    assert.equal(mesh.frustumCulled, true);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      for (let j = 0; j < 8; j++) assert.ok(mesh.boundingSphere.containsPoint(corner.set(j & 1 ? .5 : -.5, j & 2 ? .5 : -.5, j & 4 ? .5 : -.5).applyMatrix4(matrix)));
    }
  }
  camera.position.set(560, 3, 0);
  camera.lookAt(900, 3, 0);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  assert.equal(pages.filter(mesh => frustum.intersectsObject(mesh)).length, 1);
  pool.clear(owner);
  batches.sync();
  assert.equal(batches.meshes().filter(mesh => mesh.visible).length, 0);
  pool.dispose();
});

test('지도의 재질로 만든 묶음은 전투와 함께 놓고, 그리던 것이 남아 있으면 놓지 않는다', () => {
  const drawn = new Set(), batches = makeBatches({ draw(mesh) { drawn.add(mesh); mesh.removeFromParent = () => drawn.delete(mesh); } });
  const geometry = new BoxGeometry(), stays = new MeshBasicMaterial();
  batches.reserve(geometry, stays, 600);
  batches.preparePages(2);
  const before = [batches.inventory().groups, drawn.size];
  for (let round = 0; round < 3; round++) {
    const wall = new MeshBasicMaterial(), piece = new Mesh(geometry, wall);
    batches.reserve(geometry, wall, 48);
    piece.userData.still = true;
    batches.add(piece);
    batches.sync();
    assert.equal(batches.releaseMaterial(wall), false);
    batches.remove(piece);
    assert.equal(batches.releaseMaterial(wall), true);
    assert.deepEqual([batches.inventory().groups, drawn.size], before);
  }
});
