// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
// 원본이 만든 탱크와 적을 로딩 때 합치고, 적은 종류마다 몇 기씩 만들어 두었다가 꺼내 쓴다.
import * as T from 'three';
import { late } from '../../../game-mode/src/late.js';
import { armorMat, pbr, trackBandMatL, trackBandMatR } from '../../../game-mode/src/tank/materials.js';
import { barrels, chassisPivot, ejectionHatchPivot, gunPitch, muzzleFlashes, podTubeCells, radarRig, rightMissilePod, shtoraHalo, tankRoot, trackShoeMesh, turretYaw, wheelMeshes } from '../../../game-mode/src/tank/hull.js';
import { hardpoints, weaponModules } from '../../../game-mode/src/tank/modules.js';
import { steeringPolicy } from '../../../game-mode/src/tank/steering.js';
import { applyScorchedWreckMaterials, charsDark, crushedWrecks, enemies, enemyGroup } from '../../../game-mode/src/enemies/assets.js';
import { concreteDebris } from '../../../game-mode/src/world/buildings.js';
import { buildFighterJetMesh } from '../../../game-mode/src/enemies/jets.js';
import { createEnemyMesh } from '../../../game-mode/src/enemies/meshes.js';
import { origMaterials } from '../../../game-mode/src/world/city.js';
import { fuse, fusedMaterial, fuseSteps, rollingMaterial } from './merge.js';
import { layer, scene } from './scene.js';
import { acceptModel, factoryTireMat } from '../../../game-mode/src/enemies/factory/unit.js';
import { fleet, specOf } from '../../../game-mode/src/enemies/units/index.js';
import { lodSeconds, patchMaterial, screenDither, unitLevel } from '../world-real/lod.js';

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

import { subjectBounds } from './subject.js';
import { waveRoster } from './waves.js';
import { field } from '../../../game-mode/src/field/hook.js';

const tire = rollingMaterial(factoryTireMat);
const rolled = new Map([[factoryTireMat, tire]]);
const levelsOf = new WeakMap();
const detailOf = new WeakMap();
export const gunDetail = mesh => detailOf.get(mesh);
const parts = ['bodyPivot', 'turretGrp', 'barrelRecoilGrp', 'chinGunGrp', 'mainRotor', 'upperRotor', 'tailRotor'];
const leaves = ['hpGroup', 'muzzleFlash', 'mgFlash', 'coaxFlash', 'trackShoeMesh', 'navStrobe'];

function* template(kind, spec, fused) {
  const tiers = [];
  for (let tier = 0; tier < 3; tier++) {
    const unit = kind === 'jet' ? buildFighterJetMesh(tier, spec) : createEnemyMesh(kind, tier, spec);
    const { root } = unit, wheels = new Map();
    root.updateMatrixWorld(true);
    for (const wheel of unit.wheels ?? []) {
      const { y, z } = local(wheel, root);
      wheel.traverse(object => { if (object.isMesh) wheels.set(object, { y, z, k: wheel.userData.k ?? 1 }); });
    }
    yield;
    yield* fuseSteps(root, {
      moves: new Set([...parts.map(key => unit[key]), ...unit.pylonBombs ?? [], ...unit.leadingEdges ?? []].filter(Boolean)),
      leave: new Set([...leaves.map(key => unit[key]), ...unit.abCones ?? []].filter(Boolean)),
      wheels, rolled, dark: charsDark, fused,
    });
    if (unit.shadowMesh && tier === 0) fuse(unit.shadowMesh, { fused });
    tiers.push(unit);
    yield;
  }
  const [near, ...far] = tiers;
  subjectBounds(near, spec.id);
  function pieces(unit) {
    const anchors = [['root', unit.root], ...parts.map(key => [key, unit[key]]),
      ...(unit.pylonBombs ?? []).map((bomb, i) => ['bomb' + i, bomb]),
      ...(unit.leadingEdges ?? []).map((edge, i) => ['leadingEdge' + i, edge])];
    const found = new Map();
    for (const [key, at] of anchors) for (const mesh of at?.children ?? []) {
      if (mesh.userData.part) found.set(key + mesh.userData.part + (mesh.userData.rolls ? 'r' : ''), mesh);
    }
    return found;
  }
  const others = far.map(pieces);
  for (const [key, mesh] of pieces(near)) {
    const [middle, small] = others.map(found => found.get(key)?.geometry ?? null);
    // 그림자는 중간 단계 외곽선을 쓴다.
    if (mesh.userData.shadowOnly) { if (middle) mesh.geometry = middle; }
    else levelsOf.set(mesh, [mesh.geometry, middle, small]);
  }
  return near;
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
  const stepped = clones.filter(({ like }) => levelsOf.has(like)).map(({ object, like }) => {
    const other = object.clone(false);
    other.visible = other.castShadow = false;
    other.userData.lodOutgoing = true;
    object.parent.add(other);
    const part = { object, other, levels: levelsOf.get(like), material: object.material };
    detailOf.set(object, part);
    return part;
  }), shoes = made.trackShoeMesh;
  const blend = { value: 0 }, paints = new Map();
  let level = 0, prior = 0, since, settled = -Infinity;
  function fadePaint(source, outgoing) {
    if (Array.isArray(source)) return source.map(material => fadePaint(material, outgoing));
    let pair = paints.get(source);
    if (!pair) {
      pair = [false, true].map(out => {
        const material = source.clone();
        material.onBeforeCompile = source.onBeforeCompile;
        material.customProgramCacheKey = () => source.customProgramCacheKey();
        patchMaterial(material, out ? 'lod-out' : 'lod-in', shader => {
          shader.uniforms.unitBlend = blend;
          shader.fragmentShader = 'uniform float unitBlend;\n' + screenDither + '\n' + shader.fragmentShader.replace('#include <alphatest_fragment>',
            '#include <alphatest_fragment>\nif (screenDither() ' + (out ? '<' : '>=') + ' unitBlend) discard;');
        });
        return material;
      });
      paints.set(source, pair);
    }
    return pair[Number(outgoing)];
  }
  function finish() {
    for (const part of stepped) {
      const { object, other, levels, material } = part;
      if (object.material === part.incoming) object.material = material;
      other.visible = false;
      object.visible = Boolean(levels[level]);
      if (levels[level]) object.geometry = levels[level];
    }
    if (shoes) shoes.visible = level === 0;
    since = undefined;
  }
  return {
    made,
    dispose() { for (const pair of paints.values()) for (const material of pair) material.dispose(); },
    see(pixels, time) {
      if (since !== undefined) {
        blend.value = Math.min(1, (time - since) / lodSeconds);
        if (blend.value < 1) return;
        finish();
        settled = time;
      }
      if (time - settled < 1.25) return;
      const next = unitLevel(level, pixels);
      if (next === level) return;
      prior = level;
      level = next;
      since = time;
      blend.value = 0;
      for (const part of stepped) {
        const { object, other, levels } = part;
        const source = part.material = object.material;
        if (other.parent !== object.parent) object.parent?.add(other);
        other.visible = Boolean(levels[prior]);
        if (other.visible) {
          other.geometry = levels[prior];
          other.material = fadePaint(source, true);
          if (object.isInstancedMesh) other.instanceColor = object.instanceColor;
        }
        object.visible = Boolean(levels[level]);
        if (object.visible) {
          object.geometry = levels[level];
          object.material = part.incoming = fadePaint(source, false);
        }
      }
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
      settled = -Infinity;
      finish();
      gear.forEach((mesh, i) => { mesh.instanceColor = spins[i]; });
      made.fillMat.color.copy(unit.fillMat.color);
      if (made.wheels?.length) made.wheels[0].rotation.x = 0;
      if (shoes) { shoes.instanceMatrix.copy(unit.trackShoeMesh.instanceMatrix); shoes.instanceMatrix.needsUpdate = true; }
    },
  };
}

const onIdle = run => typeof requestIdleCallback === 'function' ? requestIdleCallback(run, { timeout: 80 }) : setTimeout(run, 0);

export function stockUnits(renderer, models) {
  const { first, sizes } = models;
  const bytes = Object.values(fleet).flat().length * (sizes[0] ** 2 + 2 * sizes[1] ** 2) * 16 / 3;
  const kinds = new Map(), owner = new Map(), pending = new Map();
  const trace = field.spawnTrace;
  let stopped = false, longestStep = 0;
  function runSteps(steps, initial, spec) {
    return new Promise((resolve, reject) => {
      const run = () => {
        try {
          do {
            if (stopped) { resolve(); return; }
            const began = performance.now(), result = steps.next();
            trace?.step(spec, 'assemble', began);
            if (!initial) longestStep = Math.max(longestStep, performance.now() - began);
            if (result.done) { resolve(result.value); return; }
          } while (initial);
          onIdle(run);
        } catch (error) { reject(error); }
      };
      if (initial) run();
      else onIdle(run);
    });
  }
  const capacity = { heavy: 7, light: 7, air: 8, jet: 7 };
  let queue = Promise.resolve();
  async function assemble({ kind, spec }, initial) {
    if (stopped) return;
    const data = await models.model(spec);
    const at = trace && performance.now();
    const { paint } = acceptModel(spec, data), fused = fusedMaterial(spec.id, paint, pbr.normalMap);
    trace?.step(spec, 'acceptModel', at);
    await runSteps((function* () {
      const unit = yield* template(kind, spec, fused);
      const free = [];
      for (let i = 0; i < capacity[kind]; i++) { free.push(copyOf(unit)); yield; }
      if (!initial) {
        for (const map of [paint.map, paint.normalMap, paint.roughnessMap]) { renderer.initTexture(map); yield; }
      }
      kinds.set(spec.id, { unit, free });
    })(), initial, spec);
  }
  function prepare(entry, initial = false) {
    const { id } = entry.spec;
    if (pending.has(id)) return pending.get(id);
    const next = initial ? assemble(entry, true) : queue = queue.then(() => assemble(entry, false));
    pending.set(id, next);
    return next;
  }
  const ready = first[0].map(entry => prepare(entry, true));
  late.takeUnit = (kind, spec = specOf(kind)) => {
    const copy = kinds.get(spec.id)?.free.pop();
    if (!copy) return;
    const at = trace && performance.now();
    copy.renew();
    trace?.cost('pool', at);
    owner.set(copy.made.root, copy);
    return copy.made;
  };
  let warm;
  return {
    initial: Promise.all(ready).finally(models.settle),
    next() {
      for (const entry of [...first[1], ...waveRoster(fleet, field.seed, 2).flat()]) prepare(entry);
      for (const [kind, specs] of Object.entries(fleet)) for (const spec of specs) prepare({ kind, spec });
      queue.catch(error => { if (!stopped) field.stats.errors.push(String(error)); }).finally(models.dispose);
    },
    dispose() { stopped = true; for (const { free } of kinds.values()) for (const copy of free) copy.dispose(); for (const copy of owner.values()) copy.dispose(); },
    get longestStep() { return longestStep; },
    get bytes() { return bytes; },
    get ready() { return kinds.size; },
    roll(scale) {
      for (const copy of owner.values()) {
        copy.roll();
        const { root, spec } = copy.made;
        copy.see(scale * (spec.size.length ?? 8) / Math.max(1, tankRoot.position.distanceTo(root.position)), field.clock);
      }
    },
    collect() {
      for (const [root, copy] of owner) {
        const { turretGrp } = copy.made;
        if (root.parent || enemies.some(e => e.root === root) || crushedWrecks.some(w => w.root === root) || turretGrp && concreteDebris.some(piece => piece.mesh === turretGrp)) continue;
        turretGrp?.removeFromParent();
        owner.delete(root);
        kinds.get(copy.made.spec.id).free.push(copy);
      }
    },
    samples() {
      return warm ??= [...kinds.values()].flatMap(({ unit, free }) => {
        const [sound, burnt] = free;
        applyScorchedWreckMaterials({ root: burnt.made.root, kind: unit.spec.kind === 'tank' ? 'heavy' : unit.spec.kind === 'carrier' ? 'light' : 'air', hpGroup: burnt.made.hpGroup });
        return [sound.made.root, burnt.made.root];
      });
    },
    owner,
  };
}
