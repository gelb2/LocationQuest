// 정본: [지도 전투](../../../design/BATTLE-CANON.md#무너지는-순서)
// 무너지는 건물: 맞아서 떠는 벽, 떨어지는 층, 구르는 덩어리와 부스러기.
import * as THREE from '../compat/three.js';
import { field } from '../field/hook.js';
import { late } from '../late.js';
import { concreteDebris, destructibleBuildings, fallingTiers, fracturedChunks, spawnBuildingDebris, spawnFloorDust } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { spawnSprite } from './spawn.js';

const debrisAt = new THREE.Vector3(), debrisVelocity = new THREE.Vector3();

/** 맞은 건물이 떨고 기울며 금 간 자리에서 먼지를 낸다. */
export function shakeBuildings(dt) {
  const moving = field.ready ? field.separate : destructibleBuildings; // 지도는 묶음에서 떼어 낸 건물만 따로 움직인다
  for (let i = 0; i < moving.length; i++) {
    const b = moving[i];
    if (b.state === 'intact') {
      if (b.shake > 0) {
        b.shake = Math.max(0, b.shake - dt * 3.8);
        const amp = b.shake * (b.isTall ? 0.28 : 0.38);
        b.group.position.set(b.x + (Math.random() - 0.5) * amp, b.baseY, b.z + (Math.random() - 0.5) * amp);
      } else {
        b.group.position.set(b.x, b.baseY, b.z);
      }
      // Stage 2 structural lean + drifting fracture dust
      if (b.targetLean > 0) {
        b.leanAngle = THREE.MathUtils.lerp(b.leanAngle, b.targetLean, Math.min(1, dt * 3.5));
        b.pivot.quaternion.setFromAxisAngle(b.leanAxis, b.leanAngle);
        b.smokeAcc += dt;
        if (b.smokeAcc >= 0.35) {
          b.smokeAcc = 0;
          spawnSprite({
            pos: debrisAt.set(b.x + (Math.random() - 0.5) * b.w * 0.5, b.baseY + b.h * 0.38, b.z + (Math.random() - 0.5) * b.d * 0.5),
            vel: debrisVelocity.set((Math.random() - 0.5) * 1.4, 2.0 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4),
            color: 0x6a6762, size0: 1.6, size1: 5.8, life: 1.8 + Math.random() * 0.6,
            drag: 0.94, grav: 0.4, opacity: 0.42, useCloud: true, rotVel: (Math.random() - 0.5) * 0.8
          });
        }
      }
    }
  }
}

/** 떼어 낸 층이 주저앉거나 흩어지거나 넘어간다. */
export function dropTiers(dt) {
  for (let i = fallingTiers.length - 1; i >= 0; i--) {
    const ft = fallingTiers[i];
    ft.age += dt;
    if (ft.age < ft.delay) {
      ft.grp.position.x += (Math.random() - 0.5) * 0.08;
      ft.grp.position.z += (Math.random() - 0.5) * 0.08;
      continue;
    }
    if (ft.mode === 'cake' && !ft.dustBurstDone) {
      ft.dustBurstDone = true;
      spawnFloorDust(ft.grp.position.x, ft.grp.position.y + 0.4, ft.grp.position.z, Math.max(ft.building.w, ft.building.d) * 0.52, 12);
    }
    if (!ft.settled) {
      ft.vel.y -= (ft.mode === 'cake' ? 28.0 : 24.5) * dt;
      ft.grp.position.addScaledVector(ft.vel, dt);
      if (ft.mode === 'cake') {
        ft.grp.scale.y = Math.max(0.28, ft.grp.scale.y - dt * 0.42);
        ft.grp.rotateOnWorldAxis(ft.toppleAxis, ft.rotSpeed * dt);
      } else {
        ft.grp.rotateOnWorldAxis(ft.toppleAxis, ft.rotSpeed * dt);
        ft.grp.rotation.y += ft.yawSpin * dt;
      }

      const gY = ft.mode === 'cake' ? ft.targetRestY : (sampleTerrainHeight(ft.grp.position.x, ft.grp.position.z) + 0.6);
      if (ft.grp.position.y <= gY) {
        ft.grp.position.y = gY;
        if (!ft.hitGround) {
          ft.hitGround = true;
          const impactStr = ft.isTopTier ? 1.0 : 0.6;
          late.camShake = Math.min(0.58, late.camShake + 0.16 * impactStr);
          if (ft.mode === 'cake') {
            spawnFloorDust(ft.grp.position.x, gY + 0.5, ft.grp.position.z, Math.max(ft.building.w, ft.building.d) * 0.68, 16);
            spawnBuildingDebris(ft.grp.position.x, gY + 0.8, ft.grp.position.z, ft.building.w * 0.9, 2.5, ft.building.d * 0.9, 8, debrisVelocity.set(0, 0, 0));
          } else {
            spawnBuildingDebris(ft.grp.position.x, gY + 1.2, ft.grp.position.z, 8, 4, 8, ft.isTopTier ? 16 : 8, debrisVelocity.copy(ft.vel).normalize());
            for (let p = 0; p < (ft.isTopTier ? 16 : 8); p++) {
              spawnSprite({
                pos: debrisAt.set(ft.grp.position.x + (Math.random() - 0.5) * 5, gY + 1.0, ft.grp.position.z + (Math.random() - 0.5) * 5),
                vel: debrisVelocity.set((Math.random() - 0.5) * 9, 2.2 + Math.random() * 4.5, (Math.random() - 0.5) * 9),
                color: p % 3 === 0 ? 0x4b4844 : 0x8a857e, size0: 2.8, size1: 13.0, life: 2.3 + Math.random() * 1.1,
                drag: 0.92, grav: 0.55, opacity: 0.60, useCloud: true, rotVel: (Math.random() - 0.5) * 1.1
              });
            }
          }
        }
        ft.vel.x *= 0.35; ft.vel.z *= 0.35; ft.vel.y = 0;
        ft.rotSpeed *= 0.25;
        ft.settled = true;
        ft.building.state = 'ruined';
      }
    } else {
      ft.sinkTimer += dt;
      if (ft.sinkTimer > 2.2) {
        ft.grp.position.y -= dt * 3.8;
        ft.grp.scale.multiplyScalar(Math.max(0.01, 1 - dt * 0.55));
        if (ft.sinkTimer > 4.2) {
          ft.recycle();
          fallingTiers.splice(i, 1);
        }
      }
    }
  }
}

export function rollChunks(dt) {
  for (let i = 0; i < fracturedChunks.length; i++) {
    const ch = fracturedChunks[i];
    if (ch.settled) continue;
    ch.age += dt;
    if (ch.age < ch.delay) {
      ch.mesh.position.x += (Math.random() - 0.5) * 0.06;
      ch.mesh.position.z += (Math.random() - 0.5) * 0.06;
      continue;
    }
    ch.vel.y -= 26.0 * dt;
    ch.mesh.position.addScaledVector(ch.vel, dt);
    ch.mesh.rotation.x += ch.angVel.x * dt;
    ch.mesh.rotation.y += ch.angVel.y * dt;
    ch.mesh.rotation.z += ch.angVel.z * dt;
    const chGroundY = sampleTerrainHeight(ch.mesh.position.x, ch.mesh.position.z) + ch.halfH;
    if (ch.mesh.position.y <= chGroundY) {
      ch.mesh.position.y = chGroundY;
      if (!ch.bounced && Math.abs(ch.vel.y) > 4.5 && Math.random() < 0.45) {
        spawnSprite({
          pos: debrisAt.set(ch.mesh.position.x, chGroundY + 0.4, ch.mesh.position.z),
          vel: debrisVelocity.set(ch.vel.x * 0.25, 1.4 + Math.random() * 2.2, ch.vel.z * 0.25),
          color: 0x8a857e, size0: 1.8, size1: 7.4, life: 1.6 + Math.random() * 0.9,
          drag: 0.92, grav: 0.5, opacity: 0.52, useCloud: true, rotVel: (Math.random() - 0.5) * 1.2
        });
      }
      ch.bounced = true;
      if (Math.abs(ch.vel.y) > 1.8) {
        ch.vel.y = -ch.vel.y * 0.22;
        ch.vel.x *= 0.58; ch.vel.z *= 0.58;
        ch.angVel.multiplyScalar(0.55);
      } else {
        ch.vel.y = 0;
        ch.vel.x *= Math.pow(0.04, dt);
        ch.vel.z *= Math.pow(0.04, dt);
        ch.angVel.multiplyScalar(Math.pow(0.04, dt));
        if (Math.hypot(ch.vel.x, ch.vel.z) < 0.15) ch.settled = true;
      }
    }
  }
}

export function dropDebris(dt) {
  for (let i = concreteDebris.length - 1; i >= 0; i--) {
    const db = concreteDebris[i];
    db.age += dt;
    if (db.age >= db.life) {
      db.recycle();
      concreteDebris.splice(i, 1); continue;
    }
    db.vel.y -= 24 * dt;
    db.mesh.position.addScaledVector(db.vel, dt);
    db.mesh.rotation.x += db.angVel.x * dt;
    db.mesh.rotation.y += db.angVel.y * dt;
    db.mesh.rotation.z += db.angVel.z * dt;
    const debGroundY = sampleTerrainHeight(db.mesh.position.x, db.mesh.position.z) + db.sizeY + 0.02;
    if (db.mesh.position.y <= debGroundY) {
      db.mesh.position.y = debGroundY;
      db.vel.y = Math.abs(db.vel.y) > 1.2 ? -db.vel.y * 0.3 : 0;
      db.vel.x *= 0.65; db.vel.z *= 0.65;
      db.angVel.multiplyScalar(0.6);
    }
    db.sync?.();
  }
}
