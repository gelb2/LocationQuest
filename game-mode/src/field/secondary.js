import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { brassCasingMat, flameStreams, spawnShellCasing, spawnSprite, steelCasingMat, takeFlame } from '../effects/spawn.js';
import { getEnemyAimPos } from '../enemies/combat.js';
import { late } from '../late.js';
import { weaponModules } from '../tank/modules.js';
import { CRUISE, FLAME_FLIGHT, KASHTAN_MISSILE, WEAPON_CATALOG } from '../weapons/catalog.js';
import { spawnProjectile, turretModes } from '../weapons/guns.js';
import { after, field } from './hook.js';

const _tmpOrigin = new THREE.Vector3(), _tmpFwd = new THREE.Vector3();
const _tmpRight = new THREE.Vector3(), _tmpUp = new THREE.Vector3(), _tmpResolvedAim = new THREE.Vector3();
const _tmpToTarget = new THREE.Vector3(), _tmpToTarget2 = new THREE.Vector3();
const _tmpAimDir = new THREE.Vector3(), _tmpMuz = new THREE.Vector3();
const _tmpVel = new THREE.Vector3(), _tmpParticleVel2 = new THREE.Vector3();
const _tmpEjPos = new THREE.Vector3(), _tmpEjVel = new THREE.Vector3();
const _tmpMuz2 = new THREE.Vector3(), _tmpVel2 = new THREE.Vector3(), _tmpParticleVel3 = new THREE.Vector3();
const _tmpEjPos2 = new THREE.Vector3(), _tmpEjVel2 = new THREE.Vector3();
const _tmpMuz3 = new THREE.Vector3(), _tmpVel3 = new THREE.Vector3(), _tmpParticleVel4 = new THREE.Vector3();
const _tmpEjPos3 = new THREE.Vector3(), _tmpEjVel3 = new THREE.Vector3();
const _tmpMuz4 = new THREE.Vector3(), _tmpVel4 = new THREE.Vector3(), _tmpParticleVel5 = new THREE.Vector3();
const _tmpEjPos4 = new THREE.Vector3(), _tmpEjVel4 = new THREE.Vector3();
const _tmpLaunchPos = new THREE.Vector3(), _tmpLaunchVel = new THREE.Vector3();
const _tmpTgtPos = new THREE.Vector3();

export function fireSingleSecondary(mod, aimPointWorld, allowMissile = false, target = mod.userData.target) {
  const id = mod.userData.id;
  const head = mod.userData.head;
  head.updateWorldMatrix(true, false);
  const origin = _tmpOrigin.set(0, 0.55, 0).applyMatrix4(head.matrixWorld);
  const fwd = _tmpFwd.set(0, 0, 1).transformDirection(head.matrixWorld).normalize();
  const right = _tmpRight.set(1, 0, 0).transformDirection(head.matrixWorld).normalize();
  const up = _tmpUp.set(0, 1, 0).transformDirection(head.matrixWorld).normalize();
  // 호위전차의 부포는 0.78배로 얹혀 포구도 그만큼 가깝다. 건카메라는 우리 전차의 포만 비춘다. 소리는 호위전차의 포만 그 자리에서 낸다.
  if (field.shooter) { const k = mod.parent.scale.x; fwd.multiplyScalar(k); right.multiplyScalar(k); up.multiplyScalar(k); }
  const tgtObj = target?.alive && target.root.visible ? target : null;
  if (field.ready && tgtObj && !field.shooter) field.gunShot(mod.userData, tgtObj);
  const resolvedAim = aimPointWorld ? _tmpResolvedAim.copy(aimPointWorld) : null;
  const toTarget = resolvedAim ? _tmpToTarget.subVectors(resolvedAim, origin) : _tmpToTarget2.copy(fwd).multiplyScalar(50);
  const dist = Math.max(6, toTarget.length());
  const aimDir = _tmpAimDir.copy(toTarget).normalize();

  if (id === 'agl') {
    mod.userData.recoil = 1.0;
    const muz = _tmpMuz.copy(origin).addScaledVector(fwd, 1.55).addScaledVector(up, 0.15);
    const vSpd = WEAPON_CATALOG.agl.muzzleSpeed;
    const flightT = dist / vSpd;
    const vel = _tmpVel.copy(aimDir).multiplyScalar(vSpd);
    vel.y += 0.5 * 18.0 * flightT * 0.88;
    spawnProjectile({ pos: muz, vel, kind: 'grenade' });
    if (field.ready) field.spit(muz, fwd, 0.8); else spawnSprite({ pos: muz, vel: _tmpParticleVel2.copy(fwd).multiplyScalar(4), color: 0xffaa44, size0: 0.65, size1: 1.6, life: 0.22, additive: true, opacity: 0.85 });
    audio.playAGLShot(field.shooter && muz);
    const ejPos = _tmpEjPos.copy(origin).addScaledVector(fwd, -0.15).addScaledVector(up, 0.35);
    const ejVel = _tmpEjVel.copy(fwd).multiplyScalar(-3.2 - Math.random() * 1.4).addScaledVector(up, 4.8 + Math.random() * 1.4).addScaledVector(right, 0.9 + Math.random() * 0.8);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.055, length: 0.22, mat: brassCasingMat });
  } else if (id === 'hmg') {
    mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
    const bIdx = mod.userData.shotParity % 2;
    if (mod.userData.recoils) mod.userData.recoils[bIdx] = 1.0;
    const side = bIdx === 0 ? -0.22 : 0.22;
    const muz = _tmpMuz2.copy(origin).addScaledVector(right, side).addScaledVector(fwd, 2.65).addScaledVector(up, -0.10);
    const vel = _tmpVel2.copy(aimDir).multiplyScalar(WEAPON_CATALOG.hmg.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 1.8).addScaledVector(up, (Math.random() - 0.5) * 1.2 + 0.013 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.95); else spawnSprite({ pos: muz, vel: _tmpParticleVel3.copy(fwd).multiplyScalar(5), color: 0xffc857, size0: 0.72, size1: 1.35, life: 0.11, additive: true, opacity: 0.9 });
    audio.playHmgShot(field.shooter && muz);
    const ejPos = _tmpEjPos2.copy(origin).addScaledVector(right, side * 1.3).addScaledVector(up, 0.25);
    const ejVel = _tmpEjVel2.copy(fwd).multiplyScalar(-3.8 - Math.random() * 1.6).addScaledVector(up, 5.2 + Math.random() * 1.6).addScaledVector(right, Math.sign(side) * (1.2 + Math.random()));
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.036, length: 0.24, mat: brassCasingMat });
  } else if (id === 'cram') {
    mod.userData.spinBoost = 0.65;
    const muz = _tmpMuz3.copy(origin).addScaledVector(fwd, 2.05).addScaledVector(up, 0.24);
    const vel = _tmpVel3.copy(aimDir).multiplyScalar(WEAPON_CATALOG.cram.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 1.7).addScaledVector(up, (Math.random() - 0.5) * 1.5 + 0.0075 * dist);
    spawnProjectile({ pos: muz, vel, kind: 'tracer' });
    if (field.ready) field.spit(muz, fwd, 0.85); else spawnSprite({ pos: muz, vel: _tmpParticleVel4.copy(fwd).multiplyScalar(6), color: 0xff7722, size0: 0.6, size1: 1.2, life: 0.08, additive: true, opacity: 0.92 });
    audio.playCramFire(field.shooter && muz);
    const ejPos = _tmpEjPos3.copy(origin).addScaledVector(fwd, -0.15).addScaledVector(up, 0.42);
    const ejVel = _tmpEjVel3.copy(fwd).multiplyScalar(-2.8 - Math.random() * 1.8).addScaledVector(up, 6.2 + Math.random() * 2.2).addScaledVector(right, (Math.random() - 0.5) * 2.0);
    spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.028, length: 0.17, mat: brassCasingMat });
  } else if (id === 'kashtan') {
    [-0.64, 0.64].forEach(sx => {
      const muz = _tmpMuz4.copy(origin).addScaledVector(right, sx).addScaledVector(fwd, 1.72).addScaledVector(up, -0.1);
      const vel = _tmpVel4.copy(aimDir).multiplyScalar(WEAPON_CATALOG.kashtan.muzzleSpeed).addScaledVector(right, (Math.random() - 0.5) * 2.0).addScaledVector(up, (Math.random() - 0.5) * 1.6 + 0.008 * dist);
      spawnProjectile({ pos: muz, vel, kind: 'tracer' });
      if (field.ready) field.spit(muz, fwd, 0.75); else spawnSprite({ pos: muz, vel: _tmpParticleVel5.copy(fwd).multiplyScalar(5), color: 0xff8c33, size0: 0.52, size1: 1.05, life: 0.08, additive: true, opacity: 0.88 });
      const ejPos = _tmpEjPos4.copy(origin).addScaledVector(right, sx).addScaledVector(fwd, -0.1).addScaledVector(up, 0.2);
      const ejVel = _tmpEjVel4.copy(fwd).multiplyScalar(-3.4 - Math.random() * 1.5).addScaledVector(up, 5.4 + Math.random() * 1.8).addScaledVector(right, Math.sign(sx) * (1.4 + Math.random()));
      spawnShellCasing({ pos: ejPos, vel: ejVel, radius: 0.026, length: 0.16, mat: steelCasingMat });
    });
    audio.playKashtanFire(field.shooter && origin);
    if (allowMissile) {
      mod.userData.shotParity = (mod.userData.shotParity || 0) + 1;
      const mx = mod.userData.shotParity % 2 === 0 ? -1.02 : 1.02;
      const launchPos = _tmpLaunchPos.copy(origin).addScaledVector(right, mx).addScaledVector(up, 0.25).addScaledVector(fwd, 0.5);
      const launchVel = _tmpLaunchVel.copy(aimDir).multiplyScalar(KASHTAN_MISSILE.speed);
      spawnProjectile({ pos: launchPos, vel: launchVel, kind: 'missile', homingTarget: tgtObj, targetMode: turretModes[mod.userData.slot?.id] });
      audio.playMissileLaunch(field.shooter && launchPos);
    }
  } else if (id === 'flamer') {
    const stream = takeFlame();
    // 쏘기로 한 표적은 줄기가 나는 동안 사거리 선을 넘어 달아나도 불이 닿으면 피해를 받는다.
    stream.target = tgtObj;
    // 사거리는 화력관제가 재는 점(부포 위 0.75m)에서 잰다.
    stream.from.set(0, 0.75, 0).applyMatrix4(mod.matrixWorld);
    const muz = stream.pos.copy(origin).addScaledVector(fwd, FLAME_FLIGHT.nozzleM).addScaledVector(up, 0.05);
    // Aim slightly lofted to compensate gravity so napalm stream arcs naturally onto target
    const streamDir = stream.vel.copy(aimPointWorld ? aimDir : fwd);
    streamDir.y = THREE.MathUtils.clamp(streamDir.y + 0.075, -0.9, 0.75);
    streamDir.normalize();
    const spd = WEAPON_CATALOG.flamer.muzzleSpeed + Math.random() * 5;
    if (field.ready) field.onShot('flame', false);
    const fVel = streamDir.multiplyScalar(spd)
      .addScaledVector(right, (Math.random() - 0.5) * 2.2)
      .addScaledVector(up, (Math.random() - 0.5) * 1.4);
    stream.life = 0.62 + Math.random() * 0.14;
    flameStreams.push(stream);
    // Bright nozzle ignition core
    spawnSprite({
      pos: muz,
      vel: stream.emitVel.copy(fVel).multiplyScalar(0.32),
      color: 0xfff4c2, colorEnd: 0xff7b14,
      size0: 0.24, peakSize: 0.85, size1: 0.18, peakT: 0.25,
      life: 0.16, drag: 0.90, grav: 1.5, additive: true, opacity: 0.95,
      useCloud: true, rotVel: (Math.random() - 0.5) * 5.0
    });
    audio.playFlameBurst();
  } else late.fireAdded?.(mod, id, origin, fwd, right, up, aimDir, dist, resolvedAim, tgtObj); // 잔해로 여는 부포(weapons/added.js)
}

function firePendingSecondary(mod, x, y, z, missile, target) {
  fireSingleSecondary(mod, x === undefined ? null : _tmpTgtPos.set(x, y, z), missile, target);
}

export function fireSecondaryWeapons() {
  for (let i = 0; i < weaponModules.length; i++) {
    const mod = weaponModules[i], { id, target } = mod.userData;
    if (mod.userData.stowed) continue; // 무장고에서 뺀 부포
    const aim = target?.alive ? getEnemyAimPos(target, _tmpTgtPos) : null;
    const flame = id === 'flamer', grenade = id === 'agl';
    const slow = id === 'losat' || id === 'mortar120' || id === 'mlrs' || Boolean(CRUISE[id]);
    const count = flame ? 22 : grenade ? 3 : slow ? 1 : 6, gap = flame ? 56 : grenade ? 220 : 85;
    for (let k = 0; k < count; k++) {
      after(k * gap, firePendingSecondary, mod, aim, !flame && k === 2, aim ? target : null);
    }
  }
}
