// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 주포의 조준: 표적을 고르고, 겨눌 점을 정하고, 포탑과 포신을 정해진 속도로 돌리고, 맞으면 쏜다.
import { playerControls } from '../tank/drive-port.js';
import { playerScene } from '../tank/scene-port.js';
import { fireClock, firePort } from './fire-port.js';
import { controls, targeting, view } from '../tank/state-port.js';
import * as THREE from '../compat/three.js';
import { barrels, chassisPivot, gunPitch, tankRoot, turretYaw } from '../tank/hull.js';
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
const leanDeg = () => fireClock.ready ? tankRoot.userData.leanDeg || 0 : 0;
const pitchLimited = pitch => pitch < mainPitchMin - leanDeg() || pitch > mainPitchMax + leanDeg();
/** 이번 걸음의 조준. 조준 고리가 읽는다. `mode` 는 겨누는 방법, 두 각은 포탑과 포신이 더 돌아야 할 각이다. */
const aim = { mode: 'stowed', yawErr: 0, pitchErr: 0 };

export function aimMainGun(dt, claimedCounts, panel) {
  // 자동 주행을 막은 건물이 있으면 적보다 먼저 쏜다.
  const obstacle = fireClock.ready && !firePort.driven() && firePort.obstacle?.state === 'intact' ? firePort.obstacle : null;
  pickMainTarget(obstacle, claimedCounts);
  const isHighAlt = (view.camDist >= 22.0 || view.camPitch >= 0.55);
  const mode = targeting.mainAutoAim
    ? (targeting.mainTarget || obstacle ? 'fcs-auto' : 'stowed')
    : (controls.aimMode === 'manual' ? 'manual' : (controls.aimMode === 'cursor' ? 'cursor' : (isHighAlt ? 'cursor' : 'crosshair')));
  if (!targeting.mainAutoAim && mode !== 'manual' && !view.freeLook && !controls.draggedMod) aimAtScreen(mode);
  layGun(mode, panel);
  slewTurret(dt);
  fireWhenAligned(obstacle);
  aim.mode = mode;
  return aim;
}

function pickMainTarget(obstacle, claimedCounts) {
  originWorld.set(0, 5.2, 0.55).applyMatrix4(chassisPivot.matrixWorld);
  if (targeting.mainAutoAim) {
    const previous = targeting.mainTarget;
    const blocked = fireClock.ready && previous?.alive
      && pitchLimited(mainAimPitch(chassisPivot.worldToLocal(firePort.getEnemyAimPos(previous, localMainAim))));
    targeting.mainTarget = firePort.pickTargetForTurret('main', originWorld, previous, claimedCounts, blocked);
    if (obstacle) playerControls.aimTargetWorld.set(obstacle.x, Math.max(obstacle.baseY + Math.min(5, obstacle.h * .6), tankRoot.position.y + 3), obstacle.z);
    else if (targeting.mainTarget) firePort.getEnemyAimPos(targeting.mainTarget, playerControls.aimTargetWorld);
  } else {
    targeting.mainTarget = null;
    if (fireClock.ready) {
      firePort.mainInRange = firePort.mainPitchBlocked = false;
      fireClock.targetLock.reset();
    }
  }
}

/** 화면의 가운데나 커서가 가리키는 점을 겨눈다. */
function aimAtScreen(mode) {
  const rayNDC = (mode === 'cursor' && view.hasCursorMoved) ? playerControls.cursorNDC : centre.set(0, 0);
  playerControls.aimRaycaster.setFromCamera(rayNDC, playerScene.camera);
  const aimHits = fireClock.ready ? firePort.hits(playerControls.aimRaycaster.ray) : playerControls.aimRaycaster.intersectObjects(firePort.aimableObjects, false).filter(h => firePort.isWorldVisible(h.object));
  if (aimHits.length > 0) {
    playerControls.aimTargetWorld.copy(aimHits[0].point);
  } else {
    playerControls.aimRaycaster.ray.at(180, playerControls.aimTargetWorld);
    playerControls.aimTargetWorld.y = Math.max(0.1, playerControls.aimTargetWorld.y);
  }
}

/** 겨눌 점에서 포탑과 포신이 향할 각을 정한다. */
function layGun(mode, panel) {
  if (mode === 'stowed') {
    controls.targetYawDeg = 0;
    controls.targetPitchDeg = 4;
    if (fireClock.ready) firePort.mainPitchBlocked = false;
    if (panel) { playerControls.writeYaw(0); playerControls.writePitch(4); }
  } else if (mode !== 'manual') {
    chassisPivot.updateMatrixWorld(true);
    const localAim = chassisPivot.worldToLocal(localMainAim.copy(playerControls.aimTargetWorld));
    const desiredYawRad = Math.atan2(localAim.x, localAim.z - 0.55);
    controls.targetYawDeg = THREE.MathUtils.radToDeg(desiredYawRad);

    const pitch = mainAimPitch(localAim);
    if (fireClock.ready) firePort.mainPitchBlocked = mode === 'fcs-auto' && pitchLimited(pitch);
    controls.targetPitchDeg = THREE.MathUtils.clamp(pitch, mainPitchMin - leanDeg(), mainPitchMax + leanDeg());

    if (panel) {
      playerControls.writeYaw(controls.targetYawDeg);
      playerControls.writePitch(controls.targetPitchDeg);
    }
  }
}

/** 무거운 포탑은 도는 속도에 상한이 있고 끝에서 느려진다. */
function slewTurret(dt) {
  const desiredTurretRad = THREE.MathUtils.degToRad(controls.targetYawDeg);
  let yawErr = desiredTurretRad - turretYaw.rotation.y;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;
  const maxYawStep = THREE.MathUtils.degToRad(WEAPON_CATALOG.main.slewDeg) * dt;
  turretYaw.rotation.y += THREE.MathUtils.clamp(yawErr * Math.min(1, dt * 6.5), -maxYawStep, maxYawStep);

  const desiredPitchRad = THREE.MathUtils.degToRad(-controls.targetPitchDeg);
  const pitchErr = desiredPitchRad - gunPitch.rotation.x;
  const maxPitchStep = THREE.MathUtils.degToRad(16.0) * dt;
  gunPitch.rotation.x += THREE.MathUtils.clamp(pitchErr * Math.min(1, dt * 6.5), -maxPitchStep, maxPitchStep);
  aim.yawErr = yawErr; aim.pitchErr = pitchErr;
}

function fireWhenAligned(obstacle) {
  const mainAligned = (!fireClock.ready || !firePort.mainPitchBlocked) && Math.hypot(aim.yawErr, aim.pitchErr) < THREE.MathUtils.degToRad(2.6);
  if (fireClock.ready) firePort.mainAligned = mainAligned;
  const mainFcsLine = firePort.getMainFcsLine();
  if (targeting.mainAutoAim && (obstacle || targeting.mainTarget?.alive)) {
    // 간격은 스페이스와 같은 일제사격과 재장전(mainLoaded)이 정한다.
    if (mainAligned && (!fireClock.ready || firePort.mainInRange || obstacle)) fireSalvo();
    if (!fireClock.ready && targeting.showFcsLines) {
      const bTip = muzzle.set(0, 0, 7.98).applyMatrix4(barrels[1].grp.matrixWorld);
      firePort.stretch(mainFcsLine, bTip, playerControls.aimTargetWorld);
    } else {
      mainFcsLine.visible = false;
    }
  } else {
    mainFcsLine.visible = false;
  }
}
