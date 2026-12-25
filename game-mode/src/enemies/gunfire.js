// 정본: [지도 전투](../../../design/BATTLE-CANON.md#지도-전투)
// 적의 사격: 전차의 주포와 기관총, 장갑차의 기관포와 대전차 미사일, 헬기의 기수 포와 로켓.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { brassCasingMat, spawnShellCasing, spawnSprite } from '../effects/spawn.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { spawnProjectile } from '../weapons/guns.js';
import { enemySharedMuzzleLight } from './assets.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const foePoint = new THREE.Vector3(), muzzle = new THREE.Vector3(), way = new THREE.Vector3(), toFoe = new THREE.Vector3(), shotVel = new THREE.Vector3();
const right = new THREE.Vector3(), eject = new THREE.Vector3(), scatter = new THREE.Vector3(), puffAt = new THREE.Vector3(), puffVel = new THREE.Vector3();
const attackDelay = (low, high, level) => field.attackDelay ? field.attackDelay(low, high, level, Math.random()) : low + (high - low) * Math.random();

/** 사거리에 든 적이 표적을 쏜다. `turretYawErr` 는 포탑이 표적까지 더 돌아야 할 각이다. */
export function fireAtFoe(e, foeAt, foeY, distToPlayer, turretYawErr, dt) {
  const atten = THREE.MathUtils.clamp(1.15 - distToPlayer / 118, 0.08, 0.62);
  const spread = e.waveLevel?.spread ?? 1;
  foePoint.set(
    foeAt.x + (Math.random() - 0.5) * 3.8 * spread,
    foeY + (Math.random() - 0.5) * 2.4 * spread,
    foeAt.z + (Math.random() - 0.5) * 3.8 * spread
  );
  if (e.kind === 'heavy') {
    fireTankCannon(e, atten, turretYawErr, dt);
    fireTankMachineGuns(e, atten, distToPlayer, turretYawErr, dt);
  } else if (e.kind === 'light') {
    fireAutocannon(e, atten, spread, distToPlayer, turretYawErr, dt);
    launchMissile(e, atten, turretYawErr, dt);
  } else if (e.kind === 'air') {
    fireChinGun(e, atten, spread, dt);
    launchRocket(e, atten, dt);
  }
}

function fireTankCannon(e, atten, turretYawErr, dt) {
  e.mainFireCd -= dt;
  if (e.mainFireCd <= 0 && turretYawErr < 0.24) {
    e.mainFireCd = attackDelay(3.5, 5.1, e.waveLevel);
    e.barrelRecoil = 1.0;
    e.hullRock = Math.min(0.14, e.hullRock + 0.11);
    e.muzzleFlashLife = 1.0;
    e.smokeTimer = 2.6;
    e.barrelRecoilGrp.updateWorldMatrix(true, false);
    const muzPos = muzzle.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
    const muzDir = way.set(0, 0, 1).transformDirection(e.barrelRecoilGrp.matrixWorld).normalize();
    enemySharedMuzzleLight.position.copy(muzPos);
    late.enemySharedMuzzleLightLife = 1.0;
    const aimVec = toFoe.subVectors(foePoint, muzPos);
    const d = Math.max(8, aimVec.length());
    const spd = 76;
    const vel = aimVec.normalize().multiplyScalar(spd);
    vel.y += 0.5 * 9.8 * (d / spd) * 0.92;
    spawnProjectile({ pos: muzPos, vel, kind: 'enemyShell', fromEnemy: true, owner: e });
    for (let f = 0; f < 6; f++) {
      spawnSprite({
        pos: puffAt.copy(muzPos).addScaledVector(muzDir, 0.4 + f * 0.65),
        vel: puffVel.copy(muzDir).multiplyScalar(8 + (6 - f) * 1.8).add(scatter.set((Math.random() - 0.5) * 2.2, 0.6 + Math.random(), (Math.random() - 0.5) * 2.2)),
        color: f < 2 ? 0xfff0c4 : (f < 4 ? 0xff8c28 : 0x5c5750),
        size0: f < 4 ? 1.1 : 1.0, size1: f < 4 ? 2.4 : 4.2, life: f < 4 ? 0.22 : 1.05,
        drag: 0.90, grav: f < 4 ? 0.5 : 0.9, additive: f < 4, opacity: f < 4 ? 0.9 : 0.42, useCloud: f >= 4
      });
    }
    audio.playEnemyCannon(atten);
  }
}

function fireTankMachineGuns(e, atten, distToPlayer, turretYawErr, dt) {
  if (e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.11;
      e.mgFlashLife = 1.0;
      e.turretGrp.updateWorldMatrix(true, false);
      const useCupola = (e.mgBurstLeft % 2 === 0) && e.mgGrp;
      const muzPos = useCupola
        ? muzzle.set(...e.ports.mg).applyMatrix4(e.turretGrp.matrixWorld)
        : muzzle.set(...e.ports.coax).applyMatrix4(e.turretGrp.matrixWorld);
      const rightW = right.set(1, 0, 0).transformDirection(e.turretGrp.matrixWorld).normalize();
      const vel = shotVel.subVectors(foePoint, muzPos).normalize().multiplyScalar(92);
      vel.x += (Math.random() - 0.5) * 3.4; vel.y += (Math.random() - 0.5) * 2.2 + 0.012 * distToPlayer; vel.z += (Math.random() - 0.5) * 3.4;
      spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
      spawnSprite({ pos: muzPos, vel: puffVel.copy(vel).multiplyScalar(0.05), color: 0xffc857, size0: 0.55, size1: 1.05, life: 0.09, additive: true, opacity: 0.88 });
      if (useCupola) {
        const ejPos = eject.set(...e.ports.eject).applyMatrix4(e.turretGrp.matrixWorld);
        spawnShellCasing({ pos: ejPos, vel: rightW.multiplyScalar(2.4 + Math.random()).add(scatter.set(0, 3.6, 0)), radius: 0.025, length: 0.16, mat: brassCasingMat });
      }
      audio.playEnemyMG(atten * 0.65);
    }
  } else {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0 && turretYawErr < 0.35) {
      e.mgBurstLeft = 5;
      e.mgShotCd = 0;
      e.mgBurstCd = 2.4 + Math.random() * 1.8;
    }
  }
}

/** 30mm 기관포. 한 발마다 반동과 탄피가 있다. */
function fireAutocannon(e, atten, spread, distToPlayer, turretYawErr, dt) {
  if (e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.15;
      e.barrelRecoil = 1.0;
      e.hullRock = Math.min(0.055, e.hullRock + 0.025);
      e.muzzleFlashLife = 1.0;
      e.mgFlashLife = 0.8;
      e.barrelRecoilGrp.updateWorldMatrix(true, false);
      const muzPos = muzzle.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
      const rightW = right.set(1, 0, 0).transformDirection(e.turretGrp.matrixWorld).normalize();
      const vel = shotVel.subVectors(foePoint, muzPos).normalize().multiplyScalar(96);
      vel.x += (Math.random() - 0.5) * 3.0 * spread; vel.y += (Math.random() - 0.5) * 2.0 * spread + 0.012 * distToPlayer; vel.z += (Math.random() - 0.5) * 3.0 * spread;
      spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
      spawnSprite({ pos: muzPos, vel: puffVel.copy(vel).multiplyScalar(0.05), color: 0xffb84d, size0: 0.72, size1: 1.4, life: 0.12, additive: true, opacity: 0.9 });
      const ejPos = eject.set(...e.ports.eject).applyMatrix4(e.turretGrp.matrixWorld);
      spawnShellCasing({ pos: ejPos, vel: rightW.multiplyScalar(-2.6 - Math.random()).add(scatter.set(0, 4.0, 0)), radius: 0.032, length: 0.21, mat: brassCasingMat });
      audio.playEnemyMG(atten * 0.95);
    }
  } else {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0 && turretYawErr < 0.28) {
      e.mgBurstLeft = 4;
      e.mgShotCd = 0;
      e.mgBurstCd = attackDelay(2.0, 3.4, e.waveLevel);
    }
  }
}

function launchMissile(e, atten, turretYawErr, dt) {
  e.rocketCd -= dt;
  if (e.rocketCd <= 0 && turretYawErr < 0.30) {
    e.rocketCd = 6.2 + Math.random() * 2.6;
    e.rocketParity = (e.rocketParity + 1) % 2;
    e.turretGrp.updateWorldMatrix(true, false);
    const podY = e.rocketParity === 0 ? 0.62 : 0.34;
    const lPos = muzzle.set(...e.ports?.missile ?? [0.94, podY, 0.88]).applyMatrix4(e.turretGrp.matrixWorld);
    const bPos = eject.set(...e.ports?.missile ? [e.ports.missile[0], e.ports.missile[1], e.ports.missile[2] - 1.4] : [0.94, podY, -0.82]).applyMatrix4(e.turretGrp.matrixWorld);
    const dir = way.subVectors(foePoint, lPos).normalize();
    spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(52), kind: 'enemyRocket', fromEnemy: true, owner: e });
    spawnSprite({ pos: bPos, vel: puffVel.copy(dir).multiplyScalar(-6), color: 0xc8c4bc, size0: 0.7, size1: 2.8, life: 0.95, drag: 0.90, opacity: 0.55, useCloud: true });
    audio.playEnemyCannon(atten * 0.55);
  }
}

function fireChinGun(e, atten, spread, dt) {
  if (e.barrelRecoilGrp && e.mgBurstLeft > 0) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      e.mgBurstLeft--;
      e.mgShotCd = 0.10;
      e.barrelRecoil = 1.0;
      e.muzzleFlashLife = 1.0;
      e.barrelRecoilGrp.updateWorldMatrix(true, false);
      const muzPos = muzzle.set(0, -0.14, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
      const vel = shotVel.subVectors(foePoint, muzPos).normalize().multiplyScalar(102);
      vel.x += (Math.random() - 0.5) * 4.2 * spread; vel.y += (Math.random() - 0.5) * 3.0 * spread; vel.z += (Math.random() - 0.5) * 4.2 * spread;
      spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
      spawnSprite({ pos: muzPos, vel: puffVel.copy(vel).multiplyScalar(0.05), color: 0xffc857, size0: 0.68, size1: 1.35, life: 0.10, additive: true, opacity: 0.9 });
      audio.playEnemyMG(atten * 0.85);
    }
  } else if (e.barrelRecoilGrp) {
    e.mgBurstCd -= dt;
    if (e.mgBurstCd <= 0) {
      e.mgBurstLeft = 5;
      e.mgShotCd = 0;
      e.mgBurstCd = attackDelay(2.0, 3.5, e.waveLevel);
    }
  }
}

function launchRocket(e, atten, dt) {
  e.rocketCd -= dt;
  if (e.rocketCd <= 0) {
    e.rocketCd = 5.2 + Math.random() * 2.2;
    e.rocketParity = (e.rocketParity + 1) % 2;
    e.bodyPivot.updateMatrixWorld(true, false);
    const sideX = e.rocketParity === 0 ? -1.38 : 1.38;
    const lPos = muzzle.set(...e.ports?.pod ? [Math.sign(sideX) * e.ports.pod[0], e.ports.pod[1], e.ports.pod[2]] : [sideX, -0.50, 1.12]).applyMatrix4(e.bodyPivot.matrixWorld);
    const dir = way.subVectors(foePoint, lPos).normalize();
    spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(58), kind: 'enemyRocket', fromEnemy: true, owner: e });
    spawnSprite({ pos: lPos, vel: puffVel.copy(dir).multiplyScalar(5), color: 0xffaa33, size0: 0.8, size1: 1.9, life: 0.18, additive: true, opacity: 0.92 });
    audio.playEnemyCannon(atten * 0.48);
  }
}

/** 적이 함께 쓰는 총구 빛 하나를 끈다. */
export function fadeMuzzleLight(dt) {
  if (late.enemySharedMuzzleLightLife > 0) {
    late.enemySharedMuzzleLightLife = Math.max(0, late.enemySharedMuzzleLightLife - dt * 14.0);
    enemySharedMuzzleLight.intensity = late.enemySharedMuzzleLightLife * 5.5;
  }
}
