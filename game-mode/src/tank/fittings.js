// 정본: [지도 전투](../../../design/BATTLE-CANON.md#무장고)
// 포탑 위에서 도는 레이더, 붉은 광학부, 탄피 뚜껑.
import { drivePort } from './drive-port.js';
import { motion } from './state-port.js';
import { ejectionHatchPivot, radarRig } from './hull.js';
import { pulseShtora } from './shtora.js';

export function turnFittings(dt, ts) {
  radarRig.rotation.y += dt * 1.15;
  pulseShtora(ts);

  if (motion.hatchOpenTimer > 0) {
    motion.hatchOpenTimer = Math.max(0, motion.hatchOpenTimer - dt);
    motion.hatchWasOpen = true;
  } else if (motion.hatchWasOpen) {
    motion.hatchWasOpen = false;
    drivePort.playHatchSound(false);
  }
  const hatchTarget = motion.hatchOpenTimer > 0 ? 1.84 : 0.0;
  const hatchSpeed = motion.hatchOpenTimer > 0 ? 16.0 : 9.5;
  motion.hatchAngle += (hatchTarget - motion.hatchAngle) * Math.min(1, dt * hatchSpeed);
  ejectionHatchPivot.rotation.x = motion.hatchAngle;
}
