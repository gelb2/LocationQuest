// 가까운 내 전차: 무리마다 나눠 그리던 메시를 하나로 이은 그림이 원래와 같은 자리에 서고, 따로 움직이는 것이 저마다 움직인다.
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import * as T from 'three';
import { mode } from './battle-unit-stock.fixture.mjs';
import { placed, stood } from './battle-player-near.fixture.mjs';
import shapes from './battle/player-shape.json' with { type: 'json' };
import { printOf } from '../tools/player-shapes/print.mjs';

const { barrels, chassisPivot, ejectionHatchPivot, gunPitch, muzzleFlashes, podTubeCells, radarRig, rightMissilePod, tankRoot, trackShoeInstances, trackShoeMesh, turretYaw } = await mode('tank/hull.js');
const { hardpoints, weaponModules, createWeaponModule } = await mode('tank/modules.js'), { SECONDARY_IDS } = await mode('weapons/catalog.js'), { steeringPolicy } = await mode('tank/steering.js'), { turnTracks } = await mode('tank/tracks.js'), { pbr } = await mode('tank/materials.js');
const { fusedMaterial } = await import('./battle/merge.js'), { frames, framesOf, fuseArm, fuseHull, noses, piecesOf } = await import('./battle/player-shape.js'), { playerNear } = await import('./battle/player-near.js');

let near, body, guns, shoes, belts;
const parts = new Map(), arms = new Map(), prints = new Map(), rowsOf = 16;
before(() => {
  for (const { mesh } of muzzleFlashes) mesh.visible = false;
  const paint = fusedMaterial('tank', pbr), made = fuseHull(paint);
  const groups = piecesOf(made, frames, paint), print = (name, list) => prints.set(name, printOf(list.map(({ geometry }) => geometry)));
  print('fused', [...groups.fused, ...noses(paint)]); for (const name of ['left', 'right', 'lens']) print(name, groups[name]);
  print('shoe', [trackShoeMesh]);
  // 도형을 줄이기 전의 조각.
  parts.set('body', [...piecesOf(made, frames, paint).fused, ...noses(paint)].map(({ mesh, geometry }) => { const copy = new T.Mesh(geometry); copy.matrixAutoUpdate = false; copy.follow = mesh; return copy; }));
  near = playerNear({ made, paint });
  for (const id of SECONDARY_IDS) {
    const module = weaponModules.find(({ userData }) => userData.id === id) ?? createWeaponModule(id), melted = fuseArm(module, paint);
    if (!weaponModules.includes(module)) { module.visible = false; weaponModules.push(module); }
    near.learn(module, melted);
    arms.set(id, { module, fused: piecesOf(melted, framesOf(module), paint).fused });
    print(id, arms.get(id).fused);
  }
  [body, guns, shoes] = near.meshes;
  const holder = { uniforms: {}, vertexShader: 'attribute float bone;\nvoid main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n}', fragmentShader: '' };
  shoes.material.onBeforeCompile(holder);
  const { image } = holder.uniforms.ringPath.value, rings = [...new Set(trackShoeInstances.map(({ pz }) => pz))].map(pz => trackShoeInstances.filter(plate => plate.pz === pz));
  belts = { path: image, sizes: rings.map(list => [list.filter(({ px }) => px === list[0].px).length, list[0].totalLen]) };
});
function settle() { tankRoot.updateMatrixWorld(true); tankRoot.updateMatrixWorld(true); for (const mesh of parts.get('body')) mesh.matrixWorld.copy(mesh.follow.matrixWorld); near.place(); }
/** 자리 다섯에 부포 다섯 종을 단다. */
function wear(ids) {
  for (const { module } of arms.values()) { module.visible = false; module.userData.slot = null; }
  ids.forEach((id, i) => { const { module } = arms.get(id); hardpoints[i].parent.add(module); module.position.copy(hardpoints[i].pos); module.rotation.set(0, 0, 0); module.visible = true; module.userData.slot = hardpoints[i]; });
}
const tris = geometry => geometry ? (geometry.index ? Math.min(geometry.index.count, geometry.drawRange.count) : geometry.attributes.position.count) / 3 : 0;
const rowOf = at => [...near.table.subarray(at * rowsOf, at * rowsOf + rowsOf)];

/** 점의 무리 `from` 의 모두가 `to` 의 점 하나에서 `within` m 안에 있는지 잰다. 가장 먼 거리를 준다. */
function farthest(from, to, within) {
  const cells = new Map(), key = (x, y, z) => x + ',' + y + ',' + z, at = v => Math.floor(v / within);
  for (let i = 0; i < to.length; i += 3) { const k = key(at(to[i]), at(to[i + 1]), at(to[i + 2])); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  let most = 0;
  for (let i = 0; i < from.length; i += 3) {
    let best = Infinity;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const j of cells.get(key(at(from[i]) + a, at(from[i + 1]) + b, at(from[i + 2]) + c)) ?? []) best = Math.min(best, Math.hypot(from[i] - to[j], from[i + 1] - to[j + 1], from[i + 2] - to[j + 2]));
    most = Math.max(most, best);
  }
  return most;
}
const all = list => Float64Array.from(list.flatMap(({ position }) => [...position]));
function pose() {
  tankRoot.position.set(812.4, 11.3, -2310.7); tankRoot.rotation.set(.04, 1.9, -.05);
  chassisPivot.rotation.set(.03, 0, .02); chassisPivot.position.y = .06;
  turretYaw.rotation.y = 2.3; gunPitch.rotation.x = -.21; radarRig.rotation.y = 4.1; rightMissilePod.rotation.x = -.13; ejectionHatchPivot.rotation.x = 1.1;
  barrels.forEach(({ grp }, i) => { grp.position.z = .45 - i * .4; });
  for (const { module: { userData: { head, spinPart, barrelGrp, barrelGrps = [] } } } of arms.values()) {
    head.rotation.y = 1.2; if (spinPart) spinPart.rotation.z = .8;
    [barrelGrp, ...barrelGrps].forEach((barrel, i) => { if (barrel) barrel.position.z = -.05 * (i + 1); });
  }
}

test('구운 목록이 지금 모양에서 나왔다', () => {
  // 떨어지면 node game-map/tools/player-shapes/bake.mjs 를 다시 돌린다.
  assert.deepEqual(Object.fromEntries(prints), shapes.source);
});
test('전차와 부포 다섯을 드로우콜 12 안에서 그리고 가까운 모형은 2만 개를 넘지 않는다', () => {
  // 후광과 화염방사기의 불씨는 따로 그린다.
  assert.ok(near.meshes.length + 2 <= 12, String(near.meshes.length));
  const sorted = [...arms.keys()].map(id => { wear([id]); settle(); return [tris(near.levels.get(guns)[0]), id]; }).sort((a, b) => b[0] - a[0]);
  for (const ids of [['hmg', 'agl', 'cram', 'kashtan', 'flamer'], sorted.slice(0, 5).map(([, id]) => id)]) {
    wear(ids); settle();
    const counts = [0, 1, 2].map(level => near.meshes.reduce((sum, mesh) => sum + tris(near.levels.get(mesh)[level]), 0));
    assert.ok(counts[0] <= 20_000 && counts[1] < counts[0] * .75 && counts[2] < 3500, ids + ' ' + counts);
  }
  // 정점은 한 벌만 올리고 단계는 순서만 다르다.
  for (const mesh of [body, guns]) { const [first, ...rest] = near.levels.get(mesh); for (const geometry of rest) assert.equal(geometry.attributes.position, first.attributes.position); }
  assert.equal(near.levels.get(shoes)[2], null);
});
test('어느 자세에서도 정점이 무리별로 그린 원래 정점의 자리에 선다', () => {
  for (const ids of [['hmg', 'agl', 'cram', 'kashtan', 'flamer'], ['losat', 'mlrs', 'autocannon30', 'mortar120', 'flak20']]) {
    wear(ids); pose(); settle();
    const hull = all(parts.get('body').map(mesh => placed(mesh, tankRoot))), carried = all(ids.flatMap(id => arms.get(id).fused.map(({ mesh }) => placed(mesh, tankRoot))));
    steeringPolicy.trackDistL = steeringPolicy.trackDistR = 0; settle();
    for (const level of [0, 1, 2]) {
      assert.ok(farthest(stood(near.levels.get(body)[level], near.table).position, hull, .01) < 1e-4);
      const { position, index } = stood(near.levels.get(guns)[level], near.table);
      assert.ok(farthest(position, carried, .01) < 1e-4);
      assert.ok(index.every(i => i < position.length / 3));
    }
  }
});
test('포탑, 포신의 반동, 부포, 탄두가 저마다 따로 움직이고 멈춰 있으면 표를 올리지 않는다', () => {
  wear(['hmg', 'agl', 'cram', 'kashtan', 'flamer']); pose(); settle();
  const rows = near.table.length / rowsOf, still = near.poses.version;
  settle();
  assert.equal(near.poses.version, still);
  const moved = change => { const old = Array.from({ length: rows }, (_, i) => rowOf(i)); change(); settle(); return Array.from({ length: rows }, (_, i) => i).filter(i => rowOf(i).some((value, k) => Math.abs(value - old[i][k]) > 1e-6)); };
  const at = object => frames.indexOf(object), base = frames.length + podTubeCells.length;
  assert.deepEqual(moved(() => { barrels[1].grp.position.z -= .3; }), [at(barrels[1].grp)]);
  assert.deepEqual(moved(() => { gunPitch.rotation.x += .1; }), [gunPitch, ...barrels.map(({ grp }) => grp)].map(at));
  assert.deepEqual(moved(() => { ejectionHatchPivot.rotation.x += .2; }), [at(ejectionHatchPivot)]);
  assert.deepEqual(moved(() => { radarRig.rotation.y += .2; }), [at(radarRig)]);
  assert.deepEqual(moved(() => { rightMissilePod.rotation.x += .1; }), [at(rightMissilePod), ...podTubeCells.map((_, i) => frames.length + i)]);
  // 전차가 달려도 전차의 좌표에서 멈춘 무리는 바뀌지 않는다.
  assert.deepEqual(moved(() => { tankRoot.position.x += 3; tankRoot.rotation.y += .4; }), []);
  assert.deepEqual(moved(() => { steeringPolicy.trackDistL += 1; }), [0]);
  const { module } = arms.get('cram'), seat = weaponModules.filter(({ visible }) => visible).indexOf(module);
  assert.deepEqual(moved(() => { module.userData.spinPart.rotation.z += .5; }), [base + seat * 6 + framesOf(module).indexOf(module.userData.spinPart)]);
  assert.ok(moved(() => { turretYaw.rotation.y += .3; }).length > 10);
  podTubeCells[2].nose.visible = false; settle();
  assert.ok(rowOf(frames.length + 2).every(value => value === 0) && rowOf(frames.length + 1).some(value => value));
  podTubeCells[2].nose.visible = true; settle();
});
test('궤도판이 매 장 행렬을 적던 자리에 선다', () => {
  // 원래 판의 행렬을 다시 적게 한다.
  trackShoeMesh.unseen = false;
  wear([]); pose();
  for (const [left, right] of [[0, 0], [3.17, 8.42], [123.456, -77.7]]) {
    steeringPolicy.trackDistL = left; steeringPolicy.trackDistR = right;
    turnTracks({ vL: 0, vR: 0 }, 0); settle();
    const at = new T.Matrix4(), old = all(trackShoeInstances.map((_, i) => { trackShoeMesh.getMatrixAt(i, at); return placed(trackShoeMesh, tankRoot, at.clone()); }));
    for (const level of [0, 1]) { const away = farthest(stood(near.levels.get(shoes)[level], near.table, belts).position, old, .03); assert.ok(away < .012, left + ' ' + level + ' ' + away); }
  }
  // 서 있을 때는 아무것도 올리지 않는다.
  const { version } = near.poses, { version: laid } = trackShoeMesh.instanceMatrix;
  turnTracks({ vL: 0, vR: 0 }, 0); settle();
  assert.deepEqual([near.poses.version, trackShoeMesh.instanceMatrix.version], [version, laid]);
});
test('무장을 바꾸면 단 부포만 그린다', () => {
  const count = ids => { wear(ids); settle(); return near.levels.get(guns).map(tris); }, sum = (a, b) => a.map((value, i) => value + b[i]);
  assert.deepEqual(count([]), [0, 0, 0]);
  const one = count(['hmg']), two = count(['mortar120']);
  assert.deepEqual(count(['mortar120', 'hmg']), sum(one, two));
  assert.ok(one.every(value => value > 0));
});
test('전차를 감싼 공이 모든 자세의 정점을 담는다', () => {
  wear(['losat', 'mlrs', 'autocannon30', 'mortar120', 'flak20']);
  for (let i = 0; i < 24; i++) {
    turretYaw.rotation.y = i * .26; gunPitch.rotation.x = i % 2 ? .12 : -.4; for (const { module } of arms.values()) module.userData.head.rotation.y = i;
    settle();
    for (const mesh of [body, guns, shoes]) {
      const { position } = stood(mesh.geometry, near.table, mesh === shoes && belts), { center, radius } = mesh.geometry.boundingSphere;
      for (let k = 0; k < position.length; k += 3) assert.ok(Math.hypot(position[k] - center.x, position[k + 1] - center.y, position[k + 2] - center.z) < radius);
    }
  }
});
