import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { audio } from '../audio/index.js';
import { field } from '../field/hook.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';

// 앞쪽 모듈이 부르는 함수는 다리(late)에 올려 둔다.
Object.assign(late, { spawnSprite, spawnShockwave, spawnBreakRing });


// ============================================================
// 7. 3D BALLISTICS, SMOKE/SHOCKWAVE VFX & SHELL CASING PHYSICS
// ============================================================
function makeSoftParticleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.22)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
// Procedural 256x256 multi-lobed turbulent billowing cloud texture for battleship fireball & cordite smoke
function makeCloudPuffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  let s = 4219;
  const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 24; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = Math.pow(rnd(), 0.7) * 54;
    const cx = 128 + Math.cos(ang) * dist;
    const cy = 128 + Math.sin(ang) * dist;
    const r = 34 + rnd() * 52;
    const alpha = 0.20 + rnd() * 0.24;
    const shade = Math.round(215 + rnd() * 40);
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0.0, `rgba(${shade},${shade},${shade},${alpha})`);
    g.addColorStop(0.55, `rgba(${shade - 25},${shade - 25},${shade - 25},${alpha * 0.55})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}
export const softTex = makeSoftParticleTex();
export const cloudTex = makeCloudPuffTex();
export const brassCasingMat = new THREE.MeshStandardMaterial({ color: 0xd8a844, roughness: 0.26, metalness: 0.92 });
export const steelCasingMat = new THREE.MeshStandardMaterial({ color: 0x6c7278, roughness: 0.36, metalness: 0.88 });
export const casingGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
export const shockRingGeo = new THREE.RingGeometry(0.68, 1.0, 28);
export const blastDomeGeo = new THREE.SphereGeometry(1, 20, 14);

export const vfxParticles = [];
export const shockwaves = [];
export const projectiles = [];
export const shellCasings = [];
export const flameStreams = [];
export const groundFires = [];
export const MAX_GROUND_FIRES = 16;
let camShake = 0;
Object.defineProperty(late, 'camShake', { get: () => camShake, set: v => { camShake = v; }, enumerable: true });

// TODO(MediaRoom): 무기 이펙트(포구 화염, 착탄 폭발, 화염방사기, 연기 등)는 추후 미디어룸 프로젝트 파이프라인을 통해
// 플립북(Flipbook) 스프라이트 시트 및 전용 GLSL 셰이더 기반으로 고도화할 것. 현재는 프리뷰용 임시 파티클 구현.
const MAX_VFX_PARTICLES = 260;
// 지도는 late.takeSprite 로 쓰고 난 것을 다시 쓴다.
const newSprite = (map, color, opacity, additive) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
export function spawnSprite({ pos, vel, color, size0, size1, life, drag = 0.96, grav = 0, additive = false, opacity = 0.78, useCloud = false, rotVel = 0, peakSize = null, peakT = 0.28, delay = 0, wind = null, colorEnd = null }) {
  if (vfxParticles.length >= MAX_VFX_PARTICLES) {
    const old = vfxParticles.shift();
    scene.remove(old.sp);
    old.sp.material.dispose();
  }
  const sp = (late.takeSprite ?? newSprite)(useCloud ? cloudTex : softTex, color, delay > 0 ? 0 : opacity, additive);
  if (useCloud) sp.material.rotation = Math.random() * Math.PI * 2;
  sp.position.copy(pos);
  sp.scale.setScalar(size0);
  if (delay > 0) sp.visible = false;
  scene.add(sp);
  vfxParticles.push({
    sp, vel: vel.clone(), age: 0, life, size0, size1, drag, grav, opacity, rotVel,
    peakSize, peakT, delay,
    wind: wind ? wind.clone() : null,
    colorStart: colorEnd !== null ? new THREE.Color(color) : null,
    colorEnd: colorEnd !== null ? new THREE.Color(colorEnd) : null
  });
}

/** 지도의 땅은 평평하지 않다. 퍼지는 고리가 땅에 묻히지 않도록 둘레 땅 높이 위로 올린다(1.6m 까지). */
function overGround(pos, r1) {
  let top = pos.y;
  for (let i = 0; i < 8; i++) top = Math.max(top, field.land(pos.x + Math.cos(i * Math.PI / 4) * r1 * 0.5, pos.z + Math.sin(i * Math.PI / 4) * r1 * 0.5) + 0.15);
  return Math.min(top, pos.y + 1.6);
}

export function spawnShockwave({ pos, normal, color = 0xd8d2c6, r0 = 0.6, r1 = 8.5, life = 0.42, opacity = 0.55, vel = null }) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
  const m = new THREE.Mesh(shockRingGeo, mat);
  m.position.copy(pos);
  if (field.ready && normal.y > 0.9) m.position.y = overGround(pos, r1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  m.scale.setScalar(r0);
  scene.add(m);
  shockwaves.push({ mesh: m, age: 0, life, r0, r1, opacity, vel: vel ? vel.clone() : new THREE.Vector3() });
}

/** 부서질 때 땅에 퍼지는 고리. 시안 화면에만 남기고 지도 전투에서는 그리지 않는다(사용자 지시 2026-12-20). */
export function spawnBreakRing(ring) { if (!field.ready) spawnShockwave(ring); }

// Translucent 3D Wilson-cloud overpressure vapor dome seen in WWII battleship main-battery firing
export function spawnBlastDome({ pos, r0 = 0.9, r1 = 14.5, life = 0.28, opacity = 0.24, vel = null }) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xede8dc, transparent: true, opacity,
    depthWrite: false, side: THREE.FrontSide
  });
  const m = new THREE.Mesh(blastDomeGeo, mat);
  m.position.copy(pos);
  m.scale.setScalar(r0);
  scene.add(m);
  shockwaves.push({ mesh: m, age: 0, life, r0, r1, opacity, vel: vel ? vel.clone() : new THREE.Vector3() });
}

export function spawnShellCasing({ pos, vel, radius, length, mat = brassCasingMat, isHeavy = false }) {
  const m = new THREE.Mesh(casingGeo, mat);
  m.scale.set(radius, length, radius);
  m.position.copy(pos);
  m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  m.castShadow = isHeavy;
  scene.add(m);
  shellCasings.push({
    mesh: m, vel: vel.clone(),
    angVel: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18),
    radius, age: 0, life: isHeavy ? 6.0 : 4.2, bounced: false, isHeavy
  });
}

export function spawnImpactExplosion(pos, scale = 1.0) {
  audio.playImpactExplosion(scale);
  if (field.ready) field.shock?.(pos.x, pos.z, scale);
  camShake = Math.min(0.45, camShake + 0.14 * scale);
  const gy = sampleTerrainHeight(pos.x, pos.z);
  spawnBreakRing({ pos: new THREE.Vector3(pos.x, Math.max(gy + 0.12, pos.y * 0.15), pos.z), normal: new THREE.Vector3(0, 1, 0), color: 0xffb36b, r0: 0.8 * scale, r1: 11.5 * scale, life: 0.50, opacity: 0.65 });
  for (let i = 0; i < Math.max(4, Math.round(7 * scale)); i++) {
    spawnSprite({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.6 * scale, 0.5 + Math.random() * 1.3 * scale, (Math.random() - 0.5) * 1.6 * scale)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 6 * scale, 3 + Math.random() * 7 * scale, (Math.random() - 0.5) * 6 * scale),
      color: i % 2 === 0 ? 0xffaa33 : 0xff4b14,
      size0: 2.2 * scale, size1: 7.2 * scale, life: 0.50 + Math.random() * 0.30,
      drag: 0.92, grav: 1.5, additive: true, opacity: 0.92, useCloud: true, rotVel: (Math.random() - 0.5) * 2.2
    });
  }
  for (let i = 0; i < Math.max(5, Math.round(9 * scale)); i++) {
    spawnSprite({
      pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2 * scale, 0.6 + Math.random() * 1.6 * scale, (Math.random() - 0.5) * 2.2 * scale)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 4.5 * scale, 3.2 + Math.random() * 5.0 * scale, (Math.random() - 0.5) * 4.5 * scale),
      color: i % 3 === 0 ? 0x22201e : 0x484440,
      size0: 2.5 * scale, size1: 9.8 * scale, life: 1.9 + Math.random() * 1.2,
      drag: 0.95, grav: 0.8, additive: false, opacity: 0.70, useCloud: true, rotVel: (Math.random() - 0.5) * 1.1
    });
  }
  for (let i = 0; i < Math.max(5, Math.round(8 * scale)); i++) {
    spawnSprite({
      pos: pos.clone().add(new THREE.Vector3(0, 0.6, 0)),
      vel: new THREE.Vector3((Math.random() - 0.5) * 18 * scale, 7 + Math.random() * 14 * scale, (Math.random() - 0.5) * 18 * scale),
      color: 0xffd27a, size0: 0.38 * scale, size1: 0.08, life: 0.55 + Math.random() * 0.45,
      drag: 0.98, grav: -20, additive: true, opacity: 1.0
    });
  }
}
