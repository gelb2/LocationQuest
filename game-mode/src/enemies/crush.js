// 정본: [지도 전투](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 궤도 아래에 깔린 적: 체력이 줄고 차체가 우그러지며, 전차는 느려진다.
import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { spawnSprite } from '../effects/spawn.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { steeringPolicy } from '../tank/steering.js';
import { CRUSHER_LEVEL } from './assets.js';
import { finalizeCrushEnemy } from './combat.js';

const underTank = new THREE.Vector3(), sparkAt = new THREE.Vector3(), scatter = new THREE.Vector3(), sparkVel = new THREE.Vector3();

/** 깔린 적을 한 걸음 짓누른다. 부서졌으면 참이다. `rolling` 은 궤도가 도는 중인지다. */
export function crushEnemy(e, rolling, dt) {
  if (e.crushLevel >= CRUSHER_LEVEL) return false;
    underTank.copy(e.root.position);
    tankRoot.worldToLocal(underTank);
    const pad = e.radius * 0.45;
    const inFrontTracks = Math.abs(underTank.x) <= 3.7 + pad && underTank.z >= 0.3 - pad && underTank.z <= 8.4 + pad;
    const inRearTracks  = Math.abs(underTank.x) <= 6.2 + pad && underTank.z >= -6.9 - pad && underTank.z <= 3.2 + pad;
  if (!(rolling || e.crushing) || !(inFrontTracks || inRearTracks)) return false;
    e.crushing = true;
    e.stationary = true;
    const isHeavy = e.kind === 'heavy';
    // Rapid HP drain while pinned under HT-03 tracks (0.4s IFV, 0.85s MBT)
    const drainRate = isHeavy ? 215 : 195;
    e.hp = Math.max(0, e.hp - drainRate * dt);
    const frac = e.hp / e.maxHp;
    e.fill.scale.x = Math.max(0.001, frac);
    e.fill.position.x = -(1 - frac) * e.barW * 0.5;
    e.fillMat.color.setHex(0xffd044);

    // Real-time jagged crunching deformation + metallic shudder
    const cProg = 1 - frac;
    e.crushProgress = cProg;
    const tw = e.crushTwistSign;
    e.bodyPivot.scale.set(1 + 0.14 * cProg, 1 - 0.50 * cProg, 1 + 0.10 * cProg);
    e.bodyPivot.rotation.set(
      tw * 0.14 * cProg + (Math.random() - 0.5) * 0.08,
      0,
      -tw * 0.22 * cProg + (Math.random() - 0.5) * 0.09
    );

    // Heavy traction drag while climbing & crushing
    const dragPow = Math.pow(isHeavy ? 0.42 : 0.68, dt * 3.0);
    steeringPolicy.vL *= dragPow;
    steeringPolicy.vR *= dragPow;
    late.camShake = Math.max(late.camShake, isHeavy ? 0.11 : 0.06);

    // Continuous grinding sparks, crunch sound & smoke
    e.crushSoundCd -= dt;
    if (e.crushSoundCd <= 0) {
      e.crushSoundCd = 0.22;
      audio.playArmorRicochet(isHeavy);
    }
    if (Math.random() < dt * 28) {
      spawnSprite({
        pos: sparkAt.copy(e.root.position).add(scatter.set((Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 2.4)),
        vel: sparkVel.set((Math.random() - 0.5) * 11, 2.5 + Math.random() * 5.5, (Math.random() - 0.5) * 11),
        color: Math.random() < 0.5 ? 0xffe8a3 : 0xff7b24,
        size0: 0.34, size1: 0.06, life: 0.28 + Math.random() * 0.22,
        drag: 0.95, grav: -18, additive: true, opacity: 1.0
      });
    }
  if (e.hp > 0) return false;
  finalizeCrushEnemy(e, underTank);
  return true;
}
