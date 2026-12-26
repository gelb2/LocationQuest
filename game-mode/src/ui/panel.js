import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { camera, hemi, renderer, scene, sun } from '../scene.js';
import { normalDebugMat, wireDebugMat } from '../tank/materials.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { refBuildings, resetBuildings } from '../world/buildings.js';
import { origMaterials } from '../world/city.js';
import { lblPitchEl, setAimMode, slPitchEl } from '../input/pointer.js';
import { fireTurretMissilePod, matchesTargetMode, turretModes } from '../weapons/guns.js';
import { DEFAULT_LOADOUT, ROE_MODES, TURRET_IDS, WEAPON_CATALOG, roeOf } from '../weapons/catalog.js';
import { fcsLinesGroup } from '../enemies/assets.js';
import { spawnCrushLineup } from '../enemies/meshes.js';
import { spawnFighterJetSortie } from '../enemies/jets.js';
import { clearAllEnemies, spawnEnemyWave } from '../enemies/combat.js';
import { steeringPolicy } from '../tank/steering.js';
import { keysOf } from './original-keys.js';
import { screenHeight, screenWidth } from '../landscape.js';

document.getElementById('btn-fire-pod').onclick = fireTurretMissilePod;
const bgmButton = document.getElementById('btn-bgm');
const switchBgm = () => {
  const on = audio.toggleLoFiBGM();
  bgmButton.textContent = on ? '로파이 BGM: ON' : '로파이 BGM: OFF';
  bgmButton.classList.toggle('active', on);
  if (on) window.dispatchEvent(new CustomEvent('lq:music', { detail: 'game' }));
};
bgmButton.onclick = switchBgm;
// 음악 플레이어(ui/music-player.js)가 곡을 틀면 배경음악을 끈다.
window.addEventListener('lq:music', ({ detail }) => { if (detail === 'player' && bgmButton.classList.contains('active')) switchBgm(); });
export const keys = { w: false, s: false, a: false, d: false };
export const telemetryEl = document.getElementById('drive-telemetry');
export const slYawEl = document.getElementById('sl-yaw');
export const lblYawEl = document.getElementById('lbl-yaw');
export const sunOffset = new THREE.Vector3(22, 32, 18);
let demoPhase = 0;
Object.defineProperty(late, 'demoPhase', { get: () => demoPhase, set: v => { demoPhase = v; }, enumerable: true });

export function resetTankPosition() {
  tankRoot.position.set(0, 0, 0);
  tankRoot.rotation.set(0, 0, 0);
  if (field.ready) field.placeTank();
  steeringPolicy.reset();
  late.demoCruise = false;
  document.getElementById('btn-drive').classList.remove('active');
}

export const fcsTelemetryEl = document.getElementById('fcs-telemetry');
const btnMainAutoEl = document.getElementById('btn-main-auto');
export function setMainAutoAim(on) {
  late.mainAutoAim = on;
  btnMainAutoEl.textContent = late.mainAutoAim ? '주포 자동조준: ON (T)' : '주포 자동조준: OFF (T)';
  btnMainAutoEl.classList.toggle('active', late.mainAutoAim);
  if (!late.mainAutoAim) late.mainTarget = null;
}
btnMainAutoEl.onclick = () => setMainAutoAim(!late.mainAutoAim);
document.getElementById('btn-fcs-lines').onclick = function () {
  late.showFcsLines = !late.showFcsLines;
  this.classList.toggle('active', late.showFcsLines);
  fcsLinesGroup.visible = late.showFcsLines;
};
document.getElementById('btn-spawn-wave').onclick = () => spawnEnemyWave();
document.getElementById('btn-airstrike').onclick = () => spawnFighterJetSortie(0);
document.getElementById('btn-spawn-crush').onclick = () => spawnCrushLineup();
const btnEnemyFireEl = document.getElementById('btn-enemy-fire');
export function setEnemyFire(on) {
  late.enemyFireEnabled = on;
  btnEnemyFireEl.textContent = late.enemyFireEnabled ? '적 반격: ON (V)' : '적 반격: OFF (V)';
  btnEnemyFireEl.classList.toggle('active', late.enemyFireEnabled);
}
btnEnemyFireEl.onclick = () => setEnemyFire(!late.enemyFireEnabled);
document.getElementById('btn-clear-enemies').onclick = () => clearAllEnemies();
document.getElementById('btn-reset-bld').onclick = () => resetBuildings();

export const ROE_META = {
  both:   { label: '양용', color: '#6df2ae', border: 'rgba(109,242,174,0.42)', bg: 'rgba(109,242,174,0.10)' },
  ground: { label: '지상', color: '#ffb74d', border: 'rgba(255,183,77,0.48)',  bg: 'rgba(255,183,77,0.12)' },
  air:    { label: '공중', color: '#4cc9f0', border: 'rgba(76,201,240,0.52)',  bg: 'rgba(76,201,240,0.14)' }
};
function refreshRoeButtons() {
  keysOf('roe').forEach(btn => {
    const key = btn.dataset.roe;
    const mode = turretModes[key];
    const meta = ROE_META[mode];
    const tag = btn.querySelector('.roe-tag');
    if (tag) { tag.textContent = meta.label; tag.style.color = meta.color; }
    btn.style.borderColor = meta.border;
    btn.style.background = meta.bg;
  });
}
const targetStorage = 'lq.weaponTargetModes';
export { turretModes };
/** 그 포탑의 무기. 부포 자리가 비어 있으면 없다. */
export const turretWeapon = id => WEAPON_CATALOG[id] ? id : weaponModules.find(({ userData }) => userData.slot?.id === id)?.userData.id;
/** 지금 쏘는 포탑이 모두 같은 규칙이면 그 규칙, 섞였으면 `mixed`. */
export const targetMode = () => {
  const mode = turretModes.main;
  return TURRET_IDS.every(id => turretModes[id] === mode || !turretWeapon(id)) ? mode : 'mixed';
};

function setTarget(id, mode) {
  turretModes[id] = mode;
  if (id === 'main') {
    if (late.mainTarget && !matchesTargetMode(mode, late.mainTarget)) late.mainTarget = null;
  } else {
    for (const mod of weaponModules) {
      if (mod.userData.slot?.id === id && mod.userData.target && !matchesTargetMode(mode, mod.userData.target)) mod.userData.target = null;
    }
  }
}
/** 저장해 둔 교전 규칙을 다시 저장하지 않고 옮긴다. 고른 적 없는 자리는 `loadout` 으로 끼운 무기의 첫 값이다. */
export function applyTargetModes(roe, loadout) {
  for (const id of TURRET_IDS) setTarget(id, roeOf(roe, loadout, id));
  refreshRoeButtons();
}
export function setTargetMode(mode) {
  for (const id of TURRET_IDS) setTarget(id, mode);
  saveTargetModes(TURRET_IDS);
}
export function cycleTargetMode(id, step = 1) {
  const current = ROE_MODES.indexOf(turretModes[id]);
  setTarget(id, ROE_MODES[(current + step + ROE_MODES.length) % ROE_MODES.length]);
  saveTargetModes([id]);
}
/** 지도 전투는 바꾼 포탑만 무장고에 넘긴다. 무장고가 없는 시험실만 제 자리에 적는다. */
function saveTargetModes(ids) {
  if (late.roeChanged) late.roeChanged(Object.fromEntries(ids.map(id => [id, turretModes[id]])));
  else try { localStorage.setItem(targetStorage, JSON.stringify(turretModes)); } catch { /* 이번 전투에서만 고른다 */ }
  refreshRoeButtons();
}
try {
  const saved = JSON.parse(localStorage.getItem(targetStorage));
  // 규칙을 무기마다 고르던 때의 값은 그 무기를 처음 끼운 자리로 읽는다.
  for (const id of TURRET_IDS) {
    const mode = saved?.[id] ?? saved?.[DEFAULT_LOADOUT[id]];
    if (ROE_MODES.includes(mode)) setTarget(id, mode);
  }
} catch { /* 기본 사격 값을 쓴다 */ }
keysOf('roe').forEach(btn => {
  btn.onclick = () => cycleTargetMode(btn.dataset.roe);
});
refreshRoeButtons();

slYawEl.oninput = e => {
  setAimMode('manual');
  late.targetYawDeg = Number(e.target.value);
  lblYawEl.textContent = Math.round(late.targetYawDeg) + '°';
};
slPitchEl.oninput = e => {
  setAimMode('manual');
  late.targetPitchDeg = Number(e.target.value);
  lblPitchEl.textContent = Math.round(late.targetPitchDeg) + '°';
};

keysOf('view').forEach(btn => {
  btn.onclick = () => {
    keysOf('view').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const mode = btn.dataset.view;
    origMaterials.forEach((mat, mesh) => {
      if (mode === 'pbr') mesh.material = mat;
      else if (mode === 'normal') mesh.material = normalDebugMat;
      else mesh.material = wireDebugMat;
    });
  };
});

document.getElementById('btn-stab').onclick = function () {
  late.stabilizerOn = !late.stabilizerOn;
  this.textContent = late.stabilizerOn ? '포탑 안정기: ON' : '포탑 안정기: OFF';
  this.classList.toggle('active', late.stabilizerOn);
};
document.getElementById('btn-reset-pos').onclick = resetTankPosition;
document.getElementById('btn-buildings').onclick = function () {
  refBuildings.visible = !refBuildings.visible;
  this.classList.toggle('active', refBuildings.visible);
};
document.getElementById('btn-drive').onclick = function () {
  late.demoCruise = !late.demoCruise;
  this.classList.toggle('active', late.demoCruise);
  if (late.demoCruise) { demoPhase = 0; audio.ensureDriveAudio(); }
};

const lightPresets = {
  overcast: { bg: 0x282b2e, sunCol: 0xffe6c4, sunInt: 2.35, hemiInt: 0.74, pos: [22, 32, 18] },
  noon:     { bg: 0x6f8398, sunCol: 0xffffff, sunInt: 2.85, hemiInt: 0.95, pos: [14, 44, 12] },
  sunset:   { bg: 0x3b2a24, sunCol: 0xff8a4c, sunInt: 2.65, hemiInt: 0.58, pos: [34, 11, -12] }
};
keysOf('light').forEach(btn => {
  btn.onclick = () => {
    keysOf('light').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const p = lightPresets[btn.dataset.light];
    scene.background.setHex(p.bg); scene.fog.color.setHex(p.bg);
    sun.color.setHex(p.sunCol); sun.intensity = p.sunInt;
    sunOffset.set(...p.pos);
    hemi.intensity = p.hemiInt;
  };
});

function onResize() {
  renderer.setSize(screenWidth(), screenHeight(), false);
  camera.aspect = screenWidth() / screenHeight();
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);
onResize();
