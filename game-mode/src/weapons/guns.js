import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { after, field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { barrels, muzzleFlashes, podTubeCells, rightMissilePod, turretYaw } from '../tank/hull.js';
import { brassCasingMat, projectiles, spawnBlastDome, spawnShellCasing, spawnShockwave, spawnSprite } from '../effects/spawn.js';


// Per-weapon Rules of Engagement (ROE): 'ground' | 'air' | 'both'
export const weaponTargetModes = {
  main: 'both',
  pod: 'both',
  kashtan: 'both',
  cram: 'both',
  hmg: 'both',
  agl: 'ground',
  flamer: 'ground'
};
export function matchesTargetMode(mode, enemy) {
  if (!enemy) return false;
  if (mode === 'ground') return enemy.kind !== 'air';
  if (mode === 'air') return enemy.kind === 'air';
  return true;
}

// 종류마다 모양을 한 번 만들고 탄마다 같은 지오메트리와 재질을 나눠 쓴다.
const shapes = new Map();
export function projectileShape(kind) {
  if (shapes.has(kind)) return shapes.get(kind);
  const grp = new THREE.Group();
  if (kind === 'main') {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.085, 2.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff6b8 })
    );
    core.rotation.x = Math.PI / 2;
    grp.add(core);
    const tracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.025, 5.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd22b, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    tracer.rotation.x = Math.PI / 2; tracer.position.z = -1.6;
    grp.add(tracer);
  } else if (kind === 'enemyShell') {
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.065, 1.7, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff0a0 })
    );
    core.rotation.x = Math.PI / 2;
    grp.add(core);
    const tracer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.10, 0.02, 3.8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffc824, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    tracer.rotation.x = Math.PI / 2; tracer.position.z = -1.1;
    grp.add(tracer);
  } else if (kind === 'grenade') {
    const gMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff8c2b }));
    grp.add(gMesh);
  } else if (kind === 'podMissile') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.48, 8), new THREE.MeshStandardMaterial({ color: 0xbfc4c0, roughness: 0.45, metalness: 0.55 }));
    body.rotation.x = Math.PI / 2; grp.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.36, 8), new THREE.MeshStandardMaterial({ color: 0x9c482c, roughness: 0.4, metalness: 0.5 }));
    nose.rotation.x = Math.PI / 2; nose.position.z = 0.92; grp.add(nose);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.65, 8), new THREE.MeshBasicMaterial({ color: 0xffb838, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false }));
    tail.rotation.x = -Math.PI / 2; tail.position.z = -1.42; grp.add(tail);
  } else if (kind === 'missile' || kind === 'enemyRocket') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.05, 6), new THREE.MeshBasicMaterial({ color: 0xd8dad6 }));
    body.rotation.x = Math.PI / 2; grp.add(body);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.05, 6), new THREE.MeshBasicMaterial({ color: kind === 'enemyRocket' ? 0xff7722 : 0xffaa33, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    tail.rotation.x = -Math.PI / 2; tail.position.z = -0.88; grp.add(tail);
  } else if (kind === 'enemyTracer') {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.1, 6), new THREE.MeshBasicMaterial({ color: 0xff7043 }));
    tr.rotation.x = Math.PI / 2; grp.add(tr);
  } else {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.2, 6), new THREE.MeshBasicMaterial({ color: 0xffb84d }));
    tr.rotation.x = Math.PI / 2; grp.add(tr);
  }
  shapes.set(kind, grp);
  return grp;
}

export function spawnProjectile({ pos, vel, kind = 'main', fromEnemy = false, homingTarget = null, targetMode = 'both' }) {
  const grp = projectileShape(kind).clone();
  grp.position.copy(pos);
  scene.add(grp);
  const grav = kind === 'podMissile' ? 0
    : (kind === 'grenade' ? -18
    : (kind === 'main' ? -11.5
    : (kind === 'enemyShell' ? -9.8
    : (kind === 'missile' ? 2.5
    : (kind === 'enemyRocket' ? -1.8 : -2.5)))));
  const maxLife = kind === 'podMissile' ? 4.8
    : ((kind === 'main' || kind === 'enemyShell') ? 2.85
    : (kind === 'grenade' ? 2.4
    : ((kind === 'missile' || kind === 'enemyRocket') ? 2.1 : 1.1)));
  if (field.ready) field.onShot(kind, fromEnemy);
  projectiles.push({ grp, vel: vel.clone(), kind, fromEnemy, age: 0, grav, maxLife, homingTarget, targetMode, prevTargetDist: null, speed: vel.length() });
}

// WWII Battleship Main-Battery Style Multi-Stage Muzzle Blast Animation
export function fireMainBarrel(i) {
  barrels[i].recoil = 1.0;
  barrels[i].smokeTimer = 0;
  muzzleFlashes[i].life = 1.0;
  muzzleFlashes[i].age = 0.0001;
  if (field.ready) field.fireShake(i); // 지도 전투: 세 문이 저마다 다르게 흔든다(battle/recoil.js)
  else {
    late.hullRock = Math.min(0.078, late.hullRock + 0.028);
    late.camShake = Math.min(0.48, late.camShake + 0.18);
  }
  audio.playCannonBlast(i);
  audio.playShellWhoosh(0.08);

  const muzzlePos = new THREE.Vector3(0, 0, 7.98).applyMatrix4(barrels[i].grp.matrixWorld);
  const muzzleDir = new THREE.Vector3(0, 0, 1).transformDirection(barrels[i].grp.matrixWorld).normalize();
  const rightDir = new THREE.Vector3(1, 0, 0).transformDirection(barrels[i].grp.matrixWorld).normalize();
  const upDir = new THREE.Vector3(0, 1, 0).transformDirection(barrels[i].grp.matrixWorld).normalize();

  // 1. Wilson-cloud 3D overpressure vapor dome + concentric muzzle shock rings
  spawnBlastDome({ pos: muzzlePos.clone().addScaledVector(muzzleDir, 2.2), r0: 0.9, r1: 14.5, life: 0.28, opacity: 0.24, vel: muzzleDir.clone().multiplyScalar(14) });
  spawnShockwave({ pos: muzzlePos.clone().addScaledVector(muzzleDir, 1.0), normal: muzzleDir, color: 0xffe8cc, r0: 0.85, r1: 9.2, life: 0.34, opacity: 0.62, vel: muzzleDir.clone().multiplyScalar(18) });
  spawnShockwave({ pos: muzzlePos.clone().addScaledVector(muzzleDir, 0.2), normal: muzzleDir, color: 0xc4beb4, r0: 0.65, r1: 6.2, life: 0.46, opacity: 0.40, vel: muzzleDir.clone().multiplyScalar(-6) });

  // 2. 3-stage muzzle flame (50% compact scale): small ignition -> overpressure bloom -> pressure & wind collapse
  const blastWind = muzzleDir.clone().multiplyScalar(-4.5)
    .addScaledVector(rightDir, 3.2)
    .addScaledVector(upDir, 2.2);
  for (let f = 0; f < 18; f++) {
    const tFrac = f / 17;
    const fwdDist = 0.15 + tFrac * 1.2 + Math.random() * 0.22;
    const latSpread = (0.10 + tFrac * 0.42) * (Math.random() - 0.5);
    const vSpread = (0.08 + tFrac * 0.35) * (Math.random() - 0.45);
    const pPos = muzzlePos.clone()
      .addScaledVector(muzzleDir, fwdDist)
      .addScaledVector(rightDir, latSpread)
      .addScaledVector(upDir, vSpread);
    const pVel = muzzleDir.clone().multiplyScalar(8 + (1 - tFrac) * 9 + Math.random() * 3)
      .addScaledVector(rightDir, latSpread * 3.2 + (Math.random() - 0.5) * 1.4)
      .addScaledVector(upDir, vSpread * 2.6 + 0.5);
    const isCore = f < 5;
    const colStart = isCore ? 0xfff5d6 : (f < 12 ? 0xffae34 : 0xf06414);
    const colEnd   = isCore ? 0xff7b1c : (f < 12 ? 0xd93c0a : 0x8f1e06);
    spawnSprite({
      pos: pPos, vel: pVel, color: colStart, colorEnd: colEnd,
      size0: isCore ? 0.28 : (0.32 + tFrac * 0.28),
      peakSize: isCore ? (1.8 + Math.random() * 0.55) : (2.2 + tFrac * 1.2 + Math.random() * 0.6),
      size1: isCore ? 0.22 : (0.28 + Math.random() * 0.3),
      peakT: isCore ? 0.24 : (0.28 + Math.random() * 0.08),
      delay: tFrac * 0.05,
      life: isCore ? (0.34 + Math.random() * 0.10) : (0.45 + Math.random() * 0.18),
      drag: 0.84, grav: 0.9, additive: true,
      opacity: isCore ? 0.96 : 0.86,
      useCloud: true, rotVel: (Math.random() - 0.5) * 3.6,
      wind: blastWind
    });
  }

  // 3. Colossal rolling burnt-amber / ochre -> dark-charcoal naval cordite smoke bank
  const corditePalette = [0xd4d6d8, 0xb0b3b6, 0x888b8e, 0x626568, 0x444648];
  for (let s = 0; s < 26; s++) {
    const tFrac = s / 25;
    const fwdOff = 0.8 + tFrac * 11.5 + (Math.random() - 0.5) * 2.2;
    const rad = 1.0 + tFrac * 3.6;
    const ang = Math.random() * Math.PI * 2;
    const pPos = muzzlePos.clone()
      .addScaledVector(muzzleDir, fwdOff)
      .addScaledVector(rightDir, Math.cos(ang) * rad * 0.75)
      .addScaledVector(upDir, Math.sin(ang) * rad * 0.65);
    const pVel = muzzleDir.clone().multiplyScalar(4.5 + Math.random() * 14)
      .addScaledVector(rightDir, Math.cos(ang) * (2.5 + Math.random() * 6.5))
      .addScaledVector(upDir, Math.sin(ang) * (2.0 + Math.random() * 4.5) + 1.4);
    const col = corditePalette[Math.min(corditePalette.length - 1, Math.floor((tFrac * 0.6 + Math.random() * 0.4) * corditePalette.length))];
    spawnSprite({
      pos: pPos, vel: pVel, color: col,
      size0: 2.2 + Math.random() * 1.8,
      size1: 8.8 + Math.random() * 5.8,
      life: 2.2 + Math.random() * 2.0,
      drag: 0.91, grav: 0.95, additive: false,
      opacity: 0.62 + Math.random() * 0.16,
      useCloud: true, rotVel: (Math.random() - 0.5) * 1.3
    });
  }

  // 4. Air-push blast backwash curling backward over barrels & turret front
  for (let b = 0; b < 11; b++) {
    const sideSign = (b % 2 === 0 ? 1 : -1) * (2.6 + Math.random() * 5.2);
    const v = muzzleDir.clone().multiplyScalar(-(8 + Math.random() * 11))
      .addScaledVector(rightDir, sideSign)
      .addScaledVector(upDir, (Math.random() - 0.15) * 4.2);
    spawnSprite({
      pos: muzzlePos.clone().addScaledVector(muzzleDir, -0.4),
      vel: v, color: b < 4 ? 0xa6a8aa : 0x6c6e70,
      size0: 1.4, size1: 5.8, life: 1.15 + Math.random() * 0.8,
      drag: 0.89, grav: 0.65, additive: false, opacity: 0.46,
      useCloud: true, rotVel: (Math.random() - 0.5) * 1.8
    });
  }

  // 5. Ground blast-pressure depression fan + 18-puff radial asphalt dust blowout
  const groundPos = new THREE.Vector3(muzzlePos.x, 0.12, muzzlePos.z).addScaledVector(muzzleDir, 3.2);
  groundPos.y = field.ready ? field.height(groundPos.x, groundPos.z, muzzlePos.y) + 0.12 : 0.12;
  spawnShockwave({ pos: groundPos, normal: new THREE.Vector3(0, 1, 0), color: 0xb8aa98, r0: 1.4, r1: 16.5, life: 0.65, opacity: 0.52 });
  for (let d = 0; d < 18; d++) {
    const ang = (d / 18) * Math.PI * 2 + Math.random() * 0.25;
    const spd = 8 + Math.random() * 11;
    spawnSprite({
      pos: groundPos.clone().add(new THREE.Vector3(Math.cos(ang) * 1.6, 0.3, Math.sin(ang) * 1.6)),
      vel: new THREE.Vector3(Math.cos(ang) * spd, 1.4 + Math.random() * 2.8, Math.sin(ang) * spd),
      color: 0x6e665a, size0: 1.8, size1: 7.2, life: 1.4 + Math.random() * 0.9,
      drag: 0.92, grav: 0.55, additive: false, opacity: 0.48,
      useCloud: true, rotVel: (Math.random() - 0.5) * 1.6
    });
  }

  // 6. 24 burning unburnt-propellant cordite embers streaming downrange
  for (let e = 0; e < 24; e++) {
    const eVel = muzzleDir.clone().multiplyScalar(18 + Math.random() * 34)
      .addScaledVector(rightDir, (Math.random() - 0.5) * 14)
      .addScaledVector(upDir, (Math.random() - 0.35) * 11);
    spawnSprite({
      pos: muzzlePos.clone().addScaledVector(muzzleDir, 0.8 + Math.random() * 2.5),
      vel: eVel, color: e % 3 === 0 ? 0xfff0b8 : 0xff9a36,
      size0: 0.34 + Math.random() * 0.22, size1: 0.06,
      life: 0.45 + Math.random() * 0.55, drag: 0.97, grav: -16, additive: true, opacity: 1.0
    });
  }

  // 7. Launch flying fiery-tail heavy artillery shell
  spawnProjectile({ pos: muzzlePos.clone().addScaledVector(muzzleDir, 1.0), vel: muzzleDir.clone().multiplyScalar(78), kind: 'main' });

  // 8. Open rear turret ejection hatch & eject huge hot brass artillery shell casing BACKWARD & UPWARD
  if (late.hatchOpenTimer <= 0.02) audio.playHatchSound(true);
  late.hatchOpenTimer = Math.max(late.hatchOpenTimer, 0.92);
  after(210, () => {
    const chuteWorld = new THREE.Vector3((i - 1) * 0.56, 2.08, -6.18).applyMatrix4(turretYaw.matrixWorld);
    const backDir = new THREE.Vector3(0, 0, -1).transformDirection(turretYaw.matrixWorld).normalize();
    const sideDir = new THREE.Vector3(1, 0, 0).transformDirection(turretYaw.matrixWorld).normalize();
    const ejVel = backDir.multiplyScalar(6.2 + Math.random() * 2.0)
      .addScaledVector(sideDir, (i - 1) * 1.1 + (Math.random() - 0.5) * 0.7)
      .add(new THREE.Vector3(0, 4.4 + Math.random() * 1.4, 0));
    spawnShellCasing({ pos: chuteWorld, vel: ejVel, radius: 0.14, length: 0.86, mat: brassCasingMat, isHeavy: true });
    for (let k = 0; k < 4; k++) {
      spawnSprite({
        pos: chuteWorld.clone(),
        vel: ejVel.clone().multiplyScalar(0.35).add(new THREE.Vector3(0, 1.5, 0)),
        color: 0x7c7a76, size0: 0.65, size1: 2.6, life: 1.05, drag: 0.92, grav: 1.0, opacity: 0.44,
        useCloud: true, rotVel: (Math.random() - 0.5) * 1.4
      });
    }
  });
}

export function fireSalvo() {
  [0, 1, 2].forEach((i) => {
    after(i * 220, () => fireMainBarrel(i));
  });
}

// Turret-integrated 4-cell Side Missile Pod (independent Q trigger, 4-charge continuous gauge, forward 70% arc homing)
export const POD_MAX_GAUGE = 4.0;
export const POD_RECHARGE_RATE = 0.36; // ~2.78s per 1 missile recharge
let podMissileGauge = 4.0;
Object.defineProperty(late, 'podMissileGauge', { get: () => podMissileGauge, set: v => { podMissileGauge = v; }, enumerable: true });
let podFireLock = 0;
Object.defineProperty(late, 'podFireLock', { get: () => podFireLock, set: v => { podFireLock = v; }, enumerable: true });
let podTubeCursor = 0;
let podRecoilPitch = 0;
Object.defineProperty(late, 'podRecoilPitch', { get: () => podRecoilPitch, set: v => { podRecoilPitch = v; }, enumerable: true });
const podBtnEl = document.getElementById('btn-fire-pod');
const podSegEls = [0, 1, 2, 3].map(i => document.getElementById('pod-seg-' + i));

export function updatePodGaugeUI() {
  const ready = Math.floor(podMissileGauge + 1e-6);
  if (podBtnEl) {
    podBtnEl.textContent = `측면 미사일 포드 발사 (Q) · ${ready}/4`;
    podBtnEl.style.opacity = ready > 0 ? '1' : '0.52';
  }
  for (let i = 0; i < 4; i++) {
    const fill = THREE.MathUtils.clamp(podMissileGauge - i, 0, 1);
    const seg = podSegEls[i];
    if (seg) {
      seg.style.width = `${(fill * 100).toFixed(1)}%`;
      seg.style.background = fill >= 0.999 ? '#ff9f43' : '#58a6ff';
    }
    if (podTubeCells[i] && podTubeCells[i].nose) {
      podTubeCells[i].nose.visible = i < ready;
    }
  }
}
updatePodGaugeUI();

function pickPodMissileTarget(turretPos, turretFwd) {
  // Forward 70% of the 180-degree front hemisphere => +/-63 deg cone (cos(63 deg) ~= 0.454)
  const fwdXZ = new THREE.Vector2(turretFwd.x, turretFwd.z).normalize();
  const targetCounts = new Map();
  for (let pi = 0; pi < projectiles.length; pi++) {
    const pr = projectiles[pi];
    if (pr.kind === 'podMissile' && pr.homingTarget && pr.homingTarget.alive) {
      targetCounts.set(pr.homingTarget.id, (targetCounts.get(pr.homingTarget.id) || 0) + 1);
    }
  }
  let best = null, bestScore = -1e9;
  for (let i = 0; i < late.enemies.length; i++) {
    const en = late.enemies[i];
    if (!en.alive || !en.root.visible) continue;
    if (!matchesTargetMode(weaponTargetModes.pod, en)) continue;
    if (field.ready && !field.sees(en)) continue;
    const dx = en.root.position.x - turretPos.x;
    const dz = en.root.position.z - turretPos.z;
    const dist = Math.hypot(dx, dz);
    const maxR = en.isJet ? 225 : 165;
    if (dist < 8 || dist > maxR) continue;
    const dot = (dx * fwdXZ.x + dz * fwdXZ.y) / dist;
    if (dot < 0.454) continue; // Outside forward 70% homing arc
    const already = targetCounts.get(en.id) || 0;
    const kindBonus = en.isJet ? 1.85 : (en.kind === 'heavy' ? 1.25 : (en.kind === 'air' ? 1.2 : 1.0));
    const score = (dot * 2.2 + (1 - dist / maxR) * 1.4) * kindBonus - already * 0.85;
    if (score > bestScore) { bestScore = score; best = en; }
  }
  return best;
}

export function fireTurretMissilePod() {
  if (podFireLock > 0 || podMissileGauge < 1.0) return false;
  podMissileGauge = Math.max(0, podMissileGauge - 1.0);
  podFireLock = 0.14;
  podRecoilPitch = 0.085;

  rightMissilePod.updateWorldMatrix(true, false);
  turretYaw.updateWorldMatrix(true, false);
  const cell = podTubeCells[podTubeCursor % 4];
  podTubeCursor = (podTubeCursor + 1) % 4;

  const launchPos = new THREE.Vector3(cell.ox, cell.oy, 1.82).applyMatrix4(rightMissilePod.matrixWorld);
  const backPos   = new THREE.Vector3(cell.ox, cell.oy, -1.72).applyMatrix4(rightMissilePod.matrixWorld);
  const podFwd    = new THREE.Vector3(0, 0, 1).transformDirection(rightMissilePod.matrixWorld).normalize();
  const turretPos = new THREE.Vector3().setFromMatrixPosition(turretYaw.matrixWorld);
  const turretFwd = new THREE.Vector3(0, 0, 1).transformDirection(turretYaw.matrixWorld).normalize();

  const target = pickPodMissileTarget(turretPos, turretFwd);
  const initDir = podFwd.clone();
  if (target) {
    const dyLaunch = (target.root.position.y + target.aimY) - launchPos.y;
    // Downhill target: minimal loft so missile dives immediately; uphill/air: upward clearance loft
    initDir.y += dyLaunch < -2.5 ? -0.04 : (dyLaunch > 5.0 ? 0.22 : 0.10);
  } else {
    initDir.y += 0.10;
  }
  initDir.normalize();
  spawnProjectile({
    pos: launchPos,
    vel: initDir.multiplyScalar(62),
    kind: 'podMissile',
    homingTarget: target,
    targetMode: weaponTargetModes.pod
  });

  // Front launch ignition + rear tube backblast smoke
  spawnSprite({
    pos: launchPos.clone(),
    vel: podFwd.clone().multiplyScalar(6),
    color: 0xffdf7a, colorEnd: 0xff6214,
    size0: 0.45, peakSize: 1.45, size1: 0.25, peakT: 0.28,
    life: 0.24, drag: 0.88, grav: 0.8, additive: true, opacity: 0.92, useCloud: true
  });
  for (let k = 0; k < 5; k++) {
    spawnSprite({
      pos: backPos.clone(),
      vel: podFwd.clone().multiplyScalar(-(8 + Math.random() * 7)).add(new THREE.Vector3((Math.random() - 0.5) * 2.5, 0.8 + Math.random() * 1.4, (Math.random() - 0.5) * 2.5)),
      color: k < 2 ? 0xd0d2d4 : 0x8a8d90,
      size0: 0.42, size1: 2.3, life: 0.85 + Math.random() * 0.45,
      drag: 0.90, grav: 0.65, additive: false, opacity: 0.48, useCloud: true, rotVel: (Math.random() - 0.5) * 1.6
    });
  }
  audio.playMissileLaunch();
  updatePodGaugeUI();
  return true;
}
