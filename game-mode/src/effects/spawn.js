import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { audio } from '../audio/index.js';
import { field } from '../field/hook.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { ReusePool } from '../reuse-pool.js';

// 앞쪽 모듈이 부르는 함수는 다리(late)에 올려 둔다.
Object.assign(late, { spawnSprite });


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

export const vfxParticles = [];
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
// 6연장 로켓의 발사 연기와 공중폭발은 자기 칸을 쓴다. 다섯 문이 쉬지 않고 쏴도 다른 무기의 연기와 불꽃이 먼저 사라지지 않는다.
// 꼬리는 남는 칸만 쓴다. 발사 연기와 폭발을 위해 오래 남는 연기부터 줄인다.
const tailSmokeReserve = 185, tailFlameReserve = 112;
const MAX_ROCKET_PARTICLES = 360;
const CASINGS_PER_BATCH = 256; // 지도에서 재질과 그림자별로 예약한 수
const MAX_FLAME_STREAMS = 64; // 사거리 끝까지 0.6초 / 간격 0.052초면 한 문에 12줄기, 다섯 문에 60줄기
const owner = Symbol('effects');
let session;

// 수명이 짧은 효과를 뺄 때마다 splice의 반환 배열을 만들지 않고, 발사 순서는 지킨다.
function removeAt(list, index) {
  if (index === 0) { list.shift(); return; }
  for (let i = index + 1; i < list.length; i++) list[i - 1] = list[i];
  list.pop();
}

function register(run, object) {
  object.visible = false;
  run.stock.push(object); // add 도중 취소되어도 이번 준비분만 정리한다
  scene.add(object);
  return object;
}

function prepareSprite(run) {
  // 시험실과 parts=1은 개별 Sprite의 외형을 유지한다.
  const sp = run.layer ? run.layer.create() : register(run,
    new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, transparent: true, depthWrite: false })));
  if (run.layer) {
    run.sprites.push(sp);
    run.layer.add(sp, false);
  }
  return { [owner]: run, pool: null, trailRank: 0, sp, vel: new THREE.Vector3(), drift: new THREE.Vector3(),
    from: new THREE.Color(), to: new THREE.Color(), wind: null, colorStart: null, colorEnd: null,
    age: 0, life: 0, size0: 0, size1: 0, drag: 0, grav: 0, opacity: 0, rotVel: 0, peakSize: null, peakT: 0, delay: 0 };
}

function prepareCasings(run, mat, isHeavy) {
  return new ReusePool(CASINGS_PER_BATCH, () => {
    // 묶음은 처음 등록한 재질과 그림자를 기억한다. 발사할 때 둘을 바꾸지 않는다.
    const mesh = new THREE.Mesh(casingGeo, mat);
    mesh.castShadow = isHeavy;
    register(run, mesh);
    return { [owner]: run, mesh, isHeavy, vel: new THREE.Vector3(), angVel: new THREE.Vector3(), radius: 0, age: 0, life: 0, bounced: false, rest: 0 };
  }, oldest => releaseCasingAt(shellCasings.indexOf(oldest)));
}

function clearEffects(run) {
  if (!run) return;
  for (let i = vfxParticles.length - 1; i >= 0; i--) if (vfxParticles[i][owner] === run) releaseSpriteAt(i);
  for (let i = shellCasings.length - 1; i >= 0; i--) if (shellCasings[i][owner] === run) releaseCasingAt(i);
  for (let i = flameStreams.length - 1; i >= 0; i--) if (flameStreams[i][owner] === run) releaseFlameAt(i);
  for (let i = groundFires.length - 1; i >= 0; i--) if (groundFires[i][owner] === run) releaseFireAt(i);
}

/** 전투를 잠시 접을 때 남은 파티클·탄피·화염·바닥 불씨를 풀로 돌려보낸다. 준비한 풀은 그대로 둔다. */
export function clearBattleEffects() {
  clearEffects(session);
}

function finishEffects(run) {
  if (session === run) session = undefined;
  clearEffects(run);
  for (const sprite of run.sprites) run.layer.remove(sprite);
  run.sprites.length = 0;
  for (const object of run.stock) {
    scene.remove(object);
    if (object.isSprite) {
      object.material.map = null;
      object.material.dispose();
    }
  }
  run.stock.length = 0;
  run.bins.clear();
  run.layer = run.particles = run.rockets = run.streams = run.fires = run.impact = null;
}

// 임시 전투 중단과 복귀는 등록한 자리를 그대로 쓴다. 지도를 닫거나 준비에 실패할 때만 해제한다.
export function prepareBattleEffects(sprites, apart = false) {
  const run = { layer: apart ? null : sprites, sprites: [], stock: [], bins: new Map(), casings: 0, peakCasings: 0 };
  try {
    const spriteStock = size => {
      const pool = new ReusePool(size, () => prepareSprite(run), oldest => releaseSpriteAt(vfxParticles.indexOf(oldest)));
      for (const particle of pool.items) particle.pool = pool;
      return pool;
    };
    run.particles = spriteStock(MAX_VFX_PARTICLES);
    run.rockets = spriteStock(MAX_ROCKET_PARTICLES);
    for (const mat of [brassCasingMat, steelCasingMat]) {
      run.bins.set(mat, [prepareCasings(run, mat, false), prepareCasings(run, mat, true)]);
    }
    run.streams = new ReusePool(MAX_FLAME_STREAMS, () => ({
      [owner]: run, target: null, from: new THREE.Vector3(), pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0, life: 0, emitAcc: 0,
      emitPos: new THREE.Vector3(), emitVel: new THREE.Vector3(), offset: new THREE.Vector3(),
    }), oldest => releaseFlameAt(flameStreams.indexOf(oldest)));
    run.fires = new ReusePool(MAX_GROUND_FIRES, () => ({
      [owner]: run, x: 0, y: 0, z: 0, floor: 0, life: 0, acc: 0, dmgAcc: 0, emitPos: new THREE.Vector3(), emitVel: new THREE.Vector3(),
    }), oldest => releaseFireAt(groundFires.indexOf(oldest)));
    run.impact = new ReusePool(1, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3() }));
  } catch (error) {
    finishEffects(run);
    throw error;
  }
  session = run;
  return () => finishEffects(run);
}

function counts(pool) {
  const stats = pool.counts();
  return { ...stats, capacity: stats.size, free: stats.size - stats.active };
}

export function effectPoolCounts() {
  if (!session) return;
  const casings = { size: 0, active: 0, peak: session.peakCasings, acquire: 0, release: 0, overflow: 0, capacity: 0, free: 0 };
  for (const groups of session.bins.values()) for (const pool of groups) {
    const stats = counts(pool);
    for (const key of ['size', 'active', 'acquire', 'release', 'overflow', 'capacity', 'free']) casings[key] += stats[key];
  }
  return { sprites: counts(session.particles), rocketSprites: counts(session.rockets), casings, flameStreams: counts(session.streams),
    groundFires: counts(session.fires), impact: counts(session.impact) };
}

function stopSprite(p) {
  const run = p[owner];
  p.sp.visible = false;
  if (run.layer) {
    run.layer.stop(p.sp);
    p.sp.vel = undefined;
    p.sp.material.map = null;
  }
  p.wind = p.colorStart = p.colorEnd = null;
  p.trailRank = 0;
}
export function releaseSpriteAt(index) {
  const p = vfxParticles[index];
  stopSprite(p);
  removeAt(vfxParticles, index);
  p.pool.release(p);
}

/** 새 입자부터 갱신하고, 남는 입자의 발사 순서와 사라지는 입자의 반납 순서를 지킨다. */
export function sweepSprites(advance, dt) {
  const list = vfxParticles;
  let i = list.length - 1, to = list.length;
  try {
    for (; i >= 0; i--) {
      const p = list[i];
      if (advance(p, dt)) {
        if (--to !== i) list[to] = p;
      } else {
        stopSprite(p);
        p.pool.release(p);
      }
    }
  } finally {
    const first = i + 1;
    if (to !== first) {
      list.copyWithin(first, to);
      list.length -= to - first;
    }
  }
}

export function releaseCasingAt(index) {
  const c = shellCasings[index], run = c[owner];
  c.mesh.visible = false;
  removeAt(shellCasings, index);
  run.bins.get(c.mesh.material)[Number(c.isHeavy)].release(c);
  run.casings--;
}

export function takeFlame() {
  const fs = session.streams.dequeue();
  fs.age = fs.emitAcc = 0;
  return fs;
}

export function releaseFlameAt(index) {
  const fs = flameStreams[index];
  removeAt(flameStreams, index);
  fs.target = null;
  fs[owner].streams.release(fs);
}

/** 불꽃은 닿은 높이 `y` 에 피우고, 층은 그 밑의 바닥 `floor` 로 가린다. */
export function igniteGround(x, y, z, floor = y) {
  const fire = session.fires.dequeue();
  fire.x = x; fire.y = y; fire.z = z; fire.floor = floor;
  fire.life = 2.6 + Math.random() * 1.1;
  fire.acc = fire.dmgAcc = 0;
  groundFires.push(fire);
}

export function releaseFireAt(index) {
  const fire = groundFires[index];
  removeAt(groundFires, index);
  fire[owner].fires.release(fire);
}

// 예약분까지 찬 순간에만 찾는다. 연기부터 양보하고 같은 종류에서는 먼저 생긴 순서를 따른다.
function yieldTrail(pool) {
  let flame = -1;
  for (let i = 0; i < vfxParticles.length; i++) {
    const p = vfxParticles[i];
    if (p.pool !== pool || !p.trailRank) continue;
    if (p.trailRank === 2) return releaseSpriteAt(i);
    if (flame === -1) flame = i;
  }
  if (flame !== -1) releaseSpriteAt(flame);
}

export function spawnSprite({ pos, vel, color, size0, size1, life, drag = 0.96, grav = 0, additive = false, opacity = 0.78, useCloud = false, rotVel = 0, peakSize = null, peakT = 0.28, delay = 0, wind = null, colorEnd = null, rocket = false, rocketTrail = false }) {
  if (field.smokeless) return;
  const map = useCloud ? cloudTex : softTex, alpha = delay > 0 ? 0 : opacity;
  const pool = rocket || rocketTrail ? session.rockets : session.particles;
  if (rocketTrail && pool.items.length - pool.active <= (useCloud ? tailSmokeReserve : tailFlameReserve)) return;
  if (rocket && !rocketTrail && pool.active === pool.items.length) yieldTrail(pool);
  const p = pool.dequeue(), sp = p.sp;
  p.trailRank = rocketTrail ? (useCloud ? 2 : 1) : 0;
  if (session.layer) {
    session.layer.start(sp, map, color, alpha, additive);
    sp.vel = p.vel; // 지도는 불꽃을 날아가는 쪽으로 뾰족하게 그린다
  } else {
    // 기존 개별 Sprite와 SpriteMaterial의 UUID가 각각 소비하던 난수 네 번을 지킨다.
    if (field.seeded && !rocketTrail) for (let i = 0; i < 8; i++) Math.random();
    sp.material.map = map;
    sp.material.color.set(color);
    sp.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    sp.material.opacity = alpha;
    sp.material.rotation = 0;
  }
  p.vel.copy(vel);
  p.wind = wind ? p.drift.copy(wind) : null;
  p.colorStart = colorEnd !== null ? p.from.set(color) : null;
  p.colorEnd = colorEnd !== null ? p.to.set(colorEnd) : null;
  if (useCloud) sp.material.rotation = rocketTrail ? Math.atan2(vel.z, vel.x) : Math.random() * Math.PI * 2;
  sp.position.copy(pos);
  sp.scale.setScalar(size0);
  sp.visible = delay <= 0;
  p.age = 0; p.life = life; p.size0 = size0; p.size1 = size1;
  p.drag = drag; p.grav = grav; p.opacity = opacity; p.rotVel = rotVel;
  p.peakSize = peakSize; p.peakT = peakT; p.delay = delay;
  vfxParticles.push(p);
}

export function spawnShellCasing({ pos, vel, radius, length, mat = brassCasingMat, isHeavy = false }) {
  const pool = session.bins.get(mat)?.[Number(isHeavy)];
  if (!pool) throw new Error('준비하지 않은 탄피 재질입니다.');
  const c = pool.dequeue(), m = c.mesh;
  session.peakCasings = Math.max(session.peakCasings, ++session.casings);
  // three r187의 Mesh가 UUID에 쓰던 네 번을 보전해 같은 씨앗으로 같은 궤적을 만든다.
  if (field.seeded) for (let i = 0; i < 4; i++) Math.random();
  m.scale.set(radius, length, radius);
  m.position.copy(pos);
  m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
  m.visible = true;
  c.vel.copy(vel);
  c.angVel.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 18);
  c.radius = radius; c.age = 0; c.life = isHeavy ? 6.0 : 4.2; c.bounced = false; c.rest = 0;
  shellCasings.push(c);
}

/** `silent` 이면 소리는 부르는 쪽이 낸다. */
export function spawnImpactExplosion(pos, scale = 1.0, silent = false) {
  if (!silent) audio.playImpactExplosion(scale);
  if (field.ready) field.shock?.(pos.x, pos.z, scale);
  camShake = Math.min(0.45, camShake + 0.14 * scale);
  if (field.ready) { field.blast(pos, scale); return; } // 지도 전투: 맞은 면에서 뻗는 불길(battle/flames.js)
  const gy = sampleTerrainHeight(pos.x, pos.z);
  const pool = session.impact, work = pool.dequeue();
  try { makeImpact(pos, scale, work); }
  finally { pool.release(work); }
}

function makeImpact(pos, scale, { pos: impactOrigin, vel: impactVelocity }) {
  // 불꽃은 작은 덩이 여럿이 저마다 다른 쪽과 빠르기로 튀어 오르고, 연기는 불꽃이 줄어든 뒤 그 위에서 피어오른다.
  // 큰 불꽃 한 덩이의 가운데를 검은 연기가 덮으면 가장자리만 남아 둥근 고리로 보인다.
  const jets = Math.max(6, Math.round(13 * scale)), turn = Math.random() * 6.28;
  for (let i = 0; i < jets; i++) {
    const a = turn + i * 2.4, up = Math.random(), out = (1 - up * 0.75) * (2 + Math.random() * 9) * scale, big = (0.45 + Math.random() * 0.75) * scale;
    spawnSprite({
      pos: impactOrigin.set(Math.cos(a) * 0.5 * scale, 0.5 + up * 1.4 * scale, Math.sin(a) * 0.5 * scale).add(pos),
      vel: impactVelocity.set(Math.cos(a) * out, (3 + up * 15) * scale, Math.sin(a) * out),
      color: i % 3 === 0 ? 0xffd08a : i % 3 === 1 ? 0xff8a2a : 0xff4b14,
      size0: 1.1 * big, size1: 1.2 * big, peakSize: 3.3 * big, peakT: 0.35, life: 0.20 + Math.random() * 0.24,
      drag: 0.90, grav: -4, additive: true, opacity: 0.95, useCloud: true, rotVel: (Math.random() - 0.5) * 5
    });
  }
  for (let i = 0; i < Math.max(5, Math.round(10 * scale)); i++) {
    const a = turn + i * 2.4, big = (0.6 + Math.random() * 0.7) * scale, r = Math.random() * 1.8 * scale;
    spawnSprite({
      pos: impactOrigin.set(Math.cos(a) * r, 1.0 + Math.random() * 3.2 * scale, Math.sin(a) * r).add(pos),
      vel: impactVelocity.set(Math.cos(a) * (0.6 + Math.random() * 2.6) * scale, (2.2 + Math.random() * 5.2) * scale, Math.sin(a) * (0.6 + Math.random() * 2.6) * scale),
      color: i % 3 === 0 ? 0x22201e : 0x484440,
      size0: 1.5 * big, size1: 7.5 * big, life: 1.5 + Math.random() * 1.3, delay: 0.16 + Math.random() * 0.22,
      drag: 0.95, grav: 0.8, additive: false, opacity: 0.62, useCloud: true, rotVel: (Math.random() - 0.5) * 1.1
    });
  }
  for (let i = 0; i < Math.max(5, Math.round(8 * scale)); i++) {
    spawnSprite({
      pos: impactOrigin.set(0, 0.6, 0).add(pos),
      vel: impactVelocity.set((Math.random() - 0.5) * 18 * scale, 7 + Math.random() * 14 * scale, (Math.random() - 0.5) * 18 * scale),
      color: 0xffd27a, size0: 0.38 * scale, size1: 0.08, life: 0.55 + Math.random() * 0.45,
      drag: 0.98, grav: -20, additive: true, opacity: 1.0
    });
  }
}
