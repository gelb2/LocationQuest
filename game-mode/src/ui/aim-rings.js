// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 시안 화면의 조준 고리 둘과 조준계 표시.
import * as THREE from '../compat/three.js';
import { field } from '../field/hook.js';
import { aimModeBadgeEl, aimTargetRing, aimTargetWorld, barrelRaycaster, gunImpactRing, gunImpactWorld, gunRingMat, reticleCamEl, reticleGunEl, reticleGunLblEl } from '../input/pointer.js';
import { screenHeight, screenWidth } from '../landscape.js';
import { late } from '../late.js';
import { camera } from '../scene.js';
import { barrels } from '../tank/hull.js';
import { aimableObjects, isWorldVisible } from '../world/buildings.js';
import { say, tint } from './dials.js';

const barrelTip = new THREE.Vector3(), barrelWay = new THREE.Vector3(), onScreen = new THREE.Vector3();
// 창 크기는 바뀔 때만 읽는다. 프레임마다 읽으면 브라우저가 배치를 매번 다시 계산한다.
let viewW = screenWidth(), viewH = screenHeight();
window.addEventListener('resize', () => { viewW = screenWidth(); viewH = screenHeight(); });

/** 겨눈 점과 포신이 향한 점에 고리를 놓는다. */
export function placeAimRings(aim) {
  const showReticles = !field.ready && (aim.mode !== 'manual' && aim.mode !== 'stowed' && !late.draggedMod);
  aimTargetRing.visible = showReticles;
  gunImpactRing.visible = showReticles;
  if (showReticles) {
    const ringScale = THREE.MathUtils.clamp(late.camDist * 0.042, 0.9, 6.2);
    aimTargetRing.position.set(aimTargetWorld.x, aimTargetWorld.y + 0.14, aimTargetWorld.z);
    aimTargetRing.scale.setScalar(ringScale);

    // Raycast actual center barrel (barrels[1]) to find real-time barrel aim point
    barrels[1].grp.updateWorldMatrix(true, false);
    const bOrigin = barrelTip.set(0, 0, 7.98).applyMatrix4(barrels[1].grp.matrixWorld);
    const bDir = barrelWay.set(0, 0, 1).transformDirection(barrels[1].grp.matrixWorld).normalize();
    barrelRaycaster.set(bOrigin, bDir);
    const bHits = field.ready ? field.hits(barrelRaycaster.ray) : barrelRaycaster.intersectObjects(aimableObjects, false).filter(h => isWorldVisible(h.object));
    if (bHits.length > 0) {
      gunImpactWorld.copy(bHits[0].point);
    } else {
      const rangeEst = Math.max(30, bOrigin.distanceTo(aimTargetWorld));
      gunImpactWorld.copy(bOrigin).addScaledVector(bDir, Math.min(220, rangeEst));
    }
    gunImpactRing.position.set(gunImpactWorld.x, Math.max(0.16, gunImpactWorld.y + 0.16), gunImpactWorld.z);
    gunImpactRing.scale.setScalar(ringScale * 0.85);

    const alignErrDeg = THREE.MathUtils.radToDeg(Math.hypot(aim.yawErr, aim.pitchErr));
    const isLocked = alignErrDeg < 1.8;
    gunRingMat.color.setHex(isLocked ? 0x4ae898 : 0xffae42);

    const projectToScreen = (worldPt) => {
      const p = onScreen.copy(worldPt).project(camera);
      return { x: (p.x * 0.5 + 0.5) * viewW, y: (-p.y * 0.5 + 0.5) * viewH, visible: p.z < 1.0 };
    };
    const camScr = projectToScreen(aimTargetWorld);
    if (camScr.visible) {
      reticleCamEl.style.display = 'block';
      reticleCamEl.style.left = camScr.x + 'px';
      reticleCamEl.style.top = camScr.y + 'px';
    } else {
      reticleCamEl.style.display = 'none';
    }
    const gunScr = projectToScreen(gunImpactWorld);
    if (gunScr.visible) {
      const rangeM = Math.round(bOrigin.distanceTo(aimTargetWorld));
      reticleGunEl.style.display = 'block';
      reticleGunEl.style.left = gunScr.x + 'px';
      reticleGunEl.style.top = gunScr.y + 'px';
      reticleGunEl.classList.toggle('locked', isLocked);
      say(reticleGunLblEl, isLocked ? `LOCK · ${rangeM}m` : `선회 중 · ${rangeM}m`);
    } else {
      reticleGunEl.style.display = 'none';
    }
  } else if (!field.ready) {
    reticleCamEl.style.display = 'none';
    reticleGunEl.style.display = 'none';
  }
}

/** 조준계가 지금 겨누는 방법을 적는다. */
export function writeAimMode(mode) {
  const camAltM = Math.round(camera.position.y);
  if (late.freeLook) {
    say(aimModeBadgeEl, `자유시점 (우클릭 · 포탑 고정) · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#ffbd66');
  } else if (mode === 'manual') {
    say(aimModeBadgeEl, `조준계: 수동 슬라이더 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#c7b89c');
  } else if (mode === 'cursor') {
    say(aimModeBadgeEl, `조준계: ${late.aimMode === 'auto' ? '고도 자동 → ' : ''}전술 3D 커서 조준 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#7cd4ff');
  } else {
    say(aimModeBadgeEl, `조준계: 고도 자동 → 근접 중앙 조준경 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#6df2ae');
  }
}
