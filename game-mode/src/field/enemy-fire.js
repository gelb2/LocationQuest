import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { brassCasingMat, spawnShellCasing, spawnSprite } from '../effects/spawn.js';
import { late } from '../late.js';
import { spawnProjectile } from '../weapons/guns.js';
import { enemySharedMuzzleLight } from '../enemies/assets.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const muzzle = new THREE.Vector3(), way = new THREE.Vector3(), toFoe = new THREE.Vector3(), shotVel = new THREE.Vector3();
const right = new THREE.Vector3(), eject = new THREE.Vector3(), scatter = new THREE.Vector3(), puffAt = new THREE.Vector3(), puffVel = new THREE.Vector3();

function tankCannon(e, foePoint, atten) {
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

function tankMachineGun(e, foePoint, atten, distToPlayer) {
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

function autocannon(e, foePoint, atten, spread, distToPlayer) {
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

function missile(e, foePoint, atten) {
  e.turretGrp.updateWorldMatrix(true, false);
  const podY = e.rocketParity === 0 ? 0.62 : 0.34;
  const lPos = muzzle.set(...e.ports?.missile ?? [0.94, podY, 0.88]).applyMatrix4(e.turretGrp.matrixWorld);
  const bPos = eject.set(...e.ports?.missile ? [e.ports.missile[0], e.ports.missile[1], e.ports.missile[2] - 1.4] : [0.94, podY, -0.82]).applyMatrix4(e.turretGrp.matrixWorld);
  const dir = way.subVectors(foePoint, lPos).normalize();
  spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(52), kind: 'enemyRocket', fromEnemy: true, owner: e });
  spawnSprite({ pos: bPos, vel: puffVel.copy(dir).multiplyScalar(-6), color: 0xc8c4bc, size0: 0.7, size1: 2.8, life: 0.95, drag: 0.90, opacity: 0.55, useCloud: true });
  audio.playEnemyCannon(atten * 0.55);
}

function chinGun(e, foePoint, atten, spread) {
  e.barrelRecoilGrp.updateWorldMatrix(true, false);
  const muzPos = muzzle.set(0, -0.14, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
  const vel = shotVel.subVectors(foePoint, muzPos).normalize().multiplyScalar(102);
  vel.x += (Math.random() - 0.5) * 4.2 * spread; vel.y += (Math.random() - 0.5) * 3.0 * spread; vel.z += (Math.random() - 0.5) * 4.2 * spread;
  spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
  spawnSprite({ pos: muzPos, vel: puffVel.copy(vel).multiplyScalar(0.05), color: 0xffc857, size0: 0.68, size1: 1.35, life: 0.10, additive: true, opacity: 0.9 });
  audio.playEnemyMG(atten * 0.85);
}

function rocket(e, foePoint, atten) {
  e.bodyPivot.updateMatrixWorld(true, false);
  const sideX = e.rocketParity === 0 ? -1.38 : 1.38;
  const lPos = muzzle.set(...e.ports?.pod ? [Math.sign(sideX) * e.ports.pod[0], e.ports.pod[1], e.ports.pod[2]] : [sideX, -0.50, 1.12]).applyMatrix4(e.bodyPivot.matrixWorld);
  const dir = way.subVectors(foePoint, lPos).normalize();
  spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(58), kind: 'enemyRocket', fromEnemy: true, owner: e });
  spawnSprite({ pos: lPos, vel: puffVel.copy(dir).multiplyScalar(5), color: 0xffaa33, size0: 0.8, size1: 1.9, life: 0.18, additive: true, opacity: 0.92 });
  audio.playEnemyCannon(atten * 0.48);
}

function fadeLight(dt) {
  if (late.enemySharedMuzzleLightLife > 0) {
    late.enemySharedMuzzleLightLife = Math.max(0, late.enemySharedMuzzleLightLife - dt * 14.0);
    enemySharedMuzzleLight.intensity = late.enemySharedMuzzleLightLife * 5.5;
  }
}

export const enemyFire = {
  hasChinGun: e => Boolean(e.barrelRecoilGrp),
  tankCannon, tankMachineGun, autocannon, missile, chinGun, rocket, fadeLight,
};
