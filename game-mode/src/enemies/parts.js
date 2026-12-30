// 정본: [지도 전투](../../../design/BATTLE-CANON.md#웨이브)
// 적 한 기의 움직이는 부품: 바퀴, 궤도, 포탑, 회전날개, 반동, 총구 불꽃, 포연.
import * as THREE from '../compat/three.js';
import { layShoes } from './factory/unit.js';

let effects;
export function bindPartEffects(ports) {
  effects = ports;
  return () => { if (effects === ports) effects = undefined; };
}


const tip = new THREE.Vector3(), smokeWay = new THREE.Vector3(), drift = new THREE.Vector3();
const chinAim = new THREE.Vector3(), chinLocal = new THREE.Vector3();

/** 굴러간 거리만큼 바퀴를 돌린다. */
export function rollWheels(e, movedDist) {
  if (e.wheels && e.wheels.length && movedDist > 1e-4) {
    const wSpin = movedDist / e.roll;
    for (let wi = 0; wi < e.wheels.length; wi++) e.wheels[wi].rotation.x += wSpin * (e.wheels[wi].userData?.k ?? 1);
  }
}

/** 굴러간 거리만큼 궤도를 돌린다. */
export function rollTrack(e, movedDist) {
  if (e.track && e.trackShoeMesh && movedDist > 1e-4) {
    e.trackDist = (e.trackDist + movedDist) % e.track.loop.length;
    if (e.trackShoeMesh.visible) layShoes(e.track, e.trackShoeMesh, e.trackDist);
  }
}

/** 포탑을 표적으로 돌리고 돌리기 전에 남은 각을 돌려준다. */
export function turnTurret(e, foeAt, dt) {
  const desiredWorldYaw = Math.atan2(foeAt.x - e.root.position.x, foeAt.z - e.root.position.z);
  let relYaw = desiredWorldYaw - e.root.rotation.y - e.turretGrp.rotation.y;
  while (relYaw > Math.PI) relYaw -= Math.PI * 2;
  while (relYaw < -Math.PI) relYaw += Math.PI * 2;
  const maxStep = (e.kind === 'heavy' ? 0.65 : 1.35) * dt;
  e.turretGrp.rotation.y += THREE.MathUtils.clamp(relYaw, -maxStep, maxStep);
  return Math.abs(relYaw);
}

export function spinRotors(e, dt, ts) {
  if (e.mainRotor) e.mainRotor.rotation.y += dt * 26.0;
  if (e.upperRotor) e.upperRotor.rotation.y -= dt * 26.0;
  if (e.tailRotor) e.tailRotor.rotation.x += dt * 36.0;
  if (e.navStrobe) e.navStrobe.visible = ((Math.floor(ts * 0.004 + e.id) % 4) === 0);
}

/** 반동과 차체 흔들림, 총구 불꽃을 가라앉히고 포신에서 연기를 낸다. */
export function settleRecoil(e, dt) {
  if (e.barrelRecoil > 0) {
    e.barrelRecoil = Math.max(0, e.barrelRecoil - dt * (e.kind === 'heavy' ? 2.4 : 8.5));
    if (e.barrelRecoilGrp) {
      const stroke = e.kind === 'heavy' ? 0.82 : (e.kind === 'light' ? 0.28 : 0.22);
      e.barrelRecoilGrp.position.z = -e.barrelRecoil * stroke;
    }
  }
  if (e.hullRock > 0 && e.bodyPivot) {
    e.hullRock = Math.max(0, e.hullRock - dt * 2.8);
    e.bodyPivot.rotation.x = -Math.sin(e.hullRock * Math.PI * 1.4) * e.hullRock * 0.55;
  }
  if (e.muzzleFlashLife > 0) {
    e.muzzleFlashLife = Math.max(0, e.muzzleFlashLife - dt * 14.0);
    if (e.muzzleFlash) {
      e.muzzleFlash.visible = e.muzzleFlashLife > 0.02;
      const sc = 0.65 + e.muzzleFlashLife * 0.65;
      e.muzzleFlash.scale.set(sc, sc, sc);
      e.muzzleFlash.rotation.z += dt * 28;
    }
  }
  if (e.mgFlashLife > 0) {
    e.mgFlashLife = Math.max(0, e.mgFlashLife - dt * 18.0);
    if (e.mgFlash) e.mgFlash.visible = e.mgFlashLife > 0.02;
    if (e.coaxFlash) e.coaxFlash.visible = e.mgFlashLife > 0.02;
  }
  if (e.smokeTimer > 0 && e.barrelRecoilGrp) {
    e.smokeTimer = Math.max(0, e.smokeTimer - dt);
    if (Math.random() < dt * 12) {
      e.barrelRecoilGrp.updateWorldMatrix(true, false);
      const tipW = tip.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
      const dirW = smokeWay.set(0, 0, 1).transformDirection(e.barrelRecoilGrp.matrixWorld).normalize();
      effects.spawnSprite({
        pos: tipW, vel: dirW.multiplyScalar(1.4).add(drift.set((Math.random() - 0.5) * 0.6, 1.1, (Math.random() - 0.5) * 0.6)),
        color: 0x8e8b86, size0: 0.35, size1: 1.65, life: 1.1, drag: 0.96, grav: 0.4, opacity: 0.24 * (e.smokeTimer / 2.6), useCloud: true
      });
    }
  }
}

/** 헬기의 기수 포를 표적으로 돌린다. */
export function turnChinGun(e, foeAt, foeY, dt) {
  e.root.updateMatrixWorld(true);
  const playerAimW = chinAim.set(foeAt.x, foeY, foeAt.z);
  const localP = e.bodyPivot.worldToLocal(chinLocal.copy(playerAimW)).sub(e.chinGunGrp.position);
  const wantYaw = THREE.MathUtils.clamp(Math.atan2(localP.x, localP.z), -1.1, 1.1);
  const wantPitch = THREE.MathUtils.clamp(-Math.atan2(localP.y, Math.hypot(localP.x, localP.z)), -0.15, 0.85);
  e.chinGunGrp.rotation.y += (wantYaw - e.chinGunGrp.rotation.y) * Math.min(1, dt * 6);
  e.chinGunGrp.rotation.x += (wantPitch - e.chinGunGrp.rotation.x) * Math.min(1, dt * 6);
}
