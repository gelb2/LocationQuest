// 정본: [지도 전투](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 한 걸음의 입자와 탄피.
import { audio } from '../audio/index.js';
import { field } from '../field/hook.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { releaseCasingAt, shellCasings, sweepSprites } from './spawn.js';

const dragPowers = new Map(), minusZero = Symbol();
let dragTime;
function dragFactor(drag) {
  const key = Object.is(drag, -0) ? minusZero : drag;
  let value = dragPowers.get(key);
  if (value === undefined) {
    value = Math.pow(drag, dragTime);
    dragPowers.set(key, value);
  }
  return value;
}

export function stepSprites(dt) {
  dragTime = dt * 60;
  dragPowers.clear();
  sweepSprites(stepSprite, dt);
}

function stepSprite(p, dt) {
  if (p.delay > 0) {
    p.delay -= dt;
    if (p.delay <= 0) p.sp.visible = true;
    else return true;
  }
  p.age += dt;
  if (p.age >= p.life) return false;
  const u = p.age / p.life;
  p.vel.multiplyScalar(dragFactor(p.drag));
  p.vel.y += p.grav * dt;
  if (p.peakSize !== null) {
    if (u < p.peakT) {
      const t1 = u / p.peakT;
      const easeOut = 1 - Math.pow(1 - t1, 2.5);
      p.sp.scale.setScalar(p.size0 + (p.peakSize - p.size0) * easeOut);
      p.sp.material.opacity = p.opacity * Math.min(1, u / 0.08);
    } else {
      const t2 = (u - p.peakT) / (1 - p.peakT);
      const collapse = Math.pow(t2, 1.3);
      p.sp.scale.setScalar(p.peakSize + (p.size1 - p.peakSize) * collapse);
      p.sp.material.opacity = p.opacity * Math.pow(1 - t2, 1.35);
      if (p.wind) p.vel.addScaledVector(p.wind, dt * (0.45 + t2 * 1.45));
    }
  } else {
    if (p.wind) p.vel.addScaledVector(p.wind, dt);
    p.sp.scale.setScalar(p.size0 + (p.size1 - p.size0) * u);
    p.sp.material.opacity = p.opacity * (1 - u * u);
  }
  p.sp.position.addScaledVector(p.vel, dt);
  if (p.rotVel) p.sp.material.rotation += p.rotVel * dt;
  if (p.colorEnd && p.colorStart) {
    p.sp.material.color.lerpColors(p.colorStart, p.colorEnd, Math.min(1, u * 1.15));
  }
  return true;
}

/** 탄피가 떨어져 튀고 구르다 멈춘다. */
export function stepCasings(dt) {
  for (let i = shellCasings.length - 1; i >= 0; i--) {
    const c = shellCasings[i];
    c.age += dt;
    if (c.age >= c.life) {
      releaseCasingAt(i); continue;
    }
    if (c.age < c.rest) continue; // 멈춘 탄피는 0.5초마다 한 번만 바닥을 다시 본다(얹힌 상판이 무너지면 떨어진다)
    c.vel.y -= 24 * dt;
    c.mesh.position.addScaledVector(c.vel, dt);
    c.mesh.rotation.x += c.angVel.x * dt;
    c.mesh.rotation.y += c.angVel.y * dt;
    c.mesh.rotation.z += c.angVel.z * dt;
    const floorY = (field.ready ? sampleTerrainHeight(c.mesh.position.x, c.mesh.position.z, c.mesh.position.y) : 0) + c.radius + 0.02;
    if (c.mesh.position.y <= floorY) {
      c.mesh.position.y = floorY;
      if (Math.abs(c.vel.y) > 1.2) {
        c.vel.y = -c.vel.y * 0.42;
        c.vel.x *= 0.68; c.vel.z *= 0.68;
        c.angVel.multiplyScalar(0.65);
        if (!c.bounced) { c.bounced = true; audio.playCasingDrop(c.isHeavy, c.mesh.position); }
      } else {
        c.vel.set(0, 0, 0); c.angVel.set(0, 0, 0);
        c.rest = c.age + .5;
      }
    }
  }
}
