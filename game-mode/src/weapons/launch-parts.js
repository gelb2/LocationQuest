// 정본: [무장고](../../../design/BATTLE-CANON.md#무장고)
// 잔해로 여는 부포가 함께 쓰는 발사 조각: 총구 자리, 총구 불꽃, 탄피, 연기.
import { fireClock, firePort } from './fire-port.js';
import * as THREE from '../compat/three.js';

// 한 호출 안에서만 쓰는 좌표와 방향.
const flash = new THREE.Vector3(), eject = new THREE.Vector3(), push = new THREE.Vector3();
const spot = new THREE.Vector3(), drift = new THREE.Vector3(), puff = new THREE.Vector3();

export const place = (out, origin, right, up, fwd, [x, y, z]) => out.copy(origin).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(fwd, z);
export const spread = amount => (Math.random() - .5) * amount;

/** 총구 불꽃. 지도 전투는 포신 방향의 불길로, 시험실은 입자로 그린다. */
export function spit(at, fwd, size, color) {
  if (fireClock.ready) firePort.spit(at, fwd, size);
  else firePort.spawnSprite({ pos: at, vel: flash.copy(fwd).multiplyScalar(5), color, size0: size * .7, size1: size * 1.5, life: .12, additive: true, opacity: .9 });
}
export function casing(origin, right, up, fwd, [x, y, z], radius, length, mat, back, rise, out) {
  place(eject, origin, right, up, fwd, [x, y, z]);
  push.copy(fwd).multiplyScalar(-back - Math.random() * 1.4).addScaledVector(up, rise + Math.random() * 1.4).addScaledVector(right, out + spread(1));
  firePort.spawnShellCasing({ pos: eject, vel: push, radius, length, mat });
}
export function smoke(at, fwd, count, speed, size, color, rocket = false) {
  for (let k = 0; k < count; k++) {
    firePort.spawnSprite({ pos: spot.copy(at), vel: drift.copy(fwd).multiplyScalar(speed * (.6 + Math.random() * .6)).add(puff.set(spread(2.4), .8 + Math.random(), spread(2.4))),
      color, size0: size * .3, size1: size, life: .7 + Math.random() * .4, drag: .9, grav: .7, opacity: .46, useCloud: true, rotVel: spread(1.6), rocket });
  }
}
