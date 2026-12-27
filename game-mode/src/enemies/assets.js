import { fitted } from '../../../game-map/src/pictures/fitted.js';
import { sizes, touch } from '../../../game-map/src/world-real/picture-size.js';
import * as THREE from '../compat/three.js';
import { flyingTurret } from './wrecks.js';
export { crushedWrecks, wreckInventory, releaseWrecks } from './wrecks.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { pbr } from '../tank/materials.js';
import { weaponModules } from '../tank/modules.js';
import { WEAPON_CATALOG } from '../weapons/catalog.js';
import { concreteDebris } from '../world/buildings.js';


// ============================================================
// 7B. MULTI-TURRET AUTONOMOUS FIRE CONTROL & TEST ENEMY WAVE
// ============================================================
export const enemyGroup = new THREE.Group();
scene.add(enemyGroup);
export const fcsLinesGroup = new THREE.Group();
scene.add(fcsLinesGroup);

export const hpBgMat       = new THREE.MeshBasicMaterial({ color: 0x101214, side: THREE.DoubleSide });

export function makeEnemyMuzzleFlash(scale = 1.0, colorHex = 0xffe49e) {
  const fg = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scale, 1.45 * scale, 8, 1, true), mat);
  cone.rotation.x = Math.PI / 2; cone.position.z = 0.72 * scale; fg.add(cone);
  const star1 = new THREE.Mesh(new THREE.PlaneGeometry(0.85 * scale, 0.85 * scale), mat);
  star1.position.z = 0.14 * scale; fg.add(star1);
  const star2 = new THREE.Mesh(new THREE.PlaneGeometry(0.65 * scale, 1.15 * scale), mat);
  star2.rotation.y = Math.PI / 2; star2.position.z = 0.42 * scale; fg.add(star2);
  fg.visible = false;
  return fg;
}

// Procedural Charred / Blast-Scorched / Rust-Weathered PBR Wreck Materials (pre-built once -> 0ms shader hitch!)
// 터치 기기의 지도는 다 그린 픽셀을 꺼내 압축한다. 페이지 메모리에 그려 두면 꺼낼 때 GPU 를 기다리지 않는다.
const reading = { willReadFrequently: touch };
function generateScorchedWreckMat(baseRgb, rustRgb, seed) {
  const sz = 512;
  const cA = document.createElement('canvas'); cA.width = cA.height = sz;
  const ctxA = cA.getContext('2d', reading);
  const cR = document.createElement('canvas'); cR.width = cR.height = sz;
  const ctxR = cR.getContext('2d', reading);
  const cE = document.createElement('canvas'); cE.width = cE.height = sz;
  const ctxE = cE.getContext('2d', reading);

  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  // 1. Darkened original military paint base + mottled heat-blistered grime
  ctxA.fillStyle = baseRgb; ctxA.fillRect(0, 0, sz, sz);
  ctxR.fillStyle = '#d8d8d8'; ctxR.fillRect(0, 0, sz, sz);
  ctxE.fillStyle = '#000000'; ctxE.fillRect(0, 0, sz, sz);

  // Panel seams & riveted steel plates
  ctxA.strokeStyle = 'rgba(10, 9, 8, 0.72)'; ctxA.lineWidth = 2.5;
  for (let i = 0; i <= 4; i++) {
    const p = i * (sz / 4);
    ctxA.beginPath(); ctxA.moveTo(p, 0); ctxA.lineTo(p, sz); ctxA.stroke();
    ctxA.beginPath(); ctxA.moveTo(0, p); ctxA.lineTo(sz, p); ctxA.stroke();
  }

  // 2. Heat-oxidized burnt orange / rust weathering patches
  for (let i = 0; i < 42; i++) {
    const x = rnd() * sz, y = rnd() * sz, r = 18 + rnd() * 68;
    const g = ctxA.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rustRgb);
    g.addColorStop(0.55, 'rgba(92, 46, 22, 0.42)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctxA.fillStyle = g; ctxA.beginPath(); ctxA.arc(x, y, r, 0, Math.PI * 2); ctxA.fill();
  }

  // 3. Heavy explosive soot & carbonized blast scorch marks
  for (let i = 0; i < 55; i++) {
    const x = rnd() * sz, y = rnd() * sz, r = 20 + rnd() * 85;
    const g = ctxA.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(12, 11, 10, 0.88)');
    g.addColorStop(0.5, 'rgba(24, 21, 19, 0.52)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctxA.fillStyle = g; ctxA.beginPath(); ctxA.arc(x, y, r, 0, Math.PI * 2); ctxA.fill();
    // Soot is ultra-matte
    ctxR.fillStyle = 'rgba(250, 250, 250, 0.55)';
    ctxR.beginPath(); ctxR.arc(x, y, r * 0.8, 0, Math.PI * 2); ctxR.fill();
  }

  // 4. Shrapnel gouges & heat-exposed bare metal scratches (shinier roughness)
  for (let i = 0; i < 65; i++) {
    const x1 = rnd() * sz, y1 = rnd() * sz;
    const ang = rnd() * Math.PI * 2, len = 12 + rnd() * 44;
    const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
    ctxA.strokeStyle = rnd() < 0.5 ? 'rgba(138, 134, 126, 0.55)' : 'rgba(18, 15, 13, 0.78)';
    ctxA.lineWidth = 1 + rnd() * 2.2;
    ctxA.beginPath(); ctxA.moveTo(x1, y1); ctxA.lineTo(x2, y2); ctxA.stroke();
    ctxR.strokeStyle = 'rgba(85, 85, 85, 0.65)';
    ctxR.lineWidth = 1.6;
    ctxR.beginPath(); ctxR.moveTo(x1, y1); ctxR.lineTo(x2, y2); ctxR.stroke();
  }

  // 5. Subtle hot-ember cracks along blast edges
  for (let i = 0; i < 10; i++) {
    const x = rnd() * sz, y = rnd() * sz, r = 6 + rnd() * 16;
    const ge = ctxE.createRadialGradient(x, y, 1, x, y, r);
    ge.addColorStop(0, 'rgba(255, 110, 24, 0.65)');
    ge.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctxE.fillStyle = ge; ctxE.beginPath(); ctxE.arc(x, y, r, 0, Math.PI * 2); ctxE.fill();
  }

  const map = new THREE.CanvasTexture(fitted(cA, sizes.wreck)); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1.8, 1.8);
  const rMap = new THREE.CanvasTexture(fitted(cR, sizes.wreck));
  rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping; rMap.repeat.set(1.8, 1.8);
  const eMap = new THREE.CanvasTexture(fitted(cE, sizes.wreck)); eMap.colorSpace = THREE.SRGBColorSpace;
  eMap.wrapS = eMap.wrapT = THREE.RepeatWrapping; eMap.repeat.set(1.8, 1.8);

  return new THREE.MeshStandardMaterial({
    map, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: rMap, roughness: 0.90, metalness: 0.42,
    emissive: new THREE.Color(0xff5a18), emissiveMap: eMap, emissiveIntensity: 0.35
  });
}

export const wreckMatHeavy = generateScorchedWreckMat('#33362c', 'rgba(128, 56, 22, 0.72)', 7711);
export const wreckMatLight = generateScorchedWreckMat('#3b372e', 'rgba(136, 64, 24, 0.68)', 8823);
const wreckMatAir   = generateScorchedWreckMat('#2a2d2f', 'rgba(120, 52, 20, 0.70)', 9941);
const wreckMatDark  = generateScorchedWreckMat('#1d1c1b', 'rgba(98, 42, 18, 0.55)', 5519);
export const wreckScrapGeo = new THREE.BoxGeometry(1, 1, 1);
/** 잔해의 재질 넷과 쇳조각의 모양. 지도는 로딩 때 셰이더를 엮어 둔다. */
export const charredMaterials = Object.assign([wreckMatHeavy, wreckMatLight], { scrap: wreckScrapGeo });
/** 잔해 재질 넷이 쓰는 그림. 지도의 터치 기기는 로딩 때 압축한다. */
export const wreckPictures = [wreckMatHeavy, wreckMatLight, wreckMatAir, wreckMatDark].flatMap(({ map, roughnessMap, emissiveMap }) => [map, roughnessMap, emissiveMap]);

// 인스턴스와 일반 메시의 재질을 로딩 중 분리한다. 피격 때는 준비한 두 종류 중 하나를 고른다.
const twins = new Map([wreckMatLight, wreckMatHeavy, wreckMatAir, wreckMatDark].map(m => [m, m.clone()]));
const instanced = mat => twins.get(mat);
const charredSets = new Map([wreckMatLight, wreckMatHeavy, wreckMatAir].map(m =>
  [m, [[wreckMatDark, m], [instanced(wreckMatDark), instanced(m)]]]));
const charred = (hull, many) => charredSets.get(hull)[many ? 1 : 0];
const hullOf = kind => kind === 'heavy' ? wreckMatHeavy : kind === 'air' ? wreckMatAir : wreckMatLight;
/** 이 종류의 잔해가 쓰는 [어두운 강철, 그을린 장갑]. 지도가 같은 기종의 잔해를 한 번에 그릴 때 쓴다. */
export const charredPair = kind => charred(hullOf(kind), false);
/** 잔해가 될 때 어두운 강철이 되는 부품의 재질. */
export const charsDark = m => Boolean(m.userData.dark);

export function applyScorchedWreckMaterials(enemy) {
  const hullMat = hullOf(enemy.kind);
  enemy.root.traverse(o => {
    if (o.userData && o.userData.isBlurDisk) { o.visible = false; return; }
    if (o.userData.shadowOnly) return;
    // 합친 메쉬는 어두운 강철 묶음과 장갑 묶음으로 나뉘어 있다.
    if (o.userData.charred) { o.material = charred(hullMat, Boolean(o.isInstancedMesh)); o.instanceColor = null; return; }
    if (o.isMesh && o.parent !== enemy.hpGroup) {
      const om = o.material;
      if (o.userData.rolls) o.instanceColor = null;
      // Preserve multi-tone contrast: dark steel/gun/rubber parts get charred dark steel, armor gets weathered scorched hull
      if (charsDark(om)) {
        o.material = o.isInstancedMesh ? instanced(wreckMatDark) : wreckMatDark;
      } else {
        o.material = hullMat;
      }
    }
  });
}

const _tmpTurret = new THREE.Vector3(), _tmpRotation = new THREE.Quaternion();
export function detachAndFlingTurret(enemy, impulseDir, upwardBoost = 1.0) {
  if (!enemy.turretGrp || !enemy.turretGrp.parent) return;
  const turret = enemy.turretGrp;
  turret.getWorldPosition(_tmpTurret);
  turret.getWorldQuaternion(_tmpRotation);
  turret.position.copy(_tmpTurret);
  turret.quaternion.copy(_tmpRotation);
  const part = flyingTurret(turret, concreteDebris);
  const isHeavy = enemy.kind === 'heavy';
  const randAng = Math.random() * Math.PI * 2;
  const horizSpd = (isHeavy ? 5.2 : 6.4) + Math.random() * 4.2;
  const vx = (impulseDir ? impulseDir.x * 4.5 : 0) + Math.cos(randAng) * horizSpd;
  const vz = (impulseDir ? impulseDir.z * 4.5 : 0) + Math.sin(randAng) * horizSpd;
  part.vel.set(vx, ((isHeavy ? 8.4 : 7.0) + Math.random() * 3.8) * upwardBoost, vz);
  part.angVel.set((Math.random() - 0.5) * 6.5, (Math.random() < 0.5 ? -1 : 1) * (4.2 + Math.random() * 3.2), (Math.random() - 0.5) * 6.5);
}
export const enemySharedMuzzleLight = new THREE.PointLight(0xffaa44, 0, 18);
scene.add(enemySharedMuzzleLight);
let enemySharedMuzzleLightLife = 0;
Object.defineProperty(late, 'enemySharedMuzzleLightLife', { get: () => enemySharedMuzzleLightLife, set: v => { enemySharedMuzzleLightLife = v; }, enumerable: true });

export const CRUSHER_LEVEL = 3;
export const enemies = [];
late.enemies = enemies;

let crushKillCount = 0;
Object.defineProperty(late, 'crushKillCount', { get: () => crushKillCount, set: v => { crushKillCount = v; }, enumerable: true });
let enemySeq = 1;
Object.defineProperty(late, 'enemySeq', { get: () => enemySeq, set: v => { enemySeq = v; }, enumerable: true });
let mainAutoAim = true;
Object.defineProperty(late, 'mainAutoAim', { get: () => mainAutoAim, set: v => { mainAutoAim = v; }, enumerable: true });
let showFcsLines = true;
Object.defineProperty(late, 'showFcsLines', { get: () => showFcsLines, set: v => { showFcsLines = v; }, enumerable: true });
let enemyFireEnabled = true;
Object.defineProperty(late, 'enemyFireEnabled', { get: () => enemyFireEnabled, set: v => { enemyFireEnabled = v; }, enumerable: true });
let mainTarget = null;
Object.defineProperty(late, 'mainTarget', { get: () => mainTarget, set: v => { mainTarget = v; }, enumerable: true });

/** 화력관제가 읽는 모양. 값은 무기 목록(weapons/catalog.js)의 것이다. 미사일 포드는 따로 겨눈다(weapons/guns.js). */
export const FCS_SPECS = Object.fromEntries(Object.values(WEAPON_CATALOG).filter(w => w.mountType !== 'pod').map(w =>
  [w.id, { minRange: w.minRangeM, maxRange: w.maxRangeM, prefer: w.prefer, color: w.color, slewDeg: w.slewDeg, cd: w.fireIntervalS, indirect: w.indirect }]));

function makeFcsLine(colorHex) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.62 });
  const line = new THREE.Line(geo, mat);
  line.visible = false;
  line.frustumCulled = false;
  fcsLinesGroup.add(line);
  return line;
}
export const mainFcsLine = makeFcsLine(FCS_SPECS.main.color);
/** 부포 한 문의 화력관제 상태와 선. 뒤에 만든 문은 끼울 때 부른다. */
function armModule(mod) {
  const spec = FCS_SPECS[mod.userData.id];
  mod.userData.target = null;
  mod.userData.fireCd = 0.3 + Math.random() * 0.4;
  mod.userData.missileCd = 1.6 + Math.random() * 1.0;
  mod.userData.shotParity = 0;
  mod.userData.fcsLine = makeFcsLine(spec.color);
}
weaponModules.forEach(armModule);
late.armModule = armModule;
