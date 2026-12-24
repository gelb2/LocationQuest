import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { buildingGap, buildingsNear, collapseBuilding, concreteDebris, damageBuilding, destructibleBuildings, fallingTiers, fracturedChunks, overBuilding, refBuildings, spawnBuildingDebris, spawnFloorDust } from '../world/buildings.js';
import { flameStreams, groundFires, igniteGround, projectiles, releaseCasingAt, releaseFireAt, releaseFlameAt, releaseSpriteAt, shellCasings, spawnImpactExplosion, spawnSprite, vfxParticles } from './spawn.js';
import { retireHull } from '../enemies/wrecks.js';
import { releaseProjectileAt } from '../weapons/projectile-pool.js';
import { buildingDamageOf, FLAME, FLAME_FLIGHT, HITS, LOB, WEAPON_CATALOG } from '../weapons/catalog.js';
import { fireSalvo, matchesTargetMode } from '../weapons/guns.js';
import { crushedWrecks, enemies, enemyGroup } from '../enemies/assets.js';
import { damageEnemy, fireSecondaryWeapons, getEnemyAimPos, spawnWreckDebris } from '../enemies/combat.js';
// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const _tmpMFwd = new THREE.Vector3(), _tmpToE = new THREE.Vector3(), _tmpToT = new THREE.Vector3();
const _tmpCurDir = new THREE.Vector3(), _tmpPosition = new THREE.Vector3();
const _tmpParticlePos = new THREE.Vector3(), _tmpParticleVel = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3(), _tmpParticlePos2 = new THREE.Vector3();
const _tmpParticleVel2 = new THREE.Vector3(), _tmpParticlePos3 = new THREE.Vector3();
const _tmpParticleVel3 = new THREE.Vector3(), _tmpParticlePos4 = new THREE.Vector3();
const _tmpParticleVel4 = new THREE.Vector3(), _tmpParticlePos5 = new THREE.Vector3();
const _tmpParticleVel5 = new THREE.Vector3(), _tmpHitPt = new THREE.Vector3();
const _tmpBDir = new THREE.Vector3(), _tmpParticlePos6 = new THREE.Vector3();
const _tmpParticleVel6 = new THREE.Vector3(), _tmpOffset2 = new THREE.Vector3();
const _tmpParticlePos7 = new THREE.Vector3(), _tmpParticleVel7 = new THREE.Vector3();
const _tmpParticlePos8 = new THREE.Vector3(), _tmpParticleVel8 = new THREE.Vector3();
const _tmpExplosion = new THREE.Vector3(), _tmpExplosion2 = new THREE.Vector3();
const _tmpExplosion3 = new THREE.Vector3(), _tmpParticlePos9 = new THREE.Vector3();
const _tmpParticleVel9 = new THREE.Vector3(), _tmpExplosion4 = new THREE.Vector3();
const _tmpExplosion5 = new THREE.Vector3(), _tmpParticlePos10 = new THREE.Vector3();
const _tmpOffset3 = new THREE.Vector3(), _tmpParticleVel10 = new THREE.Vector3();
const _tmpVel = new THREE.Vector3(), _tmpPosition2 = new THREE.Vector3();
const _tmpExplosion6 = new THREE.Vector3(), _tmpParticlePos11 = new THREE.Vector3();
const _tmpParticleVel11 = new THREE.Vector3();


// Manual enemy respawn only (triggered via UI respawn button or E key)

const tmpEPos = new THREE.Vector3();
const IMPACT_SCALE = { losat: .85, autocannon30: .3, mortar120: 1.25 };
const debrisAt = new THREE.Vector3(), debrisVelocity = new THREE.Vector3();
export function updateVFX(dt) {
  for (let i = vfxParticles.length - 1; i >= 0; i--) {
    const p = vfxParticles[i];
    if (p.delay > 0) {
      p.delay -= dt;
      if (p.delay <= 0) { p.sp.visible = true; }
      else continue;
    }
    p.age += dt;
    if (p.age >= p.life) {
      releaseSpriteAt(i); continue;
    }
    const u = p.age / p.life;
    p.vel.multiplyScalar(Math.pow(p.drag, dt * 60));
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
  }
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.age += dt;
    const mapPod = field.ready && pr.kind === 'podMissile';
    if (mapPod && pr.homingTarget && field.targetLock.suppressed(pr.homingTarget)) {
      pr.homingTarget = null;
      pr.prevTargetDist = null;
    }
    if (pr.kind === 'podMissile' || (pr.kind === 'missile' && pr.homingTarget)) {
      const armTime = pr.kind === 'missile' ? 0.06 : 0.065;
      if (pr.age > armTime) {
        if (!pr.homingTarget || !pr.homingTarget.alive || !pr.homingTarget.root.visible) {
          const mFwd = _tmpMFwd.copy(pr.vel).normalize();
          let bestRe = null, bestD = 185;
          for (let ei = 0; ei < enemies.length; ei++) {
            const en = enemies[ei];
            if (!en.alive || !en.root.visible) continue;
            if (!matchesTargetMode(pr.targetMode || 'both', en)) continue;
            if (pr.owner?.escort && en.isJet && (en.prey || field.spoofing?.())) continue; // 반전한 전투기는 우리 편이다
            if (mapPod && field.targetLock.suppressed(en)) continue;
            getEnemyAimPos(en, tmpEPos);
            const toE = _tmpToE.copy(tmpEPos).sub(pr.grp.position);
            const d = toE.length();
            if (d < bestD && d > 3 && toE.normalize().dot(mFwd) > 0.45) { bestD = d; bestRe = en; }
          }
          pr.homingTarget = bestRe;
        }
        if (pr.homingTarget && pr.homingTarget.alive && pr.homingTarget.root.visible) {
          getEnemyAimPos(pr.homingTarget, tmpEPos);
          const isAirTarget = pr.homingTarget.kind === 'air';
          const maxSpd = isAirTarget ? 142 : 74;
          const spd = Math.min(maxSpd, (pr.speed || 62) + pr.age * (isAirTarget ? 95 : 14));
          // Lead-pursuit intercept against fast jets so missiles cut inside the flight path
          if (pr.homingTarget.isJet && pr.homingTarget.jetVel) {
            const distNow = pr.grp.position.distanceTo(tmpEPos);
            const tti = THREE.MathUtils.clamp(distNow / Math.max(40, spd), 0, 1.1);
            tmpEPos.addScaledVector(pr.homingTarget.jetVel, tti * 0.72);
          }
          const toT = _tmpToT.copy(tmpEPos).sub(pr.grp.position);
          const distT = toT.length();
          if (distT > 0.2) {
            const absDy = Math.abs(toT.y);
            const desiredDir = toT.divideScalar(distT);
            // Keep terrain clearance when climbing over a hill crest until close to terminal dive
            if (!isAirTarget && distT > 16.0) {
              const aheadX = pr.grp.position.x + desiredDir.x * 6.0;
              const aheadZ = pr.grp.position.z + desiredDir.z * 6.0;
              const clearY = sampleTerrainHeight(aheadX, aheadZ) + 2.4;
              if (pr.grp.position.y < clearY && desiredDir.y < 0.22) {
                desiredDir.y = Math.min(0.45, (clearY - pr.grp.position.y) * 0.16);
                desiredDir.normalize();
              }
            }
            const curDir = _tmpCurDir.copy(pr.vel).normalize();
            // High-authority 3D steering so downhill/uphill shots pitch sharply without overshooting
            const yawRate = (isAirTarget ? 12.0 : (distT < 42 ? 10.5 : 7.2)) * dt;
            const pitchBoost = (absDy > 3.5 || distT < 45) ? 1.55 : 1.15;
            if (curDir.x * desiredDir.x + curDir.z * desiredDir.z < 0) {
              // 표적이 뒤쪽이면 방향 성분을 섞을 때 수평 속도가 지워져 땅으로 꽂힌다. 같은 각속도로 기수만 돌린다.
              const level = Math.hypot(curDir.x, curDir.z) || 1, heading = Math.atan2(curDir.x, curDir.z);
              const off = Math.atan2(desiredDir.x, desiredDir.z) - heading;
              const turned = heading + THREE.MathUtils.clamp(Math.atan2(Math.sin(off), Math.cos(off)), -yawRate, yawRate);
              curDir.x = Math.sin(turned) * level;
              curDir.z = Math.cos(turned) * level;
            } else {
              curDir.x = THREE.MathUtils.lerp(curDir.x, desiredDir.x, Math.min(1, yawRate));
              curDir.z = THREE.MathUtils.lerp(curDir.z, desiredDir.z, Math.min(1, yawRate));
            }
            curDir.y = THREE.MathUtils.lerp(curDir.y, desiredDir.y, Math.min(1, yawRate * pitchBoost));
            curDir.normalize();
            pr.vel.copy(curDir.multiplyScalar(spd));
          }
        }
      }
    } else {
      pr.vel.y += pr.grav * dt;
    }
    pr.grp.position.addScaledVector(pr.vel, dt);
    pr.grp.lookAt(_tmpPosition.copy(pr.grp.position).add(pr.vel));

    if (pr.kind === 'main') {
      if (Math.random() < 0.45) {
        spawnSprite({ pos: _tmpParticlePos.copy(pr.grp.position), vel: _tmpParticleVel.copy(pr.vel).multiplyScalar(-0.14).add(_tmpOffset.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)), color: 0xffe08a, size0: 0.22, size1: 0.04, life: 0.26, drag: 0.96, grav: -14, additive: true, opacity: 0.9 });
      }
    } else if (pr.kind === 'enemyShell') {
      // Clean physical shell flight (no glowing tail or smoke)
    } else if (pr.kind === 'podMissile') {
      spawnSprite({ pos: _tmpParticlePos2.copy(pr.grp.position), vel: _tmpParticleVel2.copy(pr.vel).multiplyScalar(-0.08), color: 0xffc64a, size0: 0.55, size1: 0.12, life: 0.16, drag: 0.92, additive: true, opacity: 0.9 });
      spawnSprite({ pos: _tmpParticlePos3.copy(pr.grp.position), vel: _tmpParticleVel3.set((Math.random() - 0.5) * 1.1, 0.45, (Math.random() - 0.5) * 1.1), color: 0xd8dad6, size0: 0.46, size1: 2.1, life: 0.72, drag: 0.94, opacity: 0.42, useCloud: true });
    } else if (pr.kind === 'missile' || pr.kind === 'enemyRocket') {
      spawnSprite({ pos: _tmpParticlePos4.copy(pr.grp.position), vel: _tmpParticleVel4.set((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2), color: 0xd8d6d0, size0: 0.42, size1: 2.0, life: 0.80, drag: 0.94, opacity: 0.46 });
    } else if (pr.kind === 'grenade' && Math.random() < 0.6) {
      spawnSprite({ pos: _tmpParticlePos5.copy(pr.grp.position), vel: _tmpParticleVel5.set(0, 0.6, 0), color: 0x76726c, size0: 0.25, size1: 0.9, life: 0.45, opacity: 0.35 });
    }

    // 적의 탄이 탱크나 카메라 곁을 맞지 않고 지나가면 스치는 소리를 낸다.
    if (pr.kind === 'enemyTracer' && !pr.whizzed) {
      const gap = Math.min(pr.grp.position.distanceTo(tankRoot.position), audio.lib.listener ? pr.grp.position.distanceTo(audio.lib.listener.position) : Infinity);
      if (gap > (pr.nearest ?? Infinity) && pr.nearest < 14) { pr.whizzed = true; audio.playBulletWhiz(pr.grp.position); }
      pr.nearest = Math.min(gap, pr.nearest ?? Infinity);
    }

    let directHitEnemy = null;
    let proxAirburst = false;
    let hitPlayer = false, hitEscort = null;
    if (pr.fromEnemy) {
      const dxP = pr.grp.position.x - tankRoot.position.x;
      const dzP = pr.grp.position.z - tankRoot.position.z;
      const yP = field.ready ? pr.grp.position.y - tankRoot.position.y : pr.grp.position.y; // 원본은 지면이 0m 근처, 지도는 해발 높이다
      if (Math.hypot(dxP, dzP) <= 6.2 && yP >= 0.4 && yP <= 7.2) {
        hitPlayer = true;
      } else hitEscort = field.squad?.at(pr.grp.position) ?? null;
    } else {
      const isProxMissile = (pr.kind === 'podMissile' || pr.kind === 'missile');
      const hitPad = pr.kind === 'main' ? 1.8 : (isProxMissile ? 2.4 : 1.4);
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei];
        if (!en.alive || !en.root.visible) continue;
        getEnemyAimPos(en, tmpEPos);
        const dNow = pr.grp.position.distanceTo(tmpEPos);
        const directR = en.radius + hitPad + (en.isJet && !isProxMissile ? 1.6 : 0);
        if (dNow <= directR) {
          directHitEnemy = en;
          break;
        }
        // True Proximity-Fuse (근접신관) CPA Airburst for Pod Missiles & Kashtan SAMs
        if (isProxMissile && pr.age > 0.14) {
          const proxR = en.radius + (en.isJet ? 8.8 : (en.kind === 'air' ? 6.0 : 3.6));
          if (dNow <= proxR) {
            if (en === pr.homingTarget) {
              if (pr.prevTargetDist !== null && dNow > pr.prevTargetDist) {
                directHitEnemy = en;
                proxAirburst = true;
                break;
              }
              pr.prevTargetDist = dNow;
            } else if (dNow <= proxR * 0.72) {
              directHitEnemy = en;
              proxAirburst = true;
              break;
            }
          }
        }
      }
    }

    let directHitBuilding = null;
    // 곡사탄은 올라가는 동안 건물을 넘는다.
    if (refBuildings.visible && !directHitEnemy && !hitPlayer && !hitEscort && !(LOB[pr.kind] && pr.vel.y > 0)) {
      const pp = pr.grp.position;
      const nearby = buildingsNear(pp.x, pp.z, 2);
      for (let bi = 0; bi < nearby.length; bi++) {
        const b = nearby[bi];
        if (b.state !== 'intact') continue;
        if (overBuilding(b, pp.x, pp.z, 0.7) && pp.y >= b.baseY - 1.5 && pp.y <= b.baseY + b.h + 0.8) {
          directHitBuilding = b;
          break;
        }
      }
    }

    const groundAtProj = sampleTerrainHeight(pr.grp.position.x, pr.grp.position.z, pr.grp.position.y);
    const hitGround = pr.grp.position.y <= groundAtProj + 0.22;
    // 지도의 거리에 선 광고판(game-map/src/battle/boards.js). 벽에 붙은 판은 상하기만 하고 포탄은 벽까지 간다.
    const hitBoard = !hitPlayer && !hitEscort && !directHitEnemy && Boolean(field.boards?.strike(pr, dt)) && !directHitBuilding;
    if (hitPlayer || hitEscort || directHitEnemy || directHitBuilding || hitBoard || hitGround || pr.age >= pr.maxLife) {
      try {
        const hitPt = _tmpHitPt.copy(pr.grp.position), lent = pr.kind === 'main' ? pr.owner?.hits : undefined; // 호위전차 주포의 피해(escort/fire.js)
        if (field.ready) field.onHit(pr, { hitPlayer, hitEscort, directHitEnemy, directHitBuilding, hitBoard, hitGround });
        const bullet = pr.kind === 'tracer' || pr.kind === 'enemyTracer';
        if (bullet && directHitEnemy) audio.playBulletHit('metal', hitPt);
        else if (bullet && hitGround && !hitPlayer && !hitEscort && !directHitBuilding) audio.playBulletHit('ground', hitPt);
        const bDir = _tmpBDir.copy(pr.vel).setY(0);
        if (hitPlayer || hitEscort) {
          const isHeavyHit = pr.kind === 'enemyShell' || pr.kind === 'enemyRocket';
          const nSparks = isHeavyHit ? 14 : 5;
          for (let si = 0; si < nSparks; si++) {
            spawnSprite({
              pos: _tmpParticlePos6.copy(hitPt),
              vel: _tmpParticleVel6.copy(pr.vel).normalize().multiplyScalar(-6 - Math.random() * 10).add(_tmpOffset2.set((Math.random() - 0.5) * 14, 3 + Math.random() * 8, (Math.random() - 0.5) * 14)),
              color: si % 2 === 0 ? 0xfff0b0 : 0xff942e,
              size0: isHeavyHit ? 0.36 : 0.20, size1: 0.04, life: 0.26 + Math.random() * 0.28,
              drag: 0.95, grav: -20, additive: true, opacity: 1.0
            });
          }
          if (isHeavyHit) {
            spawnSprite({ pos: _tmpParticlePos7.copy(hitPt), vel: _tmpParticleVel7.set(0, 1.2, 0), color: 0xffb347, size0: 1.4, size1: 3.4, life: 0.22, additive: true, opacity: 0.9 });
            spawnSprite({ pos: _tmpParticlePos8.copy(hitPt), vel: _tmpParticleVel8.set((Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 2), color: 0x4b4844, size0: 1.0, size1: 3.8, life: field.ready ? 2.4 : 1.1, drag: 0.93, grav: 0.6, opacity: 0.45, useCloud: true });
            if (hitPlayer) {
              late.hullRock = Math.min(0.06, late.hullRock + 0.012);
              late.camShake = Math.min(0.35, late.camShake + 0.08);
            }
          }
          if (hitEscort) { audio.playArmorRicochet(isHeavyHit, hitPt); field.squad.struck(hitEscort, pr.kind); } else audio.playArmorRicochet(isHeavyHit);
        }
        if (directHitEnemy) {
          // 적이 쏜 탄은 적을 맞히지 않으므로 목록에 없는 종류는 기관총탄으로 센다.
          const hit = lent ?? HITS[pr.kind] ?? HITS.tracer, dmg = directHitEnemy.isJet ? hit.jetDamage : hit.damage;
          damageEnemy(directHitEnemy, dmg, hitPt);
        }
        if (directHitBuilding) {
          damageBuilding(directHitBuilding, buildingDamageOf(pr), hitPt, bDir);
        }
        if (!pr.fromEnemy && (lent ?? HITS[pr.kind])?.splashRadiusM > 0) {
          const { splashRadiusM: splashR, splash: splashDmg } = lent ?? HITS[pr.kind];
          enemies.forEach(en => {
            if (!en.alive || en === directHitEnemy) return;
            getEnemyAimPos(en, tmpEPos);
            if (hitPt.distanceTo(tmpEPos) <= splashR) damageEnemy(en, splashDmg, hitPt);
          });
          if (refBuildings.visible && HITS[pr.kind].splashBuildingDamage) {
            buildingsNear(hitPt.x, hitPt.z, splashR + 3.0).forEach(b => {
              if (b.state !== 'intact' || b === directHitBuilding) return;
              const d2 = buildingGap(b, hitPt.x, hitPt.z);
              if (d2 <= splashR + 3.0) damageBuilding(b, (lent ?? HITS[pr.kind]).splashBuildingDamage, hitPt, bDir);
            });
          }
          if (pr.kind === 'main') {
            const ally = Boolean(pr.owner?.escort);
            spawnImpactExplosion(_tmpExplosion.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 1.0, ally);
            if (ally) audio.playEscortImpact(_tmpExplosion);
          }
          else if (pr.kind === 'grenade') spawnImpactExplosion(_tmpExplosion2.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 0.42);
          else if (pr.kind === 'podMissile') {
            spawnImpactExplosion(_tmpExplosion3.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), proxAirburst ? 0.92 : 0.78);
            if (proxAirburst) {
              // Proximity-fuse mid-air fragmentation ring & shrapnel burst
              for (let sf = 0; sf < 12; sf++) {
                const a1 = Math.random() * Math.PI * 2, a2 = (Math.random() - 0.5) * Math.PI;
                const sp = 14 + Math.random() * 18;
                spawnSprite({
                  pos: _tmpParticlePos9.copy(hitPt),
                  vel: _tmpParticleVel9.set(Math.cos(a1) * Math.cos(a2) * sp, Math.sin(a2) * sp, Math.sin(a1) * Math.cos(a2) * sp),
                  color: sf % 2 === 0 ? 0xfff6cc : 0xffaa38, size0: 0.36, size1: 0.05,
                  life: 0.24 + Math.random() * 0.16, drag: 0.92, grav: -6, additive: true, opacity: 0.96
                });
              }
            }
          }
          else if (pr.kind === 'missile') spawnImpactExplosion(_tmpExplosion4.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 0.55);
          else if (!late.airburst?.(pr.kind, hitPt)) spawnImpactExplosion(_tmpExplosion6.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), IMPACT_SCALE[pr.kind]);
        } else if (pr.fromEnemy && !hitPlayer && !hitEscort && (pr.kind === 'enemyShell' || pr.kind === 'enemyRocket')) {
          spawnImpactExplosion(_tmpExplosion5.set(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), pr.kind === 'enemyShell' ? 0.58 : 0.44);
        }
      } finally { field.blame = undefined; releaseProjectileAt(projectiles, i); }
    }
  }
  // Flamethrower napalm streams (ballistic gravity arc, zero dark smoke, lingering ground fire patches)
  for (let i = flameStreams.length - 1; i >= 0; i--) {
    const fs = flameStreams[i];
    fs.age += dt;
    if (fs.age >= fs.life) { releaseFlameAt(i); continue; }
    const u = fs.age / fs.life;
    fs.vel.multiplyScalar(Math.pow(FLAME_FLIGHT.drag, dt * 60));
    fs.vel.y -= FLAME_FLIGHT.gravity * dt;
    fs.pos.addScaledVector(fs.vel, dt);
    // 유효 사거리를 넘은 줄기는 거둔다. 쏜 뒤 선을 넘어 달아난 표적에게는 그 자리까지 간다.
    const rangeM = WEAPON_CATALOG.flamer.maxRangeM;
    if (fs.pos.distanceTo(fs.from) > (fs.target?.alive ? Math.max(rangeM, fs.from.distanceTo(fs.target.root.position)) : rangeM)) { releaseFlameAt(i); continue; }

    fs.emitAcc += dt;
    if (fs.emitAcc >= 0.028) {
      fs.emitAcc = 0;
      const colStart = u < 0.25 ? 0xfff0a8 : (u < 0.62 ? 0xff8c1a : 0xe03208);
      const colEnd   = u < 0.35 ? 0xff620e : 0x991604;
      spawnSprite({
        pos: fs.emitPos.copy(fs.pos).add(fs.offset.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25)),
        vel: fs.emitVel.copy(fs.vel).multiplyScalar(0.22).add(fs.offset.set((Math.random() - 0.5) * 1.4, 1.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4)),
        color: colStart, colorEnd: colEnd,
        size0: 0.32 + u * 0.55,
        peakSize: 1.15 + u * 1.45,
        size1: 0.35 + u * 0.4,
        peakT: 0.30,
        life: 0.28 + Math.random() * 0.16,
        drag: 0.91, grav: 2.2, additive: true, opacity: 0.88 * (1 - u * 0.35),
        useCloud: true, rotVel: (Math.random() - 0.5) * 4.5
      });
    }

    // Hit enemies (rapid incendiary DoT)
    let hitSomething = false;
    for (let ei = 0; ei < enemies.length; ei++) {
      const en = enemies[ei];
      if (!en.alive) continue;
      getEnemyAimPos(en, tmpEPos);
      if (fs.pos.distanceTo(tmpEPos) <= en.radius + 1.6 && (en === fs.target || fs.from.distanceTo(en.root.position) <= rangeM)) {
        const dmg = en.kind === 'light' ? FLAME.light : (en.kind === 'heavy' ? FLAME.heavy : FLAME.air);
        damageEnemy(en, dmg, fs.pos);
        hitSomething = true;
        break;
      }
    }
    // Hit buildings
    if (!hitSomething && refBuildings.visible) {
      const nearby = buildingsNear(fs.pos.x, fs.pos.z, 2);
      for (let bi = 0; bi < nearby.length; bi++) {
        const b = nearby[bi];
        if (b.state !== 'intact') continue;
        if (overBuilding(b, fs.pos.x, fs.pos.z, 0.8) && fs.pos.y >= b.baseY - 1.0 && fs.pos.y <= b.baseY + b.h + 0.6) {
          damageBuilding(b, FLAME.building, fs.pos, fs.offset.copy(fs.vel).setY(0));
          hitSomething = true;
          break;
        }
      }
    }
    // Ground contact -> spawn lingering ground fire patch
    const flameGroundY = sampleTerrainHeight(fs.pos.x, fs.pos.z);
    if (hitSomething || fs.pos.y <= flameGroundY + 0.25) {
      const gx = fs.pos.x, gz = fs.pos.z;
      const gy = Math.max(flameGroundY + 0.15, fs.pos.y <= flameGroundY + 0.25 ? flameGroundY + 0.15 : fs.pos.y);
      let merged = false;
      for (let gi = 0; gi < groundFires.length; gi++) {
        const gf = groundFires[gi];
        if (Math.hypot(gf.x - gx, gf.z - gz) < 2.2) {
          gf.life = Math.min(3.8, gf.life + 0.45);
          merged = true; break;
        }
      }
      if (!merged) igniteGround(gx, gy, gz);
      releaseFlameAt(i);
    }
  }

  // Lingering ground fire patches (flickering flame tongues + area burn DoT)
  for (let i = groundFires.length - 1; i >= 0; i--) {
    const gf = groundFires[i];
    gf.life -= dt;
    if (gf.life <= 0) { releaseFireAt(i); continue; }
    gf.acc += dt;
    if (gf.acc >= 0.11) {
      gf.acc = 0;
      const fade = Math.min(1, gf.life / 1.0);
      spawnSprite({
        pos: gf.emitPos.set(gf.x + (Math.random() - 0.5) * 1.3, gf.y + 0.15, gf.z + (Math.random() - 0.5) * 1.3),
        vel: gf.emitVel.set((Math.random() - 0.5) * 0.8, 2.2 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8),
        color: Math.random() < 0.4 ? 0xffe074 : 0xff6a14, colorEnd: 0xb81d06,
        size0: 0.45 * fade, peakSize: (1.35 + Math.random() * 0.65) * fade, size1: 0.25 * fade, peakT: 0.32,
        life: 0.42 + Math.random() * 0.22,
        drag: 0.94, grav: 1.6, additive: true, opacity: 0.82 * fade,
        useCloud: true, rotVel: (Math.random() - 0.5) * 2.5
      });
    }
    gf.dmgAcc += dt;
    if (gf.dmgAcc >= 0.25) {
      gf.dmgAcc = 0;
      for (let ei = 0; ei < enemies.length; ei++) {
        const en = enemies[ei];
        if (!en.alive || en.kind === 'air') continue;
        if (Math.hypot(en.root.position.x - gf.x, en.root.position.z - gf.z) <= en.radius + FLAME.ground.reachM) {
          damageEnemy(en, en.kind === 'light' ? FLAME.ground.light : FLAME.ground.other, gf.emitPos.set(gf.x, gf.y + 0.5, gf.z));
        }
      }
    }
  }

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

  // Falling detached structural tiers (cake / scatter / topple collapse physics)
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
  for (let i = crushedWrecks.length - 1; i >= 0; i--) {
    const w = crushedWrecks[i];
    if (w.isFallingAir && !w.crashed) {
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
          pos: _tmpParticlePos10.copy(w.root.position).add(_tmpOffset3.set((Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8)),
          vel: _tmpParticleVel10.set((Math.random() - 0.5) * 2.0, 1.4, (Math.random() - 0.5) * 2.0),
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
        if (crashBld) collapseBuilding(crashBld, _tmpVel.copy(w.vel).setY(0), _tmpPosition2.copy(w.root.position), 'shatter');
        w.root.position.y = gy + 0.72;
        w.baseY = gy + 0.72;
        w.crashed = true;
        w.age = 0;
        w.root.rotation.x = (Math.random() - 0.5) * 0.45;
        w.root.rotation.z = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.35);
        spawnImpactExplosion(_tmpExplosion6.set(w.root.position.x, gy + 0.8, w.root.position.z), 0.92);
        spawnWreckDebris(w.root.position, false);
        field.squad?.crashed(w.root.position);
      }
      continue;
    }
    w.age += dt;
    if (w.age <= w.holdDur) {
      w.smokeCd -= dt;
      if (w.smokeCd <= 0) {
        w.smokeCd = 0.24 + Math.random() * 0.22;
        const isFlame = w.age < 3.6 && Math.random() < 0.48;
        spawnSprite({
          pos: _tmpParticlePos11.set(w.root.position.x + (Math.random() - 0.5) * 1.4, w.baseY + 0.55, w.root.position.z + (Math.random() - 0.5) * 1.4),
          vel: _tmpParticleVel11.set((Math.random() - 0.5) * 0.9, isFlame ? 2.4 : 1.9, (Math.random() - 0.5) * 0.9),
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
  for (let i = shellCasings.length - 1; i >= 0; i--) {
    const c = shellCasings[i];
    c.age += dt;
    if (c.age >= c.life) {
      releaseCasingAt(i); continue;
    }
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
      }
    }
  }
}

document.getElementById('btn-fire').onclick = fireSalvo;
document.getElementById('btn-fire-sec').onclick = fireSecondaryWeapons;
