// 정본: [지도 전투](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 궤도 아래에 깔린 적: 체력이 줄고 차체가 우그러지며, 전차는 느려진다.
import { finalizeCrushEnemy } from './combat.js';
import { apartFloors } from './floors.js';
import { rulePorts } from './rule-ports.js';

const underTank = { x: 0, y: 0, z: 0 };

/** 깔린 적을 한 걸음 짓누른다. 부서졌으면 참이다. `rolling` 은 궤도가 도는 중인지다. */
export function crushEnemy(e, rolling, dt) {
  const { state, impact, random } = rulePorts;
  if (e.crushLevel >= state.crusherLevel) return false;
  impact.localPosition(e, underTank);
  if (apartFloors(underTank.y, 0)) return false;
  const pad = e.radius * 0.45;
  const inFrontTracks = Math.abs(underTank.x) <= 3.7 + pad && underTank.z >= 0.3 - pad && underTank.z <= 8.4 + pad;
  const inRearTracks = Math.abs(underTank.x) <= 6.2 + pad && underTank.z >= -6.9 - pad && underTank.z <= 3.2 + pad;
  if (!(rolling || e.crushing) || !(inFrontTracks || inRearTracks)) return false;
  e.crushing = true;
  e.stationary = true;
  const isHeavy = e.kind === 'heavy', drainRate = isHeavy ? 215 : 195;
  e.hp = Math.max(0, e.hp - drainRate * dt);
  const frac = e.hp / e.maxHp;
  impact.health(e, frac, true);
  e.crushProgress = 1 - frac;
  impact.compressed(e, e.crushProgress);
  impact.drag(Math.pow(isHeavy ? 0.42 : 0.68, dt * 3.0), isHeavy ? 0.11 : 0.06);

  e.crushSoundCd -= dt;
  if (e.crushSoundCd <= 0) {
    e.crushSoundCd = 0.22;
    impact.grind(isHeavy);
  }
  if (random() < dt * 28) impact.sparks(e);
  if (e.hp > 0) return false;
  finalizeCrushEnemy(e, underTank);
  return true;
}
