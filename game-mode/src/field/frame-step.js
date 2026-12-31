// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { createTargetCounts } from './shot-queue.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { driveTank } from '../tank/drive.js';
import { turnFittings } from '../tank/fittings.js';
import { seatTank } from '../tank/stance.js';
import { turnTracks } from '../tank/tracks.js';
import { SLOT_IDS } from '../weapons/catalog.js';
import '../weapons/added.js';
import { aimMainGun } from '../weapons/main-aim.js';
import { chargePod, settleBarrels } from '../weapons/barrels.js';
import { stepSideGuns } from '../weapons/side-guns.js';
import { updateVFX } from '../effects/update.js';
import { fadeMuzzleLight } from '../enemies/gunfire.js';
import { stepEnemies } from '../enemies/step.js';
import { followTank } from '../view-step.js';

export function createFrameStep({ sunOffset, writeFireControl, placeAimRings, writeAimMode }) {
  // 주포와 부포가 같은 적에게 몰리지 않게 이번 걸음에 적마다 몇 문이 겨눴는지 센다.
  const claimedCounts = createTargetCounts(1 + Math.max(SLOT_IDS.length, weaponModules.length));

  return function advance(ts, dt, panel) {
    const drive = driveTank(dt, panel);
    followTank(dt, sunOffset);
    tankRoot.updateMatrixWorld(true);
    const alive = stepEnemies(dt, ts, drive);
    claimedCounts.clear();
    const aim = aimMainGun(dt, claimedCounts, panel);
    turnFittings(dt, ts);
    const sideGuns = stepSideGuns(dt, claimedCounts);
    if (panel) writeFireControl(alive, sideGuns);
    settleBarrels(dt);
    chargePod(dt, panel);
    updateVFX(dt);
    fadeMuzzleLight(dt);
    seatTank(dt);
    turnTracks(drive, dt);
    placeAimRings(aim);
    if (panel) writeAimMode(aim.mode);
  };
}
