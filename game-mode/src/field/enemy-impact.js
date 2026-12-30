import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { applyScorchedWreckMaterials, detachAndFlingTurret, wreckMatHeavy, wreckMatLight, wreckScrapGeo } from '../enemies/assets.js';
import { knockOut, retireHull } from '../enemies/wrecks.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { steeringPolicy } from '../tank/steering.js';
import { debris } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { field } from './hook.js';

const _tmpPos = new THREE.Vector3(), _tmpFlingDir = new THREE.Vector3();
const _tmpSideDir = new THREE.Vector3(), _tmpExplosion = new THREE.Vector3();
const _tmpParticlePos = new THREE.Vector3(), _tmpParticleVel = new THREE.Vector3();
const _tmpDeathPos = new THREE.Vector3(), _tmpKnockDir = new THREE.Vector3();
const sparkAt = new THREE.Vector3(), scatter = new THREE.Vector3(), sparkVel = new THREE.Vector3();
const local = new THREE.Vector3();

function health(enemy, frac, crushed) {
  enemy.fill.scale.x = Math.max(0.001, frac);
  enemy.fill.position.x = -(1 - frac) * enemy.barW * 0.5;
  enemy.fillMat.color.setHex(crushed ? 0xffd044 : frac > 0.5 ? 0xff5a45 : (frac > 0.25 ? 0xffaa33 : 0xffe066));
}

function hit(_enemy, hitPos) {
  spawnSprite({
    pos: _tmpParticlePos.copy(hitPos), vel: _tmpParticleVel.set((Math.random() - 0.5) * 5, 2.5 + Math.random() * 3, (Math.random() - 0.5) * 5),
    color: 0xffb84d, size0: 0.9, size1: 2.2, life: 0.22, additive: true, opacity: 0.9
  });
}

function hideHealth(e) { e.hpGroup.visible = false; }
function hideShadow(e) { if (e.shadowMesh) e.shadowMesh.visible = false; }

function spawnWreckDebris(pos, isHeavy) {
  if (field.ready) field.wreckDust(pos, isHeavy);
  const mat = isHeavy ? wreckMatHeavy : wreckMatLight;
  debris.wreck(pos, isHeavy, wreckScrapGeo, mat);
}

function crushed(enemy, localPos) {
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

function destroyed(enemy, hitPos) {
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

function localPosition(e, out) {
  tankRoot.worldToLocal(local.copy(e.root.position));
  out.x = local.x; out.y = local.y; out.z = local.z;
  return out;
}

function compressed(e, cProg) {
  const tw = e.crushTwistSign;
  e.bodyPivot.scale.set(1 + 0.14 * cProg, 1 - 0.50 * cProg, 1 + 0.10 * cProg);
  e.bodyPivot.rotation.set(
    tw * 0.14 * cProg + (Math.random() - 0.5) * 0.08,
    0,
    -tw * 0.22 * cProg + (Math.random() - 0.5) * 0.09
  );
}

function drag(factor, shake) {
  steeringPolicy.vL *= factor;
  steeringPolicy.vR *= factor;
  late.camShake = Math.max(late.camShake, shake);
}

function sparks(e) {
  spawnSprite({
    pos: sparkAt.copy(e.root.position).add(scatter.set((Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 2.4)),
    vel: sparkVel.set((Math.random() - 0.5) * 11, 2.5 + Math.random() * 5.5, (Math.random() - 0.5) * 11),
    color: Math.random() < 0.5 ? 0xffe8a3 : 0xff7b24,
    size0: 0.34, size1: 0.06, life: 0.28 + Math.random() * 0.22,
    drag: 0.95, grav: -18, additive: true, opacity: 1.0
  });
}

export const enemyImpact = {
  health, hit, hideHealth, hideShadow, debris: spawnWreckDebris, destroyed, localPosition,
  compressed, drag, grind: heavy => audio.playArmorRicochet(heavy), sparks, crushed, retireHull,
};
