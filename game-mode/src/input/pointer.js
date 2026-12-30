import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { camera, canvas, scene } from '../scene.js';
import { createWeaponModule, hardpoints, slotHoverMat, slotIdleMat, slotUsedMat, weaponModules } from '../tank/modules.js';
import { keysOf } from '../ui/original-keys.js';
import { boxOf } from '../landscape.js';
import { aimRing } from './aim-ring.js';
import { DEFAULT_LOADOUT, WEAPON_CATALOG } from '../weapons/catalog.js';


// ============================================================
// 6. CAMERA PRESETS, CONTROLS & ANIMATION
// ============================================================
let camYaw = 0.66, camPitch = 0.34, camDist = 27.5;
Object.defineProperty(late, 'camYaw', { get: () => camYaw, set: v => { camYaw = v; }, enumerable: true });
Object.defineProperty(late, 'camPitch', { get: () => camPitch, set: v => { camPitch = v; }, enumerable: true });
Object.defineProperty(late, 'camDist', { get: () => camDist, set: v => { camDist = v; }, enumerable: true });
let tgtYaw = camYaw, tgtPitch = camPitch, tgtDist = camDist;
Object.defineProperty(late, 'tgtYaw', { get: () => tgtYaw, set: v => { tgtYaw = v; }, enumerable: true });
Object.defineProperty(late, 'tgtPitch', { get: () => tgtPitch, set: v => { tgtPitch = v; }, enumerable: true });
Object.defineProperty(late, 'tgtDist', { get: () => tgtDist, set: v => { tgtDist = v; }, enumerable: true });
let camTarget = new THREE.Vector3(0, 3.4, 0.2);
Object.defineProperty(late, 'camTarget', { get: () => camTarget, set: v => { camTarget = v; }, enumerable: true });
let tgtLook = camTarget.clone();
Object.defineProperty(late, 'tgtLook', { get: () => tgtLook, set: v => { tgtLook = v; }, enumerable: true });

const camPresets = {
  aerial: { yaw: 0.62,  pitch: 1.18, dist: 128.0, look: [0.0, 3.0, 0.0] },
  hero:   { yaw: 0.66,  pitch: 0.34, dist: 29.5,  look: [2.2, 3.2, 0.2] },
  gunner: { yaw: 3.14,  pitch: 0.19, dist: 13.5,  look: [0.0, 5.4, 2.2] },
  turret: { yaw: 0.85,  pitch: 0.38, dist: 15.0,  look: [0.0, 5.4, 0.0] },
  tread:  { yaw: 1.18,  pitch: 0.16, dist: 14.5,  look: [3.2, 1.6, 1.2] },
  rear:    { yaw: 2.52,  pitch: 0.36, dist: 23.0,  look: [0.0, 3.8, -1.8] },
  pad:     { yaw: 0.92,  pitch: 0.42, dist: 22.0,  look: [6.8, 2.2, -0.2] },
  enemies: { yaw: 0.52,  pitch: 0.28, dist: 22.0,  look: [0.4, 2.6, 24.0] }
};
camDist = camPresets.hero.dist; tgtDist = camDist;
camTarget.set(...camPresets.hero.look); tgtLook.copy(camTarget);

keysOf('cam').forEach(btn => {
  btn.onclick = () => {
    keysOf('cam').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const p = camPresets[btn.dataset.cam];
    tgtYaw = p.yaw; tgtPitch = p.pitch; tgtDist = p.dist;
    tgtLook.set(...p.look);
    late.cameraPresetChanged?.(p.yaw);
  };
});

let dragging = false, freeLook = false, lx = 0, ly = 0;
Object.defineProperty(late, 'freeLook', { get: () => freeLook, set: v => { freeLook = v; }, enumerable: true });
let targetYawDeg = 22, targetPitchDeg = 5;
Object.defineProperty(late, 'targetYawDeg', { get: () => targetYawDeg, set: v => { targetYawDeg = v; }, enumerable: true });
Object.defineProperty(late, 'targetPitchDeg', { get: () => targetPitchDeg, set: v => { targetPitchDeg = v; }, enumerable: true });
let demoCruise = false, stabilizerOn = true, hullRock = 0;
Object.defineProperty(late, 'demoCruise', { get: () => demoCruise, set: v => { demoCruise = v; }, enumerable: true });
Object.defineProperty(late, 'stabilizerOn', { get: () => stabilizerOn, set: v => { stabilizerOn = v; }, enumerable: true });
Object.defineProperty(late, 'hullRock', { get: () => hullRock, set: v => { hullRock = v; }, enumerable: true });
let battle = false, unbindPointer;
const activeBattle = () => !battle || document.body.hasAttribute('data-battle');
let showSlots = true;

// --- ALTITUDE-ADAPTIVE HYBRID AIMING SYSTEM ---
let aimMode = 'auto';
Object.defineProperty(late, 'aimMode', { get: () => aimMode, set: v => { aimMode = v; }, enumerable: true }); // 'auto' | 'cursor' | 'manual'
export const cursorNDC = new THREE.Vector2(0, 0);
let hasCursorMoved = false;
Object.defineProperty(late, 'hasCursorMoved', { get: () => hasCursorMoved, set: v => { hasCursorMoved = v; }, enumerable: true });
export const aimTargetWorld = new THREE.Vector3(24, 0.1, 56);
export const gunImpactWorld = new THREE.Vector3(24, 0.1, 56);
export const reticleCamEl = document.getElementById('reticle-cam');
export const reticleGunEl = document.getElementById('reticle-gun');
export const reticleGunLblEl = document.getElementById('reticle-gun-lbl');
export const aimModeBadgeEl = document.getElementById('aim-mode-badge');
export const slPitchEl = document.getElementById('sl-pitch');
export const lblPitchEl = document.getElementById('lbl-pitch');

// 3D world-space tactical target & actual barrel impact rings (auto-scaled with camera distance)
const aimRingMat = new THREE.MeshBasicMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false });
export const aimTargetRing = aimRing('Aim target', .72, 1, 32, aimRingMat, camera, () => canvas.height);
aimTargetRing.position.set(24, 0.12, 56);

export const gunRingMat = new THREE.MeshBasicMaterial({ color: 0xffae42, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
export const gunImpactRing = aimRing('Aim impact', .5, .76, 28, gunRingMat, camera, () => canvas.height);
gunImpactRing.position.set(24, 0.14, 56);
if (scene.isScene) scene.add(aimTargetRing, gunImpactRing);

export function setAimMode(mode) {
  aimMode = mode;
  keysOf('aim').forEach(b => b.classList.toggle('active', b.dataset.aim === mode));
}
keysOf('aim').forEach(btn => {
  btn.onclick = () => setAimMode(btn.dataset.aim);
});

// --- DRAG & DROP RAYCASTER FOR MODULAR WEAPONS ---
const raycaster = new THREE.Raycaster();
export const aimRaycaster = new THREE.Raycaster();
export const barrelRaycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const dragPlane = new THREE.Plane();
const dragHit = new THREE.Vector3();
const tmpWorld = new THREE.Vector3(), _tmpCamera = new THREE.Vector3();
let draggedMod = null;
Object.defineProperty(late, 'draggedMod', { get: () => draggedMod, set: v => { draggedMod = v; }, enumerable: true });
let hoveredSlot = null;
const modStatusEl = document.getElementById('mod-status');

export function updateSlotVisuals() {
  hardpoints.forEach(hp => {
    const visible = (!battle || document.body.hasAttribute('data-battle-lab')) && (showSlots || draggedMod !== null);
    hp.ring.visible = visible;
    if (!visible) return;
    if (hp === hoveredSlot) {
      hp.ring.material = slotHoverMat;
      hp.ring.scale.setScalar(1.22);
    } else if (hp.occupiedBy) {
      hp.ring.material = slotUsedMat;
      hp.ring.scale.setScalar(0.95);
    } else {
      hp.ring.material = slotIdleMat;
      hp.ring.scale.setScalar(1.0);
    }
  });
}
updateSlotVisuals();

function setNDC(e) {
  const rect = boxOf(canvas);
  ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
}

function findModuleOwner(obj) {
  let cur = obj;
  while (cur) {
    if (weaponModules.includes(cur)) return cur;
    cur = cur.parent;
  }
  return null;
}


// 손가락마다 따로 읽는다. 캔버스 위의 손가락은 touches 에 들어가고, 한 손가락은 시점·조준, 두 손가락은 확대와 자유시점,
// 부포를 집은 손가락은 드래그가 끝날 때까지 그 손가락만 따른다. 마우스·펜은 원본 그대로 하나의 포인터로 읽는다.
const touches = new Map();
let activeId = null;       // 시점 돌리기·부포 드래그를 쥐고 있는 포인터
let pinch = null;         // 두 손가락 제스처: { dist, mx, my }
if (new URLSearchParams(location.search).has('debug')) window.__lqPointer = () => ({ touches: touches.size, pinch: !!pinch, activeId, dragging, freeLook });
const pinchState = () => {
  const [a, b] = [...touches.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
};
function pointerDown(e) {
  if (!activeBattle()) return;
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2 && !draggedMod) {
      dragging = false; freeLook = true; pinch = pinchState(); activeId = null;
      return;
    }
    if (touches.size >= 2) return;
  }
  activeId = e.pointerId;
  setNDC(e);
  if (e.pointerType === 'touch') {       // 터치는 마우스 이동이 없으므로 짚은 곳을 조준 커서로 쓴다
    cursorNDC.x = ndc.x; cursorNDC.y = ndc.y; hasCursorMoved = true;
  }
  if (e.button === 2) {
    freeLook = true; dragging = true; lx = e.clientX; ly = e.clientY;
    canvas.style.cursor = 'grabbing';
    return;
  }
  if (!battle || document.body.hasAttribute('data-battle-lab')) {
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(weaponModules.filter(each => !each.userData.stowed), true);
    const mod = hits.length ? findModuleOwner(hits[0].object) : null;
    if (mod) {
      mod.getWorldPosition(tmpWorld);
      draggedMod = mod;
      if (mod.userData.slot) {
        mod.userData.slot.occupiedBy = null;
        mod.userData.slot = null;
      }
      mod.position.copy(tmpWorld);
      mod.rotation.set(0, 0, 0);
      camera.getWorldDirection(_tmpCamera);
      dragPlane.setFromNormalAndCoplanarPoint(_tmpCamera.negate(), hits[0].point);
      modStatusEl.textContent = `드래그 중: ${mod.userData.label} → 탱크 슬롯 위로 놓으세요`;
      canvas.style.cursor = 'grabbing';
      updateSlotVisuals();
      return;
    }
  }
  dragging = true; freeLook = false; lx = e.clientX; ly = e.clientY;
}

function pointerMove(e) {
  if (!activeBattle()) return;
  if (e.pointerType === 'touch') {
    const t = touches.get(e.pointerId);
    if (!t) return;                       // 화면 조작 패드 등 캔버스 밖 손가락
    t.x = e.clientX; t.y = e.clientY;
    if (pinch) {
      if (touches.size < 2) return;
      const now = pinchState();
      tgtDist = THREE.MathUtils.clamp(tgtDist * (pinch.dist / now.dist), 9.0, 185.0);
      tgtYaw -= (now.mx - pinch.mx) * 0.0065;
      tgtPitch = Math.max(0.06, Math.min(1.48, tgtPitch + (now.my - pinch.my) * 0.0055));
      pinch = now;
      return;
    }
    if (activeId !== e.pointerId) return;
  }
  const rect = boxOf(canvas);
  cursorNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  cursorNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  hasCursorMoved = true;
  if (draggedMod) {
    setNDC(e);
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(dragPlane, dragHit)) {
      draggedMod.position.set(dragHit.x, Math.max(0.2, dragHit.y - 0.6), dragHit.z);
    }
    // Find closest unoccupied hardpoint slot within snap radius
    let best = null, bestDist = 3.6;
    hardpoints.forEach(hp => {
      if (hp.occupiedBy) return;
      hp.ring.getWorldPosition(tmpWorld);
      const d = draggedMod.position.distanceTo(tmpWorld);
      if (d < bestDist) { bestDist = d; best = hp; }
    });
    hoveredSlot = best;
    if (best) {
      best.ring.getWorldPosition(tmpWorld);
      draggedMod.position.lerp(tmpWorld, 0.55);
      modStatusEl.textContent = `스냅 준비: ${draggedMod.userData.label} → [${best.label}]`;
    } else {
      modStatusEl.textContent = `드래그 중: ${draggedMod.userData.label} (슬롯 밖에 놓으면 원위치)`;
    }
    updateSlotVisuals();
    return;
  }
  if (!dragging) return;
  tgtYaw -= (e.clientX - lx) * 0.0065;
  tgtPitch = Math.max(0.06, Math.min(1.48, tgtPitch + (e.clientY - ly) * 0.0055));
  lx = e.clientX; ly = e.clientY;
}

/** 쥐고 있던 시점과 부포를 놓는다. 부포는 겨눈 자리에 끼우고, 자리가 없으면 원위치로 보낸다. */
function letGo(surface = canvas) {
  activeId = null;
  if (draggedMod) {
    if (hoveredSlot) {
      draggedMod.position.copy(hoveredSlot.pos);
      draggedMod.rotation.set(0, 0, 0);
      hoveredSlot.occupiedBy = draggedMod;
      draggedMod.userData.slot = hoveredSlot;
      modStatusEl.textContent = `장착 완료: ${draggedMod.userData.label} → [${hoveredSlot.label}]`;
    } else {
      draggedMod.position.copy(draggedMod.userData.homePos);
      draggedMod.rotation.set(0, 0, 0);
      draggedMod.userData.slot = null;
      modStatusEl.textContent = `원위치 복귀: ${draggedMod.userData.label}`;
    }
    draggedMod = null;
    hoveredSlot = null;
    updateSlotVisuals();
  }
  dragging = false;
  freeLook = false;
  if (surface) surface.style.cursor = '';
}
const release = e => {
  if (e.pointerType === 'touch') {
    if (!touches.delete(e.pointerId)) return;
    if (pinch) { if (touches.size > 0) return; pinch = null; }       // 두 손가락 제스처는 모두 떼야 끝난다
    else if (activeId !== e.pointerId) return;
  } else if (activeId !== null && e.pointerId !== activeId && !draggedMod) return;
  letGo();
};
// 처음 장착한 부모에 계속 둔다. 슬롯을 옮길 때와 드래그할 때만 기준 좌표계를 환산한다.
function follow(mod) {
  mod.userData.slot.parent.add(mod);
  const parentInverse = new THREE.Matrix4(), update = mod.updateMatrix;
  mod.updateMatrix = function() {
    update.call(this);
    const desired = this.userData.slot?.parent ?? scene;
    if (desired === this.parent || !this.parent) return;
    desired.updateWorldMatrix(true, false);
    parentInverse.copy(this.parent.matrixWorld).invert();
    this.matrix.premultiply(desired.matrixWorld).premultiply(parentInverse);
  };
  mod.userData.followed = true;
}

function place(mod, hp) {
  mod.userData.stowed = false;
  mod.visible = true;
  mod.userData.slot = hp;
  mod.position.copy(hp.pos);
  mod.rotation.set(0, 0, 0);
  hp.occupiedBy = mod;
}

/** 같은 부포를 한 문 더 만든다. 화력관제 선(armModule)과 도형 합치기(moduleMade)까지 마친 뒤 돌려준다. */
function addModule(id, hp) {
  const mod = createWeaponModule(id);
  mod.userData.homePos = weaponModules.find(each => each.userData.id === id)?.userData.homePos ?? hp.pos;
  late.armModule?.(mod);
  place(mod, hp);
  follow(mod);
  weaponModules.push(mod);
  late.moduleMade?.(mod);
  return mod;
}

/**
 * 자리마다의 무기(`{ 자리: 무기 id | null }`)를 전차에 옮긴다. 남는 부포는 빼 두어(stowed) 그리지 않고 쏘지 않으며, 같은 종류를 다시 끼울 때 그대로 쓴다.
 * 모자란 문은 새로 만들므로 로딩과 멈춘 무장고 화면에서만 부른다.
 */
export function applyLoadout(loadout) {
  hardpoints.forEach(hp => { hp.occupiedBy = null; });
  const free = new Set(weaponModules), waiting = [];
  // 이미 그 자리에 있는 문은 그대로 둔다.
  for (const hp of hardpoints) {
    const id = loadout[hp.id];
    if (!id) continue;
    const mod = weaponModules.find(each => free.has(each) && each.userData.id === id && each.userData.slot === hp);
    if (mod) { free.delete(mod); place(mod, hp); } else waiting.push(hp);
  }
  for (const hp of waiting) {
    const id = loadout[hp.id], mod = weaponModules.find(each => free.has(each) && each.userData.id === id);
    if (mod) { free.delete(mod); place(mod, hp); if (!mod.userData.followed) follow(mod); else hp.parent.add(mod); }
    // 이 판이 모르는 무기는 만들지 않는다.
    else if (WEAPON_CATALOG[id]?.mountType === 'hardpoint') addModule(id, hp);
  }
  for (const mod of free) {
    mod.userData.stowed = true;
    mod.visible = false;
    mod.userData.slot = null;
    mod.userData.target = null;
    if (mod.userData.fcsLine) mod.userData.fcsLine.visible = false;
  }
  updateSlotVisuals();
}
export function mountAllSecondaryModules() {
  applyLoadout(DEFAULT_LOADOUT);
  modStatusEl.textContent = '부포 5종 전원 장착 완료 (화염방사기 포함 · 드래그로 슬롯 변경 가능)';
}
mountAllSecondaryModules();
for (const mod of weaponModules) if (!mod.userData.followed) follow(mod);
// 무장 패드에 되돌리는 것은 처음 다섯 문이다. 더 만든 문은 넣어 둔 채로 둔다.
const originals = new Set(weaponModules);

document.getElementById('btn-mount-all').onclick = mountAllSecondaryModules;
document.getElementById('btn-slots').onclick = function () {
  showSlots = !showSlots;
  this.classList.toggle('active', showSlots);
  updateSlotVisuals();
};
document.getElementById('btn-reset-mods').onclick = () => {
  hardpoints.forEach(hp => { hp.occupiedBy = null; });
  weaponModules.forEach(mod => {
    mod.position.copy(mod.userData.homePos);
    mod.rotation.set(0, 0, 0);
    mod.userData.slot = null;
    mod.userData.target = null;
    mod.userData.stowed = !originals.has(mod);
    mod.visible = !mod.userData.stowed;
    if (mod.userData.stowed && mod.userData.fcsLine) mod.userData.fcsLine.visible = false;
  });
  modStatusEl.textContent = '모든 부포 모듈을 무장 패드로 원위치했습니다';
  updateSlotVisuals();
};
export function bindPointer(surface, { battle: onMap = false } = {}) {
  unbindPointer?.();
  battle = onMap;
  const controller = new AbortController(), { signal } = controller;
  const letAllGo = () => { touches.clear(); pinch = null; letGo(surface); };
  surface.addEventListener('contextmenu', e => { if (activeBattle()) e.preventDefault(); }, { signal });
  surface.addEventListener('pointerdown', pointerDown, { signal });
  window.addEventListener('pointermove', pointerMove, { signal });
  window.addEventListener('pointerup', release, { signal });
  window.addEventListener('pointercancel', release, { signal });
  window.addEventListener('blur', letAllGo, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) letAllGo(); }, { signal });
  surface.addEventListener('wheel', e => {
    if (!activeBattle()) return;
    e.preventDefault();
    tgtDist = THREE.MathUtils.clamp(tgtDist * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), 9.0, 185.0);
  }, { passive: false, signal });
  const close = () => {
    if (signal.aborted) return;
    controller.abort();
    letAllGo();
    if (unbindPointer === close) unbindPointer = undefined;
  };
  return unbindPointer = close;
}
