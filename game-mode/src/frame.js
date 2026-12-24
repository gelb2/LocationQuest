// 정본: [지도 전투 정본](../../design/BATTLE-CANON.md) · 기록: [게임 모드 계획](../../records/GAME-MODE-PLAN-20261219.md) · 원본 [ht_03_3_3d.html](../../references/Gemini/ht_03_3_3d.html)
import './compat/three.js';
import { late } from './late.js';
import { field } from './field/hook.js';
import { createTargetCounts } from './field/shot-queue.js';
// 모듈은 원본 스크립트의 위에서 아래 순서대로 실행해야 한다.
import './textures/armor-pbr.js';
import './audio/index.js';
import './scene.js';
import './world/terrain.js';
import './tank/materials.js';
import './tank/hull.js';
import './tank/modules.js';
import './world/buildings.js';
import './world/city.js';
import './input/pointer.js';
import './effects/spawn.js';
import './weapons/guns.js';
import './enemies/assets.js';
import './enemies/meshes.js';
import './enemies/jets.js';
import './enemies/combat.js';
import './effects/update.js';
import './tank/steering.js';
import './ui/panel.js';
import './input/keyboard.js';
import './input/mode.js';
import './input/touch.js';
import './ui/lab.js';
import { tankRoot } from './tank/hull.js';
import { weaponModules } from './tank/modules.js';
import { driveTank } from './tank/drive.js';
import { turnFittings } from './tank/fittings.js';
import { seatTank } from './tank/stance.js';
import { turnTracks } from './tank/tracks.js';
import { SLOT_IDS } from './weapons/catalog.js';
import './weapons/added.js';
import { aimMainGun } from './weapons/main-aim.js';
import { chargePod, settleBarrels } from './weapons/barrels.js';
import { stepSideGuns } from './weapons/side-guns.js';
import { updateVFX } from './effects/update.js';
import { fadeMuzzleLight } from './enemies/gunfire.js';
import { stepEnemies } from './enemies/step.js';
import { placeAimRings, writeAimMode } from './ui/aim-rings.js';
import { say, tint } from './ui/dials.js';
import { fcsTelemetryEl } from './ui/panel.js';
import { followTank } from './view-step.js';

// 주포와 부포가 같은 적에게 몰리지 않게 이번 걸음에 적마다 몇 문이 겨눴는지 센다.
const claimedCounts = createTargetCounts(1 + Math.max(SLOT_IDS.length, weaponModules.length));

// 한 번의 갱신. 원본 화면(main.js)과 도시 지도(game-map/src/battle)가 같은 함수를 부른다. 둘 다 그림마다 한 번 부른다.
export function update(ts, dt) {
  const panel = !field.ready || document.body.hasAttribute('data-battle-lab');
  const drive = driveTank(dt, panel);
  followTank(dt);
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
}

function writeFireControl(alive, sideGuns) {
  const mainTxt = late.mainAutoAim ? (late.mainTarget ? `자동교전(#${late.mainTarget.id})` : '사거리 적 없음·정위치복귀') : '수동조준';
  say(fcsTelemetryEl, `화력관제: 적 ${alive}기 · 압사 ${late.crushKillCount}기 · 주포[${mainTxt}] · 부포 ${sideGuns.engaging}/${sideGuns.mounted}`);
  tint(fcsTelemetryEl, alive > 0 && (sideGuns.engaging > 0 || late.mainTarget) ? '#ffae52' : '#8fd4a4');
}
