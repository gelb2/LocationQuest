import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { darkSteelMat, gunMetalMat, pbr, trackBandMatL, trackBandMatR, treadMat } from '../tank/materials.js';
import { buildContinuousTrackBandGeo, buildFilletedLoop, makeTrackShoeGeo } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { concreteDebris } from '../world/buildings.js';


// ============================================================
// 7B. MULTI-TURRET AUTONOMOUS FIRE CONTROL & TEST ENEMY WAVE
// ============================================================
export const enemyGroup = new THREE.Group();
scene.add(enemyGroup);
export const fcsLinesGroup = new THREE.Group();
scene.add(fcsLinesGroup);

// --- DEDICATED 6-LAYER PROCEDURAL PBR GENERATORS FOR HOSTILE UNITS (Same Quality Pipeline as Player Tank) ---
function generateUnitPBRMaps({ baseHex, panelVar = 18, rustTint = 'rgba(128,62,28,0.42)', camoHex = null, stencil = 'OP-01', seedInit = 31337, size = 512 }) {
  const albC = document.createElement('canvas'); albC.width = albC.height = size;
  const hgtC = document.createElement('canvas'); hgtC.width = hgtC.height = size;
  const rghC = document.createElement('canvas'); rghC.width = rghC.height = size;
  const metC = document.createElement('canvas'); metC.width = metC.height = size;
  const alb = albC.getContext('2d'), hgt = hgtC.getContext('2d'), rgh = rghC.getContext('2d'), met = metC.getContext('2d');
  let seed = seedInit;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // Layer 1: Base military paint + micro-mottle & optional tactical camo patches
  alb.fillStyle = baseHex; alb.fillRect(0, 0, size, size);
  hgt.fillStyle = '#808080'; hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#cccccc'; rgh.fillRect(0, 0, size, size);
  met.fillStyle = '#3c3c3c'; met.fillRect(0, 0, size, size);

  if (camoHex) {
    alb.fillStyle = camoHex;
    for (let i = 0; i < 14; i++) {
      alb.beginPath();
      const cx = rand() * size, cy = rand() * size, rx = 42 + rand() * 88, ry = 28 + rand() * 64;
      alb.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      alb.fill();
    }
  }
  for (let i = 0; i < 380; i++) {
    const x = rand() * size, y = rand() * size, r = 5 + rand() * 26;
    alb.fillStyle = rand() > 0.5 ? 'rgba(255,250,235,0.03)' : 'rgba(8,10,12,0.05)';
    alb.beginPath(); alb.arc(x, y, r, 0, Math.PI * 2); alb.fill();
  }

  // Layer 2 & 3: Welded armor plate grid + recessed seams + chipped metallic edge wear + domed rivets
  const plates = [
    [0, 0, 240, 256], [240, 0, 272, 160], [240, 160, 272, 96],
    [0, 256, 180, 256], [180, 256, 176, 256], [356, 256, 156, 256]
  ];
  plates.forEach(([x, y, w, h]) => {
    const tone = (rand() - 0.5) * panelVar;
    alb.fillStyle = tone > 0 ? `rgba(255,252,240,${tone / 320})` : `rgba(0,0,0,${-tone / 260})`;
    alb.fillRect(x + 3, y + 3, w - 6, h - 6);
    alb.strokeStyle = 'rgba(10,11,13,0.84)'; alb.lineWidth = 3.5; alb.strokeRect(x + 1, y + 1, w - 2, h - 2);
    hgt.strokeStyle = '#1b1b1b'; hgt.lineWidth = 3.5; hgt.strokeRect(x + 1, y + 1, w - 2, h - 2);
    rgh.strokeStyle = '#f2f2f2'; rgh.lineWidth = 4.5; rgh.strokeRect(x + 1, y + 1, w - 2, h - 2);

    // Chipped bare steel bevel
    alb.strokeStyle = 'rgba(186,192,196,0.34)'; alb.lineWidth = 1.5; alb.strokeRect(x + 4, y + 4, w - 8, h - 8);
    hgt.strokeStyle = '#a2a2a2'; hgt.lineWidth = 1.8; hgt.strokeRect(x + 4, y + 4, w - 8, h - 8);
    met.strokeStyle = '#dadada'; met.lineWidth = 2; met.strokeRect(x + 4, y + 4, w - 8, h - 8);
    rgh.strokeStyle = '#565656'; rgh.lineWidth = 2; rgh.strokeRect(x + 4, y + 4, w - 8, h - 8);

    // Rivets / bolts along plate edges
    const step = 30;
    const drawBolt = (rx, ry) => {
      alb.fillStyle = 'rgba(10,10,12,0.62)'; alb.beginPath(); alb.arc(rx, ry, 4.6, 0, Math.PI * 2); alb.fill();
      alb.fillStyle = 'rgba(165,168,162,0.45)'; alb.beginPath(); alb.arc(rx - 0.5, ry - 0.5, 2.7, 0, Math.PI * 2); alb.fill();
      const g = hgt.createRadialGradient(rx, ry, 0.4, rx, ry, 4.2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#c4c4c4'); g.addColorStop(1, '#4c4c4c');
      hgt.fillStyle = g; hgt.beginPath(); hgt.arc(rx, ry, 4.2, 0, Math.PI * 2); hgt.fill();
      met.fillStyle = '#cfcfcf'; met.beginPath(); met.arc(rx, ry, 2.8, 0, Math.PI * 2); met.fill();
      rgh.fillStyle = '#666666'; rgh.beginPath(); rgh.arc(rx, ry, 2.8, 0, Math.PI * 2); rgh.fill();
    };
    for (let rx = x + 16; rx < x + w - 12; rx += step) { drawBolt(rx, y + 12); drawBolt(rx, y + h - 12); }
    for (let ry = y + 34; ry < y + h - 22; ry += step) { drawBolt(x + 12, ry); drawBolt(x + w - 12, ry); }
  });

  // Layer 4 & 5: Grime/rust streaks, battle scratches & tactical ID stencil
  for (let i = 0; i < 60; i++) {
    const sx = rand() * size, sy = rand() * size, sh = 18 + rand() * 84, sw = 2 + rand() * 7;
    const g = alb.createLinearGradient(sx, sy, sx, sy + sh);
    g.addColorStop(0, rand() < 0.55 ? rustTint : 'rgba(16,15,14,0.46)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    alb.fillStyle = g; alb.fillRect(sx, sy, sw, sh);
    rgh.fillStyle = 'rgba(244,244,244,0.42)'; rgh.fillRect(sx, sy, sw, sh);
  }
  for (let i = 0; i < 38; i++) {
    const x1 = rand() * size, y1 = rand() * size, len = 10 + rand() * 42, ang = (rand() - 0.5) * 1.4;
    const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
    alb.strokeStyle = 'rgba(195,200,204,0.44)'; alb.lineWidth = 1.2;
    alb.beginPath(); alb.moveTo(x1, y1); alb.lineTo(x2, y2); alb.stroke();
    met.strokeStyle = '#ececec'; met.lineWidth = 1.4;
    met.beginPath(); met.moveTo(x1, y1); met.lineTo(x2, y2); met.stroke();
  }
  alb.fillStyle = 'rgba(232,226,210,0.48)'; alb.font = 'bold 24px monospace';
  alb.fillText(stencil, 28, 224);

  // Sobel normal map from height
  const nrmC = document.createElement('canvas'); nrmC.width = nrmC.height = size;
  const nrm = nrmC.getContext('2d');
  const src = hgt.getImageData(0, 0, size, size).data;
  const out = nrm.createImageData(size, size);
  const sampleH = (x, y) => src[((((y % size) + size) % size) * size + (((x % size) + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y - 1) + 2 * sampleH(x + 1, y) + sampleH(x + 1, y + 1)) -
                 (sampleH(x - 1, y - 1) + 2 * sampleH(x - 1, y) + sampleH(x - 1, y + 1));
      const dy = (sampleH(x - 1, y + 1) + 2 * sampleH(x, y + 1) + sampleH(x + 1, y + 1)) -
                 (sampleH(x - 1, y - 1) + 2 * sampleH(x, y - 1) + sampleH(x + 1, y - 1));
      const nx = -dx * 2.5, ny = -dy * 2.5, nz = 1.0, inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out.data[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  nrm.putImageData(out, 0, 0);
  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: wrap(albC, true), normalMap: wrap(nrmC, false), roughnessMap: wrap(rghC, false), metalnessMap: wrap(metC, false) };
}

// Procedural Off-Road Military Chevron Tire Tread Texture (for 8x8 APC wheels)
function generateTireTreadMat() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181a1c'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#2b2e31';
  for (let y = 0; y < 256; y += 24) {
    ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(120, y + 10); ctx.lineTo(120, y + 20); ctx.lineTo(10, y + 10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(246, y + 12); ctx.lineTo(136, y + 22); ctx.lineTo(136, y + 32); ctx.lineTo(246, y + 22); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 5); tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.08, roughness: 0.90, metalness: 0.08, envMapIntensity: 0.7 });
}

const mbtPbr  = generateUnitPBRMaps({ baseHex: '#9d8c6e', camoHex: 'rgba(116,96,68,0.28)', stencil: 'MBT-7', seedInit: 4109 });
const apcPbr  = generateUnitPBRMaps({ baseHex: '#6c7461', camoHex: 'rgba(72,78,62,0.34)',  stencil: 'IFV-8', seedInit: 5821 });
const heliPbr = generateUnitPBRMaps({ baseHex: '#383d36', camoHex: 'rgba(26,30,26,0.38)',  rustTint: 'rgba(18,18,18,0.48)', stencil: 'AH-64', seedInit: 7741 });

export const enemyMbtMat = new THREE.MeshStandardMaterial({
  map: mbtPbr.map, normalMap: mbtPbr.normalMap, normalScale: new THREE.Vector2(1.3, 1.3),
  roughnessMap: mbtPbr.roughnessMap, metalnessMap: mbtPbr.metalnessMap,
  roughness: 0.76, metalness: 0.72, envMapIntensity: 1.05
});
export const enemyMbtDarkMat = new THREE.MeshStandardMaterial({
  color: 0xc2b39c, map: mbtPbr.map, normalMap: mbtPbr.normalMap, normalScale: new THREE.Vector2(1.15, 1.15),
  roughnessMap: mbtPbr.roughnessMap, metalnessMap: mbtPbr.metalnessMap,
  roughness: 0.74, metalness: 0.76, envMapIntensity: 1.05
});
export const enemyApcMat = new THREE.MeshStandardMaterial({
  map: apcPbr.map, normalMap: apcPbr.normalMap, normalScale: new THREE.Vector2(1.28, 1.28),
  roughnessMap: apcPbr.roughnessMap, metalnessMap: apcPbr.metalnessMap,
  roughness: 0.74, metalness: 0.70, envMapIntensity: 1.05
});
export const enemyApcDarkMat = new THREE.MeshStandardMaterial({
  color: 0xb2baaa, map: apcPbr.map, normalMap: apcPbr.normalMap, normalScale: new THREE.Vector2(1.1, 1.1),
  roughnessMap: apcPbr.roughnessMap, roughness: 0.70, metalness: 0.78, envMapIntensity: 1.08
});
export const enemyHeliMat = new THREE.MeshStandardMaterial({
  map: heliPbr.map, normalMap: heliPbr.normalMap, normalScale: new THREE.Vector2(1.18, 1.18),
  roughnessMap: heliPbr.roughnessMap, metalnessMap: heliPbr.metalnessMap,
  roughness: 0.64, metalness: 0.78, envMapIntensity: 1.15
});
export const enemyTireMat = generateTireTreadMat();
export const enemyRubberMat = new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.92, metalness: 0.08 });
export const enemyCanopyMat = new THREE.MeshStandardMaterial({
  color: 0x14303e, roughness: 0.08, metalness: 0.72, envMapIntensity: 2.0,
  transparent: true, opacity: 0.56, depthWrite: false
});
export const enemyOpticMat = new THREE.MeshStandardMaterial({ color: 0x1a3842, emissive: 0xff2c1a, emissiveIntensity: 0.85, roughness: 0.12, metalness: 0.6, envMapIntensity: 1.8 });
export const enemyStripeMat = new THREE.MeshStandardMaterial({ color: 0xb22e22, roughness: 0.56, metalness: 0.25 });
export const enemyRotorBlurMat = new THREE.MeshBasicMaterial({ color: 0x16181a, transparent: true, opacity: 0.20, depthWrite: false, side: THREE.DoubleSide });
const enemyGlowMat  = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
export const enemyBoreMat  = new THREE.MeshBasicMaterial({ color: 0x060607 });
export const enemyWarnYellowMat = new THREE.MeshStandardMaterial({ color: 0xd6a828, roughness: 0.45, metalness: 0.22 });
export const enemyTailLightMat = new THREE.MeshStandardMaterial({ color: 0x4a0b0b, emissive: 0xff2418, emissiveIntensity: 1.35, roughness: 0.2 });
export const enemyGreenNavMat = new THREE.MeshStandardMaterial({ color: 0x0b3a18, emissive: 0x2cff66, emissiveIntensity: 1.8, roughness: 0.2 });
export const enemyPilotHelmetMat = new THREE.MeshStandardMaterial({ color: 0x262a28, roughness: 0.32, metalness: 0.38 });
export const enemyBrassBeltMat = new THREE.MeshStandardMaterial({ color: 0xb89642, roughness: 0.34, metalness: 0.82 });
export const hpBgMat       = new THREE.MeshBasicMaterial({ color: 0x101214, side: THREE.DoubleSide });

function generateHydraFaceMat() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3135'; ctx.fillRect(0, 0, 128, 128);
  const rings = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rings.push([Math.cos(a) * 24, Math.sin(a) * 24]);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    rings.push([Math.cos(a) * 46, Math.sin(a) * 46]);
  }
  rings.forEach(([ox, oy]) => {
    ctx.fillStyle = '#08090a';
    ctx.beginPath(); ctx.arc(64 + ox, 64 + oy, 8.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c6269'; ctx.lineWidth = 1.8;
    ctx.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.65 });
}
export const hydraFaceMat = generateHydraFaceMat();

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

// Shared continuous filleted steel track + 3D sculpted track shoes for enemy MBTs (same builder as HT-03!)
export const mbtTrackLoop = buildFilletedLoop([[-3.42, 0.14], [3.34, 0.14], [3.74, 0.74], [3.34, 1.12], [-3.38, 1.12], [-3.76, 0.70]], 0.20, 4);
export const mbtTrackBandGeo = buildContinuousTrackBandGeo(mbtTrackLoop.dense, 0.62, 0.075, 0.34);
export const mbtTrackShoeGeo = makeTrackShoeGeo();
export const MBT_SHOES_PER_SIDE = 42;
export const enemyShoeDummy = new THREE.Object3D();

// Procedural Charred / Blast-Scorched / Rust-Weathered PBR Wreck Materials (pre-built once -> 0ms shader hitch!)
function generateScorchedWreckMat(baseRgb, rustRgb, seed) {
  const sz = 512;
  const cA = document.createElement('canvas'); cA.width = cA.height = sz;
  const ctxA = cA.getContext('2d');
  const cR = document.createElement('canvas'); cR.width = cR.height = sz;
  const ctxR = cR.getContext('2d');
  const cE = document.createElement('canvas'); cE.width = cE.height = sz;
  const ctxE = cE.getContext('2d');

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

  const map = new THREE.CanvasTexture(cA); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1.8, 1.8);
  const rMap = new THREE.CanvasTexture(cR);
  rMap.wrapS = rMap.wrapT = THREE.RepeatWrapping; rMap.repeat.set(1.8, 1.8);
  const eMap = new THREE.CanvasTexture(cE); eMap.colorSpace = THREE.SRGBColorSpace;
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

const charredSets = new Map();
const twins = new Map();
// 인스턴스로 그리는 메쉬는 같은 값의 재질을 따로 쓴다. 한 재질을 두 방식이 나눠 쓰면 three 가 셰이더를 매번 다시 고른다.
const instanced = mat => { if (!twins.has(mat)) twins.set(mat, mat.clone()); return twins.get(mat); };
const charred = (hull, many) => { const key = hull.uuid + many; if (!charredSets.has(key)) charredSets.set(key, many ? [instanced(wreckMatDark), instanced(hull)] : [wreckMatDark, hull]); return charredSets.get(key); };
/** 잔해가 될 때 어두운 강철이 되는 부품의 재질. */
export const charsDark = m => m.userData.dark || m === enemyRubberMat || m === enemyTireMat || m === darkSteelMat || m === gunMetalMat || m === treadMat || m === trackBandMatL || m === trackBandMatR;

export function applyScorchedWreckMaterials(enemy) {
  const hullMat = enemy.kind === 'heavy' ? wreckMatHeavy : (enemy.kind === 'air' ? wreckMatAir : wreckMatLight);
  enemy.root.traverse(o => {
    if (o.userData && o.userData.isBlurDisk) { o.visible = false; return; }
    if (o.userData.shadowOnly) return;
    // 합친 메쉬는 어두운 강철 묶음과 장갑 묶음으로 나뉘어 있다.
    if (o.userData.charred) { o.material = charred(hullMat, Boolean(o.isInstancedMesh)); o.instanceColor = null; return; }
    if (o.isMesh && o.parent !== enemy.hpGroup) {
      const om = o.material;
      // Preserve multi-tone contrast: dark steel/gun/rubber parts get charred dark steel, armor gets weathered scorched hull
      if (charsDark(om)) {
        o.material = o.isInstancedMesh ? instanced(wreckMatDark) : wreckMatDark;
      } else {
        o.material = hullMat;
      }
    }
  });
}

export function detachAndFlingTurret(enemy, impulseDir, upwardBoost = 1.0) {
  if (!enemy.turretGrp || !enemy.turretGrp.parent) return;
  const turWorldPos = new THREE.Vector3();
  const turWorldQuat = new THREE.Quaternion();
  enemy.turretGrp.getWorldPosition(turWorldPos);
  enemy.turretGrp.getWorldQuaternion(turWorldQuat);
  enemy.turretGrp.parent.remove(enemy.turretGrp);
  enemy.turretGrp.position.copy(turWorldPos);
  enemy.turretGrp.quaternion.copy(turWorldQuat);
  scene.add(enemy.turretGrp);
  const isHeavy = enemy.kind === 'heavy';
  const randAng = Math.random() * Math.PI * 2;
  const horizSpd = (isHeavy ? 5.2 : 6.4) + Math.random() * 4.2;
  const vx = (impulseDir ? impulseDir.x * 4.5 : 0) + Math.cos(randAng) * horizSpd;
  const vz = (impulseDir ? impulseDir.z * 4.5 : 0) + Math.sin(randAng) * horizSpd;
  concreteDebris.push({
    mesh: enemy.turretGrp,
    vel: new THREE.Vector3(vx, ((isHeavy ? 8.4 : 7.0) + Math.random() * 3.8) * upwardBoost, vz),
    angVel: new THREE.Vector3((Math.random() - 0.5) * 6.5, (Math.random() < 0.5 ? -1 : 1) * (4.2 + Math.random() * 3.2), (Math.random() - 0.5) * 6.5),
    sizeY: 0.48, age: 0, life: 8.5
  });
}
export const enemySharedMuzzleLight = new THREE.PointLight(0xffaa44, 0, 18);
scene.add(enemySharedMuzzleLight);
let enemySharedMuzzleLightLife = 0;
Object.defineProperty(late, 'enemySharedMuzzleLightLife', { get: () => enemySharedMuzzleLightLife, set: v => { enemySharedMuzzleLightLife = v; }, enumerable: true });

export const CRUSHER_LEVEL = 3;
export const enemies = [];
late.enemies = enemies;
export const crushedWrecks = [];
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
let mainAutoFireCd = 0.6;
Object.defineProperty(late, 'mainAutoFireCd', { get: () => mainAutoFireCd, set: v => { mainAutoFireCd = v; }, enumerable: true });
let mainBarrelSeq = 0;
Object.defineProperty(late, 'mainBarrelSeq', { get: () => mainBarrelSeq, set: v => { mainBarrelSeq = v; }, enumerable: true });

export const FCS_SPECS = {
  main:    { minRange: 14, maxRange: 148, prefer: { heavy: 2.4, light: 1.1, air: 0.45 }, color: 0xff7b2e },
  agl:     { minRange: 8,  maxRange: 68,  prefer: { light: 2.2, heavy: 1.6, air: 0.12 }, color: 0xffd166, slewDeg: 115, cd: 0.55 },
  hmg:     { minRange: 8,  maxRange: 84,  prefer: { light: 2.3, heavy: 1.2, air: 1.35 }, color: 0x4cc9f0, slewDeg: 135, cd: 0.16 },
  cram:    { minRange: 8,  maxRange: 185, prefer: { air: 3.8,   light: 1.1, heavy: 0.55 }, color: 0x6df2ae, slewDeg: 265, cd: 0.058 },
  kashtan: { minRange: 10, maxRange: 205, prefer: { air: 3.4,   heavy: 1.4, light: 1.25 }, color: 0xc77dff, slewDeg: 215, cd: 0.11 },
  flamer:  { minRange: 4,  maxRange: 34,  prefer: { light: 3.1, heavy: 2.0, air: 0.05 }, color: 0xff5a1f, slewDeg: 155, cd: 0.052 }
};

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
weaponModules.forEach(mod => {
  const spec = FCS_SPECS[mod.userData.id];
  mod.userData.target = null;
  mod.userData.fireCd = 0.3 + Math.random() * 0.4;
  mod.userData.missileCd = 1.6 + Math.random() * 1.0;
  mod.userData.shotParity = 0;
  mod.userData.fcsLine = makeFcsLine(spec.color);
});
