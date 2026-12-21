// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { after, field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { concreteDebris } from '../world/buildings.js';
import { brassCasingMat, flameStreams, spawnImpactExplosion, spawnShellCasing, spawnSprite, steelCasingMat } from '../effects/spawn.js';
import { matchesTargetMode, spawnProjectile, weaponTargetModes } from '../weapons/guns.js';
import { CRUSHER_LEVEL, FCS_SPECS, applyScorchedWreckMaterials, crushedWrecks, detachAndFlingTurret, enemies, enemyGroup, wreckMatHeavy, wreckMatLight, wreckScrapGeo } from './assets.js';
import { addEnemyInstance } from './meshes.js';
import { freeFallBombs, spawnFighterJetSortie } from './jets.js';

// 앞쪽 모듈이 부르는 함수는 다리(late)에 올려 둔다.
Object.assign(late, { damageEnemy });


export function spawnEnemyWave() {
  if (field.ready) { field.spawnWave(); return; }
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i].alive) {
      enemyGroup.remove(enemies[i].root);
      enemies.splice(i, 1);
    }
  }
  const center = tankRoot.position;
  const specs = [
    { kind: 'heavy', ang: -0.55, dist: 76, spd: 1.6, dir:  1 },
    { kind: 'heavy', ang:  0.82, dist: 88, spd: 1.3, dir: -1 },
    { kind: 'heavy', ang:  2.45, dist: 82, spd: 1.5, dir:  1 },
    { kind: 'light', ang:  0.18, dist: 44, spd: 5.2, dir:  1 },
    { kind: 'light', ang: -1.65, dist: 48, spd: 5.6, dir: -1 },
    { kind: 'light', ang:  1.78, dist: 52, spd: 4.9, dir:  1 },
    { kind: 'air',   ang: -0.95, dist: 54, alt: 17, spd: 9.5, dir:  1 },
    { kind: 'air',   ang:  1.25, dist: 62, alt: 22, spd: 10.5, dir: -1 }
  ];
  specs.forEach(s => {
    const y = s.kind === 'air' ? s.alt : 0;
    addEnemyInstance({
      kind: s.kind,
      x: center.x + Math.sin(s.ang) * s.dist,
      y,
      z: center.z + Math.cos(s.ang) * s.dist,
      orbitAng: s.ang, orbitDist: s.dist,
      orbitSpd: (s.spd / s.dist) * s.dir,
      anchorX: center.x, anchorZ: center.z
    });
  });
  // Place 2 immediate front targets so the user can test crushing right away with W
  const sinY = Math.sin(tankRoot.rotation.y), cosY = Math.cos(tankRoot.rotation.y);
  addEnemyInstance({ kind: 'light', x: center.x + sinY * 18.5 - cosY * 2.2, y: 0, z: center.z + cosY * 18.5 + sinY * 2.2, rotY: tankRoot.rotation.y + Math.PI * 0.85, stationary: true });
  addEnemyInstance({ kind: 'heavy', x: center.x + sinY * 31.0 + cosY * 2.4, y: 0, z: center.z + cosY * 31.0 - sinY * 2.4, rotY: tankRoot.rotation.y + Math.PI * 1.1, stationary: true });
  // Add 1 high-altitude dive-bombing fighter jet sortie to the wave (enters 2.4s after wave start)
  spawnFighterJetSortie(2.4);
}

export function sampleSurfaceHeight(x, z, y) {
  let h = sampleTerrainHeight(x, z, y);
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || e.crushLevel >= CRUSHER_LEVEL) continue;
    const dx = x - e.root.position.x;
    const dz = z - e.root.position.z;
    const rMax = e.radius * 1.25;
    const d2 = dx * dx + dz * dz;
    if (d2 < rMax * rMax) {
      const w = 1 - Math.sqrt(d2) / rMax;
      const smoothW = w * w * (3 - 2 * w);
      const hpFrac = Math.max(0.15, e.hp / e.maxHp);
      const peakH = (e.kind === 'heavy' ? 1.55 : 1.12) * (0.28 + 0.72 * hpFrac);
      h += peakH * smoothW;
    }
  }
  for (let i = 0; i < crushedWrecks.length; i++) {
    const w = crushedWrecks[i];
    if (w.age > w.holdDur) continue;
    const dx = x - w.root.position.x;
    const dz = z - w.root.position.z;
    const rMax = w.radius * 1.1;
    const d2 = dx * dx + dz * dz;
    if (d2 < rMax * rMax) {
      const t = 1 - Math.sqrt(d2) / rMax;
      h += w.wreckBumpH * t * t;
    }
  }
  return h;
}

export function spawnWreckDebris(pos, isHeavy) {
  if (field.ready) field.wreckDust(pos, isHeavy);
  const mat = isHeavy ? wreckMatHeavy : wreckMatLight;
  const count = isHeavy ? 7 : 5;
  for (let i = 0; i < count; i++) {
    const sx = 0.35 + Math.random() * 0.75;
    const sy = 0.16 + Math.random() * 0.36;
    const sz = 0.35 + Math.random() * 0.85;
    const m = new THREE.Mesh(wreckScrapGeo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(pos.x + (Math.random() - 0.5) * 2.2, pos.y + 0.6 + Math.random() * 0.9, pos.z + (Math.random() - 0.5) * 2.2);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    m.castShadow = false;
    scene.add(m);
    const ang = Math.random() * Math.PI * 2;
    const spd = 4.5 + Math.random() * (isHeavy ? 11.5 : 8.5);
    concreteDebris.push({
      mesh: m,
      vel: new THREE.Vector3(Math.cos(ang) * spd, 4.5 + Math.random() * 7.5, Math.sin(ang) * spd),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 11),
      sizeY: sy * 0.5, age: 0, life: 4.5 + Math.random() * 2.5
    });
  }
}

export function finalizeCrushEnemy(enemy, localPos) {
  if (!enemy || !enemy.alive) return;
  enemy.alive = false;
  field.onKill?.(enemy, true);
  enemy.hp = 0;
  enemy.hpGroup.visible = false;
  late.crushKillCount++;
  const isHeavy = enemy.kind === 'heavy';
  const pos = enemy.root.position.clone();
  applyScorchedWreckMaterials(enemy);
  const flingDir = new THREE.Vector3(Math.sin(tankRoot.rotation.y), 0, Math.cos(tankRoot.rotation.y));
  const sideDir = new THREE.Vector3(flingDir.z, 0, -flingDir.x).multiplyScalar(enemy.crushTwistSign);
  detachAndFlingTurret(enemy, sideDir.addScaledVector(flingDir, 0.5).normalize(), 0.85);

  // Leave twisted, jaggedly collapsed hull wreck (NOT a flat iron sheet)
  const twist = enemy.crushTwistSign;
  enemy.bodyPivot.scale.set(1.16, isHeavy ? 0.46 : 0.38, 1.12);
  enemy.bodyPivot.rotation.set(twist * 0.16, 0, -twist * 0.24);
  enemy.bodyPivot.position.y = -0.18;

  crushedWrecks.push({
    root: enemy.root, baseY: pos.y, radius: enemy.radius,
    wreckBumpH: isHeavy ? 0.52 : 0.34,
    age: 0, holdDur: 7.2, fadeDur: 2.0, smokeCd: 0
  });

  // Final rupture explosion + flying armor scrap + suspension drop jolt
  audio.playVehicleCrush(isHeavy);
  spawnImpactExplosion(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), isHeavy ? 0.92 : 0.62);
  spawnWreckDebris(pos, isHeavy);
  late.steeringPolicy.pitchVel += (localPos.z >= 0 ? -1 : 1) * (isHeavy ? 0.28 : 0.16);
  late.steeringPolicy.rollVel  += Math.sign(localPos.x || 1) * (isHeavy ? 0.20 : 0.12);
  late.camShake = Math.min(0.45, late.camShake + (isHeavy ? 0.24 : 0.14));
}

export function damageEnemy(enemy, dmg, hitPos) {
  if (!enemy || !enemy.alive) return;
  enemy.hp = Math.max(0, enemy.hp - dmg);
  const frac = enemy.hp / enemy.maxHp;
  enemy.fill.scale.x = Math.max(0.001, frac);
  enemy.fill.position.x = -(1 - frac) * enemy.barW * 0.5;
  enemy.fillMat.color.setHex(frac > 0.5 ? 0xff5a45 : (frac > 0.25 ? 0xffaa33 : 0xffe066));
  if (hitPos) {
    spawnSprite({
      pos: hitPos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 5, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 5),
      color: 0xffb84d, size0: 0.9, size1: 2.2, life: 0.22, additive: true, opacity: 0.9
    });
  }
  if (enemy.hp <= 0) {
    enemy.alive = false;
    field.onKill?.(enemy);
    enemy.hpGroup.visible = false;
    const deathPos = enemy.root.position.clone();
    deathPos.y += enemy.aimY;
    const isHeavy = enemy.kind === 'heavy';
    const isAir = enemy.kind === 'air';
    spawnImpactExplosion(deathPos, isHeavy ? 1.08 : (isAir ? 0.78 : 0.82));
    spawnWreckDebris(enemy.root.position, isHeavy);
    applyScorchedWreckMaterials(enemy);

    if (isAir) {
      if (enemy.shadowMesh) { scene.remove(enemy.shadowMesh); enemy.shadowMesh = null; }
      if (enemy.abCones) enemy.abCones.forEach(ab => { ab.visible = false; });
      const fwdX = Math.sin(enemy.root.rotation.y), fwdZ = Math.cos(enemy.root.rotation.y);
      const crashVel = enemy.isJet && enemy.jetVel
        ? enemy.jetVel.clone().multiplyScalar(0.58)
        : new THREE.Vector3(fwdX * 9.5 + (Math.random() - 0.5) * 4, 2.5, fwdZ * 9.5 + (Math.random() - 0.5) * 4);
      crushedWrecks.push({
        root: enemy.root, baseY: sampleTerrainHeight(enemy.root.position.x, enemy.root.position.z),
        radius: enemy.radius, wreckBumpH: 0.45,
        isFallingAir: true, isJet: !!enemy.isJet, crashed: false,
        vel: crashVel,
        angVel: enemy.isJet
          ? new THREE.Vector3(0.4, (Math.random() - 0.5) * 1.2, (Math.random() < 0.5 ? -1 : 1) * 5.2)
          : new THREE.Vector3((Math.random() - 0.5) * 3.2, (Math.random() < 0.5 ? -1 : 1) * 5.8, (Math.random() - 0.5) * 3.8),
        mainRotor: enemy.mainRotor, upperRotor: enemy.upperRotor,
        age: 0, holdDur: 8.5, fadeDur: 2.2, smokeCd: 0
      });
    } else {
      // Ground vehicle (MBT / IFV): ammunition cook-off turret blow-off + scorched weathered hull wreck!
      const knockDir = hitPos ? new THREE.Vector3().subVectors(enemy.root.position, hitPos).setY(0).normalize() : null;
      detachAndFlingTurret(enemy, knockDir, 1.15);
      const tw = enemy.crushTwistSign || 1;
      enemy.bodyPivot.rotation.set(tw * 0.06, 0, -tw * 0.09);
      enemy.bodyPivot.position.y = -0.06;
      crushedWrecks.push({
        root: enemy.root, baseY: enemy.root.position.y, radius: enemy.radius,
        wreckBumpH: isHeavy ? 0.65 : 0.44,
        isFallingAir: false, crashed: true,
        age: 0, holdDur: 8.0, fadeDur: 2.2, smokeCd: 0
      });
    }
  }
}

export function clearAllEnemies() {
  enemies.forEach(e => {
    if (e.shadowMesh) { scene.remove(e.shadowMesh); e.shadowMesh = null; }
    if (e.alive) damageEnemy(e, 9999, e.root.position);
  });
  for (let i = freeFallBombs.length - 1; i >= 0; i--) scene.remove(freeFallBombs[i].grp);
  freeFallBombs.length = 0;
  enemies.length = 0;
  for (let i = crushedWrecks.length - 1; i >= 0; i--) {
    const w = crushedWrecks[i];
    enemyGroup.remove(w.root);
  }
  crushedWrecks.length = 0;
}

export function getEnemyAimPos(e, out) {
  return out.set(e.root.position.x, e.root.position.y + e.aimY, e.root.position.z);
}

const _leadVelTmp = new THREE.Vector3();
function getEnemyVelocity(e, out) {
  if (!e || !e.alive) return out.set(0, 0, 0);
  if (e.isJet && e.jetVel) return out.copy(e.jetVel);
  if (field.ready && e.kind !== 'air') return field.velocity(e, out);
  if (e.stationary || !e.orbitSpd || !e.orbitDist) return out.set(0, 0, 0);
  // Exact tangent velocity for orbiting helicopters, IFVs, and MBTs
  const vx = Math.cos(e.orbitAng) * e.orbitDist * e.orbitSpd;
  const vz = -Math.sin(e.orbitAng) * e.orbitDist * e.orbitSpd;
  return out.set(vx, 0, vz);
}

export function computeLeadAimPos(origin, target, projSpd, out) {
  getEnemyAimPos(target, out);
  if (!target || projSpd <= 1) return out;
  getEnemyVelocity(target, _leadVelTmp);
  if (_leadVelTmp.lengthSq() < 0.04) return out;
  // 2-iteration ballistic intercept solver
  let t = THREE.MathUtils.clamp(origin.distanceTo(out) / projSpd, 0, 1.5);
  const px = out.x + _leadVelTmp.x * t;
  const py = out.y + _leadVelTmp.y * t;
  const pz = out.z + _leadVelTmp.z * t;
  const d2 = Math.hypot(px - origin.x, py - origin.y, pz - origin.z);
  t = THREE.MathUtils.clamp(d2 / projSpd, 0, 1.5);
  out.set(out.x + _leadVelTmp.x * t, out.y + _leadVelTmp.y * t, out.z + _leadVelTmp.z * t);
  return out;
}

const frontArc = Math.cos(100 * Math.PI / 180);
function inFront(enemy, sin, cos) {
  const dx = enemy.root.position.x - tankRoot.position.x, dz = enemy.root.position.z - tankRoot.position.z;
  return dx * sin + dz * cos >= frontArc * Math.hypot(dx, dz);
}

const fireControl = { origin: null, time: 0, min: 0, max: 0, pitchBlocked: false };
export function pickTargetForTurret(turretKey, originWorld, currentTarget, claimedCounts, pitchBlocked = false) {
  const spec = FCS_SPECS[turretKey];
  const roeMode = weaponTargetModes[turretKey] || 'both';
  if (field.ready && turretKey === 'main') {
    fireControl.origin = originWorld;
    fireControl.time = field.clock;
    fireControl.min = spec.minRange;
    fireControl.max = spec.maxRange;
    fireControl.pitchBlocked = pitchBlocked;
    const target = field.targetLock.select(enemies, tankRoot.position, field.navigation?.stops.length ? field.travelYaw() : tankRoot.rotation.y, field.driven(), matchesTargetMode, roeMode, currentTarget, fireControl);
    const distance = target ? originWorld.distanceTo(target.root.position) : Infinity;
    field.mainInRange = distance >= spec.minRange && distance <= spec.maxRange;
    if (field.mainInRange) claimedCounts.set(target.id, 1);
    return target;
  }
  const forward = field.ready && !field.driven() && field.navigation?.stops.length;
  const yaw = forward ? field.travelYaw() : 0, sin = Math.sin(yaw), cos = Math.cos(yaw);
  if (currentTarget && (!forward || inFront(currentTarget, sin, cos)) && currentTarget.alive && currentTarget.root.visible && (!field.ready || field.sees(currentTarget)) && matchesTargetMode(roeMode, currentTarget)) {
    const d = originWorld.distanceTo(currentTarget.root.position);
    if (d >= spec.minRange && d <= spec.maxRange) {
      claimedCounts.set(currentTarget.id, (claimedCounts.get(currentTarget.id) || 0) + 1);
      return currentTarget;
    }
  }
  let best = null, bestScore = -1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive || !e.root.visible || forward && !inFront(e, sin, cos)) continue;
    if (!matchesTargetMode(roeMode, e)) continue;
    if (field.ready && !field.sees(e)) continue; // 건물에 가린 적은 겨누지 않는다
    const d = originWorld.distanceTo(e.root.position);
    if (d < spec.minRange || d > spec.maxRange) continue;
    const claims = claimedCounts.get(e.id) || 0;
    const affinity = (spec.prefer[e.kind] || 1.0) * (e.isJet && (turretKey === 'kashtan' || turretKey === 'cram') ? 1.55 : 1.0);
    const score = affinity * 100 - d * 0.32 - claims * 220;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  if (best) claimedCounts.set(best.id, (claimedCounts.get(best.id) || 0) + 1);
  return best;
}

export function fireSingleSecondary(mod, aimPointWorld, allowMissile = false) {
  const id = mod.userData.id;
  const head = mod.userData.head;
  head.updateWorldMatrix(true, false);
  const origin = new THREE.Vector3(0, 0.55, 0).applyMatrix4(head.matrixWorld);
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(head.matrixWorld).normalize();
  const right = new THREE.Vector3(1, 0, 0).transformDirection(head.matrixWorld).normalize();
  const up = new THREE.Vector3(0, 1, 0).transformDirection(head.matrixWorld).normalize();
  const tgtObj = (mod.userData.target && mod.userData.target.alive && mod.userData.target.root.visible) ? mod.userData.target : null;
  if (field.ready && tgtObj) field.gunShot(id, tgtObj);
  const resolvedAim = aimPointWorld ? aimPointWorld.clone() : null;
  const toTarget = resolvedAim ? new THREE.Vector3().subVectors(resolvedAim, origin) : fwd.clone().multiplyScalar(50);
  const dist = Math.max(6, toTarget.length());
  const aimDir = toTarget.clone().normalize();

  if (id === 'agl') {
    mod.userData.recoil = 1.0;
    const muz = origin.clone().addScaledVector(fwd, 1.55).addScaledVector(up, 0.15);
    const vSpd = 34;
    const flightT = dist / vSpd;
    const vel = aimDir.clone().multiplyScalar(vSpd);
    vel.y += 0.5 * 18.0 * flightT * 0.88;
    spawnProjectile({ pos: muz, vel, kind: 'grenade' });
    if (field.ready) field.spit(muz, fwd, 0.8); else spawnSprite({ pos: muz, vel: fwd.clone().multiplyScalar(4), color: 0xffaa44, size0: 0.65, size1: 1.6, life: 0.22, additive: true, opacity: 0.85 });
    audio.playAGLShot();
    const ejPos = origin.clone().addScaledVector(fwd, -0.15).addScaledVector(up, 0.35);
    const ejVel = fwd.clone().multiplyScalar(-3.2 - Math.random() * 1.4).addScaledVector(up, 4.8 + Math.random() * 1.4).addScaledVector(right, 0.9 + Math.random() * 0.8);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.055, length: 0.22, mat: brassCasingMat });
  } else if (id === 'hmg') {
    mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
    const bIdx = mod.userData.shotParity % 2;
    if (mod.userData.recoils) mod.userData.recoils[bIdx] = 1.0;
    const side = bIdx === 0 ? -0.22 : 0.22;
    const muz = origin.clone().addScaledVector(right, side).addScaledVector(fwd, 2.65).addScaledVector(up, -0.10);
    const vel = aimDir.clone().multiplyScalar(96).addScaledVector(right, (Math.random() - 0.5) * 1.8).addScaledVector(up, (Math.random() - 0.5) * 1.2 + 0.013 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.95); else spawnSprite({ pos: muz, vel: fwd.clone().multiplyScalar(5), color: 0xffc857, size0: 0.72, size1: 1.35, life: 0.11, additive: true, opacity: 0.9 });
    audio.playHmgShot();
    const ejPos = origin.clone().addScaledVector(right, side * 1.3).addScaledVector(up, 0.25);
    const ejVel = fwd.clone().multiplyScalar(-3.8 - Math.random() * 1.6).addScaledVector(up, 5.2 + Math.random() * 1.6).addScaledVector(right, Math.sign(side) * (1.2 + Math.random()));
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.036, length: 0.24, mat: brassCasingMat });
  } else if (id === 'cram') {
    mod.userData.spinBoost = 0.65;
    const muz = origin.clone().addScaledVector(fwd, 2.05).addScaledVector(up, 0.24);
    const vel = aimDir.clone().multiplyScalar(162).addScaledVector(right, (Math.random() - 0.5) * 1.7).addScaledVector(up, (Math.random() - 0.5) * 1.5 + 0.0075 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.85); else spawnSprite({ pos: muz, vel: fwd.clone().multiplyScalar(6), color: 0xff7722, size0: 0.6, size1: 1.2, life: 0.08, additive: true, opacity: 0.92 });
    audio.playCramFire();
    const ejPos = origin.clone().addScaledVector(fwd, -0.15).addScaledVector(up, 0.42);
    const ejVel = fwd.clone().multiplyScalar(-2.8 - Math.random() * 1.8).addScaledVector(up, 6.2 + Math.random() * 2.2).addScaledVector(right, (Math.random() - 0.5) * 2.0);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.028, length: 0.17, mat: brassCasingMat });
  } else if (id === 'kashtan') {
    [-0.64, 0.64].forEach(sx => {
      const muz = origin.clone().addScaledVector(right, sx).addScaledVector(fwd, 1.72).addScaledVector(up, -0.1);
      const vel = aimDir.clone().multiplyScalar(142).addScaledVector(right, (Math.random() - 0.5) * 2.0).addScaledVector(up, (Math.random() - 0.5) * 1.6 + 0.008 * dist);
      spawnProjectile({ pos: muz, vel, kind: 'tracer' });
      if (field.ready) field.spit(muz, fwd, 0.75); else spawnSprite({ pos: muz, vel: fwd.clone().multiplyScalar(5), color: 0xff8c33, size0: 0.52, size1: 1.05, life: 0.08, additive: true, opacity: 0.88 });
      const ejPos = origin.clone().addScaledVector(right, sx).addScaledVector(fwd, -0.1).addScaledVector(up, 0.2);
      const ejVel = fwd.clone().multiplyScalar(-3.4 - Math.random() * 1.5).addScaledVector(up, 5.4 + Math.random() * 1.8).addScaledVector(right, Math.sign(sx) * (1.4 + Math.random()));
      spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.026, length: 0.16, mat: steelCasingMat });
    });
    audio.playKashtanFire();
    if (allowMissile) {
      mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
      const mx = mod.userData.shotParity % 2 === 0 ? -1.02 : 1.02;
      const launchPos = origin.clone().addScaledVector(right, mx).addScaledVector(up, 0.25).addScaledVector(fwd, 0.5);
      const launchVel = aimDir.clone().multiplyScalar(86);
      spawnProjectile({ pos: launchPos, vel: launchVel, kind: 'missile', homingTarget: tgtObj, targetMode: weaponTargetModes.kashtan });
      audio.playMissileLaunch();
    }
  } else if (id === 'flamer') {
    const muz = origin.clone().addScaledVector(fwd, 2.15).addScaledVector(up, 0.05);
    // Aim slightly lofted to compensate gravity so napalm stream arcs naturally onto target
    const streamDir = aimPointWorld ? aimDir.clone() : fwd.clone();
    streamDir.y = THREE.MathUtils.clamp(streamDir.y + 0.075, -0.35, 0.42);
    streamDir.normalize();
    const spd = 34 + Math.random() * 5;
    if (field.ready) field.onShot('flame', false);
    const fVel = streamDir.multiplyScalar(spd)
      .addScaledVector(right, (Math.random() - 0.5) * 2.2)
      .addScaledVector(up, (Math.random() - 0.5) * 1.4);
    flameStreams.push({
      pos: muz.clone(),
      vel: fVel,
      age: 0,
      life: 0.62 + Math.random() * 0.14,
      emitAcc: 0
    });
    // Bright nozzle ignition core
    spawnSprite({
      pos: muz.clone(),
      vel: fVel.clone().multiplyScalar(0.32),
      color: 0xfff4c2, colorEnd: 0xff7b14,
      size0: 0.24, peakSize: 0.85, size1: 0.18, peakT: 0.25,
      life: 0.16, drag: 0.90, grav: 1.5, additive: true, opacity: 0.95,
      useCloud: true, rotVel: (Math.random() - 0.5) * 5.0
    });
    audio.playFlameBurst();
  }
}

export function fireSecondaryWeapons() {
  weaponModules.forEach(mod => {
    const tgtPos = (mod.userData.target && mod.userData.target.alive) ? getEnemyAimPos(mod.userData.target, new THREE.Vector3()) : null;
    if (mod.userData.id === 'flamer') {
      for (let k = 0; k < 22; k++) {
        after(k * 56, () => fireSingleSecondary(mod, tgtPos, false));
      }
    } else {
      for (let k = 0; k < (mod.userData.id === 'agl' ? 3 : 6); k++) {
        after(k * (mod.userData.id === 'agl' ? 220 : 85), () => fireSingleSecondary(mod, tgtPos, k === 2));
      }
    }
  });
}
