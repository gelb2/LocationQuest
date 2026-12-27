// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 주포의 조준: 표적을 고르고, 겨눌 점을 정하고, 포탑과 포신을 정해진 속도로 돌리고, 맞으면 쏜다.
import * as THREE from '../compat/three.js';
import { mainFcsLine } from '../enemies/assets.js';
import { getEnemyAimPos, pickTargetForTurret } from '../enemies/combat.js';
import { field } from '../field/hook.js';
import { aimRaycaster, aimTargetWorld, cursorNDC, lblPitchEl, slPitchEl } from '../input/pointer.js';
import { late } from '../late.js';
import { camera } from '../scene.js';
import { barrels, chassisPivot, gunPitch, tankRoot, turretYaw } from '../tank/hull.js';
import { dial } from '../ui/dials.js';
import { lblYawEl, slYawEl } from '../ui/panel.js';
import { aimableObjects, isWorldVisible } from '../world/buildings.js';
import { WEAPON_CATALOG } from './catalog.js';
import { fireSalvo } from './guns.js';

const originWorld = new THREE.Vector3(), localMainAim = new THREE.Vector3(), centre = new THREE.Vector2(), muzzle = new THREE.Vector3();
const mainPitchMin = -4, mainPitchMax = 26;
function mainAimPitch(point) {
  const dy = point.y - (3.72 + 1.56);
  const dist = Math.max(8, Math.hypot(point.x, point.z - 0.55) - 3.35);
  const v2 = WEAPON_CATALOG.main.muzzleSpeed ** 2, g = 11.5;
  const disc = v2 ** 2 - g * (g * dist * dist + 2 * dy * v2);
  const pitch = disc >= 0 ? Math.atan((v2 - Math.sqrt(disc)) / (g * dist)) : Math.atan2(dy, dist);
  return THREE.MathUtils.radToDeg(pitch);
}
// 물가에 걸쳐 차체가 기울면 그만큼 더 숙이고 들어, 평평할 때와 같은 표적을 겨눈다.
const leanDeg = () => field.ready ? tankRoot.userData.leanDeg || 0 : 0;
const pitchLimited = pitch => pitch < mainPitchMin - leanDeg() || pitch > mainPitchMax + leanDeg();
/** 이번 걸음의 조준. 조준 고리가 읽는다. `mode` 는 겨누는 방법, 두 각은 포탑과 포신이 더 돌아야 할 각이다. */
const aim = { mode: 'stowed', yawErr: 0, pitchErr: 0 };

export function aimMainGun(dt, claimedCounts, panel) {
  // 자동 주행을 막은 건물이 있으면 적보다 먼저 쏜다.
  const obstacle = field.ready && !field.driven() && field.obstacle?.state === 'intact' ? field.obstacle : null;
  pickMainTarget(obstacle, claimedCounts);
  const isHighAlt = (late.camDist >= 22.0 || late.camPitch >= 0.55);
  const mode = late.mainAutoAim
    ? (late.mainTarget || obstacle ? 'fcs-auto' : 'stowed')
    : (late.aimMode === 'manual' ? 'manual' : (late.aimMode === 'cursor' ? 'cursor' : (isHighAlt ? 'cursor' : 'crosshair')));
  if (!late.mainAutoAim && mode !== 'manual' && !late.freeLook && !late.draggedMod) aimAtScreen(mode);
  layGun(mode, panel);
  slewTurret(dt);
  fireWhenAligned(obstacle);
  aim.mode = mode;
  return aim;
}

function pickMainTarget(obstacle, claimedCounts) {
  originWorld.set(0, 5.2, 0.55).applyMatrix4(chassisPivot.matrixWorld);
  if (late.mainAutoAim) {
    const previous = late.mainTarget;
    const blocked = field.ready && previous?.alive
      && pitchLimited(mainAimPitch(chassisPivot.worldToLocal(getEnemyAimPos(previous, localMainAim))));
    late.mainTarget = pickTargetForTurret('main', originWorld, previous, claimedCounts, blocked);
    if (obstacle) aimTargetWorld.set(obstacle.x, Math.max(obstacle.baseY + Math.min(5, obstacle.h * .6), tankRoot.position.y + 3), obstacle.z);
    else if (late.mainTarget) getEnemyAimPos(late.mainTarget, aimTargetWorld);
  } else {
    late.mainTarget = null;
    if (field.ready) {
      field.mainInRange = field.mainPitchBlocked = false;
      field.targetLock.reset();
    }
  }
}

/** 화면의 가운데나 커서가 가리키는 점을 겨눈다. */
function aimAtScreen(mode) {
  const rayNDC = (mode === 'cursor' && late.hasCursorMoved) ? cursorNDC : centre.set(0, 0);
  aimRaycaster.setFromCamera(rayNDC, camera);
  const aimHits = field.ready ? field.hits(aimRaycaster.ray) : aimRaycaster.intersectObjects(aimableObjects, false).filter(h => isWorldVisible(h.object));
  if (aimHits.length > 0) {
    aimTargetWorld.copy(aimHits[0].point);
  } else {
    aimRaycaster.ray.at(180, aimTargetWorld);
    aimTargetWorld.y = Math.max(0.1, aimTargetWorld.y);
  }
}

/** 겨눌 점에서 포탑과 포신이 향할 각을 정한다. */
function layGun(mode, panel) {
  if (mode === 'stowed') {
    late.targetYawDeg = 0;
    late.targetPitchDeg = 4;
    if (field.ready) field.mainPitchBlocked = false;
    if (panel) { dial(slYawEl, lblYawEl, 0); dial(slPitchEl, lblPitchEl, 4); }
  } else if (mode !== 'manual') {
    chassisPivot.updateMatrixWorld(true);
    const localAim = chassisPivot.worldToLocal(localMainAim.copy(aimTargetWorld));
    const desiredYawRad = Math.atan2(localAim.x, localAim.z - 0.55);
    late.targetYawDeg = THREE.MathUtils.radToDeg(desiredYawRad);

    const pitch = mainAimPitch(localAim);
    if (field.ready) field.mainPitchBlocked = mode === 'fcs-auto' && pitchLimited(pitch);
    late.targetPitchDeg = THREE.MathUtils.clamp(pitch, mainPitchMin - leanDeg(), mainPitchMax + leanDeg());

    if (panel) {
      dial(slYawEl, lblYawEl, late.targetYawDeg);
      dial(slPitchEl, lblPitchEl, late.targetPitchDeg);
    }
  }
}

/** 무거운 포탑은 도는 속도에 상한이 있고 끝에서 느려진다. */
function slewTurret(dt) {
  const desiredTurretRad = THREE.MathUtils.degToRad(late.targetYawDeg);
  let yawErr = desiredTurretRad - turretYaw.rotation.y;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;
  const maxYawStep = THREE.MathUtils.degToRad(WEAPON_CATALOG.main.slewDeg) * dt;
  turretYaw.rotation.y += THREE.MathUtils.clamp(yawErr * Math.min(1, dt * 6.5), -maxYawStep, maxYawStep);

  const desiredPitchRad = THREE.MathUtils.degToRad(-late.targetPitchDeg);
  const pitchErr = desiredPitchRad - gunPitch.rotation.x;
  const maxPitchStep = THREE.MathUtils.degToRad(16.0) * dt;
  gunPitch.rotation.x += THREE.MathUtils.clamp(pitchErr * Math.min(1, dt * 6.5), -maxPitchStep, maxPitchStep);
  aim.yawErr = yawErr; aim.pitchErr = pitchErr;
}

function fireWhenAligned(obstacle) {
  const mainAligned = (!field.ready || !field.mainPitchBlocked) && Math.hypot(aim.yawErr, aim.pitchErr) < THREE.MathUtils.degToRad(2.6);
  if (field.ready) field.mainAligned = mainAligned;
  if (late.mainAutoAim && (obstacle || late.mainTarget?.alive)) {
    // 간격은 스페이스와 같은 일제사격과 재장전(mainLoaded)이 정한다.
    if (mainAligned && (!field.ready || field.mainInRange || obstacle)) fireSalvo();
    if (!field.ready && late.showFcsLines) {
      const bTip = muzzle.set(0, 0, 7.98).applyMatrix4(barrels[1].grp.matrixWorld);
      const lp = mainFcsLine.geometry.attributes.position;
      lp.setXYZ(0, bTip.x, bTip.y, bTip.z);
      lp.setXYZ(1, aimTargetWorld.x, aimTargetWorld.y, aimTargetWorld.z);
      lp.needsUpdate = true;
      mainFcsLine.visible = true;
    } else {
      mainFcsLine.visible = false;
    }
  } else {
    mainFcsLine.visible = false;
  }
}
