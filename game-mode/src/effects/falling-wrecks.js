// 정본: [지도 전투](../../../design/BATTLE-CANON.md#지도-전투)
// 부서진 적: 떨어지는 헬기와 전투기, 타다가 땅으로 꺼지는 차체.
import * as THREE from '../compat/three.js';
import { crushedWrecks } from '../enemies/assets.js';
import { spawnWreckDebris } from '../enemies/combat.js';
import { retireHull } from '../enemies/wrecks.js';
import { field } from '../field/hook.js';
import { buildingsNear, collapseBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { spawnImpactExplosion, spawnSprite } from './spawn.js';

const smokeAt = new THREE.Vector3(), smokeVel = new THREE.Vector3(), scatter = new THREE.Vector3();
const push = new THREE.Vector3(), crashAt = new THREE.Vector3();

export function stepWrecks(dt) {
  for (let i = crushedWrecks.length - 1; i >= 0; i--) {
    const w = crushedWrecks[i];
    if (w.isFallingAir && !w.crashed) fall(w, dt);
    else burnOut(w, dt);
  }
}

function fall(w, dt) {
  w.vel.y -= 17.5 * dt;
  w.root.position.addScaledVector(w.vel, dt);
  w.root.rotation.x += w.angVel.x * dt;
  w.root.rotation.y += w.angVel.y * dt;
  w.root.rotation.z += w.angVel.z * dt;
  if (w.mainRotor) w.mainRotor.rotation.y += dt * 10.0;
  if (w.upperRotor) w.upperRotor.rotation.y -= dt * 10.0;
  w.smokeCd -= dt;
  if (w.smokeCd <= 0) {
    w.smokeCd = 0.055;
    const isFire = Math.random() < 0.42;
    spawnSprite({
      pos: smokeAt.copy(w.root.position).add(scatter.set((Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8)),
      vel: smokeVel.set((Math.random() - 0.5) * 2.0, 1.4, (Math.random() - 0.5) * 2.0),
      color: isFire ? 0xff7820 : 0x242220,
      size0: isFire ? 1.0 : 1.3, size1: isFire ? 2.6 : 5.2,
      life: isFire ? 0.45 : 1.5, drag: 0.95, grav: 0.5,
      additive: isFire, opacity: isFire ? 0.9 : 0.62, useCloud: true, rotVel: (Math.random() - 0.5) * 1.6
    });
  }
  let crashBld = null;
  if (refBuildings.visible) {
    const wp = w.root.position;
    // 헬기 잔해는 격추 전의 피격 반지름으로, 전투기 잔해는 2.5m로 건물에 닿았는지 본다.
    const pad = w.isJet ? 2.5 : w.radius;
    const nearby = buildingsNear(wp.x, wp.z, pad + 1.5);
    for (let bi = 0; bi < nearby.length; bi++) {
      const b = nearby[bi];
      if (b.state !== 'intact') continue;
      if (overBuilding(b, wp.x, wp.z, pad) && wp.y >= b.baseY && wp.y <= b.baseY + b.h + 1.5) {
        crashBld = b; break;
      }
    }
  }
  const gy = sampleTerrainHeight(w.root.position.x, w.root.position.z);
  if (crashBld || w.root.position.y <= gy + 0.72) {
    if (crashBld) collapseBuilding(crashBld, push.copy(w.vel).setY(0), crashAt.copy(w.root.position), 'shatter');
    w.root.position.y = gy + 0.72;
    w.baseY = gy + 0.72;
    w.crashed = true;
    w.age = 0;
    w.root.rotation.x = (Math.random() - 0.5) * 0.45;
    w.root.rotation.z = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.35);
    spawnImpactExplosion(crashAt.set(w.root.position.x, gy + 0.8, w.root.position.z), 0.92);
    spawnWreckDebris(w.root.position, false);
    field.squad?.crashed(w.root.position);
  }
}

function burnOut(w, dt) {
  w.age += dt;
  if (w.age <= w.holdDur) {
    w.smokeCd -= dt;
    if (w.smokeCd <= 0) {
      w.smokeCd = 0.24 + Math.random() * 0.22;
      const isFlame = w.age < 3.6 && Math.random() < 0.48;
      spawnSprite({
        pos: smokeAt.set(w.root.position.x + (Math.random() - 0.5) * 1.4, w.baseY + 0.55, w.root.position.z + (Math.random() - 0.5) * 1.4),
        vel: smokeVel.set((Math.random() - 0.5) * 0.9, isFlame ? 2.4 : 1.9, (Math.random() - 0.5) * 0.9),
        color: isFlame ? 0xff7b24 : 0x262422,
        size0: isFlame ? 0.85 : 1.1, size1: isFlame ? 2.2 : 4.6,
        life: isFlame ? 0.55 : 1.85, drag: 0.96, grav: 0.6,
        additive: isFlame, opacity: isFlame ? 0.85 : 0.48, useCloud: true, rotVel: (Math.random() - 0.5) * 1.1
      });
    }
  } else {
    const fu = Math.min(1, (w.age - w.holdDur) / w.fadeDur);
    w.root.position.y = w.baseY - 1.65 * fu;
    if (fu >= 1) {
      retireHull(w);
    }
  }
}
