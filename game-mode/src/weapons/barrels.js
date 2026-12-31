// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 주포의 반동과 총구 불꽃, 미사일 포드의 충전.
import { timing } from '../tank/state-port.js';
import { barrels, muzzleFlashes, rightMissilePod } from '../tank/hull.js';
import { MAIN_SALVO, POD } from './catalog.js';
import { updatePodGaugeUI } from './guns.js';

export function settleBarrels(dt) {
  barrels.forEach((b, i) => {
    b.recoil = Math.max(0, b.recoil - dt * MAIN_SALVO.recoilPerSecond);
    b.grp.position.z = 0.45 - b.recoil * MAIN_SALVO.recoilM;
    const mf = muzzleFlashes[i];
    if (mf.age > 0) {
      mf.age += dt;
      if (mf.age >= mf.maxAge) {
        mf.age = 0; mf.life = 0;
        mf.mesh.material.opacity = 0;
        mf.light.intensity = 0;
      } else {
        const u = mf.age / mf.maxAge;
        let radSc, lenSc, op, lit;
        if (u < 0.16) {
          const t1 = u / 0.16;
          const e1 = 1 - Math.pow(1 - t1, 2.4);
          radSc = 0.14 + e1 * 0.96;
          lenSc = 0.28 + e1 * 1.88;
          op = 0.96 * Math.min(1, t1 * 1.5);
          lit = 22.0 * e1;
          mf.mesh.material.color.setHex(0xfff6dc);
        } else if (u < 0.36) {
          const t2 = (u - 0.16) / 0.20;
          const flk = 1.0 + Math.sin(u * 95) * 0.07;
          radSc = (1.10 - t2 * 0.09) * flk;
          lenSc = (2.15 - t2 * 0.22) * flk;
          op = 0.94 - t2 * 0.12;
          lit = 22.0 - t2 * 4.5;
          mf.mesh.material.color.setHex(0xffd275);
        } else {
          const t3 = (u - 0.36) / 0.64;
          const col3 = Math.pow(t3, 1.25);
          radSc = 1.01 * (1 - col3) + 0.11;
          lenSc = 1.92 * (1 - col3) + 0.20;
          op = 0.82 * Math.pow(1 - t3, 1.45);
          lit = 17.5 * Math.pow(1 - t3, 1.6);
          mf.mesh.material.color.setHex(t3 < 0.5 ? 0xff8c2b : 0xd94410);
        }
        mf.mesh.scale.set(radSc, radSc, lenSc);
        mf.mesh.material.opacity = op;
        mf.light.intensity = lit;
      }
    }
  });
}

/** 포드를 채우고 흔들린 포드를 되돌린다. */
export function chargePod(dt, panel) {
  if (timing.podFireLock > 0) timing.podFireLock = Math.max(0, timing.podFireLock - dt);
  if (timing.podMissileGauge < POD.gauge) {
    timing.podMissileGauge = Math.min(POD.gauge, timing.podMissileGauge + POD.rechargePerSecond * dt);
    updatePodGaugeUI(panel);
  }
  if (timing.podRecoilPitch > 0.0005) {
    timing.podRecoilPitch = Math.max(0, timing.podRecoilPitch - dt * 0.45);
    rightMissilePod.rotation.x = -timing.podRecoilPitch;
  } else if (rightMissilePod.rotation.x !== 0) {
    rightMissilePod.rotation.x = 0;
  }
}
