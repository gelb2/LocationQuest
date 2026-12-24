import * as THREE from '../compat/three.js';
import { ordnance, bombCapacity } from './ordnance.js';
export { bombCapacity };
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { buildingGap, buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { spawnProjectile } from '../weapons/guns.js';
import { spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { enemies, hpBgMat } from './assets.js';
import { renewState } from './station.js';
import { buildUnit } from './factory/unit.js';
import { flyingSize, specOf } from './units/index.js';
// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const _tmpDropPos = new THREE.Vector3(), _tmpOffset = new THREE.Vector3();
const _tmpDropVel = new THREE.Vector3(), _tmpPosition = new THREE.Vector3();
const _tmpOffset2 = new THREE.Vector3(), _tmpPoint = new THREE.Vector3();
const _tmpParticlePos = new THREE.Vector3(), _tmpParticleVel = new THREE.Vector3();
const _tmpParticlePos2 = new THREE.Vector3(), _tmpParticleVel2 = new THREE.Vector3();
const _tmpParticlePos3 = new THREE.Vector3(), _tmpParticleVel3 = new THREE.Vector3();
const _tmpLookPt = new THREE.Vector3(), _tmpParticlePos4 = new THREE.Vector3();
const _tmpParticleVel4 = new THREE.Vector3(), _tmpHitPos = new THREE.Vector3();
const _tmpBDir = new THREE.Vector3(), _tmpLead = new THREE.Vector3();


// --- HIGH-ALTITUDE DIVE-BOMBING FIGHTER JET (KF-15K / KF-21 STYLE) & FREE-FALL BOMBS ---
const jetDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b424a, roughness: 0.50, metalness: 0.62 });
const jetAbMat = new THREE.MeshBasicMaterial({ color: 0xff9a38, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
const jetShadowMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide });
const bombMat = new THREE.MeshStandardMaterial({ color: 0x3f4738, roughness: 0.68, metalness: 0.35 });
const bombNoseMat = new THREE.MeshStandardMaterial({ color: 0xd9b33a, roughness: 0.5, metalness: 0.3 });

export const freeFallBombs = [];
const jetFlares = [];

export function buildFighterJetMesh(tier = 0, spec = specOf('jet')) {
  const unit = buildUnit('jet', spec, tier), { root, bodyPivot, pylonBombs } = unit, abCones = [];
  const shGrp = new THREE.Group();
  for (const [x, y, z, r] of unit.burners) { const ab = new THREE.Mesh(new THREE.ConeGeometry(r * 0.8, 3.8, 14), jetAbMat); ab.rotation.x = -Math.PI * 0.5; ab.position.set(x, y, z); bodyPivot.add(ab); abCones.push(ab); }
  const { L, S, W, wz, wr } = unit.shade; for (const [w, d, z] of [[W, L * 0.94, 0], [S * 0.94, wr, wz], [S * 0.5, L * 0.12, -L * 0.36]]) { const part = new THREE.Mesh(new THREE.PlaneGeometry(w, d), jetShadowMat); part.rotation.x = -Math.PI * 0.5; part.position.z = z; shGrp.add(part); }

  // HP bar
  const barW = 5.4;
  const hpGroup = new THREE.Group();
  hpGroup.position.y = 3.6;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(barW + 0.18, 0.44), hpBgMat);
  hpGroup.add(bg);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xff4d4d, side: THREE.DoubleSide });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(barW, 0.28), fillMat);
  fill.position.z = 0.02;
  hpGroup.add(fill);
  root.add(hpGroup);
  root.scale.setScalar(flyingSize.jet);
  hpGroup.scale.setScalar(1 / flyingSize.jet);

  return { root, bodyPivot, hpGroup, fill, fillMat, barW, abCones, pylonBombs, leadingEdges: unit.leadingEdges, shadowMesh: shGrp, spec };
}

// 폭탄은 한 번 만들어 두고 같은 지오메트리로 떨어뜨린다.
const bombShape = (() => {
  const grp = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.3, 8), bombMat);
  body.rotation.x = Math.PI * 0.5;
  grp.add(body);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 8), bombNoseMat);
  tip.rotation.x = Math.PI * 0.5; tip.position.z = 1.42;
  grp.add(tip);
  const fin1 = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.55), jetDarkMat);
  fin1.position.z = -1.1; grp.add(fin1);
  const fin2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.55), jetDarkMat);
  fin2.position.z = -1.1; grp.add(fin2);
  return grp;
})();
export const bombParts = bombShape.children;

let stock;
export function prepareOrdnance() {
  const pool = ordnance(scene, bombShape, freeFallBombs, jetFlares);
  stock = pool;
  return { inventory: pool.inventory, dispose() {
    if (stock === pool) stock = undefined;
    pool.dispose();
  } };
}
export function clearOrdnance() { stock?.clear(); }

function placeJetShadow(e, yaw) {
  e.shadowMesh.visible = e.root.visible && e.jetProgress > -185 && e.jetProgress < 175;
  if (!e.shadowMesh.visible) return;
  const { x, y, z } = e.root.position;
  const sx = x + e.jetDir.x * 10, sz = z + e.jetDir.z * 10;
  const ground = sampleTerrainHeight(sx, sz);
  const scale = flyingSize.jet * THREE.MathUtils.clamp(1.65 - (y - ground) / 170, .75, 1.55);
  e.shadowMesh.position.set(sx, ground + .26, sz);
  e.shadowMesh.rotation.y = yaw ?? Math.atan2(e.jetDir.x, e.jetDir.z);
  e.shadowMesh.scale.set(scale, 1, scale);
}

const doorstep = { root: { position: new THREE.Vector3() } };
/** 아직 없는 전투기가 들어올 자리. 가까운 차를 고를 때 쓴다. */
function cameFrom(arrival) {
  if (!arrival) return undefined;
  const { x, z } = tankRoot.position, toward = arrival.angle + Math.PI * 1.5;
  doorstep.root.position.set(x - Math.cos(toward) * 155, 0, z - Math.sin(toward) * 155);
  return doorstep;
}
/** 지도 전투의 피아식별 반전 중에는 지상군을 노린다(battle/enemy-target.js). 노릴 지상군이 없으면 뜨지 않는다. */
export function planFighterJetSortie(arrival, random = Math.random, country, by) {
  const prey = field.enemyTarget?.('jet', country, by ?? cameFrom(arrival));
  if (prey === null) return;
  const tgt = (prey?.root ?? tankRoot).position;
  const sinT = Math.sin(tankRoot.rotation.y), cosT = Math.cos(tankRoot.rotation.y);
  const leadDist = THREE.MathUtils.clamp((late.steeringPolicy.vL + late.steeringPolicy.vR) * 0.5 * 1.35, -14, 24);
  const ahead = prey?.escort ? _tmpLead.set(prey.vx, 0, prey.vz).multiplyScalar((arrival ? 155 : 245) / 72) : prey && field.velocity(prey, _tmpLead).multiplyScalar((arrival ? 155 : 245) / 72);
  const aimX = tgt.x + (ahead ? ahead.x : sinT * leadDist) + (random() - 0.5) * 8;
  const aimZ = tgt.z + (ahead ? ahead.z : cosT * leadDist) + (random() - 0.5) * 8;
  const aimY = sampleTerrainHeight(aimX, aimZ);

  let toward = random() * Math.PI * 2, pullout, found = false;
  const start = arrival ? 155 : 245;
  for (let i = 0; i < (arrival ? 24 : 1); i++) {
    if (arrival) toward = arrival.angle + Math.PI * 1.5 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 12;
    const x = Math.cos(toward), z = Math.sin(toward);
    pullout = Math.max(aimY + 29, 31);
    if (field.ready) pullout = Math.max(pullout, field.skyline(aimX, aimZ, x, z) + 8);
    if (!arrival || arrival.outside(aimX - x * start, pullout + 104 * ((start - 12) / 233) ** 1.35, aimZ - z * start, 9)) { found = true; break; }
  }
  if (!found) return;
  const dirX = Math.cos(toward), dirZ = Math.sin(toward);
  const x = aimX - dirX * start, y = pullout + 104 * ((start - 12) / 233) ** 1.35, z = aimZ - dirZ * start;
  return { x, y, z, aimX, aimY, aimZ, dirX, dirZ, pullout, start, prey: prey?.escort ? undefined : prey, foe: prey?.escort ? prey : undefined };
}

function setupJetSortiePass(e, initialDelay = 0, arrival) {
  const site = arrival?.site ?? planFighterJetSortie(arrival, Math.random, e.country, e);
  if (!site) return false;
  const { x, y, z, aimX, aimY, aimZ, dirX, dirZ, pullout, start } = site;
  e.jetDir.set(dirX, 0, dirZ);
  e.jetAim.set(aimX, aimY, aimZ);
  e.jetProgress = -start;
  e.prey = site.prey;
  e.foe = site.foe; // 이번 강하에서 폭탄을 떨어뜨릴 호위전차
  e.jetPhase = initialDelay > 0 ? 'delay' : 'approach';
  e.jetTimer = initialDelay;
  e.jetSpeed = 72.0;
  e.jetPulloutAlt = pullout;
  e.jetBombsLeft = 4;
  e.jetBombCd = 0;
  e.jetFlaresLeft = 3;
  e.mgBurstLeft = site.prey ? 10 : 0;
  e.mgShotCd = 0;
  e.jetFlareCd = 0;
  e.jetBankDir = Math.random() < 0.5 ? -1 : 1;
  e.jetPass.loop?.stop();
  e.jetPass.loop = null;
  e.jetPass.over = e.jetPass.away = false;
  e.jetVaporCd = 0;
  e.pylonBombs.forEach(b => { b.visible = true; });

  e.root.position.set(x, y, z);
  e.root.visible = initialDelay <= 0;
  placeJetShadow(e);
  return true;
}

export function spawnFighterJetSortie(initialDelay = 0, arrival) {
  if (field.hasRoom && !field.hasRoom()) return;
  const site = arrival && (arrival.site ?? planFighterJetSortie(arrival, Math.random, arrival.spec?.country));
  if (arrival && !site) return;
  const jm = late.takeUnit('jet', arrival?.spec);
  if (!jm) return;
  const e = jm.state;
  renewState(e, 0, 0);
  e.id = late.enemySeq++;
  e.kind = 'air';
  e.isJet = true;
  e.called = false;
  e.country = jm.spec.country;
  e.name = jm.spec.name;
  e.alive = true;
  e.crushLevel = 99;
  e.stationary = true;
  e.hp = 75;
  e.maxHp = 75;
  e.radius = 6.4 * flyingSize.jet;
  e.aimY = 0.4 * flyingSize.jet;
  e.barW = jm.barW;
  e.spec = jm.spec;
  e.root = jm.root;
  e.bodyPivot = jm.bodyPivot;
  e.hpGroup = jm.hpGroup;
  e.fill = jm.fill;
  e.fillMat = jm.fillMat;
  e.abCones = jm.abCones;
  e.pylonBombs = jm.pylonBombs;
  e.leadingEdges = jm.leadingEdges;
  e.shadowMesh = jm.shadowMesh;
  e.turretGrp = null;
  e.wheels = jm.wheels;
  e.mainRotor = null;
  e.tailRotor = null;
  e.barrelRecoilGrp = null;
  e.muzzleFlash = null;
  e.mgGrp = null;
  e.mgFlash = null;
  e.coaxFlash = null;
  e.chinGunGrp = null;
  e.trackShoeMesh = null;
  e.navStrobe = null;
  e.trackDist = 0;
  e.barrelRecoil = 0;
  e.hullRock = 0;
  e.muzzleFlashLife = 0;
  e.mgFlashLife = 0;
  e.smokeTimer = 0;
  e.crushing = false;
  e.crushProgress = 0;
  e.crushSoundCd = 0;
  e.crushTwistSign = 1;
  e.mainFireCd = 99;
  e.mgBurstLeft = 0;
  e.mgShotCd = 0;
  e.mgBurstCd = 99;
  e.rocketCd = 99;
  e.rocketParity = 0;
  e.orbitAng = 0;
  e.orbitDist = 0;
  e.orbitAlt = 120;
  e.orbitSpd = 0;
  e.anchorX = 0;
  e.anchorZ = 0;
  const motion = jm.flight;
  e.jetPass = motion.pass;
  e.jetDir = motion.jetDir;
  e.jetAim = motion.jetAim;
  e.jetVel = motion.jetVel.set(0, 0, 0);
  if (!setupJetSortiePass(e, initialDelay, site && { site })) return;

  enemies.push(e);
  return e;
}

export function updateJetEnemy(e, dt) {
  if (e.jetPhase === 'delay' || e.jetPhase === 'cooldown') {
    e.jetTimer -= dt;
    e.root.visible = false;
    e.shadowMesh.visible = false;
    if (e.jetTimer <= 0 && late.enemyFireEnabled) {
      setupJetSortiePass(e, 0);
    }
    return;
  }

  e.root.visible = true;
  e.jetProgress += e.jetSpeed * dt;
  const p = e.jetProgress; // -245 -> 0 (target pass) -> +260 (egress)
  const wx = e.jetAim.x + e.jetDir.x * p;
  const wz = e.jetAim.z + e.jetDir.z * p;
  const groundHere = sampleTerrainHeight(wx, wz);

  // Compute altitude & pitch curve: steep dive from high altitude -> pullout -> steep afterburner climb
  let wy, pitchRad, bankRad = 0, abScale = 0.55;
  if (p < -12) {
    // High-altitude approach & steep dive (-245 .. -12)
    const t = THREE.MathUtils.clamp((-12 - p) / 233, 0, 1);
    wy = e.jetPulloutAlt + 104 * Math.pow(t, 1.35);
    pitchRad = 0.44 * Math.pow(t, 0.35); // nose down (+X rotation pitches nose down when facing +Z)
    e.jetPhase = p > -145 ? 'dive' : 'approach';
    abScale = 0.45;
  } else {
    // High-G pull-up & afterburner egress (-12 .. +260)
    const t = THREE.MathUtils.clamp((p + 12) / 240, 0, 1);
    wy = e.jetPulloutAlt + 135 * Math.pow(t, 1.48);
    pitchRad = -0.64 * Math.min(1, t * 2.6); // nose pitched sharply upward
    bankRad = e.jetBankDir * 0.42 * Math.sin(Math.min(1, t * 1.8) * Math.PI);
    e.jetPhase = 'pullup';
    abScale = 1.45 + Math.random() * 0.35;
  }

  const velVec = e.jetVel;
  velVec.set(wx, wy, wz).sub(e.root.position).divideScalar(Math.max(1e-4, dt));
  e.root.position.set(wx, wy, wz);

  const yaw = Math.atan2(e.jetDir.x, e.jetDir.z);
  e.root.rotation.set(0, yaw, 0);
  e.bodyPivot.rotation.set(pitchRad, 0, bankRad);
  if (e.leadingEdges) {
    const angle = 0.025 + Math.max(0, -pitchRad) * 0.31;
    for (const edge of e.leadingEdges) edge.rotation.x += (angle - edge.rotation.x) * Math.min(1, dt * 9);
  }

  // Afterburner flare scaling
  e.abCones.forEach(ab => {
    ab.scale.set(0.9 + Math.random() * 0.2, abScale, 0.9 + Math.random() * 0.2);
  });

  placeJetShadow(e, yaw);

  // 접근음 → 머리 위 통과음 → 이탈음. 파일이 없으면 원본처럼 통과음 하나만 낸다.
  audio.playJetPass(e.jetPass, -p / e.jetSpeed, e.root.position);
  // 반전한 전투기는 폭탄을 떨어뜨리기 전에 목표를 기총으로 쓸고 지나간다. 탄과 발사 간격, 산포는 헬기의 기총과 같다.
  if (e.prey?.alive && e.mgBurstLeft > 0 && p >= -150 && p < -72) {
    e.mgShotCd -= dt;
    if (e.mgShotCd <= 0) {
      if (e.mgBurstLeft === 10) audio.playJetStrafe(e.root.position);
      e.mgBurstLeft--;
      e.mgShotCd = 0.10;
      const muzzle = _tmpDropPos.copy(e.root.position).addScaledVector(e.jetDir, e.radius + 5);
      const target = e.prey.root.position, vel = _tmpDropVel.set(target.x, target.y + e.prey.aimY, target.z).sub(muzzle).normalize().multiplyScalar(102).add(velVec);
      vel.x += (Math.random() - 0.5) * 4.2; vel.y += (Math.random() - 0.5) * 3.0; vel.z += (Math.random() - 0.5) * 4.2;
      spawnProjectile({ pos: muzzle, vel, kind: 'tracer', owner: e, targetMode: 'ground' });
    }
  }
  // Free-fall bomb ripple drop during dive (-68 .. -18)
  if (late.enemyFireEnabled && e.jetBombsLeft > 0 && p >= -72 && (!field.attacking || field.attacking(e))) {
    e.jetBombCd -= dt;
    if (e.jetBombCd <= 0) {
      e.jetBombCd = 0.135;
      const idx = 4 - e.jetBombsLeft;
      e.jetBombsLeft--;
      if (e.pylonBombs[idx]) e.pylonBombs[idx].visible = false;
      const dropPos = _tmpDropPos.copy(e.root.position).add(_tmpOffset.set((Math.random() - 0.5) * 2.2 * (e.waveLevel?.spread ?? 1), -1.2, (Math.random() - 0.5) * 2.2 * (e.waveLevel?.spread ?? 1)));
      const dropVel = _tmpDropVel.copy(velVec).multiplyScalar(0.56);
      dropVel.y = Math.min(-14, dropVel.y * 0.7);
      stock.drop(dropPos, dropVel, e, field.seeded);
      if (e.foe?.live) field.stats.escort.bombs++;
      if (idx === 0 || idx === 2) audio.playBombWhistle();
    }
  }

  // High-G pull-up defensive flares + wingtip condensation vapor
  if (e.jetPhase === 'pullup' && e.jetFlaresLeft > 0 && p > 4) {
    e.jetFlareCd -= dt;
    if (e.jetFlareCd <= 0) {
      e.jetFlareCd = 0.22;
      e.jetFlaresLeft--;
      const sideX = -e.jetDir.z, sideZ = e.jetDir.x;
      const sgn = e.jetFlaresLeft % 2 === 0 ? 1 : -1;
      stock.flare(
        _tmpPosition.copy(e.root.position).add(_tmpOffset2.set(0, -0.6, 0)),
        _tmpPoint.set(e.jetDir.x * 16 + sideX * sgn * 14, -4 - Math.random() * 5, e.jetDir.z * 16 + sideZ * sgn * 14)
      );
    }
  }

  e.jetVaporCd -= dt;
  if (e.jetVaporCd <= 0 && p > -120 && p < 140) {
    e.jetVaporCd = e.jetPhase === 'pullup' ? 0.025 : 0.055;
    const rightX = -e.jetDir.z, rightZ = e.jetDir.x;
    for (const side of [-1, 1]) {
      const span = side * 6.4 * flyingSize.jet;
      spawnSprite({
        pos: _tmpParticlePos.set(wx + rightX * span, wy, wz + rightZ * span),
        vel: _tmpParticleVel.set((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8),
        color: 0xe2e8ee, size0: 0.45, size1: 2.4,
        life: e.jetPhase === 'pullup' ? 0.85 : 0.48,
        drag: 0.96, grav: 0.05, opacity: e.jetPhase === 'pullup' ? 0.42 : 0.22, useCloud: true
      });
    }
  }

  // Exit offscreen -> enter loiter cooldown before next sortie
  if (p > 255) {
    e.jetPhase = 'cooldown';
    e.jetTimer = field.attackDelay ? field.attackDelay(14, 18.5, e.waveLevel, Math.random()) : 14 + Math.random() * 4.5;
    e.root.visible = false;
    e.shadowMesh.visible = false;
  }
}

export function updateFreeFallBombsAndMarkers(dt) {
  // Update decoy flares
  for (let i = jetFlares.length - 1; i >= 0; i--) {
    const fl = jetFlares[i];
    fl.age += dt;
    if (fl.age >= fl.life) { stock.releaseFlare(fl); continue; }
    fl.vel.y -= 11.5 * dt;
    fl.vel.multiplyScalar(Math.pow(0.55, dt));
    fl.pos.addScaledVector(fl.vel, dt);
    fl.emitCd -= dt;
    if (fl.emitCd <= 0) {
      fl.emitCd = 0.03;
      spawnSprite({
        pos: _tmpParticlePos2.copy(fl.pos), vel: _tmpParticleVel2.set((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2),
        color: 0xfff0b0, colorEnd: 0xff8a24, size0: 1.05, size1: 0.25, life: 0.16, additive: true, opacity: 0.95
      });
      spawnSprite({
        pos: _tmpParticlePos3.copy(fl.pos), vel: _tmpParticleVel3.set((Math.random() - 0.5) * 0.9, 1.0, (Math.random() - 0.5) * 0.9),
        color: 0xd8dce0, size0: 0.5, size1: 2.8, life: 0.95, drag: 0.95, grav: 0.2, opacity: 0.36, useCloud: true
      });
    }
  }

  // Update ballistic free-fall iron bombs
  for (let i = freeFallBombs.length - 1; i >= 0; i--) {
    const fb = freeFallBombs[i];
    fb.age += dt;
    fb.vel.y -= 28.0 * dt;
    fb.grp.position.addScaledVector(fb.vel, dt);
    // Orient bomb nose along velocity vector
    const lookPt = _tmpLookPt.copy(fb.grp.position).add(fb.vel);
    fb.grp.lookAt(lookPt);

    fb.smokeCd -= dt;
    if (fb.smokeCd <= 0) {
      fb.smokeCd = 0.035;
      spawnSprite({
        pos: _tmpParticlePos4.copy(fb.grp.position), vel: _tmpParticleVel4.set(0, 0.2, 0),
        color: 0xc2c6ca, size0: 0.35, size1: 1.5, life: 0.38, drag: 0.94, grav: 0, opacity: 0.25, useCloud: true
      });
    }

    const pp = fb.grp.position;
    let hitBld = null;
    if (refBuildings.visible) {
      const nearby = buildingsNear(pp.x, pp.z, 2);
      for (let bi = 0; bi < nearby.length; bi++) {
        const b = nearby[bi];
        if (b.state !== 'intact') continue;
        if (overBuilding(b, pp.x, pp.z, 0.8) && pp.y >= b.baseY - 1.0 && pp.y <= b.baseY + b.h + 0.8) {
          hitBld = b; break;
        }
      }
    }
    const gy = sampleTerrainHeight(pp.x, pp.z);
    if (hitBld || pp.y <= gy + 0.35 || fb.age > 8.0) {
      const hitPos = _tmpHitPos.set(pp.x, Math.max(gy + 0.3, pp.y), pp.z);
      const blame = fb.owner?.prey ? 'iffSpoof' : undefined;
      stock.releaseBomb(fb);

      // Heavy 500lb free-fall bomb detonation!
      spawnImpactExplosion(hitPos, 1.42);
      late.camShake = Math.min(0.65, late.camShake + 0.34);

      // Collateral destruction on Seoul buildings!
      if (refBuildings.visible) {
        const bDir = _tmpBDir.copy(fb.vel).setY(0);
        if (hitBld) damageBuilding(hitBld, 320, hitPos, bDir);
        buildingsNear(hitPos.x, hitPos.z, 16).forEach(b => {
          if (b.state !== 'intact' || b === hitBld) return;
          const d2 = buildingGap(b, hitPos.x, hitPos.z);
          if (d2 <= 15.5) damageBuilding(b, 220 * (1 - d2 / 18.0), hitPos, bDir);
        });
      }

      // Blast impact on HT-03 player hull (rocking + sparks + armor thud)
      const dPlayer = Math.hypot(hitPos.x - tankRoot.position.x, hitPos.z - tankRoot.position.z);
      if (dPlayer < 17.0) {
        const intensity = 1 - dPlayer / 17.0;
        late.hullRock = Math.min(0.11, late.hullRock + 0.045 * intensity);
        late.steeringPolicy.pitchVel += (Math.random() - 0.5) * 0.65 * intensity;
        late.steeringPolicy.rollVel += (Math.random() - 0.5) * 0.55 * intensity;
        audio.playArmorRicochet(true);
      }

      // Collateral damage to nearby ground enemies too
      field.blame = blame;
      enemies.forEach(en => {
        if (!en.alive || en.kind === 'air') return;
        const de = Math.hypot(en.root.position.x - hitPos.x, en.root.position.z - hitPos.z);
        if (de <= 14.5) late.damageEnemy(en, 85 * (1 - de / 16.0), hitPos);
      });
      field.blame = undefined;
      if (!blame) field.squad?.bombed(hitPos);
    }
  }
}
