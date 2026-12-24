// 정본: [지도 전투](../../../design/BATTLE-CANON.md#지도-전투)
// 포탑 위에서 도는 레이더, 붉은 광학부, 탄피 뚜껑.
import { audio } from '../audio/index.js';
import { late } from '../late.js';
import { ejectionHatchPivot, radarRig } from './hull.js';
import { pulseShtora } from './shtora.js';

export function turnFittings(dt, ts) {
  radarRig.rotation.y += dt * 1.15;
  pulseShtora(ts);

  if (late.hatchOpenTimer > 0) {
    late.hatchOpenTimer = Math.max(0, late.hatchOpenTimer - dt);
    late.hatchWasOpen = true;
  } else if (late.hatchWasOpen) {
    late.hatchWasOpen = false;
    audio.playHatchSound(false);
  }
  const hatchTarget = late.hatchOpenTimer > 0 ? 1.84 : 0.0;
  const hatchSpeed = late.hatchOpenTimer > 0 ? 16.0 : 9.5;
  late.hatchAngle += (hatchTarget - late.hatchAngle) * Math.min(1, dt * hatchSpeed);
  ejectionHatchPivot.rotation.x = late.hatchAngle;
}
