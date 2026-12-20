// 정본: [탱크와 적을 그리는 방법](../../../game-mode/README.md#탱크와-적을-그리는-방법)
// 원본이 만든 탱크와 적을 로딩 때 합치고, 적은 종류마다 몇 기씩 만들어 두었다가 꺼내 쓴다.
import * as T from 'three';
import { late } from '../../../game-mode/src/late.js';
import { armorMat, pbr, trackBandMatL, trackBandMatR } from '../../../game-mode/src/tank/materials.js';
import { barrels, chassisPivot, ejectionHatchPivot, gunPitch, muzzleFlashes, podTubeCells, radarRig, rightMissilePod, shtoraHalo, tankRoot, trackShoeMesh, turretYaw, wheelMeshes } from '../../../game-mode/src/tank/hull.js';
import { hardpoints, weaponModules } from '../../../game-mode/src/tank/modules.js';
import { steeringPolicy } from '../../../game-mode/src/tank/steering.js';
import { applyScorchedWreckMaterials, charsDark, crushedWrecks, enemies, enemyApcMat, enemyGroup, enemyHeliMat, enemyMbtMat, enemyTireMat } from '../../../game-mode/src/enemies/assets.js';
import { concreteDebris } from '../../../game-mode/src/world/buildings.js';
import { buildFighterJetMesh } from '../../../game-mode/src/enemies/jets.js';
import { createEnemyMesh } from '../../../game-mode/src/enemies/meshes.js';
import { origMaterials } from '../../../game-mode/src/world/city.js';
import { fuse, fusedMaterial, rollingMaterial } from './merge.js';
import { camera, layer, scene } from './scene.js';
import { skinOf } from '../../../game-mode/src/enemies/factory/unit.js';
import { specOf } from '../../../game-mode/src/enemies/units/index.js';

const local = (mesh, anchor, out = new T.Vector3()) => anchor.worldToLocal(mesh.getWorldPosition(out));

export function fuseTank() {
  const fused = fusedMaterial('tank', pbr), wheels = new Map();
  tankRoot.updateMatrixWorld(true);
  for (const { mesh, side, radius } of wheelMeshes) { const { y, z } = local(mesh, chassisPivot); wheels.set(mesh, { y, z, k: side / radius }); }
  const moves = new Set([chassisPivot, turretYaw, ejectionHatchPivot, rightMissilePod, radarRig, gunPitch, ...barrels.map(barrel => barrel.grp)]);
  const leave = new Set([trackShoeMesh, shtoraHalo, ...podTubeCells.map(cell => cell.nose), ...muzzleFlashes.map(flash => flash.mesh), ...hardpoints.map(point => point.ring), ...weaponModules]);
  const made = fuse(tankRoot, { moves, leave, wheels, fused });
  for (const module of weaponModules) {
    const { head, spinPart, barrelGrp, barrelGrps } = module.userData;
    made.push(...fuse(module, { moves: new Set([head, spinPart, barrelGrp, ...barrelGrps ?? []].filter(Boolean)), fused }));
  }
  for (const root of [tankRoot, ...weaponModules]) root.userData.unit = true;
  // 바퀴는 셰이더가 돌리므로 원본이 바퀴마다 적는 각도를 받을 자리가 필요 없다.
  wheelMeshes.length = 0;
  const gear = made.filter(mesh => mesh.userData.rolls);
  // 표면 검수 모드(법선맵·와이어)는 합친 메쉬의 재질을 바꾼다.
  origMaterials.clear();
  for (const root of [tankRoot, ...weaponModules]) root.traverse(object => { if (object.isMesh && !object.userData.isHitProxy && !object.userData.shadowOnly) origMaterials.set(object, object.material); });
  return () => {
    for (const mesh of gear) { mesh.instanceColor.setXYZ(0, steeringPolicy.trackDistL, steeringPolicy.trackDistR, 0); mesh.instanceColor.needsUpdate = true; }
    for (const { mesh } of muzzleFlashes) mesh.visible = false; // 포구의 빛 공은 그리지 않는다. 불길은 flames.js 가 그린다.
  };
}

const levelsOf = new Map();
const parts = ['bodyPivot', 'turretGrp', 'barrelRecoilGrp', 'chinGunGrp', 'mainRotor', 'tailRotor'];
const leaves = ['hpGroup', 'muzzleFlash', 'mgFlash', 'coaxFlash', 'trackShoeMesh', 'navStrobe'];

/** 한 종류의 본. 한 번 만들어 합치고, 유닛은 같은 지오메트리를 나눠 쓰는 사본이다. 기종 값으로 지은 유닛은 가까이·중간·멀리 세 벌의 지오메트리를 갖는다. */
function template(kind, fused, tire) {
  const build = tier => {
    const unit = kind === 'jet' ? buildFighterJetMesh(tier) : createEnemyMesh(kind, tier), { root } = unit, wheels = new Map();
    root.updateMatrixWorld(true);
    for (const wheel of unit.wheels ?? []) { const { y, z } = local(wheel, root); wheel.traverse(object => { if (object.isMesh) wheels.set(object, { y, z, k: wheel.userData.k ?? 1 }); }); }
    fuse(root, { moves: new Set([...parts.map(key => unit[key]), ...unit.pylonBombs ?? []].filter(Boolean)), leave: new Set([...leaves.map(key => unit[key]), ...unit.abCones ?? []].filter(Boolean)), wheels, rolled: new Map([[enemyTireMat, tire]]), dark: charsDark, fused });
    if (unit.shadowMesh) fuse(unit.shadowMesh, { fused });
    return unit;
  };
  const unit = build(0);
  if (!unit.spec) return unit;
  // 먼 단계의 지오메트리를 같은 무리·같은 재질의 메쉬에 걸어 둔다. 그림자는 늘 중간 단계로 그린다.
  const anchors = made => new Map([['root', made.root], ...parts.map(key => [key, made[key]]), ...(made.pylonBombs ?? []).map((bomb, i) => ['bomb' + i, bomb])].filter(([, at]) => at)), pieces = made => { const found = new Map(); for (const [key, at] of anchors(made)) for (const mesh of at.children) if (mesh.userData.part) found.set(key + mesh.userData.part + (mesh.userData.rolls ? 'r' : ''), mesh); return found; };
  const near = pieces(unit), far = [1, 2].map(tier => pieces(build(tier)));
  for (const [key, mesh] of near) {
    const [middle, small] = far.map(found => found.get(key)?.geometry ?? null);
    if (mesh.userData.shadowOnly) { if (middle) mesh.geometry = middle; } else levelsOf.set(mesh, [mesh.geometry, middle, small]);
  }
  return unit;
}

/** 사본 하나와, 처음 모습으로 되돌리는 함수. */
function copyOf(unit) {
  const twin = new Map(), clones = [];
  const copy = root => {
    const made = root.clone(true), from = [], to = [];
    root.traverse(object => from.push(object)); made.traverse(object => to.push(object));
    from.forEach((object, i) => { twin.set(object, to[i]); clones.push({ like: object, object: to[i] }); });
    return made;
  };
  copy(unit.root);
  if (unit.shadowMesh) copy(unit.shadowMesh);
  const of = value => value?.isObject3D ? twin.get(value) : Array.isArray(value) ? value.map(of) : value;
  const made = Object.fromEntries(Object.entries(unit).map(([key, value]) => [key, of(value)]));
  made.fillMat = made.fill.material = unit.fillMat.clone();
  const gear = clones.filter(({ object }) => object.userData.rolls).map(({ object }) => object), spins = gear.map(mesh => mesh.instanceColor);
  // 바퀴는 모두 같은 각도로 돈다. 원본은 바퀴마다 같은 값을 더한다.
  if (unit.wheels) made.wheels = gear.length ? [{ rotation: { x: 0 } }] : [];
  made.root.userData.unit = true;
  if (made.turretGrp) made.turretGrp.userData.unit = true;
  if (made.shadowMesh) made.shadowMesh.userData.unit = true;
  layer(made.root);
  if (made.shadowMesh) layer(made.shadowMesh);
  const stepped = clones.filter(({ like }) => levelsOf.has(like)).map(({ object, like }) => ({ object, levels: levelsOf.get(like) })), shoes = made.trackShoeMesh;
  let level = 0;
  return {
    made,
    /** 화면에 보이는 크기(차체 길이의 화소)로 단계를 바꾼다. 경계에서 깜박이지 않게 8% 를 겹친다. */
    see(pixels) {
      const next = pixels > (level === 0 ? 1 / 1.08 : 1.08) * 240 ? 0 : pixels > (level < 2 ? 1 / 1.08 : 1.08) * 80 ? 1 : 2;
      if (next === level) return;
      level = next;
      for (const { object, levels } of stepped) { const geometry = levels[level]; object.visible = Boolean(geometry); if (geometry) object.geometry = geometry; }
      if (shoes) shoes.visible = level === 0;
    },
    roll() { if (!gear.length) return; const angle = made.wheels[0].rotation.x; gear.forEach(mesh => { if (mesh.instanceColor && mesh.instanceColor.array[0] !== angle) { mesh.instanceColor.array[0] = angle; mesh.instanceColor.needsUpdate = true; } }); },
    renew() {
      for (const { like, object } of clones) {
        object.position.copy(like.position); object.quaternion.copy(like.quaternion); object.scale.copy(like.scale); object.rotation.order = like.rotation.order;
        object.visible = like.visible;
        if (like.isMesh) object.material = like === unit.fill ? made.fillMat : like.material;
        const parent = like.parent && twin.get(like.parent);
        if (parent && object.parent !== parent) { object.removeFromParent(); parent.add(object); }
      }
      for (const { object, levels } of stepped) object.geometry = levels[0];
      level = 0;
      gear.forEach((mesh, i) => { mesh.instanceColor = spins[i]; });
      made.fillMat.color.copy(unit.fillMat.color);
      if (made.wheels?.length) made.wheels[0].rotation.x = 0;
    },
  };
}

export function stockUnits() {
  const tire = rollingMaterial(enemyTireMat);
  const old = { heavy: enemyMbtMat, light: enemyApcMat, air: enemyHeliMat, jet: enemyHeliMat }, maps = Object.fromEntries(Object.entries(old).map(([kind, material]) => { const spec = specOf(kind); return [kind, fusedMaterial(spec?.id ?? kind, spec ? skinOf(spec).paint : material, pbr.normalMap)]; }));
  const kept = { heavy: 8, light: 8, air: 5, jet: 2 }, kinds = {}, owner = new Map();
  for (const kind in kept) {
    const unit = template(kind, maps[kind], tire);
    kinds[kind] = { unit, free: Array.from({ length: kept[kind] }, () => copyOf(unit)) };
  }
  late.takeUnit = kind => {
    const { free, unit } = kinds[kind], copy = free.pop() ?? copyOf(unit);
    copy.kind = kind;
    copy.renew();
    owner.set(copy.made.root, copy);
    return { ...copy.made };
  };
  /** 다 쓴 유닛을 거둔다: 명단과 잔해에서 빠지고, 날아간 포탑도 사라진 뒤. */
  function collect() {
    for (const [root, copy] of owner) {
      const { turretGrp } = copy.made;
      if (root.parent || enemies.some(e => e.root === root) || crushedWrecks.some(w => w.root === root) || turretGrp && concreteDebris.some(piece => piece.mesh === turretGrp)) continue;
      turretGrp?.removeFromParent();
      owner.delete(root);
      kinds[copy.kind].free.push(copy);
    }
  }
  return {
    roll() {
      const scale = innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360)) * 8;
      for (const copy of owner.values()) { copy.roll(); copy.see(scale / Math.max(1, camera.position.distanceTo(copy.made.root.position))); }
    },
    collect,
    /** 로딩 때 셰이더를 엮도록 종류마다 한 기씩 세운다. */
    samples() {
      // 성한 것과 그을린 것을 한 기씩.
      const found = [];
      for (const kind in kept) {
        const [sound, burnt] = kinds[kind].free;
        applyScorchedWreckMaterials({ root: burnt.made.root, kind: kind === 'jet' ? 'air' : kind, hpGroup: burnt.made.hpGroup });
        found.push(sound.made.root, burnt.made.root);
      }
      return found;
    },
    owner,
  };
}
