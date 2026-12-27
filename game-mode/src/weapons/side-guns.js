// 정본: [지도 전투](../../../design/BATTLE-CANON.md#표적과-건카메라)
// 부포: 자리에 단 무기마다 제 표적을 고르고 스스로 겨눠 쏜다.
import * as THREE from '../compat/three.js';
import { FCS_SPECS } from '../enemies/assets.js';
import { computeLeadAimPos, fireSingleSecondary, getEnemyAimPos, pickTargetForTurret } from '../enemies/combat.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { weaponModules } from '../tank/modules.js';
import { LEADS } from './added-shots.js';
import { KASHTAN_MISSILE, LOB, WEAPON_CATALOG } from './catalog.js';

const aimPoint = new THREE.Vector3(), origin = new THREE.Vector3(), localTarget = new THREE.Vector3();
/** 자리에 단 부포와 적을 겨눈 부포의 수. */
const count = { engaging: 0, mounted: 0 };

export function stepSideGuns(dt, claimedCounts) {
  count.engaging = count.mounted = 0;
  weaponModules.forEach(mod => {
    if (mod.userData.slot) count.mounted++;
    settleRecoil(mod, dt);
    const head = mod.userData.head;
    const line = mod.userData.fcsLine;
    if (!mod.userData.slot || mod === late.draggedMod) {
      mod.userData.target = null;
      if (head) head.rotation.y += (0 - head.rotation.y) * Math.min(1, dt * 4.0);
      if (line) line.visible = false;
      return;
    }
    mod.updateWorldMatrix(true, false);
    origin.set(0, 0.75, 0).applyMatrix4(mod.matrixWorld);
    mod.userData.target = pickTargetForTurret(mod.userData.id, origin, mod.userData.target, claimedCounts, false, mod.userData);
    const tgt = mod.userData.target;
    if (tgt && tgt.alive) {
      count.engaging++;
      engage(mod, tgt, dt);
    } else stow(mod, dt);
  });
  return count;
}

/** 도는 총열과 반동을 가라앉힌다. */
function settleRecoil(mod, dt) {
  if (mod.userData.spinPart) {
    const boost = mod.userData.spinBoost || 0;
    if (boost > 0) mod.userData.spinBoost = Math.max(0, boost - dt);
    mod.userData.spinPart.rotation.z += dt * (4.5 + boost * 36.0);
  }
  if (mod.userData.barrelGrp && mod.userData.recoil > 0) {
    mod.userData.recoil = Math.max(0, mod.userData.recoil - dt * 6.5);
    mod.userData.barrelGrp.position.z = -mod.userData.recoil * 0.24;
  }
  if (mod.userData.barrelGrps && mod.userData.recoils) {
    for (let bi = 0; bi < mod.userData.barrelGrps.length; bi++) {
      if (mod.userData.recoils[bi] > 0) {
        mod.userData.recoils[bi] = Math.max(0, mod.userData.recoils[bi] - dt * 11.0);
        mod.userData.barrelGrps[bi].position.z = -mod.userData.recoils[bi] * 0.26;
      }
    }
  }
}

function engage(mod, tgt, dt) {
  const spec = FCS_SPECS[mod.userData.id], head = mod.userData.head, line = mod.userData.fcsLine;
  const id = mod.userData.id;
  // 유탄과 화염은 앞을 겨누지 않는다. 잔해로 연 곡사는 비행 시간만큼 앞을 겨눈다.
  const lob = LOB[id];
  if (lob || LEADS.has(id)) computeLeadAimPos(origin, tgt, WEAPON_CATALOG[id].muzzleSpeed, aimPoint, lob);
  else getEnemyAimPos(tgt, aimPoint);
  const localTgt = mod.worldToLocal(localTarget.copy(aimPoint));
  const desiredSecYaw = Math.atan2(localTgt.x, localTgt.z);
  let err = desiredSecYaw - head.rotation.y;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const maxStep = THREE.MathUtils.degToRad(spec.slewDeg) * dt;
  head.rotation.y += THREE.MathUtils.clamp(err * Math.min(1, dt * 10), -maxStep, maxStep);

  const wait = mod.userData.fireCd || 0;
  mod.userData.fireCd = Math.max(0, wait - dt);
  mod.userData.missileCd = Math.max(0, (mod.userData.missileCd || 0) - dt);
  if (Math.abs(err) < THREE.MathUtils.degToRad(9.5) && mod.userData.fireCd <= 0) {
    const fireMsl = (mod.userData.id === 'kashtan' && mod.userData.missileCd <= 0);
    // 살보 사이의 0.25초는 프레임 사이에서 끝난다. 늦은 만큼 앞당겨 세어 느린 화면에서도 간격이 밀려 쌓이지 않는다.
    const overdue = lob?.restS && wait > 0 ? dt - wait : 0;
    mod.userData.overdueS = overdue;
    fireSingleSecondary(mod, aimPoint, fireMsl);
    mod.userData.fireCd = spec.cd - overdue;
    if (fireMsl) mod.userData.missileCd = (mod.userData.target && mod.userData.target.isJet) ? KASHTAN_MISSILE.jetIntervalS : KASHTAN_MISSILE.intervalS;
  }
  if (!field.ready && late.showFcsLines && line) {
    const lp = line.geometry.attributes.position;
    lp.setXYZ(0, origin.x, origin.y, origin.z);
    lp.setXYZ(1, aimPoint.x, aimPoint.y, aimPoint.z);
    lp.needsUpdate = true;
    line.visible = true;
  } else if (line) {
    line.visible = false;
  }
}

/** 표적이 없으면 천천히 앞을 본다. */
function stow(mod, dt) {
  const spec = FCS_SPECS[mod.userData.id], head = mod.userData.head, line = mod.userData.fcsLine;
  let err = 0 - head.rotation.y;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const maxStep = THREE.MathUtils.degToRad(spec.slewDeg * 0.65) * dt;
  head.rotation.y += THREE.MathUtils.clamp(err * Math.min(1, dt * 6), -maxStep, maxStep);
  if (line) line.visible = false;
}
