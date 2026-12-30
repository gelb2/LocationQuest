// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포 다섯의 발사와 공중폭발. 탄피는 기존 부포처럼 firePort.spawnShellCasing 으로 튄다.
import { publish } from '../tank/state-port.js';
import { fireClock, firePort } from './fire-port.js';
import * as THREE from '../compat/three.js';
import { spawnProjectile, turretModes } from './guns.js';
import { LOB, WEAPON_CATALOG } from './catalog.js';
import { lobSeconds } from './added-shots.js';

const muzzle = new THREE.Vector3(), velocity = new THREE.Vector3(), aim = new THREE.Vector3(), eject = new THREE.Vector3(), push = new THREE.Vector3(), flash = new THREE.Vector3();
const ahead = new THREE.Vector3(), side = new THREE.Vector3(), lift = new THREE.Vector3(), spot = new THREE.Vector3(), drift = new THREE.Vector3();
// 포탑 좌표의 총구(오른쪽, 위, 앞). 기준점은 head 의 0.55m 위다.
const LOSAT_CELLS = [[-.165, .535, 1.39], [.165, .535, 1.39], [-.165, .205, 1.39], [.165, .205, 1.39]];
const AC30_BARRELS = [[-.25, .25, 2.5], [.25, .25, 2.5]];
const FLAK_BARRELS = [[-.14, 1.23, 2.45], [.14, 1.23, 2.45], [-.14, .99, 2.45], [.14, .99, 2.45]];
const MORTAR = [0, 1.48, 1.1];
const MLRS_CELLS = [[-.31, 1.32, 1.08], [0, 1.32, 1.08], [.31, 1.32, 1.08], [-.31, 1.08, 1.08], [0, 1.08, 1.08], [.31, 1.08, 1.08]];

const place = (out, origin, right, up, fwd, [x, y, z]) => out.copy(origin).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(fwd, z);
const spread = amount => (Math.random() - .5) * amount;

/** 총구 불꽃. 지도 전투는 포신 방향의 불길로, 시험실은 입자로 그린다. */
function spit(at, fwd, size, color) {
  if (fireClock.ready) firePort.spit(at, fwd, size);
  else firePort.spawnSprite({ pos: at, vel: flash.copy(fwd).multiplyScalar(5), color, size0: size * .7, size1: size * 1.5, life: .12, additive: true, opacity: .9 });
}
function casing(origin, right, up, fwd, [x, y, z], radius, length, mat, back, rise, out) {
  place(eject, origin, right, up, fwd, [x, y, z]);
  push.copy(fwd).multiplyScalar(-back - Math.random() * 1.4).addScaledVector(up, rise + Math.random() * 1.4).addScaledVector(right, out + spread(1));
  firePort.spawnShellCasing({ pos: eject, vel: push, radius, length, mat });
}
function smoke(at, fwd, count, speed, size, color, rocket = false) {
  for (let k = 0; k < count; k++) {
    firePort.spawnSprite({ pos: spot.copy(at), vel: drift.copy(fwd).multiplyScalar(speed * (.6 + Math.random() * .6)).add(lift.set(spread(2.4), .8 + Math.random(), spread(2.4))),
      color, size0: size * .3, size1: size, life: .7 + Math.random() * .4, drag: .9, grav: .7, opacity: .46, useCloud: true, rotVel: spread(1.6), rocket });
  }
}

/** 곡사 한 발: `from` 에서 `seconds` 뒤에 `to` 에 닿는 첫 속도. */
function lobVelocity(from, to, seconds, gravity) {
  velocity.subVectors(to, from).divideScalar(seconds);
  velocity.y += .5 * gravity * seconds;
  return velocity;
}

/** 살보를 연다. 첫 발은 바로 쏘고 나머지는 예약한다. 재장전이 끝난 때부터 세므로 `overdueS` 만큼 앞당긴다. */
function launchSalvo(mod, goal) {
  const data = mod.userData, { x, y, z } = goal, { shots, rippleS } = LOB.mlrs, overdueS = data.overdueS || 0;
  data.salvoSlot = data.slot;
  data.overdueS = 0;
  for (let k = 1; k < shots; k++) fireClock.after((k * rippleS - overdueS) * 1000, launchRocket, mod, goal, k);
  launchRocket(mod, x, y, z, 0);
}
/** 6연발 가운데 `index` 번째. 예약이 좌표를 따로 담아 둔다. 그 사이 부포를 빼거나 다른 자리로 옮겼으면 쏘지 않는다. */
function launchRocket(mod, x, y, z, index) {
  if (!mod.userData.slot || mod.userData.slot !== mod.userData.salvoSlot) return;
  const head = mod.userData.head, lob = LOB.mlrs;
  head.updateWorldMatrix(true, false);
  ahead.set(0, 0, 1).transformDirection(head.matrixWorld);
  side.set(1, 0, 0).transformDirection(head.matrixWorld);
  lift.set(0, 1, 0).transformDirection(head.matrixWorld);
  flash.set(0, .55, 0).applyMatrix4(head.matrixWorld);
  place(muzzle, flash, side, lift, ahead, MLRS_CELLS[index]);
  // 여섯 발은 목표 둘레에 고리로 흩어 터진다.
  const angle = index * Math.PI / 3;
  aim.set(x + Math.cos(angle) * lob.spreadM * (.4 + Math.random() * .6), y + lob.burstM, z + Math.sin(angle) * lob.spreadM * (.4 + Math.random() * .6));
  const seconds = lobSeconds(lob, muzzle.distanceTo(aim)) * (.96 + Math.random() * .08);
  spawnProjectile({ pos: muzzle, vel: lobVelocity(muzzle, aim, seconds, lob.gravity), kind: 'mlrs', life: seconds });
  spit(muzzle, ahead, .9, 0xff9f1c);
  eject.copy(muzzle).addScaledVector(ahead, -1.7);
  smoke(eject, ahead, 2, -7, 2.2, 0x9a9da0, true);
  casing(flash, side, lift, ahead, [MLRS_CELLS[index][0], 1.1, .9], .095, .045, firePort.steelCasingMat, -2.2, 3.2, MLRS_CELLS[index][0] * 5);
  firePort.audio.playMlrsShot();
}

export function fireAdded(mod, id, origin, fwd, right, up, aimDir, dist, target) {
  const data = mod.userData, weapon = WEAPON_CATALOG[id], shot = data.shotParity = (data.shotParity || 0) + 1;
  const goal = target ? aim.copy(target) : aim.copy(origin).addScaledVector(aimDir, dist);
  if (id === 'mlrs') {
    launchSalvo(mod, goal);
    return;
  }
  if (id === 'mortar120') {
    data.recoil = 1;
    place(muzzle, origin, right, up, fwd, MORTAR);
    const seconds = lobSeconds(LOB.mortar120, muzzle.distanceTo(goal));
    spawnProjectile({ pos: muzzle, vel: lobVelocity(muzzle, goal, seconds, LOB.mortar120.gravity), kind: 'mortar120' });
    spit(muzzle, velocity.normalize(), 1.5, 0xffb347);
    smoke(muzzle, velocity, 4, 4, 3.4, 0x77736c);
    casing(origin, right, up, fwd, [.45, .35, -.55], .16, .5, firePort.brassCasingMat, 3.4, 3.6, 2.2);
    firePort.audio.playNamed('Mortar120Shot');
    return;
  }
  const barrels = id === 'losat' ? LOSAT_CELLS : id === 'autocannon30' ? AC30_BARRELS : FLAK_BARRELS;
  const barrel = shot % barrels.length, offset = barrels[barrel];
  if (data.recoils) data.recoils[barrel] = 1;
  place(muzzle, origin, right, up, fwd, offset);
  velocity.subVectors(goal, muzzle).normalize();
  if (id === 'losat') {
    flash.copy(velocity);
    spawnProjectile({ pos: muzzle, vel: velocity.multiplyScalar(weapon.muzzleSpeed), kind: 'losat', targetMode: turretModes[data.slot?.id] });
    spit(muzzle, fwd, 1.8, 0xfff1a8);
    eject.copy(muzzle).addScaledVector(fwd, -2.3);
    smoke(eject, fwd, 5, -11, 3, 0xc9ccd0);
    // 발사관 뒤로 튀는 강철 끝마개와 부스터 고리.
    casing(origin, right, up, fwd, [offset[0], offset[1], -1], .15, .07, firePort.steelCasingMat, 6.5, 2.6, offset[0] * 8);
    casing(origin, right, up, fwd, [offset[0], offset[1], -1.1], .11, .04, firePort.steelCasingMat, 4.5, 3.4, -offset[0] * 6);
    firePort.audio.playNamed('LosatShot');
    firePort.audio.playNamed('EndcapDrop');
    return;
  }
  const flak = id === 'flak20', scatter = flak ? 3.2 : 1.2, speed = weapon.muzzleSpeed;
  const seconds = muzzle.distanceTo(goal) / speed;
  velocity.multiplyScalar(speed).addScaledVector(right, spread(scatter)).addScaledVector(up, spread(scatter * .8) + (flak ? 0 : 1.25 * seconds));
  // 대공포탄은 겨눈 거리에서 터진다.
  spawnProjectile({ pos: muzzle, vel: velocity, kind: id, life: flak ? seconds * (.95 + Math.random() * .1) : undefined });
  spit(muzzle, fwd, flak ? .6 : 1.25, flak ? 0xffd9a0 : 0xffb347);
  if (flak) casing(origin, right, up, fwd, [offset[0] * 2.4, .45, -.5], .022, .14, firePort.brassCasingMat, 2.6, 4.6, Math.sign(offset[0]) * 1.8);
  else casing(origin, right, up, fwd, [offset[0] * 2.2, .35, -.3], .07, .36, firePort.brassCasingMat, 3.2, 4.4, Math.sign(offset[0]) * 2);
  firePort.audio.playNamed(flak ? 'Flak20Shot' : 'Autocannon30Shot');
}

const puff = new THREE.Vector3(), rush = new THREE.Vector3();
/** 공중에서 터지는 두 탄의 그림과 소리. 다른 탄이면 false. 시험실만 입자로 그린다. */
export function airburst(kind, at) {
  if (kind === 'flak20') {
    if (fireClock.ready) firePort.flak(at); // 지도 전투: 겹친 검은 덩이와 한 번 더 터지는 폭발(battle/flak.js)
    else {
      firePort.spawnSprite({ pos: puff.copy(at), vel: rush.set(spread(1.6), .5, spread(1.6)), color: 0x1b1d20, size0: 12, size1: 15.5, life: 1.8, drag: .9, grav: .2, opacity: .85, useCloud: true, rotVel: spread(.6) });
      firePort.spawnSprite({ pos: puff.copy(at), vel: rush.set(0, 0, 0), color: 0xffc27a, size0: 5, size1: 8, life: .09, additive: true, opacity: .9 });
    }
    firePort.audio.playNamed('FlakBurst', at);
    return true;
  }
  if (kind === 'mlrs') {
    firePort.spawnSprite({ pos: puff.copy(at), vel: rush.set(0, 0, 0), color: 0xffd08a, size0: 2.5, size1: 6, life: .16, additive: true, opacity: .95, rocket: true });
    firePort.spawnSprite({ pos: puff.copy(at), vel: rush.set(spread(1), .8, spread(1)), color: 0x55524d, size0: 2, size1: 6.5, life: 1.1, drag: .92, grav: .4, opacity: .5, useCloud: true, rotVel: spread(1.2), rocket: true });
    for (let k = 0; k < 7; k++) {
      firePort.spawnSprite({ pos: puff.copy(at), vel: rush.set(spread(18), -4 - Math.random() * 14, spread(18)), color: 0xffe2a0, size0: .34, size1: .05, life: .3, drag: .94, grav: -14, additive: true, opacity: .95, rocket: true });
    }
    firePort.audio.playNamed('AirburstMlrs', at);
    return true;
  }
  return false;
}

publish('fireAdded', fireAdded);
publish('airburst', airburst);
