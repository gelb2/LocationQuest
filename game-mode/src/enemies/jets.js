import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio } from '../audio/index.js';
import { scene } from '../scene.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { tankRoot } from '../tank/hull.js';
import { buildingGap, buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { spawnBreakRing, spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { enemies, enemyGroup, hpBgMat } from './assets.js';


// --- HIGH-ALTITUDE DIVE-BOMBING FIGHTER JET (KF-15K / KF-21 STYLE) & FREE-FALL BOMBS ---
const jetBodyMat = new THREE.MeshStandardMaterial({ color: 0x67717b, roughness: 0.44, metalness: 0.56 });
const jetDarkMat = new THREE.MeshStandardMaterial({ color: 0x3b424a, roughness: 0.50, metalness: 0.62 });
const jetCanopyMat = new THREE.MeshStandardMaterial({ color: 0x1e2c38, roughness: 0.14, metalness: 0.78 });
const jetAbMat = new THREE.MeshBasicMaterial({ color: 0xff9a38, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false });
const jetShadowMat = new THREE.MeshBasicMaterial({ color: 0x050608, transparent: true, opacity: 0.44, depthWrite: false, side: THREE.DoubleSide });
const bombMat = new THREE.MeshStandardMaterial({ color: 0x3f4738, roughness: 0.68, metalness: 0.35 });
const bombNoseMat = new THREE.MeshStandardMaterial({ color: 0xd9b33a, roughness: 0.5, metalness: 0.3 });
export const strikeWarnMat = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });

export const freeFallBombs = [];
const jetFlares = [];
export const strikeMarkers = [];

export function buildFighterJetMesh() {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Sleek twin-engine fuselage (+Z forward)
  const fuse = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 11.4), jetBodyMat);
  fuse.castShadow = true;
  bodyPivot.add(fuse);

  // Pointed radar nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.86, 4.4, 8), jetDarkMat);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.z = 7.9;
  bodyPivot.add(nose);

  // Tinted bubble canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 3.2), jetCanopyMat);
  canopy.position.set(0, 0.62, 3.3);
  bodyPivot.add(canopy);

  // Twin side air intakes
  for (const sx of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.88, 4.8), jetDarkMat);
    intake.position.set(sx * 1.28, -0.05, 1.1);
    bodyPivot.add(intake);
  }

  // Swept trapezoidal main wings (high readability from top-down camera)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.9, 2.2);
  wingShape.lineTo(6.9, -1.8);
  wingShape.lineTo(6.9, -3.5);
  wingShape.lineTo(0.9, -3.2);
  wingShape.closePath();
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.18, bevelEnabled: false });
  wingGeo.rotateX(Math.PI * 0.5);
  const rWing = new THREE.Mesh(wingGeo, jetBodyMat);
  rWing.position.y = 0.08; rWing.castShadow = true;
  bodyPivot.add(rWing);
  const lWing = rWing.clone();
  lWing.scale.x = -1;
  bodyPivot.add(lWing);

  // Horizontal tailplanes
  for (const sx of [-1, 1]) {
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 1.8), jetDarkMat);
    hStab.position.set(sx * 2.2, -0.05, -5.2);
    hStab.rotation.y = sx * 0.35;
    bodyPivot.add(hStab);
  }

  // Twin canted vertical tail stabilizers (F-15K / KF-21 signature)
  for (const sx of [-1, 1]) {
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 2.6), jetBodyMat);
    vFin.position.set(sx * 1.35, 1.35, -4.6);
    vFin.rotation.z = -sx * 0.22;
    vFin.rotation.x = -0.24;
    bodyPivot.add(vFin);
  }

  // Twin exhaust nozzles & afterburner cones
  const abCones = [];
  for (const sx of [-0.62, 0.62]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.1, 10), jetDarkMat);
    noz.rotation.x = Math.PI * 0.5;
    noz.position.set(sx, -0.05, -6.1);
    bodyPivot.add(noz);

    const ab = new THREE.Mesh(new THREE.ConeGeometry(0.40, 3.8, 10), jetAbMat);
    ab.rotation.x = -Math.PI * 0.5;
    ab.position.set(sx, -0.05, -8.3);
    bodyPivot.add(ab);
    abCones.push(ab);
  }

  // 4 underwing Mk.82 free-fall bombs on pylons (hidden as they drop)
  const pylonBombs = [];
  [-3.4, -2.2, 2.2, 3.4].forEach(bx => {
    const bg = new THREE.Group();
    bg.position.set(bx, -0.42, -0.4);
    const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.9, 8), bombMat);
    bBody.rotation.x = Math.PI * 0.5;
    bg.add(bBody);
    const bTip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 8), bombNoseMat);
    bTip.rotation.x = Math.PI * 0.5; bTip.position.z = 1.15;
    bg.add(bTip);
    bodyPivot.add(bg);
    pylonBombs.push(bg);
  });

  // Fast ground-sweeping shadow silhouette (diegetic high-altitude telegraph)
  const shGrp = new THREE.Group();
  const shFuse = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 14.5), jetShadowMat);
  shFuse.rotation.x = -Math.PI * 0.5;
  shGrp.add(shFuse);
  const shWing = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 4.6), jetShadowMat);
  shWing.rotation.x = -Math.PI * 0.5; shWing.position.z = -1.2;
  shGrp.add(shWing);
  const shTail = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 2.2), jetShadowMat);
  shTail.rotation.x = -Math.PI * 0.5; shTail.position.z = -5.4;
  shGrp.add(shTail);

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

  return { root, bodyPivot, hpGroup, fill, fillMat, barW, abCones, pylonBombs, shadowMesh: shGrp };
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
export const strikeRing = new THREE.RingGeometry(2.6, 3.6, 20);
export const bombParts = bombShape.children;

function spawnFreeFallBomb(pos, vel) {
  const grp = bombShape.clone();
  grp.position.copy(pos);
  scene.add(grp);
  freeFallBombs.push({ grp, vel: vel.clone(), age: 0, smokeCd: 0 });
}

function spawnStrikeMarker(x, z, life = 2.4) {
  const gy = sampleTerrainHeight(x, z);
  const ring = new THREE.Mesh(strikeRing, strikeWarnMat.clone());
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.set(x, gy + 0.22, z);
  scene.add(ring);
  strikeMarkers.push({ mesh: ring, age: 0, life });
}

function spawnJetFlare(pos, vel) {
  jetFlares.push({ pos: pos.clone(), vel: vel.clone(), age: 0, life: 1.55, emitCd: 0 });
}

function setupJetSortiePass(e, initialDelay = 0) {
  const tgt = tankRoot.position;
  const sinT = Math.sin(tankRoot.rotation.y), cosT = Math.cos(tankRoot.rotation.y);
  const leadDist = THREE.MathUtils.clamp((late.steeringPolicy.vL + late.steeringPolicy.vR) * 0.5 * 1.35, -14, 24);
  const aimX = tgt.x + sinT * leadDist + (Math.random() - 0.5) * 8;
  const aimZ = tgt.z + cosT * leadDist + (Math.random() - 0.5) * 8;
  const aimY = sampleTerrainHeight(aimX, aimZ);

  const approachAng = Math.random() * Math.PI * 2;
  const dirX = Math.cos(approachAng), dirZ = Math.sin(approachAng);
  e.jetDir = new THREE.Vector3(dirX, 0, dirZ);
  e.jetAim = new THREE.Vector3(aimX, aimY, aimZ);
  e.jetProgress = -245; // starts 245m away outside camera
  e.jetPhase = initialDelay > 0 ? 'delay' : 'approach';
  e.jetTimer = initialDelay;
  e.jetSpeed = 72.0;
  e.jetPulloutAlt = Math.max(aimY + 29, 31);
  if (field.ready) e.jetPulloutAlt = Math.max(e.jetPulloutAlt, field.skyline(aimX, aimZ, dirX, dirZ) + 8);
  e.jetBombsLeft = 4;
  e.jetBombCd = 0;
  e.jetFlaresLeft = 3;
  e.jetFlareCd = 0;
  e.jetBankDir = Math.random() < 0.5 ? -1 : 1;
  e.jetSoundPlayed = false;
  e.jetMarkersPlaced = false;
  e.jetVaporCd = 0;
  e.pylonBombs.forEach(b => { b.visible = true; });

  e.root.position.set(aimX - dirX * 245, e.jetPulloutAlt + 102, aimZ - dirZ * 245);
  e.root.visible = initialDelay <= 0;
  e.shadowMesh.visible = initialDelay <= 0;
}

export function spawnFighterJetSortie(initialDelay = 0) {
  const jm = late.takeUnit ? late.takeUnit('jet') : buildFighterJetMesh();
  scene.add(jm.shadowMesh);
  enemyGroup.add(jm.root);
  const e = {
    id: late.enemySeq++, kind: 'air', isJet: true, alive: true, crushLevel: 99, stationary: true,
    hp: 75, maxHp: 75, radius: 6.4, aimY: 0.4, barW: jm.barW,
    root: jm.root, bodyPivot: jm.bodyPivot, hpGroup: jm.hpGroup, fill: jm.fill, fillMat: jm.fillMat,
    abCones: jm.abCones, pylonBombs: jm.pylonBombs, shadowMesh: jm.shadowMesh,
    turretGrp: null, wheels: [], mainRotor: null, tailRotor: null,
    barrelRecoilGrp: null, muzzleFlash: null, mgGrp: null, mgFlash: null, coaxFlash: null,
    chinGunGrp: null, trackShoeMesh: null, navStrobe: null,
    trackDist: 0, barrelRecoil: 0, hullRock: 0, muzzleFlashLife: 0, mgFlashLife: 0, smokeTimer: 0,
    crushing: false, crushProgress: 0, crushSoundCd: 0, crushTwistSign: 1,
    mainFireCd: 99, mgBurstLeft: 0, mgShotCd: 0, mgBurstCd: 99, rocketCd: 99, rocketParity: 0,
    orbitAng: 0, orbitDist: 0, orbitAlt: 120, orbitSpd: 0, anchorX: 0, anchorZ: 0
  };
  setupJetSortiePass(e, initialDelay);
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

  const prevPos = e.root.position.clone();
  e.root.position.set(wx, wy, wz);
  const velVec = e.root.position.clone().sub(prevPos).divideScalar(Math.max(1e-4, dt));
  e.jetVel = velVec;

  const yaw = Math.atan2(e.jetDir.x, e.jetDir.z);
  e.root.rotation.set(0, yaw, 0);
  e.bodyPivot.rotation.set(pitchRad, 0, bankRad);

  // Afterburner flare scaling
  e.abCones.forEach(ab => {
    ab.scale.set(0.9 + Math.random() * 0.2, abScale, 0.9 + Math.random() * 0.2);
  });

  // Ground-sweeping shadow silhouette (leads slightly ahead for cinematic readability)
  const shX = wx + e.jetDir.x * 10;
  const shZ = wz + e.jetDir.z * 10;
  const shY = sampleTerrainHeight(shX, shZ);
  e.shadowMesh.visible = p > -185 && p < 175;
  e.shadowMesh.position.set(shX, shY + 0.26, shZ);
  e.shadowMesh.rotation.y = yaw;
  const shScale = THREE.MathUtils.clamp(1.65 - (wy - shY) / 170, 0.75, 1.55);
  e.shadowMesh.scale.set(shScale, 1, shScale);

  // Audio Doppler flyby cue right as jet starts diving from offscreen
  if (!e.jetSoundPlayed && p > -195) {
    e.jetSoundPlayed = true;
    audio.playJetFlyby();
  }
  // Diegetic impact corridor markers along bombing run
  if (!e.jetMarkersPlaced && p > -135) {
    e.jetMarkersPlaced = true;
    for (let k = -1; k <= 2; k++) {
      spawnStrikeMarker(
        e.jetAim.x + e.jetDir.x * (k * 13.5),
        e.jetAim.z + e.jetDir.z * (k * 13.5),
        2.35
      );
    }
  }

  // Free-fall bomb ripple drop during dive (-68 .. -18)
  if (late.enemyFireEnabled && e.jetBombsLeft > 0 && p >= -72) {
    e.jetBombCd -= dt;
    if (e.jetBombCd <= 0) {
      e.jetBombCd = 0.135;
      const idx = 4 - e.jetBombsLeft;
      e.jetBombsLeft--;
      if (e.pylonBombs[idx]) e.pylonBombs[idx].visible = false;
      const dropPos = e.root.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2.2, -1.2, (Math.random() - 0.5) * 2.2));
      const dropVel = velVec.clone().multiplyScalar(0.56);
      dropVel.y = Math.min(-14, dropVel.y * 0.7);
      spawnFreeFallBomb(dropPos, dropVel);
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
      spawnJetFlare(
        e.root.position.clone().add(new THREE.Vector3(0, -0.6, 0)),
        new THREE.Vector3(e.jetDir.x * 16 + sideX * sgn * 14, -4 - Math.random() * 5, e.jetDir.z * 16 + sideZ * sgn * 14)
      );
    }
  }

  e.jetVaporCd -= dt;
  if (e.jetVaporCd <= 0 && p > -120 && p < 140) {
    e.jetVaporCd = e.jetPhase === 'pullup' ? 0.025 : 0.055;
    const rightX = -e.jetDir.z, rightZ = e.jetDir.x;
    [-6.4, 6.4].forEach(span => {
      spawnSprite({
        pos: new THREE.Vector3(wx + rightX * span, wy, wz + rightZ * span),
        vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8),
        color: 0xe2e8ee, size0: 0.45, size1: 2.4,
        life: e.jetPhase === 'pullup' ? 0.85 : 0.48,
        drag: 0.96, grav: 0.05, opacity: e.jetPhase === 'pullup' ? 0.42 : 0.22, useCloud: true
      });
    });
  }

  // Exit offscreen -> enter loiter cooldown before next sortie
  if (p > 255) {
    e.jetPhase = 'cooldown';
    e.jetTimer = 14.0 + Math.random() * 4.5;
    e.root.visible = false;
    e.shadowMesh.visible = false;
  }
}

export function updateFreeFallBombsAndMarkers(dt) {
  // Update pulsing ground strike warning rings
  for (let i = strikeMarkers.length - 1; i >= 0; i--) {
    const sm = strikeMarkers[i];
    sm.age += dt;
    if (sm.age >= sm.life) {
      scene.remove(sm.mesh);
      sm.mesh.material.dispose();
      strikeMarkers.splice(i, 1);
      continue;
    }
    const t = sm.age / sm.life;
    const s = 1.15 - t * 0.45;
    sm.mesh.scale.set(s, s, 1);
    sm.mesh.material.opacity = (1 - t) * (0.35 + 0.25 * Math.sin(sm.age * 22));
  }

  // Update decoy flares
  for (let i = jetFlares.length - 1; i >= 0; i--) {
    const fl = jetFlares[i];
    fl.age += dt;
    if (fl.age >= fl.life) { jetFlares.splice(i, 1); continue; }
    fl.vel.y -= 11.5 * dt;
    fl.vel.multiplyScalar(Math.pow(0.55, dt));
    fl.pos.addScaledVector(fl.vel, dt);
    fl.emitCd -= dt;
    if (fl.emitCd <= 0) {
      fl.emitCd = 0.03;
      spawnSprite({
        pos: fl.pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2),
        color: 0xfff0b0, colorEnd: 0xff8a24, size0: 1.05, size1: 0.25, life: 0.16, additive: true, opacity: 0.95
      });
      spawnSprite({
        pos: fl.pos.clone(), vel: new THREE.Vector3((Math.random() - 0.5) * 0.9, 1.0, (Math.random() - 0.5) * 0.9),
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
    const lookPt = fb.grp.position.clone().add(fb.vel);
    fb.grp.lookAt(lookPt);

    fb.smokeCd -= dt;
    if (fb.smokeCd <= 0) {
      fb.smokeCd = 0.035;
      spawnSprite({
        pos: fb.grp.position.clone(), vel: new THREE.Vector3(0, 0.2, 0),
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
      const hitPos = new THREE.Vector3(pp.x, Math.max(gy + 0.3, pp.y), pp.z);
      scene.remove(fb.grp);
      freeFallBombs.splice(i, 1);

      // Heavy 500lb free-fall bomb detonation!
      spawnImpactExplosion(hitPos, 1.42);
      late.camShake = Math.min(0.65, late.camShake + 0.34);
      spawnBreakRing({
        pos: new THREE.Vector3(hitPos.x, gy + 0.22, hitPos.z), normal: new THREE.Vector3(0, 1, 0),
        color: 0xd9a86c, r0: 2.2, r1: 22.0, life: 0.72, opacity: 0.65
      });

      // Collateral destruction on Seoul buildings!
      if (refBuildings.visible) {
        const bDir = fb.vel.clone().setY(0);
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
      enemies.forEach(en => {
        if (!en.alive || en.kind === 'air') return;
        const de = Math.hypot(en.root.position.x - hitPos.x, en.root.position.z - hitPos.z);
        if (de <= 14.5) late.damageEnemy(en, 85 * (1 - de / 16.0), hitPos);
      });
    }
  }
}
