import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { buildingGap, buildingsNear, collapseBuilding, concreteDebris, damageBuilding, destructibleBuildings, fallingTiers, fracturedChunks, overBuilding, refBuildings, spawnBuildingDebris, spawnFloorDustRing } from '../world/buildings.js';
import { MAX_GROUND_FIRES, flameStreams, groundFires, projectiles, shellCasings, shockwaves, spawnShockwave, spawnImpactExplosion, spawnSprite, vfxParticles } from './spawn.js';
import { fireSalvo, matchesTargetMode } from '../weapons/guns.js';
import { crushedWrecks, enemies, enemyGroup } from '../enemies/assets.js';
import { damageEnemy, fireSecondaryWeapons, getEnemyAimPos, spawnWreckDebris } from '../enemies/combat.js';


// Manual enemy respawn only (triggered via UI respawn button or E key)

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
      scene.remove(p.sp); p.sp.material.dispose(); vfxParticles.splice(i, 1); continue;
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
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.age += dt;
    if (sw.age >= sw.life) {
      scene.remove(sw.mesh); sw.mesh.material.dispose(); shockwaves.splice(i, 1); continue;
    }
    const u = sw.age / sw.life;
    const ease = 1 - Math.pow(1 - u, 2.2);
    sw.mesh.scale.setScalar(sw.r0 + (sw.r1 - sw.r0) * ease);
    sw.mesh.position.addScaledVector(sw.vel, dt * (1 - u));
    sw.mesh.material.opacity = sw.opacity * (1 - u);
  }
  const tmpEPos = new THREE.Vector3();
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.age += dt;
    if (pr.kind === 'podMissile' || (pr.kind === 'missile' && pr.homingTarget)) {
      const armTime = pr.kind === 'missile' ? 0.06 : 0.065;
      if (pr.age > armTime) {
        if (!pr.homingTarget || !pr.homingTarget.alive || !pr.homingTarget.root.visible) {
          const mFwd = pr.vel.clone().normalize();
          let bestRe = null, bestD = 185;
          for (let ei = 0; ei < enemies.length; ei++) {
            const en = enemies[ei];
            if (!en.alive || !en.root.visible) continue;
            if (!matchesTargetMode(pr.targetMode || 'both', en)) continue;
            getEnemyAimPos(en, tmpEPos);
            const toE = tmpEPos.clone().sub(pr.grp.position);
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
          const toT = tmpEPos.clone().sub(pr.grp.position);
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
            const curDir = pr.vel.clone().normalize();
            // High-authority 3D steering so downhill/uphill shots pitch sharply without overshooting
            const yawRate = (isAirTarget ? 12.0 : (distT < 42 ? 10.5 : 7.2)) * dt;
            const pitchBoost = (absDy > 3.5 || distT < 45) ? 1.55 : 1.15;
            curDir.x = THREE.MathUtils.lerp(curDir.x, desiredDir.x, Math.min(1, yawRate));
            curDir.z = THREE.MathUtils.lerp(curDir.z, desiredDir.z, Math.min(1, yawRate));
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
    pr.grp.lookAt(pr.grp.position.clone().add(pr.vel));

    if (pr.kind === 'main') {
      if (Math.random() < 0.45) {
        spawnSprite({ pos: pr.grp.position.clone(), vel: pr.vel.clone().multiplyScalar(-0.14).add(new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4)), color: 0xffe08a, size0: 0.22, size1: 0.04, life: 0.26, drag: 0.96, grav: -14, additive: true, opacity: 0.9 });
      }
    } else if (pr.kind === 'enemyShell') {
      // Clean physical shell flight (no glowing tail or smoke)
    } else if (pr.kind === 'podMissile') {
      spawnSprite({ pos: pr.grp.position.clone(), vel: pr.vel.clone().multiplyScalar(-0.08), color: 0xffc64a, size0: 0.55, size1: 0.12, life: 0.16, drag: 0.92, additive: true, opacity: 0.9 });
      spawnSprite({ pos: pr.grp.position.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.45, (Math.random() - 0.5) * 1.1), color: 0xd8dad6, size0: 0.46, size1: 2.1, life: 0.72, drag: 0.94, opacity: 0.42, useCloud: true });
    } else if (pr.kind === 'missile' || pr.kind === 'enemyRocket') {
      spawnSprite({ pos: pr.grp.position.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2), color: 0xd8d6d0, size0: 0.42, size1: 2.0, life: 0.80, drag: 0.94, opacity: 0.46 });
    } else if (pr.kind === 'grenade' && Math.random() < 0.6) {
      spawnSprite({ pos: pr.grp.position.clone(), vel: new THREE.Vector3(0, 0.6, 0), color: 0x76726c, size0: 0.25, size1: 0.9, life: 0.45, opacity: 0.35 });
    }

    // 적의 탄이 탱크나 카메라 곁을 맞지 않고 지나가면 스치는 소리를 낸다.
    if (pr.kind === 'enemyTracer' && !pr.whizzed) {
      const gap = Math.min(pr.grp.position.distanceTo(tankRoot.position), audio.lib.listener ? pr.grp.position.distanceTo(audio.lib.listener.position) : Infinity);
      if (gap > (pr.nearest ?? Infinity) && pr.nearest < 14) { pr.whizzed = true; audio.playBulletWhiz(pr.grp.position); }
      pr.nearest = Math.min(gap, pr.nearest ?? Infinity);
    }

    let directHitEnemy = null;
    let proxAirburst = false;
    let hitPlayer = false;
    if (pr.fromEnemy) {
      const dxP = pr.grp.position.x - tankRoot.position.x;
      const dzP = pr.grp.position.z - tankRoot.position.z;
      const yP = field.ready ? pr.grp.position.y - tankRoot.position.y : pr.grp.position.y; // 원본은 지면이 0m 근처, 지도는 해발 높이다
      if (Math.hypot(dxP, dzP) <= 6.2 && yP >= 0.4 && yP <= 7.2) {
        hitPlayer = true;
      }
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
    if (refBuildings.visible && !directHitEnemy && !hitPlayer) {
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
    if (hitPlayer || directHitEnemy || directHitBuilding || hitGround || pr.age >= pr.maxLife) {
      const hitPt = pr.grp.position.clone();
      if (field.ready) field.onHit(pr, { hitPlayer, directHitEnemy, directHitBuilding, hitGround });
      const bullet = pr.kind === 'tracer' || pr.kind === 'enemyTracer';
      if (bullet && directHitEnemy) audio.playBulletHit('metal', hitPt);
      else if (bullet && hitGround && !hitPlayer && !directHitBuilding) audio.playBulletHit('ground', hitPt);
      const bDir = pr.vel.clone().setY(0);
      if (hitPlayer) {
        const isHeavyHit = pr.kind === 'enemyShell' || pr.kind === 'enemyRocket';
        const nSparks = isHeavyHit ? 14 : 5;
        for (let si = 0; si < nSparks; si++) {
          spawnSprite({
            pos: hitPt.clone(),
            vel: pr.vel.clone().normalize().multiplyScalar(-6 - Math.random() * 10).add(new THREE.Vector3((Math.random() - 0.5) * 14, 3 + Math.random() * 8, (Math.random() - 0.5) * 14)),
            color: si % 2 === 0 ? 0xfff0b0 : 0xff942e,
            size0: isHeavyHit ? 0.36 : 0.20, size1: 0.04, life: 0.26 + Math.random() * 0.28,
            drag: 0.95, grav: -20, additive: true, opacity: 1.0
          });
        }
        if (isHeavyHit) {
          spawnSprite({ pos: hitPt.clone(), vel: new THREE.Vector3(0, 1.2, 0), color: 0xffb347, size0: 1.4, size1: 3.4, life: 0.22, additive: true, opacity: 0.9 });
          spawnSprite({ pos: hitPt.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 2, 2.2, (Math.random() - 0.5) * 2), color: 0x4b4844, size0: 1.0, size1: 3.8, life: 1.1, drag: 0.93, grav: 0.6, opacity: 0.45, useCloud: true });
          late.hullRock = Math.min(0.06, late.hullRock + 0.012);
          late.camShake = Math.min(0.35, late.camShake + 0.08);
        }
        audio.playArmorRicochet(isHeavyHit);
      }
      if (directHitEnemy) {
        const dmg = pr.kind === 'main' ? 95 : (pr.kind === 'podMissile' ? (directHitEnemy.isJet ? 80 : 68) : (pr.kind === 'missile' ? (directHitEnemy.isJet ? 42 : 18) : (pr.kind === 'grenade' ? 6 : (directHitEnemy.isJet ? 4.5 : 1.5))));
        damageEnemy(directHitEnemy, dmg, hitPt);
      }
      if (directHitBuilding) {
        const bDmg = pr.kind === 'main' ? 155 : (pr.kind === 'podMissile' ? 95 : (pr.kind === 'enemyShell' ? 58 : ((pr.kind === 'missile' || pr.kind === 'enemyRocket') ? 20 : (pr.kind === 'grenade' ? 12 : 2))));
        damageBuilding(directHitBuilding, bDmg, hitPt, bDir);
      }
      if (!pr.fromEnemy && (pr.kind === 'main' || pr.kind === 'podMissile' || pr.kind === 'grenade' || pr.kind === 'missile')) {
        const splashR = pr.kind === 'main' ? 8.5 : (pr.kind === 'podMissile' ? 6.5 : (pr.kind === 'missile' ? 5.0 : 4.2));
        const splashDmg = pr.kind === 'main' ? 65 : (pr.kind === 'podMissile' ? 42 : (pr.kind === 'missile' ? 6 : 4));
        enemies.forEach(en => {
          if (!en.alive || en === directHitEnemy) return;
          getEnemyAimPos(en, tmpEPos);
          if (hitPt.distanceTo(tmpEPos) <= splashR) damageEnemy(en, splashDmg, hitPt);
        });
        if (refBuildings.visible && pr.kind === 'main') {
          buildingsNear(hitPt.x, hitPt.z, splashR + 3.0).forEach(b => {
            if (b.state !== 'intact' || b === directHitBuilding) return;
            const d2 = buildingGap(b, hitPt.x, hitPt.z);
            if (d2 <= splashR + 3.0) damageBuilding(b, 95, hitPt, bDir);
          });
        }
        if (pr.kind === 'main') spawnImpactExplosion(new THREE.Vector3(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 1.0);
        else if (pr.kind === 'grenade') spawnImpactExplosion(new THREE.Vector3(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 0.42);
        else if (pr.kind === 'podMissile') {
          spawnImpactExplosion(new THREE.Vector3(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), proxAirburst ? 0.92 : 0.78);
          if (proxAirburst) {
            // Proximity-fuse mid-air fragmentation ring & shrapnel burst
            spawnShockwave({ pos: hitPt.clone(), normal: new THREE.Vector3(0, 1, 0), color: 0xffe4a0, r0: 0.8, r1: 9.5, life: 0.28, opacity: 0.82 });
            for (let sf = 0; sf < 12; sf++) {
              const a1 = Math.random() * Math.PI * 2, a2 = (Math.random() - 0.5) * Math.PI;
              const sp = 14 + Math.random() * 18;
              spawnSprite({
                pos: hitPt.clone(),
                vel: new THREE.Vector3(Math.cos(a1) * Math.cos(a2) * sp, Math.sin(a2) * sp, Math.sin(a1) * Math.cos(a2) * sp),
                color: sf % 2 === 0 ? 0xfff6cc : 0xffaa38, size0: 0.36, size1: 0.05,
                life: 0.24 + Math.random() * 0.16, drag: 0.92, grav: -6, additive: true, opacity: 0.96
              });
            }
          }
        }
        else if (pr.kind === 'missile') spawnImpactExplosion(new THREE.Vector3(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), 0.55);
      } else if (pr.fromEnemy && !hitPlayer && (pr.kind === 'enemyShell' || pr.kind === 'enemyRocket')) {
        spawnImpactExplosion(new THREE.Vector3(hitPt.x, Math.max(0.1, hitPt.y), hitPt.z), pr.kind === 'enemyShell' ? 0.58 : 0.44);
      }
      scene.remove(pr.grp); projectiles.splice(i, 1);
    }
  }
  // Flamethrower napalm streams (ballistic gravity arc, zero dark smoke, lingering ground fire patches)
  for (let i = flameStreams.length - 1; i >= 0; i--) {
    const fs = flameStreams[i];
    fs.age += dt;
    if (fs.age >= fs.life) { flameStreams.splice(i, 1); continue; }
    const u = fs.age / fs.life;
    fs.vel.multiplyScalar(Math.pow(0.975, dt * 60));
    fs.vel.y += -13.5 * dt;
    fs.pos.addScaledVector(fs.vel, dt);

    fs.emitAcc += dt;
    if (fs.emitAcc >= 0.028) {
      fs.emitAcc = 0;
      const colStart = u < 0.25 ? 0xfff0a8 : (u < 0.62 ? 0xff8c1a : 0xe03208);
      const colEnd   = u < 0.35 ? 0xff620e : 0x991604;
      spawnSprite({
        pos: fs.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25)),
        vel: fs.vel.clone().multiplyScalar(0.22).add(new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4)),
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
      if (fs.pos.distanceTo(tmpEPos) <= en.radius + 1.6) {
        const dmg = en.kind === 'light' ? 3.2 : (en.kind === 'heavy' ? 1.8 : 2.0);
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
          damageBuilding(b, 4.5, fs.pos, fs.vel.clone().setY(0));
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
      if (!merged) {
        if (groundFires.length >= MAX_GROUND_FIRES) groundFires.shift();
        groundFires.push({ x: gx, y: gy, z: gz, life: 2.6 + Math.random() * 1.1, acc: 0, dmgAcc: 0 });
      }
      flameStreams.splice(i, 1);
    }
  }

  // Lingering ground fire patches (flickering flame tongues + area burn DoT)
  for (let i = groundFires.length - 1; i >= 0; i--) {
    const gf = groundFires[i];
    gf.life -= dt;
    if (gf.life <= 0) { groundFires.splice(i, 1); continue; }
    gf.acc += dt;
    if (gf.acc >= 0.11) {
      gf.acc = 0;
      const fade = Math.min(1, gf.life / 1.0);
      spawnSprite({
        pos: new THREE.Vector3(gf.x + (Math.random() - 0.5) * 1.3, gf.y + 0.15, gf.z + (Math.random() - 0.5) * 1.3),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 2.2 + Math.random() * 1.8, (Math.random() - 0.5) * 0.8),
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
        if (Math.hypot(en.root.position.x - gf.x, en.root.position.z - gf.z) <= en.radius + 2.2) {
          damageEnemy(en, en.kind === 'light' ? 2.4 : 1.1, new THREE.Vector3(gf.x, gf.y + 0.5, gf.z));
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
            pos: new THREE.Vector3(b.x + (Math.random() - 0.5) * b.w * 0.5, b.baseY + b.h * 0.38, b.z + (Math.random() - 0.5) * b.d * 0.5),
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.0 + Math.random() * 1.6, (Math.random() - 0.5) * 1.4),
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
    if (ft.mode === 'cake' && !ft.ringBurstDone) {
      ft.ringBurstDone = true;
      spawnFloorDustRing(ft.grp.position.x, ft.grp.position.y + 0.4, ft.grp.position.z, Math.max(ft.building.w, ft.building.d) * 0.52, 12);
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
            spawnFloorDustRing(ft.grp.position.x, gY + 0.5, ft.grp.position.z, Math.max(ft.building.w, ft.building.d) * 0.68, 16);
            spawnBuildingDebris(ft.grp.position.x, gY + 0.8, ft.grp.position.z, ft.building.w * 0.9, 2.5, ft.building.d * 0.9, 8, new THREE.Vector3(0, 0, 0));
          } else {
            spawnShockwave({
              pos: new THREE.Vector3(ft.grp.position.x, gY + 0.22, ft.grp.position.z),
              normal: new THREE.Vector3(0, 1, 0),
              color: 0x9b958c, r0: 2.5, r1: ft.isTopTier ? 18.0 : 11.0,
              life: 0.95, opacity: 0.56
            });
            spawnBuildingDebris(ft.grp.position.x, gY + 1.2, ft.grp.position.z, 8, 4, 8, ft.isTopTier ? 16 : 8, ft.vel.clone().normalize());
            for (let p = 0; p < (ft.isTopTier ? 16 : 8); p++) {
              spawnSprite({
                pos: new THREE.Vector3(ft.grp.position.x + (Math.random() - 0.5) * 5, gY + 1.0, ft.grp.position.z + (Math.random() - 0.5) * 5),
                vel: new THREE.Vector3((Math.random() - 0.5) * 9, 2.2 + Math.random() * 4.5, (Math.random() - 0.5) * 9),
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
          ft.grp.visible = false;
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
          pos: new THREE.Vector3(ch.mesh.position.x, chGroundY + 0.4, ch.mesh.position.z),
          vel: new THREE.Vector3(ch.vel.x * 0.25, 1.4 + Math.random() * 2.2, ch.vel.z * 0.25),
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
      scene.remove(db.mesh); concreteDebris.splice(i, 1); continue;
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
      w.smokeCd -= dt;
      if (w.smokeCd <= 0) {
        w.smokeCd = 0.055;
        const isFire = Math.random() < 0.42;
        spawnSprite({
          pos: w.root.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.2, (Math.random() - 0.5) * 0.8)),
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, 1.4, (Math.random() - 0.5) * 2.0),
          color: isFire ? 0xff7820 : 0x242220,
          size0: isFire ? 1.0 : 1.3, size1: isFire ? 2.6 : 5.2,
          life: isFire ? 0.45 : 1.5, drag: 0.95, grav: 0.5,
          additive: isFire, opacity: isFire ? 0.9 : 0.62, useCloud: true, rotVel: (Math.random() - 0.5) * 1.6
        });
      }
      let crashBld = null;
      if (w.isJet && refBuildings.visible) {
        const wp = w.root.position;
        const nearby = buildingsNear(wp.x, wp.z, 4);
        for (let bi = 0; bi < nearby.length; bi++) {
          const b = nearby[bi];
          if (b.state !== 'intact') continue;
          if (overBuilding(b, wp.x, wp.z, 2.5) && wp.y >= b.baseY && wp.y <= b.baseY + b.h + 1.5) {
            crashBld = b; break;
          }
        }
      }
      const gy = sampleTerrainHeight(w.root.position.x, w.root.position.z);
      if (crashBld || w.root.position.y <= gy + 0.72) {
        if (crashBld) collapseBuilding(crashBld, w.vel.clone().setY(0), w.root.position.clone(), 'shatter');
        w.root.position.y = gy + 0.72;
        w.baseY = gy + 0.72;
        w.crashed = true;
        w.age = 0;
        w.root.rotation.x = (Math.random() - 0.5) * 0.45;
        w.root.rotation.z = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.35);
        spawnImpactExplosion(new THREE.Vector3(w.root.position.x, gy + 0.8, w.root.position.z), 0.92);
        spawnWreckDebris(w.root.position, false);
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
          pos: new THREE.Vector3(w.root.position.x + (Math.random() - 0.5) * 1.4, w.baseY + 0.55, w.root.position.z + (Math.random() - 0.5) * 1.4),
          vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, isFlame ? 2.4 : 1.9, (Math.random() - 0.5) * 0.9),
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
        enemyGroup.remove(w.root);
        crushedWrecks.splice(i, 1);
      }
    }
  }
  for (let i = shellCasings.length - 1; i >= 0; i--) {
    const c = shellCasings[i];
    c.age += dt;
    if (c.age >= c.life) {
      scene.remove(c.mesh); shellCasings.splice(i, 1); continue;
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
