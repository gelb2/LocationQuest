// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 날아가는 탄 하나: 유도, 중력, 꼬리, 스치는 소리.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { enemies } from '../enemies/assets.js';
import { getEnemyAimPos } from '../enemies/combat.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { CRUISE_PHASE } from '../weapons/catalog.js';
import { matchesTargetMode } from '../weapons/guns.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { spawnSprite } from './spawn.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const nose = new THREE.Vector3(), toEnemy = new THREE.Vector3(), toTarget = new THREE.Vector3(), heading3 = new THREE.Vector3();
const targetAt = new THREE.Vector3(), ahead = new THREE.Vector3(), puffAt = new THREE.Vector3(), puffVel = new THREE.Vector3(), scatter = new THREE.Vector3();

/** 탄을 한 걸음 옮긴다. */
export function flyShot(pr, dt) {
  if (pr.family) {
    late.flyCruise(pr, dt);
    if (pr.phase === CRUISE_PHASE.split) return;
    pr.grp.position.addScaledVector(pr.vel, dt);
    pr.grp.lookAt(ahead.copy(pr.grp.position).add(pr.vel));
    return;
  }
  if (pr.kind === 'podMissile' || (pr.kind === 'missile' && pr.homingTarget)) {
    const armTime = pr.kind === 'missile' ? 0.06 : 0.065;
    if (pr.age > armTime) {
      if (!pr.homingTarget || !pr.homingTarget.alive || !pr.homingTarget.root.visible) pr.homingTarget = seekTarget(pr);
      if (pr.homingTarget && pr.homingTarget.alive && pr.homingTarget.root.visible) steer(pr, dt);
    }
  } else {
    pr.vel.y += pr.grav * dt;
  }
  pr.grp.position.addScaledVector(pr.vel, dt);
  pr.grp.lookAt(ahead.copy(pr.grp.position).add(pr.vel));
  trail(pr, dt);
  whizPast(pr);
}

/** 기수 앞 63도 안에서 가장 가까운 적. */
function seekTarget(pr) {
  const mFwd = nose.copy(pr.vel).normalize();
  let bestRe = null, bestD = 185;
  for (let ei = 0; ei < enemies.length; ei++) {
    const en = enemies[ei];
    if (!en.alive || !en.root.visible) continue;
    if (!matchesTargetMode(pr.targetMode || 'both', en)) continue;
    if (pr.owner?.escort && en.isJet && (en.prey || field.spoofing?.())) continue; // 반전한 전투기는 우리 편이다
    getEnemyAimPos(en, targetAt);
    const toE = toEnemy.copy(targetAt).sub(pr.grp.position);
    const d = toE.length();
    if (d < bestD && d > 3 && toE.normalize().dot(mFwd) > 0.45) { bestD = d; bestRe = en; }
  }
  return bestRe;
}

/** 표적 쪽으로 기수를 돌린다. */
function steer(pr, dt) {
  getEnemyAimPos(pr.homingTarget, targetAt);
  const isAirTarget = pr.homingTarget.kind === 'air';
  const maxSpd = isAirTarget ? 142 : 74;
  const spd = Math.min(maxSpd, (pr.speed || 62) + pr.age * (isAirTarget ? 95 : 14));
  // Lead-pursuit intercept against fast jets so missiles cut inside the flight path
  if (pr.homingTarget.isJet && pr.homingTarget.jetVel) {
    const distNow = pr.grp.position.distanceTo(targetAt);
    const tti = THREE.MathUtils.clamp(distNow / Math.max(40, spd), 0, 1.1);
    targetAt.addScaledVector(pr.homingTarget.jetVel, tti * 0.72);
  }
  const toT = toTarget.copy(targetAt).sub(pr.grp.position);
  const distT = toT.length();
  if (distT > 0.2) {
    const absDy = Math.abs(toT.y);
    const desiredDir = toT.divideScalar(distT);
    // Keep terrain clearance when climbing over a hill crest until close to terminal dive
    if (!isAirTarget && distT > 16.0) {
      const aheadX = pr.grp.position.x + desiredDir.x * 6.0;
      const aheadZ = pr.grp.position.z + desiredDir.z * 6.0;
      const clearY = sampleTerrainHeight(aheadX, aheadZ) + 2.4;
      if (pr.grp.position.y < clearY && desiredDir.y < 0.22) {
        desiredDir.y = Math.min(0.45, (clearY - pr.grp.position.y) * 0.16);
        desiredDir.normalize();
      }
    }
    const curDir = heading3.copy(pr.vel).normalize();
    // High-authority 3D steering so downhill/uphill shots pitch sharply without overshooting
    const yawRate = (isAirTarget ? 12.0 : (distT < 42 ? 10.5 : 7.2)) * dt;
    const pitchBoost = (absDy > 3.5 || distT < 45) ? 1.55 : 1.15;
    if (curDir.x * desiredDir.x + curDir.z * desiredDir.z < 0) {
      // 표적이 뒤쪽이면 방향 성분을 섞을 때 수평 속도가 지워져 땅으로 꽂힌다. 같은 각속도로 기수만 돌린다.
      const level = Math.hypot(curDir.x, curDir.z) || 1, heading = Math.atan2(curDir.x, curDir.z);
      const off = Math.atan2(desiredDir.x, desiredDir.z) - heading;
      const turned = heading + THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)), -yawRate, yawRate);
      curDir.x = Math.sin(turned) * level;
      curDir.z = Math.cos(turned) * level;
    } else {
      curDir.x = THREE.MathUtils.lerp(curDir.x, desiredDir.x, Math.min(1, yawRate));
      curDir.z = THREE.MathUtils.lerp(curDir.z, desiredDir.z, Math.min(1, yawRate));
    }
    curDir.y = THREE.MathUtils.lerp(curDir.y, desiredDir.y, Math.min(1, yawRate * pitchBoost));
    curDir.normalize();
    pr.vel.copy(curDir.multiplyScalar(spd));
  }
}

// 꼬리의 모양과 색, 사라지는 시간은 두 효과가 함께 쓴다.
// 한 번에 여러 발이 보이면 지난 시간에 맞춰 간격을 두고, 밀린 그림을 한꺼번에 찍지 않는다.
function missileTrail(pr, dt) {
  const rocketTrail = pr.kind === 'mlrs';
  if (rocketTrail && dt <= 0) return;
  const age = pr.age + 1e-8, before = age - dt;
  if (!rocketTrail || pr.age <= dt || Math.floor(age / .04) !== Math.floor(before / .04)) {
    spawnSprite({ rocketTrail, pos: puffAt.copy(pr.grp.position), vel: puffVel.copy(pr.vel).multiplyScalar(-0.08), color: 0xffc64a, size0: 0.55, size1: 0.12, life: 0.16, drag: 0.92, additive: true, opacity: 0.9 });
  }
  if (!rocketTrail || pr.age <= dt || Math.floor(age / .09) !== Math.floor(before / .09)) {
    // 새 연출이 전투에서 쓰는 난수의 순서를 바꾸지 않게 한다.
    const x = rocketTrail ? .5 * Math.sin(age * 35 + pr.grp.position.x) : Math.random() - .5;
    const z = rocketTrail ? .5 * Math.cos(age * 29 + pr.grp.position.z) : Math.random() - .5;
    spawnSprite({ rocketTrail, pos: puffAt.copy(pr.grp.position), vel: puffVel.set(x * 1.1, 0.45, z * 1.1), color: 0xd8dad6, size0: 0.46, size1: 2.1, life: 0.72, drag: 0.94, opacity: 0.42, useCloud: true });
  }
}

function trail(pr, dt) {
  if (pr.kind === 'main') {
    if (Math.random() < 0.45) {
      spawnSprite({ pos: puffAt.copy(pr.grp.position), vel: puffVel.copy(pr.vel).multiplyScalar(-0.14).add(scatter.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)), color: 0xffe08a, size0: 0.22, size1: 0.04, life: 0.26, drag: 0.96, grav: -14, additive: true, opacity: 0.9 });
    }
  } else if (pr.kind === 'enemyShell') {
    // Clean physical shell flight (no glowing tail or smoke)
  } else if (pr.kind === 'podMissile' || pr.kind === 'mlrs') {
    missileTrail(pr, dt);
  } else if (pr.kind === 'missile' || pr.kind === 'enemyRocket') {
    spawnSprite({ pos: puffAt.copy(pr.grp.position), vel: puffVel.set((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2), color: 0xd8d6d0, size0: 0.42, size1: 2.0, life: 0.80, drag: 0.94, opacity: 0.46 });
  } else if (pr.kind === 'grenade' && Math.random() < 0.6) {
    spawnSprite({ pos: puffAt.copy(pr.grp.position), vel: puffVel.set(0, 0.6, 0), color: 0x76726c, size0: 0.25, size1: 0.9, life: 0.45, opacity: 0.35 });
  }
}

/** 적의 탄이 탱크나 카메라 곁을 맞지 않고 지나가면 스치는 소리를 낸다. */
function whizPast(pr) {
  if (pr.kind === 'enemyTracer' && !pr.whizzed) {
    const gap = Math.min(pr.grp.position.distanceTo(tankRoot.position), audio.lib.listener ? pr.grp.position.distanceTo(audio.lib.listener.position) : Infinity);
    if (gap > (pr.nearest ?? Infinity) && pr.nearest < 14) { pr.whizzed = true; audio.playBulletWhiz(pr.grp.position); }
    pr.nearest = Math.min(gap, pr.nearest ?? Infinity);
  }
}
