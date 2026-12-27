// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { after, field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { FLAME_FLIGHT, KASHTAN_MISSILE, LOB, WEAPON_CATALOG } from '../weapons/catalog.js';
import { lobSeconds } from '../weapons/added-shots.js';
import { debris } from '../world/buildings.js';
import { brassCasingMat, flameStreams, spawnImpactExplosion, spawnShellCasing, spawnSprite, steelCasingMat, takeFlame } from '../effects/spawn.js';
import { matchesTargetMode, spawnProjectile, turretModes } from '../weapons/guns.js';
import { CRUSHER_LEVEL, FCS_SPECS, applyScorchedWreckMaterials, crushedWrecks, detachAndFlingTurret, enemies, enemyGroup, wreckMatHeavy, wreckMatLight, wreckScrapGeo } from './assets.js';
import { addEnemyInstance } from './meshes.js';
import { knockOut, retireHull } from './wrecks.js';
import { clearOrdnance, spawnFighterJetSortie } from './jets.js';
// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const _tmpPos = new THREE.Vector3(), _tmpFlingDir = new THREE.Vector3();
const _tmpSideDir = new THREE.Vector3(), _tmpExplosion = new THREE.Vector3();
const _tmpParticlePos = new THREE.Vector3(), _tmpParticleVel = new THREE.Vector3();
const _tmpDeathPos = new THREE.Vector3(), _tmpKnockDir = new THREE.Vector3();
const _tmpOrigin = new THREE.Vector3(), _tmpFwd = new THREE.Vector3();
const _tmpRight = new THREE.Vector3(), _tmpUp = new THREE.Vector3(), _tmpResolvedAim = new THREE.Vector3();
const _tmpToTarget = new THREE.Vector3(), _tmpToTarget2 = new THREE.Vector3();
const _tmpAimDir = new THREE.Vector3(), _tmpMuz = new THREE.Vector3();
const _tmpVel = new THREE.Vector3(), _tmpParticleVel2 = new THREE.Vector3();
const _tmpEjPos = new THREE.Vector3(), _tmpEjVel = new THREE.Vector3();
const _tmpMuz2 = new THREE.Vector3(), _tmpVel2 = new THREE.Vector3(), _tmpParticleVel3 = new THREE.Vector3();
const _tmpEjPos2 = new THREE.Vector3(), _tmpEjVel2 = new THREE.Vector3();
const _tmpMuz3 = new THREE.Vector3(), _tmpVel3 = new THREE.Vector3(), _tmpParticleVel4 = new THREE.Vector3();
const _tmpEjPos3 = new THREE.Vector3(), _tmpEjVel3 = new THREE.Vector3();
const _tmpMuz4 = new THREE.Vector3(), _tmpVel4 = new THREE.Vector3(), _tmpParticleVel5 = new THREE.Vector3();
const _tmpEjPos4 = new THREE.Vector3(), _tmpEjVel4 = new THREE.Vector3();
const _tmpLaunchPos = new THREE.Vector3(), _tmpLaunchVel = new THREE.Vector3();
const _tmpTgtPos = new THREE.Vector3();

// 앞쪽 모듈이 부르는 함수는 다리(late)에 올려 둔다.
Object.assign(late, { damageEnemy });


export function spawnEnemyWave() {
  if (field.ready) { field.spawnWave(); return; }
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i].alive) {
      enemies[i].root.visible = false;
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
  debris.wreck(pos, isHeavy, wreckScrapGeo, mat);
}

export function finalizeCrushEnemy(enemy, localPos) {
  if (!enemy || !enemy.alive) return;
  enemy.alive = false;
  field.onKill?.(enemy, true);
  enemy.hp = 0;
  enemy.hpGroup.visible = false;
  late.crushKillCount++;
  const isHeavy = enemy.kind === 'heavy';
  const pos = _tmpPos.copy(enemy.root.position);
  applyScorchedWreckMaterials(enemy);
  const flingDir = _tmpFlingDir.set(Math.sin(tankRoot.rotation.y), 0, Math.cos(tankRoot.rotation.y));
  const sideDir = _tmpSideDir.set(flingDir.z, 0, -flingDir.x).multiplyScalar(enemy.crushTwistSign);
  detachAndFlingTurret(enemy, sideDir.addScaledVector(flingDir, 0.5).normalize(), 0.85);

  // Leave twisted, jaggedly collapsed hull wreck (NOT a flat iron sheet)
  const twist = enemy.crushTwistSign;
  enemy.bodyPivot.scale.set(1.16, isHeavy ? 0.46 : 0.38, 1.12);
  enemy.bodyPivot.rotation.set(twist * 0.16, 0, -twist * 0.24);
  enemy.bodyPivot.position.y = -0.18;

  knockOut(enemy, pos.y, isHeavy ? 0.52 : 0.34, 7.2, 2.0);

  // Final rupture explosion + flying armor scrap + suspension drop jolt
  audio.playVehicleCrush(isHeavy);
  spawnImpactExplosion(_tmpExplosion.set(pos.x, pos.y + 0.9, pos.z), isHeavy ? 0.92 : 0.62);
  spawnWreckDebris(pos, isHeavy);
  late.steeringPolicy.pitchVel += (localPos.z >= 0 ? -1 : 1) * (isHeavy ? 0.28 : 0.16);
  late.steeringPolicy.rollVel  += Math.sign(localPos.x || 1) * (isHeavy ? 0.20 : 0.12);
  late.camShake = Math.min(0.45, late.camShake + (isHeavy ? 0.24 : 0.14));
}

export function damageEnemy(enemy, dmg, hitPos) {
  if (!enemy || !enemy.alive) return;
  field.onDamage?.(Math.min(enemy.hp, dmg) / enemy.maxHp);
  enemy.hp = Math.max(0, enemy.hp - dmg);
  const frac = enemy.hp / enemy.maxHp;
  enemy.fill.scale.x = Math.max(0.001, frac);
  enemy.fill.position.x = -(1 - frac) * enemy.barW * 0.5;
  enemy.fillMat.color.setHex(frac > 0.5 ? 0xff5a45 : (frac > 0.25 ? 0xffaa33 : 0xffe066));
  if (hitPos) {
    spawnSprite({
      pos: _tmpParticlePos.copy(hitPos), vel: _tmpParticleVel.set((Math.random() - 0.5) * 5, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 5),
      color: 0xffb84d, size0: 0.9, size1: 2.2, life: 0.22, additive: true, opacity: 0.9
    });
  }
  if (enemy.hp <= 0) {
    enemy.alive = false;
    field.onKill?.(enemy);
    enemy.hpGroup.visible = false;
    const deathPos = _tmpDeathPos.copy(enemy.root.position);
    deathPos.y += enemy.aimY;
    const isHeavy = enemy.kind === 'heavy';
    const isAir = enemy.kind === 'air';
    spawnImpactExplosion(deathPos, isHeavy ? 1.08 : (isAir ? 0.78 : 0.82));
    spawnWreckDebris(enemy.root.position, isHeavy);
    applyScorchedWreckMaterials(enemy);

    if (isAir) {
      if (enemy.shadowMesh) enemy.shadowMesh.visible = false;
      if (enemy.abCones) enemy.abCones.forEach(ab => { ab.visible = false; });
      const fwdX = Math.sin(enemy.root.rotation.y), fwdZ = Math.cos(enemy.root.rotation.y);
      const w = knockOut(enemy, sampleTerrainHeight(enemy.root.position.x, enemy.root.position.z), .45, 8.5, 2.2, true);
      if (enemy.isJet && enemy.jetVel) w.vel.copy(enemy.jetVel).multiplyScalar(.58);
      else w.vel.set(fwdX * 9.5 + (Math.random() - .5) * 4, 2.5, fwdZ * 9.5 + (Math.random() - .5) * 4);
      if (enemy.isJet) w.angVel.set(.4, (Math.random() - .5) * 1.2, (Math.random() < .5 ? -1 : 1) * 5.2);
      else w.angVel.set((Math.random() - .5) * 3.2, (Math.random() < .5 ? -1 : 1) * 5.8, (Math.random() - .5) * 3.8);
    } else {
      // Ground vehicle (MBT / IFV): ammunition cook-off turret blow-off + scorched weathered hull wreck!
      const knockDir = hitPos ? _tmpKnockDir.subVectors(enemy.root.position, hitPos).setY(0).normalize() : null;
      detachAndFlingTurret(enemy, knockDir, 1.15);
      const tw = enemy.crushTwistSign || 1;
      enemy.bodyPivot.rotation.set(tw * 0.06, 0, -tw * 0.09);
      enemy.bodyPivot.position.y = -0.06;
      knockOut(enemy, enemy.root.position.y, isHeavy ? .65 : .44, 8.0, 2.2);
    }
  }
}

export function clearAllEnemies() {
  enemies.forEach(e => {
    if (e.shadowMesh) e.shadowMesh.visible = false;
    if (e.alive) damageEnemy(e, 9999, e.root.position);
  });
  clearOrdnance();
  enemies.length = 0;
  while (crushedWrecks.length) retireHull(crushedWrecks.at(-1));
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
  const speed = e.orbitDist * e.orbitSpd * (e.pace ?? 1);
  return out.set(Math.cos(e.orbitAng) * speed, 0, -Math.sin(e.orbitAng) * speed);
}

/** 탄이 닿을 때 적이 있을 자리. 곧게 가는 탄은 속도(m/s)로 재고 1.5초 앞까지만 본다. 곡사(`lob`)는 실제 비행 시간만큼 본다. */
export function computeLeadAimPos(origin, target, projSpd, out, lob) {
  getEnemyAimPos(target, out);
  if (!target || !lob && projSpd <= 1) return out;
  getEnemyVelocity(target, _leadVelTmp);
  if (_leadVelTmp.lengthSq() < 0.04) return out;
  // 2-iteration ballistic intercept solver
  let t = lob ? lobSeconds(lob, origin.distanceTo(out)) : THREE.MathUtils.clamp(origin.distanceTo(out) / projSpd, 0, 1.5);
  const px = out.x + _leadVelTmp.x * t;
  const py = out.y + _leadVelTmp.y * t;
  const pz = out.z + _leadVelTmp.z * t;
  const d2 = Math.hypot(px - origin.x, py - origin.y, pz - origin.z);
  t = lob ? lobSeconds(lob, d2) : THREE.MathUtils.clamp(d2 / projSpd, 0, 1.5);
  out.set(out.x + _leadVelTmp.x * t, out.y + _leadVelTmp.y * t, out.z + _leadVelTmp.z * t);
  return out;
}

const frontArc = Math.cos(100 * Math.PI / 180);
function inFront(enemy, sin, cos) {
  const dx = enemy.root.position.x - tankRoot.position.x, dz = enemy.root.position.z - tankRoot.position.z;
  return dx * sin + dz * cos >= frontArc * Math.hypot(dx, dz);
}

/** 다른 부포가 겨누고 있는 적. 같은 부포가 여러 문이면 `self` 가 아닌 문을 모두 센다. */
function heldByOther(enemy, turretKey, self) {
  for (let i = 0; i < weaponModules.length; i++) {
    const data = weaponModules[i].userData;
    if ((self ? data !== self : data.id !== turretKey) && data.target === enemy) return true;
  }
  return false;
}

// 부포가 고르는 차례: 안 잡힌 앞 0, 안 잡힌 뒤 1, 잡힌 앞 2, 잡힌 뒤 3.
function turretRank(enemy, turretKey, claims, sin, cos, self) {
  return (claims > 0 || heldByOther(enemy, turretKey, self) ? 2 : 0) + (inFront(enemy, sin, cos) ? 0 : 1);
}

function engageable(enemy, roeMode, originWorld, spec) {
  if (!enemy.alive || !enemy.root.visible || !matchesTargetMode(roeMode, enemy)) return false;
  const d = originWorld.distanceTo(enemy.root.position);
  return d >= spec.minRange && d <= spec.maxRange && (spec.indirect || !field.ready || field.sees(enemy)); // 건물에 가린 적은 곡사만 겨눈다
}

/** 지금 겨누는 적보다 앞선 차례의 안 잡힌 적이 있는지. */
function freeBefore(rank, turretKey, roeMode, originWorld, spec, claimedCounts, sin, cos, self) {
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    const other = turretRank(e, turretKey, claimedCounts.get(e.id) || 0, sin, cos, self);
    if (other < 2 && other < rank && engageable(e, roeMode, originWorld, spec)) return true;
  }
  return false;
}

const fireControl = { origin: null, time: 0, min: 0, max: 0, pitchBlocked: false };
export function pickTargetForTurret(turretKey, originWorld, currentTarget, claimedCounts, pitchBlocked = false, self) {
  const spec = FCS_SPECS[turretKey];
  const roeMode = turretModes[self ? self.slot?.id : turretKey] || 'both';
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
  if (currentTarget && engageable(currentTarget, roeMode, originWorld, spec)) {
    const claims = claimedCounts.get(currentTarget.id) || 0;
    const rank = forward ? turretRank(currentTarget, turretKey, claims, sin, cos, self) : 0;
    if (!rank || !freeBefore(rank, turretKey, roeMode, originWorld, spec, claimedCounts, sin, cos, self)) {
      claimedCounts.set(currentTarget.id, claims + 1);
      return currentTarget;
    }
  }
  let best = null, bestRank = 4, bestScore = -1e9;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!engageable(e, roeMode, originWorld, spec)) continue;
    const claims = claimedCounts.get(e.id) || 0;
    const rank = forward ? turretRank(e, turretKey, claims, sin, cos, self) : 0;
    const affinity = (spec.prefer[e.kind] || 1.0) * (e.isJet && (turretKey === 'kashtan' || turretKey === 'cram') ? 1.55 : 1.0);
    const score = affinity * 100 - originWorld.distanceTo(e.root.position) * 0.32 - claims * 220;
    if (rank < bestRank || rank === bestRank && score > bestScore) { bestRank = rank; bestScore = score; best = e; }
  }
  if (best) claimedCounts.set(best.id, (claimedCounts.get(best.id) || 0) + 1);
  return best;
}

export function fireSingleSecondary(mod, aimPointWorld, allowMissile = false, target = mod.userData.target) {
  const id = mod.userData.id;
  const head = mod.userData.head;
  head.updateWorldMatrix(true, false);
  const origin = _tmpOrigin.set(0, 0.55, 0).applyMatrix4(head.matrixWorld);
  const fwd = _tmpFwd.set(0, 0, 1).transformDirection(head.matrixWorld).normalize();
  const right = _tmpRight.set(1, 0, 0).transformDirection(head.matrixWorld).normalize();
  const up = _tmpUp.set(0, 1, 0).transformDirection(head.matrixWorld).normalize();
  // 호위전차의 부포는 0.78배로 얹혀 포구도 그만큼 가깝다. 건카메라는 우리 전차의 포만 비춘다. 소리는 호위전차의 포만 그 자리에서 낸다.
  if (field.shooter) { const k = mod.parent.scale.x; fwd.multiplyScalar(k); right.multiplyScalar(k); up.multiplyScalar(k); }
  const tgtObj = target?.alive && target.root.visible ? target : null;
  if (field.ready && tgtObj && !field.shooter) field.gunShot(id, tgtObj);
  const resolvedAim = aimPointWorld ? _tmpResolvedAim.copy(aimPointWorld) : null;
  const toTarget = resolvedAim ? _tmpToTarget.subVectors(resolvedAim, origin) : _tmpToTarget2.copy(fwd).multiplyScalar(50);
  const dist = Math.max(6, toTarget.length());
  const aimDir = _tmpAimDir.copy(toTarget).normalize();

  if (id === 'agl') {
    mod.userData.recoil = 1.0;
    const muz = _tmpMuz.copy(origin).addScaledVector(fwd, 1.55).addScaledVector(up, 0.15);
    const vSpd = WEAPON_CATALOG.agl.muzzleSpeed;
    const flightT = dist / vSpd;
    const vel = _tmpVel.copy(aimDir).multiplyScalar(vSpd);
    vel.y += 0.5 * 18.0 * flightT * 0.88;
    spawnProjectile({ pos: muz, vel, kind: 'grenade' });
    if (field.ready) field.spit(muz, fwd, 0.8); else spawnSprite({ pos: muz, vel: _tmpParticleVel2.copy(fwd).multiplyScalar(4), color: 0xffaa44, size0: 0.65, size1: 1.6, life: 0.22, additive: true, opacity: 0.85 });
    audio.playAGLShot(field.shooter && muz);
    const ejPos = _tmpEjPos.copy(origin).addScaledVector(fwd, -0.15).addScaledVector(up, 0.35);
    const ejVel = _tmpEjVel.copy(fwd).multiplyScalar(-3.2 - Math.random() * 1.4).addScaledVector(up, 4.8 + Math.random() * 1.4).addScaledVector(right, 0.9 + Math.random() * 0.8);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.055, length: 0.22, mat: brassCasingMat });
  } else if (id === 'hmg') {
    mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
    const bIdx = mod.userData.shotParity % 2;
    if (mod.userData.recoils) mod.userData.recoils[bIdx] = 1.0;
    const side = bIdx === 0 ? -0.22 : 0.22;
    const muz = _tmpMuz2.copy(origin).addScaledVector(right, side).addScaledVector(fwd, 2.65).addScaledVector(up, -0.10);
    const vel = _tmpVel2.copy(aimDir).multiplyScalar(WEAPON_CATALOG.hmg.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 1.8).addScaledVector(up, (Math.random() - 0.5) * 1.2 + 0.013 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.95); else spawnSprite({ pos: muz, vel: _tmpParticleVel3.copy(fwd).multiplyScalar(5), color: 0xffc857, size0: 0.72, size1: 1.35, life: 0.11, additive: true, opacity: 0.9 });
    audio.playHmgShot(field.shooter && muz);
    const ejPos = _tmpEjPos2.copy(origin).addScaledVector(right, side * 1.3).addScaledVector(up, 0.25);
    const ejVel = _tmpEjVel2.copy(fwd).multiplyScalar(-3.8 - Math.random() * 1.6).addScaledVector(up, 5.2 + Math.random() * 1.6).addScaledVector(right, Math.sign(side) * (1.2 + Math.random()));
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.036, length: 0.24, mat: brassCasingMat });
  } else if (id === 'cram') {
    mod.userData.spinBoost = 0.65;
    const muz = _tmpMuz3.copy(origin).addScaledVector(fwd, 2.05).addScaledVector(up, 0.24);
    const vel = _tmpVel3.copy(aimDir).multiplyScalar(WEAPON_CATALOG.cram.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 1.7).addScaledVector(up, (Math.random() - 0.5) * 1.5 + 0.0075 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.85); else spawnSprite({ pos: muz, vel: _tmpParticleVel4.copy(fwd).multiplyScalar(6), color: 0xff7722, size0: 0.6, size1: 1.2, life: 0.08, additive: true, opacity: 0.92 });
    audio.playCramFire(field.shooter && muz);
    const ejPos = _tmpEjPos3.copy(origin).addScaledVector(fwd, -0.15).addScaledVector(up, 0.42);
    const ejVel = _tmpEjVel3.copy(fwd).multiplyScalar(-2.8 - Math.random() * 1.8).addScaledVector(up, 6.2 + Math.random() * 2.2).addScaledVector(right, (Math.random() - 0.5) * 2.0);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.028, length: 0.17, mat: brassCasingMat });
  } else if (id === 'kashtan') {
    [-0.64, 0.64].forEach(sx => {
      const muz = _tmpMuz4.copy(origin).addScaledVector(right, sx).addScaledVector(fwd, 1.72).addScaledVector(up, -0.1);
      const vel = _tmpVel4.copy(aimDir).multiplyScalar(WEAPON_CATALOG.kashtan.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 2.0).addScaledVector(up, (Math.random() - 0.5) * 1.6 + 0.008 * dist);
      spawnProjectile({ pos: muz, vel, kind: 'tracer' });
      if (field.ready) field.spit(muz, fwd, 0.75); else spawnSprite({ pos: muz, vel: _tmpParticleVel5.copy(fwd).multiplyScalar(5), color: 0xff8c33, size0: 0.52, size1: 1.05, life: 0.08, additive: true, opacity: 0.88 });
      const ejPos = _tmpEjPos4.copy(origin).addScaledVector(right, sx).addScaledVector(fwd, -0.1).addScaledVector(up, 0.2);
      const ejVel = _tmpEjVel4.copy(fwd).multiplyScalar(-3.4 - Math.random() * 1.5).addScaledVector(up, 5.4 + Math.random() * 1.8).addScaledVector(right, Math.sign(sx) * (1.4 + Math.random()));
      spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.026, length: 0.16, mat: steelCasingMat });
    });
    audio.playKashtanFire(field.shooter && origin);
    if (allowMissile) {
      mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
      const mx = mod.userData.shotParity % 2 === 0 ? -1.02 : 1.02;
      const launchPos = _tmpLaunchPos.copy(origin).addScaledVector(right, mx).addScaledVector(up, 0.25).addScaledVector(fwd, 0.5);
      const launchVel = _tmpLaunchVel.copy(aimDir).multiplyScalar(KASHTAN_MISSILE.speed);
      spawnProjectile({ pos: launchPos, vel: launchVel, kind: 'missile', homingTarget: tgtObj, targetMode: turretModes[mod.userData.slot?.id] });
      audio.playMissileLaunch(field.shooter && launchPos);
    }
  } else if (id === 'flamer') {
    const stream = takeFlame();
    // 쏘기로 한 표적은 줄기가 나는 동안 사거리 선을 넘어 달아나도 불이 닿으면 피해를 받는다.
    stream.target = tgtObj;
    // 사거리는 화력관제가 재는 점(부포 위 0.75m)에서 잰다.
    stream.from.set(0, 0.75, 0).applyMatrix4(mod.matrixWorld);
    const muz = stream.pos.copy(origin).addScaledVector(fwd, FLAME_FLIGHT.nozzleM).addScaledVector(up, 0.05);
    // Aim slightly lofted to compensate gravity so napalm stream arcs naturally onto target
    const streamDir = stream.vel.copy(aimPointWorld ? aimDir : fwd);
    streamDir.y = THREE.MathUtils.clamp(streamDir.y + 0.075, -0.9, 0.75);
    streamDir.normalize();
    const spd = WEAPON_CATALOG.flamer.muzzleSpeed + Math.random() * 5;
    if (field.ready) field.onShot('flame', false);
    const fVel = streamDir.multiplyScalar(spd)
      .addScaledVector(right, (Math.random() - 0.5) * 2.2)
      .addScaledVector(up, (Math.random() - 0.5) * 1.4);
    stream.life = 0.62 + Math.random() * 0.14;
    flameStreams.push(stream);
    // Bright nozzle ignition core
    spawnSprite({
      pos: muz,
      vel: stream.emitVel.copy(fVel).multiplyScalar(0.32),
      color: 0xfff4c2, colorEnd: 0xff7b14,
      size0: 0.24, peakSize: 0.85, size1: 0.18, peakT: 0.25,
      life: 0.16, drag: 0.90, grav: 1.5, additive: true, opacity: 0.95,
      useCloud: true, rotVel: (Math.random() - 0.5) * 5.0
    });
    audio.playFlameBurst();
  } else late.fireAdded?.(mod, id, origin, fwd, right, up, aimDir, dist, resolvedAim); // 잔해로 여는 부포(weapons/added.js)
}

function firePendingSecondary(mod, x, y, z, missile, target) {
  fireSingleSecondary(mod, x === undefined ? null : _tmpTgtPos.set(x, y, z), missile, target);
}

export function fireSecondaryWeapons() {
  for (let i = 0; i < weaponModules.length; i++) {
    const mod = weaponModules[i], { id, target } = mod.userData;
    if (mod.userData.stowed) continue; // 무장고에서 뺀 부포
    const aim = target?.alive ? getEnemyAimPos(target, _tmpTgtPos) : null;
    const flame = id === 'flamer', grenade = id === 'agl';
    const slow = id === 'losat' || id === 'mortar120' || id === 'mlrs';
    const count = flame ? 22 : grenade ? 3 : slow ? 1 : 6, gap = flame ? 56 : grenade ? 220 : 85;
    for (let k = 0; k < count; k++) {
      after(k * gap, firePendingSecondary, mod, aim, !flame && k === 2, aim ? target : null);
    }
  }
}
