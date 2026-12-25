// 정본: [지도 전투 정본](../../design/BATTLE-CANON.md) · 기록: [게임 모드 계획](../../records/GAME-MODE-PLAN-20261219.md) · 원본 [ht_03_3_3d.html](../../references/Gemini/ht_03_3_3d.html)
import * as THREE from './compat/three.js';
import { late } from './late.js';
import { field } from './field/hook.js';
import { createTargetCounts } from './field/shot-queue.js';
// 모듈은 원본 스크립트의 위에서 아래 순서대로 실행해야 한다.
import './textures/armor-pbr.js';
import './audio/index.js';
import './scene.js';
import './world/terrain.js';
import './tank/materials.js';
import './tank/hull.js';
import './tank/modules.js';
import './world/buildings.js';
import './world/city.js';
import './input/pointer.js';
import './effects/spawn.js';
import './weapons/guns.js';
import './enemies/assets.js';
import './enemies/meshes.js';
import './enemies/jets.js';
import './enemies/combat.js';
import './effects/update.js';
import './tank/steering.js';
import './ui/panel.js';
import './input/keyboard.js';
import './input/mode.js';
import './input/touch.js';
import './ui/lab.js';
import { audio } from './audio/index.js';
import { camera, sun } from './scene.js';
import { sampleTerrainHeight } from './world/terrain.js';
import { evalPolyLoop, trackBandMaps } from './tank/materials.js';
import { TRACK_PITCH, barrels, chassisPivot, ejectionHatchPivot, gunPitch, muzzleFlashes, radarRig, rightMissilePod, shoeDummy, tankRoot, trackShoeInstances, trackShoeMesh, turretYaw, wheelMeshes } from './tank/hull.js';
import { weaponModules } from './tank/modules.js';
import { rockPitch, rockRoll, settleRock } from './tank/rock.js';
import { KASHTAN_MISSILE, MAIN_SALVO, POD, WEAPON_CATALOG, LOB, SLOT_IDS } from './weapons/catalog.js';
import { LEADS } from './weapons/added-shots.js';
import './weapons/added.js';
import { pulseShtora } from './tank/shtora.js';
import { aimableObjects, isWorldVisible, resolveTankBuildingCollisions } from './world/buildings.js';
import { aimModeBadgeEl, aimRaycaster, aimTargetRing, aimTargetWorld, barrelRaycaster, cursorNDC, gunImpactRing, gunImpactWorld, gunRingMat, lblPitchEl, reticleCamEl, reticleGunEl, reticleGunLblEl, slPitchEl } from './input/pointer.js';
import { brassCasingMat, projectiles, spawnShellCasing, spawnSprite } from './effects/spawn.js';
import { fireSalvo, spawnProjectile, updatePodGaugeUI } from './weapons/guns.js';
import { layShoes } from './enemies/factory/unit.js';
import { CRUSHER_LEVEL, FCS_SPECS, enemies, enemySharedMuzzleLight, mainFcsLine } from './enemies/assets.js';
import { updateFreeFallBombsAndMarkers, updateJetEnemy } from './enemies/jets.js';
import { foeOf, seesFoe } from './escort/foe.js';
import { computeLeadAimPos, finalizeCrushEnemy, fireSingleSecondary, getEnemyAimPos, pickTargetForTurret, sampleSurfaceHeight } from './enemies/combat.js';
import { updateVFX } from './effects/update.js';
import { steeringPolicy } from './tank/steering.js';
import { fcsTelemetryEl, keys, lblYawEl, slYawEl, sunOffset, telemetryEl } from './ui/panel.js';
import { screenHeight, screenWidth } from './landscape.js';

const shoeAt = { z: 0, y: 0, rx: 0 };
// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const _tmpParticleVel = new THREE.Vector3(), _tmpDesiredLook = new THREE.Vector3();
const _tmpTipW = new THREE.Vector3(), _tmpDirW = new THREE.Vector3(), _tmpOffset = new THREE.Vector3();
const _tmpPlayerAimW = new THREE.Vector3(), _tmpLocalP = new THREE.Vector3();
const _tmpMuzPos = new THREE.Vector3(), _tmpMuzDir = new THREE.Vector3();
const _tmpAimVec = new THREE.Vector3(), _tmpParticlePos = new THREE.Vector3();
const _tmpParticleVel2 = new THREE.Vector3(), _tmpOffset2 = new THREE.Vector3();
const _tmpPoint = new THREE.Vector3(), _tmpPoint2 = new THREE.Vector3();
const _tmpRightW = new THREE.Vector3(), _tmpVel = new THREE.Vector3();
const _tmpParticleVel3 = new THREE.Vector3(), _tmpEjPos = new THREE.Vector3();
const _tmpOffset3 = new THREE.Vector3(), _tmpMuzPos2 = new THREE.Vector3();
const _tmpRightW2 = new THREE.Vector3(), _tmpVel2 = new THREE.Vector3();
const _tmpParticleVel4 = new THREE.Vector3(), _tmpEjPos2 = new THREE.Vector3();
const _tmpOffset4 = new THREE.Vector3(), _tmpLPos = new THREE.Vector3();
const _tmpBPos = new THREE.Vector3(), _tmpDir = new THREE.Vector3(), _tmpParticleVel5 = new THREE.Vector3();
const _tmpMuzPos3 = new THREE.Vector3(), _tmpVel3 = new THREE.Vector3();
const _tmpParticleVel6 = new THREE.Vector3(), _tmpLPos2 = new THREE.Vector3();
const _tmpDir2 = new THREE.Vector3(), _tmpParticleVel7 = new THREE.Vector3();
const _tmpParticlePos2 = new THREE.Vector3(), _tmpOffset5 = new THREE.Vector3();
const _tmpParticleVel8 = new THREE.Vector3(), _tmpRayNDC = new THREE.Vector2();
const _tmpBTip = new THREE.Vector3(), _tmpSecAimTmp = new THREE.Vector3();
const _tmpSecOriginTmp = new THREE.Vector3(), _tmpLocalTgt = new THREE.Vector3();
const _tmpBOrigin = new THREE.Vector3(), _tmpBDir = new THREE.Vector3();
const _tmpP = new THREE.Vector3();


const trackDustAnchors = [
  { pos: new THREE.Vector3(-2.55, 0.25,  4.15), side: -1 },
  { pos: new THREE.Vector3( 2.55, 0.25,  4.15), side:  1 },
  { pos: new THREE.Vector3(-5.05, 0.25, -1.65), side: -1 },
  { pos: new THREE.Vector3( 5.05, 0.25, -1.65), side:  1 }
];
const tmpDustPos = new THREE.Vector3();
// 글자는 바뀐 때만 적고 창 크기는 바뀔 때만 읽는다. 프레임마다 적고 읽으면 브라우저가 배치를 매번 다시 계산한다.
const said = new Map();
const say = (el, text) => { if (said.get(el) !== text) { said.set(el, text); el.textContent = text; } };
const colors = new Map();
const tint = (el, color) => { if (colors.get(el) !== color) { colors.set(el, color); el.style.color = color; } };
const fmtSpd = v => (v >= 0 ? '+' : '') + v.toFixed(1);
function dial(input, label, angle) {
  const value = String(Math.round(angle));
  if (input.value !== value) input.value = value;
  say(label, value + '°');
}
let viewW = screenWidth(), viewH = screenHeight();
window.addEventListener('resize', () => { viewW = screenWidth(); viewH = screenHeight(); });

// 한 번의 갱신. 원본 화면(main.js)과 도시 지도(game-map/src/battle)가 같은 함수를 부른다. 둘 다 그림마다 한 번 부른다.
const enemyAim = new THREE.Vector3(), crushLocalTmp = new THREE.Vector3();
const claimedCounts = createTargetCounts(1 + Math.max(SLOT_IDS.length, weaponModules.length));
const mainOriginWorld = new THREE.Vector3(), localMainAim = new THREE.Vector3();
const mainPitchMin = -4, mainPitchMax = 26;
function mainAimPitch(point) {
  const dy = point.y - (3.72 + 1.56);
  const dist = Math.max(8, Math.hypot(point.x, point.z - 0.55) - 3.35);
  const v2 = WEAPON_CATALOG.main.muzzleSpeed ** 2, g = 11.5;
  const disc = v2 ** 2 - g * (g * dist * dist + 2 * dy * v2);
  const pitch = disc >= 0 ? Math.atan((v2 - Math.sqrt(disc)) / (g * dist)) : Math.atan2(dy, dist);
  return THREE.MathUtils.radToDeg(pitch);
}
// 물가에 걸쳐 차체가 기울면(battle/ford.js) 그만큼 더 숙이고 들어, 평평할 때와 같은 표적을 겨눈다.
const leanDeg = () => field.ready ? tankRoot.userData.leanDeg || 0 : 0;
const pitchLimited = pitch => pitch < mainPitchMin - leanDeg() || pitch > mainPitchMax + leanDeg();
const attackDelay = (low, high, level) => field.attackDelay ? field.attackDelay(low, high, level, Math.random()) : low + (high - low) * Math.random();
export function update(ts, dt) {
  const panel = !field.ready || document.body.hasAttribute('data-battle-lab');
  let throttle = (keys.w ? 1 : 0) - (keys.s ? 1 : 0);
  let steer = (keys.a ? 1 : 0) - (keys.d ? 1 : 0);
  if (late.demoCruise && throttle === 0 && steer === 0) {
    late.demoPhase = (late.demoPhase + dt) % 14.0;
    if (late.demoPhase < 3.5)       { throttle = 0.75; steer = 0; }
    else if (late.demoPhase < 6.8)  { throttle = 0;    steer = 1.0; }
    else if (late.demoPhase < 10.2) { throttle = 0.75; steer = -0.85; }
    else                       { throttle = 0;    steer = -1.0; }
  }

  if (field.ready) ({ throttle, steer } = field.helm(dt, throttle, steer, keys.w || keys.s || keys.a || keys.d)); // 지도: 손을 떼면 탱크가 스스로 몬다

  const drive = steeringPolicy.update(throttle * (field.ready ? field.tankSpeed() : 1), steer, dt);
  const dYaw = drive.yawRate * dt;
  tankRoot.rotation.y += dYaw;
  const sinY = Math.sin(tankRoot.rotation.y);
  const cosY = Math.cos(tankRoot.rotation.y);
  tankRoot.position.x += sinY * drive.linearVel * dt;
  tankRoot.position.z += cosY * drive.linearVel * dt;
  if (field.ready) field.limitTank(steeringPolicy);
  else {
    tankRoot.position.x = THREE.MathUtils.clamp(tankRoot.position.x, -165, 165);
    tankRoot.position.z = THREE.MathUtils.clamp(tankRoot.position.z, -165, 165);
  }
  resolveTankBuildingCollisions(dt, sinY, cosY, drive);

  if (late.stabilizerOn && Math.abs(dYaw) > 1e-6) {
    late.targetYawDeg -= THREE.MathUtils.radToDeg(dYaw);
    while (late.targetYawDeg > 180) late.targetYawDeg -= 360;
    while (late.targetYawDeg < -180) late.targetYawDeg += 360;
    turretYaw.rotation.y -= dYaw;
    if (panel) dial(slYawEl, lblYawEl, late.targetYawDeg);
  }

  if (panel) {
    say(telemetryEl, `조향: ${steeringPolicy.modeLabel} · 좌궤도 ${fmtSpd(drive.vL)} m/s · 우궤도 ${fmtSpd(drive.vR)} m/s`);
    tint(telemetryEl, drive.isPivot ? '#ffae52' : Math.abs(drive.linearVel) > 0.2 ? '#8fd4a4' : '#9ea0a6');
  }
  audio.updateDriveAudio(drive.vL, drive.vR, drive.isPivot);

  const trackActivity = Math.abs(drive.vL) + Math.abs(drive.vR);
  if ((!field.ready || !field.ford.wet) && trackActivity > 0.6) {
    const spawnProb = drive.isPivot ? dt * 26 : dt * Math.min(18, trackActivity * 1.4);
    if (Math.random() < spawnProb) {
      const anchor = trackDustAnchors[Math.floor(Math.random() * trackDustAnchors.length)];
      const sideVel = anchor.side > 0 ? drive.vL : drive.vR;
      tmpDustPos.copy(anchor.pos).applyMatrix4(tankRoot.matrixWorld);
      tmpDustPos.x += (Math.random() - 0.5) * 1.2;
      tmpDustPos.z += (Math.random() - 0.5) * 1.6;
      spawnSprite({
        pos: tmpDustPos,
        vel: _tmpParticleVel.set((Math.random() - 0.5) * 2.2 - sinY * sideVel * 0.25, 0.9 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2 - cosY * sideVel * 0.25),
        color: drive.isPivot ? 0x6f6659 : 0x5c5852,
        size0: drive.isPivot ? 1.1 : 0.75,
        size1: drive.isPivot ? 4.4 : 2.8,
        life: 0.95 + Math.random() * 0.55,
        drag: 0.93, grav: 0.4, opacity: drive.isPivot ? 0.44 : 0.28,
        useCloud: true, rotVel: (Math.random() - 0.5) * 1.5
      });
    }
  }

  sun.position.copy(tankRoot.position).add(sunOffset);
  sun.target.position.copy(tankRoot.position);
  sun.target.updateMatrixWorld();

  late.camYaw += (late.tgtYaw - late.camYaw) * Math.min(1, dt * 8);
  late.camPitch += (late.tgtPitch - late.camPitch) * Math.min(1, dt * 8);
  late.camDist += (late.tgtDist - late.camDist) * Math.min(1, dt * 8);
  const desiredLook = _tmpDesiredLook.copy(late.tgtLook).add(tankRoot.position);
  late.camTarget.lerp(desiredLook, Math.min(1, dt * 8));

  // Update camera transform before raycasting so 3D aim & reticles have zero 1-frame lag
  late.camShake *= Math.pow(0.015, dt);
  const sx = (Math.random() - 0.5) * late.camShake;
  const sy = (Math.random() - 0.5) * late.camShake;
  if (field.placeCamera) {
    const kick = field.kick(dt);
    field.placeCamera(camera, kick.side * Math.cos(late.camYaw), kick.up, dt);
  } else {
    const { camTarget, camDist, camYaw, camPitch } = late;
    const horizontal = Math.cos(camPitch) * camDist;
    camera.position.set(camTarget.x + Math.sin(camYaw) * horizontal + sx, camTarget.y + Math.sin(camPitch) * camDist + sy, camTarget.z + Math.cos(camYaw) * horizontal);
  }
  camera.lookAt(late.camTarget);
  camera.updateMatrixWorld();

  // --- UPDATE HOSTILE TARGETS, VEHICLE CRUSHING (OBB TRACK FOOTPRINT) & CLAIM MAP ---
  tankRoot.updateMatrixWorld(true);
  const groundBase = field.ready ? tankRoot.position.y : 0; // 원본의 조준 높이는 지면 0m 기준이다
  const canCrushNow = (Math.abs(drive.vL) + Math.abs(drive.vR)) > 0.35;
  let aliveEnemyCount = 0;
  updateFreeFallBombsAndMarkers(dt);
  enemies.forEach(e => {
    if (!e.alive) return;
    if (e.isJet) {
      updateJetEnemy(e, dt);
      if (e.root.visible) {
        aliveEnemyCount++;
        e.hpGroup.lookAt(camera.position);
      }
      return;
    }
    let movedDist = 0;
    if (field.ready) movedDist = field.moveEnemy(e, dt, ts);
    else if (!e.stationary) {
      e.orbitAng += e.orbitSpd * dt;
      const nx = e.anchorX + Math.sin(e.orbitAng) * e.orbitDist;
      const nz = e.anchorZ + Math.cos(e.orbitAng) * e.orbitDist;
      const dxMove = nx - e.root.position.x;
      const dzMove = nz - e.root.position.z;
      movedDist = Math.hypot(dxMove, dzMove);
      e.root.position.x = nx;
      e.root.position.z = nz;
      if (e.kind === 'air') {
        e.root.position.y = e.orbitAlt + Math.sin(ts * 0.002 + e.id) * 1.4;
        e.root.rotation.x = 0.14;
        e.root.rotation.z = e.orbitSpd >= 0 ? -0.26 : 0.26;
      }
      if (movedDist > 1e-4) e.root.rotation.y = Math.atan2(dxMove, dzMove);
    }
    // Animated mechanical parts: APC 8x8 wheels, MBT 3D track shoes, turrets, rotors, strobes, barrel recoil & combat fire
    if (e.wheels && e.wheels.length && movedDist > 1e-4) {
      const wSpin = movedDist / e.roll;
      for (let wi = 0; wi < e.wheels.length; wi++) e.wheels[wi].rotation.x += wSpin * (e.wheels[wi].userData?.k ?? 1);
    }
    if (e.kind !== 'air' && !field.ready) {
      e.root.position.y = sampleTerrainHeight(e.root.position.x, e.root.position.z);
    }
    if (e.track && e.trackShoeMesh && movedDist > 1e-4) {
      e.trackDist = (e.trackDist + movedDist) % e.track.loop.length;
      if (e.trackShoeMesh.visible) layShoes(e.track, e.trackShoeMesh, e.trackDist);
    }
    let turretYawErr = 99;
    const attacking = !field.attacking || field.attacking(e);
    // 적이 노리는 차. 호위전차를 골랐으면 그 기체다.
    const foe = foeOf(e), foeAt = (foe?.root ?? tankRoot).position, foeY = foe ? foeAt.y + foe.aimY : 3.8 + groundBase;
    if (e.turretGrp) {
      const desiredWorldYaw = Math.atan2(foeAt.x - e.root.position.x, foeAt.z - e.root.position.z);
      let relYaw = desiredWorldYaw - e.root.rotation.y - e.turretGrp.rotation.y;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      turretYawErr = Math.abs(relYaw);
      const maxStep = (e.kind === 'heavy' ? 0.65 : 1.35) * dt;
      e.turretGrp.rotation.y += THREE.MathUtils.clamp(relYaw, -maxStep, maxStep);
    }
    if (e.mainRotor) e.mainRotor.rotation.y += dt * 26.0;
    if (e.upperRotor) e.upperRotor.rotation.y -= dt * 26.0;
    if (e.tailRotor) e.tailRotor.rotation.x += dt * 36.0;
    if (e.navStrobe) e.navStrobe.visible = ((Math.floor(ts * 0.004 + e.id) % 4) === 0);

    // Barrel recoil recovery, chassis rock decay, muzzle flash fade & lingering barrel smoke
    if (e.barrelRecoil > 0) {
      e.barrelRecoil = Math.max(0, e.barrelRecoil - dt * (e.kind === 'heavy' ? 2.4 : 8.5));
      if (e.barrelRecoilGrp) {
        const stroke = e.kind === 'heavy' ? 0.82 : (e.kind === 'light' ? 0.28 : 0.22);
        e.barrelRecoilGrp.position.z = -e.barrelRecoil * stroke;
      }
    }
    if (e.hullRock > 0 && e.bodyPivot) {
      e.hullRock = Math.max(0, e.hullRock - dt * 2.8);
      e.bodyPivot.rotation.x = -Math.sin(e.hullRock * Math.PI * 1.4) * e.hullRock * 0.55;
    }
    if (e.muzzleFlashLife > 0) {
      e.muzzleFlashLife = Math.max(0, e.muzzleFlashLife - dt * 14.0);
      if (e.muzzleFlash) {
        e.muzzleFlash.visible = e.muzzleFlashLife > 0.02;
        const sc = 0.65 + e.muzzleFlashLife * 0.65;
        e.muzzleFlash.scale.set(sc, sc, sc);
        e.muzzleFlash.rotation.z += dt * 28;
      }
    }
    if (e.mgFlashLife > 0) {
      e.mgFlashLife = Math.max(0, e.mgFlashLife - dt * 18.0);
      if (e.mgFlash) e.mgFlash.visible = e.mgFlashLife > 0.02;
      if (e.coaxFlash) e.coaxFlash.visible = e.mgFlashLife > 0.02;
    }
    if (e.smokeTimer > 0 && e.barrelRecoilGrp) {
      e.smokeTimer = Math.max(0, e.smokeTimer - dt);
      if (Math.random() < dt * 12) {
        e.barrelRecoilGrp.updateWorldMatrix(true, false);
        const tipW = _tmpTipW.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
        const dirW = _tmpDirW.set(0, 0, 1).transformDirection(e.barrelRecoilGrp.matrixWorld).normalize();
        spawnSprite({
          pos: tipW, vel: dirW.multiplyScalar(1.4).add(_tmpOffset.set((Math.random() - 0.5) * 0.6, 1.1, (Math.random() - 0.5) * 0.6)),
          color: 0x8e8b86, size0: 0.35, size1: 1.65, life: 1.1, drag: 0.96, grav: 0.4, opacity: 0.24 * (e.smokeTimer / 2.6), useCloud: true
        });
      }
    }

    // 기수 포도 포탑처럼 쏠 차례와 상관없이 표적을 따라 움직인다.
    if (e.kind === 'air' && e.chinGunGrp) {
      e.root.updateMatrixWorld(true);
      const playerAimW = _tmpPlayerAimW.set(foeAt.x, foeY, foeAt.z);
      const localP = e.bodyPivot.worldToLocal(_tmpLocalP.copy(playerAimW)).sub(e.chinGunGrp.position);
      const wantYaw = THREE.MathUtils.clamp(Math.atan2(localP.x, localP.z), -1.1, 1.1);
      const wantPitch = THREE.MathUtils.clamp(-Math.atan2(localP.y, Math.hypot(localP.x, localP.z)), -0.15, 0.85);
      e.chinGunGrp.rotation.y += (wantYaw - e.chinGunGrp.rotation.y) * Math.min(1, dt * 6);
      e.chinGunGrp.rotation.x += (wantPitch - e.chinGunGrp.rotation.x) * Math.min(1, dt * 6);
    }

    // Autonomous enemy weapon firing (120mm cannon + recoil + blast, 30mm autocannon + casings, MG bursts, ATGM/Hydra rockets)
    const distToPlayer = e.root.position.distanceTo(foeAt);
    if (attacking && late.enemyFireEnabled && distToPlayer >= 11 && distToPlayer <= 122 && (!field.ready || seesFoe(e))) {
      const atten = THREE.MathUtils.clamp(1.15 - distToPlayer / 118, 0.08, 0.62);
      const spread = e.waveLevel?.spread ?? 1;
      const playerTgt = enemyAim.set(
        foeAt.x + (Math.random() - 0.5) * 3.8 * spread,
        foeY + (Math.random() - 0.5) * 2.4 * spread,
        foeAt.z + (Math.random() - 0.5) * 3.8 * spread
      );
      if (e.kind === 'heavy') {
        e.mainFireCd -= dt;
        if (e.mainFireCd <= 0 && turretYawErr < 0.24) {
          e.mainFireCd = attackDelay(3.5, 5.1, e.waveLevel);
          e.barrelRecoil = 1.0;
          e.hullRock = Math.min(0.14, e.hullRock + 0.11);
          e.muzzleFlashLife = 1.0;
          e.smokeTimer = 2.6;
          e.barrelRecoilGrp.updateWorldMatrix(true, false);
          const muzPos = _tmpMuzPos.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
          const muzDir = _tmpMuzDir.set(0, 0, 1).transformDirection(e.barrelRecoilGrp.matrixWorld).normalize();
          enemySharedMuzzleLight.position.copy(muzPos);
          late.enemySharedMuzzleLightLife = 1.0;
          const aimVec = _tmpAimVec.subVectors(playerTgt, muzPos);
          const d = Math.max(8, aimVec.length());
          const spd = 76;
          const vel = aimVec.normalize().multiplyScalar(spd);
          vel.y += 0.5 * 9.8 * (d / spd) * 0.92;
          spawnProjectile({ pos: muzPos, vel, kind: 'enemyShell', fromEnemy: true, owner: e });
          for (let f = 0; f < 6; f++) {
            spawnSprite({
              pos: _tmpParticlePos.copy(muzPos).addScaledVector(muzDir, 0.4 + f * 0.65),
              vel: _tmpParticleVel2.copy(muzDir).multiplyScalar(8 + (6 - f) * 1.8).add(_tmpOffset2.set((Math.random() - 0.5) * 2.2, 0.6 + Math.random(), (Math.random() - 0.5) * 2.2)),
              color: f < 2 ? 0xfff0c4 : (f < 4 ? 0xff8c28 : 0x5c5750),
              size0: f < 4 ? 1.1 : 1.0, size1: f < 4 ? 2.4 : 4.2, life: f < 4 ? 0.22 : 1.05,
              drag: 0.90, grav: f < 4 ? 0.5 : 0.9, additive: f < 4, opacity: f < 4 ? 0.9 : 0.42, useCloud: f >= 4
            });
          }
          audio.playEnemyCannon(atten);
        }
        // Cupola .50 cal & Coax MG bursts
        if (e.mgBurstLeft > 0) {
          e.mgShotCd -= dt;
          if (e.mgShotCd <= 0) {
            e.mgBurstLeft--;
            e.mgShotCd = 0.11;
            e.mgFlashLife = 1.0;
            e.turretGrp.updateWorldMatrix(true, false);
            const useCupola = (e.mgBurstLeft % 2 === 0) && e.mgGrp;
            const muzPos = useCupola
              ? _tmpPoint.set(...e.ports.mg).applyMatrix4(e.turretGrp.matrixWorld)
              : _tmpPoint2.set(...e.ports.coax).applyMatrix4(e.turretGrp.matrixWorld);
            const rightW = _tmpRightW.set(1, 0, 0).transformDirection(e.turretGrp.matrixWorld).normalize();
            const vel = _tmpVel.subVectors(playerTgt, muzPos).normalize().multiplyScalar(92);
            vel.x += (Math.random() - 0.5) * 3.4; vel.y += (Math.random() - 0.5) * 2.2 + 0.012 * distToPlayer; vel.z += (Math.random() - 0.5) * 3.4;
            spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
            spawnSprite({ pos: muzPos, vel: _tmpParticleVel3.copy(vel).multiplyScalar(0.05), color: 0xffc857, size0: 0.55, size1: 1.05, life: 0.09, additive: true, opacity: 0.88 });
            if (useCupola) {
              const ejPos = _tmpEjPos.set(...e.ports.eject).applyMatrix4(e.turretGrp.matrixWorld);
              spawnShellCasing({ pos: ejPos, vel: rightW.multiplyScalar(2.4 + Math.random()).add(_tmpOffset3.set(0, 3.6, 0)), radius: 0.025, length: 0.16, mat: brassCasingMat });
            }
            audio.playEnemyMG(atten * 0.65);
          }
        } else {
          e.mgBurstCd -= dt;
          if (e.mgBurstCd <= 0 && turretYawErr < 0.35) {
            e.mgBurstLeft = 5;
            e.mgShotCd = 0;
            e.mgBurstCd = 2.4 + Math.random() * 1.8;
          }
        }
      } else if (e.kind === 'light') {
        // 30mm Autocannon bursts with per-shot recoil & casings
        if (e.mgBurstLeft > 0) {
          e.mgShotCd -= dt;
          if (e.mgShotCd <= 0) {
            e.mgBurstLeft--;
            e.mgShotCd = 0.15;
            e.barrelRecoil = 1.0;
            e.hullRock = Math.min(0.055, e.hullRock + 0.025);
            e.muzzleFlashLife = 1.0;
            e.mgFlashLife = 0.8;
            e.barrelRecoilGrp.updateWorldMatrix(true, false);
            const muzPos = _tmpMuzPos2.set(0, 0, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
            const rightW = _tmpRightW2.set(1, 0, 0).transformDirection(e.turretGrp.matrixWorld).normalize();
            const vel = _tmpVel2.subVectors(playerTgt, muzPos).normalize().multiplyScalar(96);
            vel.x += (Math.random() - 0.5) * 3.0 * spread; vel.y += (Math.random() - 0.5) * 2.0 * spread + 0.012 * distToPlayer; vel.z += (Math.random() - 0.5) * 3.0 * spread;
            spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
            spawnSprite({ pos: muzPos, vel: _tmpParticleVel4.copy(vel).multiplyScalar(0.05), color: 0xffb84d, size0: 0.72, size1: 1.4, life: 0.12, additive: true, opacity: 0.9 });
            const ejPos = _tmpEjPos2.set(...e.ports.eject).applyMatrix4(e.turretGrp.matrixWorld);
            spawnShellCasing({ pos: ejPos, vel: rightW.multiplyScalar(-2.6 - Math.random()).add(_tmpOffset4.set(0, 4.0, 0)), radius: 0.032, length: 0.21, mat: brassCasingMat });
            audio.playEnemyMG(atten * 0.95);
          }
        } else {
          e.mgBurstCd -= dt;
          if (e.mgBurstCd <= 0 && turretYawErr < 0.28) {
            e.mgBurstLeft = 4;
            e.mgShotCd = 0;
            e.mgBurstCd = attackDelay(2.0, 3.4, e.waveLevel);
          }
        }
        // Periodic ATGM launch from right-side twin pod
        e.rocketCd -= dt;
        if (e.rocketCd <= 0 && turretYawErr < 0.30) {
          e.rocketCd = 6.2 + Math.random() * 2.6;
          e.rocketParity = (e.rocketParity + 1) % 2;
          e.turretGrp.updateWorldMatrix(true, false);
          const podY = e.rocketParity === 0 ? 0.62 : 0.34;
          const lPos = _tmpLPos.set(...e.ports?.missile ?? [0.94, podY, 0.88]).applyMatrix4(e.turretGrp.matrixWorld);
          const bPos = _tmpBPos.set(...e.ports?.missile ? [e.ports.missile[0], e.ports.missile[1], e.ports.missile[2] - 1.4] : [0.94, podY, -0.82]).applyMatrix4(e.turretGrp.matrixWorld);
          const dir = _tmpDir.subVectors(playerTgt, lPos).normalize();
          spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(52), kind: 'enemyRocket', fromEnemy: true, owner: e });
          spawnSprite({ pos: bPos, vel: _tmpParticleVel5.copy(dir).multiplyScalar(-6), color: 0xc8c4bc, size0: 0.7, size1: 2.8, life: 0.95, drag: 0.90, opacity: 0.55, useCloud: true });
          audio.playEnemyCannon(atten * 0.55);
        }
      } else if (e.kind === 'air') {
        if (e.barrelRecoilGrp && e.mgBurstLeft > 0) {
          e.mgShotCd -= dt;
          if (e.mgShotCd <= 0) {
            e.mgBurstLeft--;
            e.mgShotCd = 0.10;
            e.barrelRecoil = 1.0;
            e.muzzleFlashLife = 1.0;
            e.barrelRecoilGrp.updateWorldMatrix(true, false);
            const muzPos = _tmpMuzPos3.set(0, -0.14, e.ports.muzzle).applyMatrix4(e.barrelRecoilGrp.matrixWorld);
            const vel = _tmpVel3.subVectors(playerTgt, muzPos).normalize().multiplyScalar(102);
            vel.x += (Math.random() - 0.5) * 4.2 * spread; vel.y += (Math.random() - 0.5) * 3.0 * spread; vel.z += (Math.random() - 0.5) * 4.2 * spread;
            spawnProjectile({ pos: muzPos, vel, kind: 'enemyTracer', fromEnemy: true, owner: e });
            spawnSprite({ pos: muzPos, vel: _tmpParticleVel6.copy(vel).multiplyScalar(0.05), color: 0xffc857, size0: 0.68, size1: 1.35, life: 0.10, additive: true, opacity: 0.9 });
            audio.playEnemyMG(atten * 0.85);
          }
        } else if (e.barrelRecoilGrp) {
          e.mgBurstCd -= dt;
          if (e.mgBurstCd <= 0) {
            e.mgBurstLeft = 5;
            e.mgShotCd = 0;
            e.mgBurstCd = attackDelay(2.0, 3.5, e.waveLevel);
          }
        }
        // Wing-pod Hydra/Hellfire rocket salvo
        e.rocketCd -= dt;
        if (e.rocketCd <= 0) {
          e.rocketCd = 5.2 + Math.random() * 2.2;
          e.rocketParity = (e.rocketParity + 1) % 2;
          e.bodyPivot.updateMatrixWorld(true, false);
          const sideX = e.rocketParity === 0 ? -1.38 : 1.38;
          const lPos = _tmpLPos2.set(...e.ports?.pod ? [Math.sign(sideX) * e.ports.pod[0], e.ports.pod[1], e.ports.pod[2]] : [sideX, -0.50, 1.12]).applyMatrix4(e.bodyPivot.matrixWorld);
          const dir = _tmpDir2.subVectors(playerTgt, lPos).normalize();
          spawnProjectile({ pos: lPos, vel: dir.multiplyScalar(58), kind: 'enemyRocket', fromEnemy: true, owner: e });
          spawnSprite({ pos: lPos, vel: _tmpParticleVel7.copy(dir).multiplyScalar(5), color: 0xffaa33, size0: 0.8, size1: 1.9, life: 0.18, additive: true, opacity: 0.92 });
          audio.playEnemyCannon(atten * 0.48);
        }
      }
    }

    if (e.crushLevel < CRUSHER_LEVEL) {
      crushLocalTmp.copy(e.root.position);
      tankRoot.worldToLocal(crushLocalTmp);
      const pad = e.radius * 0.45;
      const inFrontTracks = Math.abs(crushLocalTmp.x) <= 3.7 + pad && crushLocalTmp.z >= 0.3 - pad && crushLocalTmp.z <= 8.4 + pad;
      const inRearTracks  = Math.abs(crushLocalTmp.x) <= 6.2 + pad && crushLocalTmp.z >= -6.9 - pad && crushLocalTmp.z <= 3.2 + pad;
      if ((canCrushNow || e.crushing) && (inFrontTracks || inRearTracks)) {
        e.crushing = true;
        e.stationary = true;
        const isHeavy = e.kind === 'heavy';
        // Rapid HP drain while pinned under HT-03 tracks (0.4s IFV, 0.85s MBT)
        const drainRate = isHeavy ? 215 : 195;
        e.hp = Math.max(0, e.hp - drainRate * dt);
        const frac = e.hp / e.maxHp;
        e.fill.scale.x = Math.max(0.001, frac);
        e.fill.position.x = -(1 - frac) * e.barW * 0.5;
        e.fillMat.color.setHex(0xffd044);

        // Real-time jagged crunching deformation + metallic shudder
        const cProg = 1 - frac;
        e.crushProgress = cProg;
        const tw = e.crushTwistSign;
        e.bodyPivot.scale.set(1 + 0.14 * cProg, 1 - 0.50 * cProg, 1 + 0.10 * cProg);
        e.bodyPivot.rotation.set(
          tw * 0.14 * cProg + (Math.random() - 0.5) * 0.08,
          0,
          -tw * 0.22 * cProg + (Math.random() - 0.5) * 0.09
        );

        // Heavy traction drag while climbing & crushing
        const dragPow = Math.pow(isHeavy ? 0.42 : 0.68, dt * 3.0);
        steeringPolicy.vL *= dragPow;
        steeringPolicy.vR *= dragPow;
        late.camShake = Math.max(late.camShake, isHeavy ? 0.11 : 0.06);

        // Continuous grinding sparks, crunch sound & smoke
        e.crushSoundCd -= dt;
        if (e.crushSoundCd <= 0) {
          e.crushSoundCd = 0.22;
          audio.playArmorRicochet(isHeavy);
        }
        if (Math.random() < dt * 28) {
          spawnSprite({
            pos: _tmpParticlePos2.copy(e.root.position).add(_tmpOffset5.set((Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 2.4)),
            vel: _tmpParticleVel8.set((Math.random() - 0.5) * 11, 2.5 + Math.random() * 5.5, (Math.random() - 0.5) * 11),
            color: Math.random() < 0.5 ? 0xffe8a3 : 0xff7b24,
            size0: 0.34, size1: 0.06, life: 0.28 + Math.random() * 0.22,
            drag: 0.95, grav: -18, additive: true, opacity: 1.0
          });
        }
        if (e.hp <= 0) {
          finalizeCrushEnemy(e, crushLocalTmp);
          return;
        }
      }
    }
    aliveEnemyCount++;
    e.hpGroup.lookAt(camera.position);
  });

  claimedCounts.clear();
  mainOriginWorld.set(0, 5.2, 0.55).applyMatrix4(chassisPivot.matrixWorld);

  const obstacle = field.ready && !field.driven() && field.obstacle?.state === 'intact' ? field.obstacle : null;
  if (late.mainAutoAim) {
    const previous = late.mainTarget;
    const blocked = field.ready && previous?.alive
      && pitchLimited(mainAimPitch(chassisPivot.worldToLocal(getEnemyAimPos(previous, localMainAim))));
    late.mainTarget = pickTargetForTurret('main', mainOriginWorld, previous, claimedCounts, blocked);
    if (obstacle) aimTargetWorld.set(obstacle.x, Math.max(obstacle.baseY + Math.min(5, obstacle.h * .6), tankRoot.position.y + 3), obstacle.z);
    else if (late.mainTarget) getEnemyAimPos(late.mainTarget, aimTargetWorld);
  } else {
    late.mainTarget = null;
    if (field.ready) {
      field.mainInRange = field.mainPitchBlocked = false;
      field.targetLock.reset();
    }
  }

  // --- ALTITUDE-ADAPTIVE AIM RESOLUTION & BALLISTIC SLEW SOLVER ---
  const isHighAlt = (late.camDist >= 22.0 || late.camPitch >= 0.55);
  const activeAim = late.mainAutoAim
    ? (late.mainTarget || obstacle ? 'fcs-auto' : 'stowed')
    : (late.aimMode === 'manual' ? 'manual' : (late.aimMode === 'cursor' ? 'cursor' : (isHighAlt ? 'cursor' : 'crosshair')));

  if (!late.mainAutoAim && activeAim !== 'manual' && !late.freeLook && !late.draggedMod) {
    const rayNDC = (activeAim === 'cursor' && late.hasCursorMoved) ? cursorNDC : _tmpRayNDC.set(0, 0);
    aimRaycaster.setFromCamera(rayNDC, camera);
    const aimHits = field.ready ? field.hits(aimRaycaster.ray) : aimRaycaster.intersectObjects(aimableObjects, false).filter(h => isWorldVisible(h.object));
    if (aimHits.length > 0) {
      aimTargetWorld.copy(aimHits[0].point);
    } else {
      aimRaycaster.ray.at(180, aimTargetWorld);
      aimTargetWorld.y = Math.max(0.1, aimTargetWorld.y);
    }
  }

  if (activeAim === 'stowed') {
    late.targetYawDeg = 0;
    late.targetPitchDeg = 4;
    if (field.ready) field.mainPitchBlocked = false;
    if (panel) { dial(slYawEl, lblYawEl, 0); dial(slPitchEl, lblPitchEl, 4); }
  } else if (activeAim !== 'manual') {
    chassisPivot.updateMatrixWorld(true);
    const localAim = chassisPivot.worldToLocal(localMainAim.copy(aimTargetWorld));
    const desiredYawRad = Math.atan2(localAim.x, localAim.z - 0.55);
    late.targetYawDeg = THREE.MathUtils.radToDeg(desiredYawRad);

    const pitch = mainAimPitch(localAim);
    if (field.ready) field.mainPitchBlocked = activeAim === 'fcs-auto' && pitchLimited(pitch);
    late.targetPitchDeg = THREE.MathUtils.clamp(pitch, mainPitchMin - leanDeg(), mainPitchMax + leanDeg());

    if (panel) {
      dial(slYawEl, lblYawEl, late.targetYawDeg);
      dial(slPitchEl, lblPitchEl, late.targetPitchDeg);
    }
  }

  // Physical heavy turret slew rate limiter (max 28 deg/s Yaw, 16 deg/s Pitch) with smooth arrival
  const desiredTurretRad = THREE.MathUtils.degToRad(late.targetYawDeg);
  let yawErr = desiredTurretRad - turretYaw.rotation.y;
  while (yawErr > Math.PI) yawErr -= Math.PI * 2;
  while (yawErr < -Math.PI) yawErr += Math.PI * 2;
  const maxYawStep = THREE.MathUtils.degToRad(WEAPON_CATALOG.main.slewDeg) * dt;
  turretYaw.rotation.y += THREE.MathUtils.clamp(yawErr * Math.min(1, dt * 6.5), -maxYawStep, maxYawStep);

  const desiredPitchRad = THREE.MathUtils.degToRad(-late.targetPitchDeg);
  const pitchErr = desiredPitchRad - gunPitch.rotation.x;
  const maxPitchStep = THREE.MathUtils.degToRad(16.0) * dt;
  gunPitch.rotation.x += THREE.MathUtils.clamp(pitchErr * Math.min(1, dt * 6.5), -maxPitchStep, maxPitchStep);

  // Main turret autonomous firing when locked onto hostile target
  const mainAligned = (!field.ready || !field.mainPitchBlocked) && Math.hypot(yawErr, pitchErr) < THREE.MathUtils.degToRad(2.6);
  if (field.ready) field.mainAligned = mainAligned;
  if (late.mainAutoAim && (obstacle || late.mainTarget?.alive)) {
    // 간격은 스페이스와 같은 일제사격과 재장전(mainLoaded)이 정한다.
    if (mainAligned && (!field.ready || field.mainInRange || obstacle)) fireSalvo();
    if (!field.ready && late.showFcsLines) {
      const bTip = _tmpBTip.set(0, 0, 7.98).applyMatrix4(barrels[1].grp.matrixWorld);
      const lp = mainFcsLine.geometry.attributes.position;
      lp.setXYZ(0, bTip.x, bTip.y, bTip.z);
      lp.setXYZ(1, aimTargetWorld.x, aimTargetWorld.y, aimTargetWorld.z);
      lp.needsUpdate = true;
      mainFcsLine.visible = true;
    } else {
      mainFcsLine.visible = false;
    }
  } else {
    mainFcsLine.visible = false;
  }
  radarRig.rotation.y += dt * 1.15;
  pulseShtora(ts);

  if (late.hatchOpenTimer > 0) {
    late.hatchOpenTimer = Math.max(0, late.hatchOpenTimer - dt);
    late.hatchWasOpen = true;
  } else if (late.hatchWasOpen) {
    late.hatchWasOpen = false;
    audio.playHatchSound(false);
  }
  const hatchTarget = late.hatchOpenTimer > 0 ? 1.84 : 0.0;
  const hatchSpeed = late.hatchOpenTimer > 0 ? 16.0 : 9.5;
  late.hatchAngle += (hatchTarget - late.hatchAngle) * Math.min(1, dt * hatchSpeed);
  ejectionHatchPivot.rotation.x = late.hatchAngle;

  // --- SECONDARY TURRETS: ALWAYS-ON AUTONOMOUS MULTI-TARGET ENGAGEMENT ---
  let secEngagingCount = 0, mountedCount = 0;
  const secAimTmp = _tmpSecAimTmp.set(0, 0, 0);
  const secOriginTmp = _tmpSecOriginTmp.set(0, 0, 0);
  weaponModules.forEach(mod => {
    if (mod.userData.slot) mountedCount++;
    const spec = FCS_SPECS[mod.userData.id];
    const head = mod.userData.head;
    const line = mod.userData.fcsLine;
    if (mod.userData.spinPart) {
      const boost = mod.userData.spinBoost || 0;
      if (boost > 0) mod.userData.spinBoost = Math.max(0, boost - dt);
      mod.userData.spinPart.rotation.z += dt * (4.5 + boost * 36.0);
    }
    if (mod.userData.barrelGrp && mod.userData.recoil > 0) {
      mod.userData.recoil = Math.max(0, mod.userData.recoil - dt * 6.5);
      mod.userData.barrelGrp.position.z = -mod.userData.recoil * 0.24;
    }
    if (mod.userData.barrelGrps && mod.userData.recoils) {
      for (let bi = 0; bi < mod.userData.barrelGrps.length; bi++) {
        if (mod.userData.recoils[bi] > 0) {
          mod.userData.recoils[bi] = Math.max(0, mod.userData.recoils[bi] - dt * 11.0);
          mod.userData.barrelGrps[bi].position.z = -mod.userData.recoils[bi] * 0.26;
        }
      }
    }
    if (!mod.userData.slot || mod === late.draggedMod) {
      mod.userData.target = null;
      if (head) head.rotation.y += (0 - head.rotation.y) * Math.min(1, dt * 4.0);
      if (line) line.visible = false;
      return;
    }
    mod.updateWorldMatrix(true, false);
    secOriginTmp.set(0, 0.75, 0).applyMatrix4(mod.matrixWorld);
    mod.userData.target = pickTargetForTurret(mod.userData.id, secOriginTmp, mod.userData.target, claimedCounts, false, mod.userData);
    const tgt = mod.userData.target;

    if (tgt && tgt.alive) {
      secEngagingCount++;
      const id = mod.userData.id;
      // 유탄과 화염은 앞을 겨누지 않는다. 잔해로 연 곡사는 비행 시간만큼 앞을 겨눈다.
      const lob = LOB[id];
      if (lob || LEADS.has(id)) computeLeadAimPos(secOriginTmp, tgt, WEAPON_CATALOG[id].muzzleSpeed, secAimTmp, lob);
      else getEnemyAimPos(tgt, secAimTmp);
      const localTgt = mod.worldToLocal(_tmpLocalTgt.copy(secAimTmp));
      const desiredSecYaw = Math.atan2(localTgt.x, localTgt.z);
      let err = desiredSecYaw - head.rotation.y;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      const maxStep = THREE.MathUtils.degToRad(spec.slewDeg) * dt;
      head.rotation.y += THREE.MathUtils.clamp(err * Math.min(1, dt * 10), -maxStep, maxStep);

      mod.userData.fireCd = Math.max(0, (mod.userData.fireCd || 0) - dt);
      mod.userData.missileCd = Math.max(0, (mod.userData.missileCd || 0) - dt);
      if (Math.abs(err) < THREE.MathUtils.degToRad(9.5) && mod.userData.fireCd <= 0) {
        const fireMsl = (mod.userData.id === 'kashtan' && mod.userData.missileCd <= 0);
        fireSingleSecondary(mod, secAimTmp, fireMsl);
        mod.userData.fireCd = spec.cd;
        if (fireMsl) mod.userData.missileCd = (mod.userData.target && mod.userData.target.isJet) ? KASHTAN_MISSILE.jetIntervalS : KASHTAN_MISSILE.intervalS;
      }
      if (!field.ready && late.showFcsLines && line) {
        const lp = line.geometry.attributes.position;
        lp.setXYZ(0, secOriginTmp.x, secOriginTmp.y, secOriginTmp.z);
        lp.setXYZ(1, secAimTmp.x, secAimTmp.y, secAimTmp.z);
        lp.needsUpdate = true;
        line.visible = true;
      } else if (line) {
        line.visible = false;
      }
    } else {
      let err = 0 - head.rotation.y;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      const maxStep = THREE.MathUtils.degToRad(spec.slewDeg * 0.65) * dt;
      head.rotation.y += THREE.MathUtils.clamp(err * Math.min(1, dt * 6), -maxStep, maxStep);
      if (line) line.visible = false;
    }
  });

  if (panel) {
    const mainTxt = late.mainAutoAim ? (late.mainTarget ? `자동교전(#${late.mainTarget.id})` : '사거리 적 없음·정위치복귀') : '수동조준';
    say(fcsTelemetryEl, `화력관제: 적 ${aliveEnemyCount}기 · 압사 ${late.crushKillCount}기 · 주포[${mainTxt}] · 부포 ${secEngagingCount}/${mountedCount}`);
    tint(fcsTelemetryEl, aliveEnemyCount > 0 && (secEngagingCount > 0 || late.mainTarget) ? '#ffae52' : '#8fd4a4');
  }

  barrels.forEach((b, i) => {
    b.recoil = Math.max(0, b.recoil - dt * MAIN_SALVO.recoilPerSecond);
    b.grp.position.z = 0.45 - b.recoil * MAIN_SALVO.recoilM;
    const mf = muzzleFlashes[i];
    if (mf.age > 0) {
      mf.age += dt;
      if (mf.age >= mf.maxAge) {
        mf.age = 0; mf.life = 0;
        mf.mesh.material.opacity = 0;
        mf.light.intensity = 0;
      } else {
        const u = mf.age / mf.maxAge;
        let radSc, lenSc, op, lit;
        if (u < 0.16) {
          const t1 = u / 0.16;
          const e1 = 1 - Math.pow(1 - t1, 2.4);
          radSc = 0.14 + e1 * 0.96;
          lenSc = 0.28 + e1 * 1.88;
          op = 0.96 * Math.min(1, t1 * 1.5);
          lit = 22.0 * e1;
          mf.mesh.material.color.setHex(0xfff6dc);
        } else if (u < 0.36) {
          const t2 = (u - 0.16) / 0.20;
          const flk = 1.0 + Math.sin(u * 95) * 0.07;
          radSc = (1.10 - t2 * 0.09) * flk;
          lenSc = (2.15 - t2 * 0.22) * flk;
          op = 0.94 - t2 * 0.12;
          lit = 22.0 - t2 * 4.5;
          mf.mesh.material.color.setHex(0xffd275);
        } else {
          const t3 = (u - 0.36) / 0.64;
          const col3 = Math.pow(t3, 1.25);
          radSc = 1.01 * (1 - col3) + 0.11;
          lenSc = 1.92 * (1 - col3) + 0.20;
          op = 0.82 * Math.pow(1 - t3, 1.45);
          lit = 17.5 * Math.pow(1 - t3, 1.6);
          mf.mesh.material.color.setHex(t3 < 0.5 ? 0xff8c2b : 0xd94410);
        }
        mf.mesh.scale.set(radSc, radSc, lenSc);
        mf.mesh.material.opacity = op;
        mf.light.intensity = lit;
      }
    }
  });

  // Recharge turret side missile pod gauge continuously (0..4) & decay pod recoil
  if (late.podFireLock > 0) late.podFireLock = Math.max(0, late.podFireLock - dt);
  if (late.podMissileGauge < POD.gauge) {
    late.podMissileGauge = Math.min(POD.gauge, late.podMissileGauge + POD.rechargePerSecond * dt);
    updatePodGaugeUI(panel);
  }
  if (late.podRecoilPitch > 0.0005) {
    late.podRecoilPitch = Math.max(0, late.podRecoilPitch - dt * 0.45);
    rightMissilePod.rotation.x = -late.podRecoilPitch;
  } else if (rightMissilePod.rotation.x !== 0) {
    rightMissilePod.rotation.x = 0;
  }
  updateVFX(dt);

  // Pooled enemy muzzle light decay
  if (late.enemySharedMuzzleLightLife > 0) {
    late.enemySharedMuzzleLightLife = Math.max(0, late.enemySharedMuzzleLightLife - dt * 14.0);
    enemySharedMuzzleLight.intensity = late.enemySharedMuzzleLightLife * 5.5;
  }

  // Unified 4-point Track Surface Height Sampler (Seoul hills + crushed enemy vehicles!)
  const sinH = Math.sin(tankRoot.rotation.y), cosH = Math.cos(tankRoot.rotation.y);
  const tx = tankRoot.position.x, tz = tankRoot.position.z;
  // 지도: 해발 높이에 0.62를 곱하지 않도록 탱크 밑 지면을 0으로 놓고 계산한다.
  const seat = field.ready ? field.height(tx, tz, tankRoot.position.y) : 0;
  const deck = field.ready && field.deckAt(tx, tz, tankRoot.position.y);
  function samplePodH(lx, lz) {
    const x = tx + lx * cosH + lz * sinH, z = tz - lx * sinH + lz * cosH;
    const surface = sampleSurfaceHeight(x, z, tankRoot.position.y);
    return (deck ? field.supportedHeight(deck, x, z, surface, seat) : surface) - seat;
  }
  const hFL = samplePodH( 2.75,  4.45);
  const hFR = samplePodH(-2.75,  4.45);
  const hRL = samplePodH( 5.05, -2.05);
  const hRR = samplePodH(-5.05, -2.05);
  const hAvg = (hFL + hFR + hRL + hRR) * 0.25;
  const hMax = Math.max(hFL, hFR, hRL, hRR);
  let targetGroundY = Math.max(hAvg, hMax * 0.62) + seat;
  if (field.ready) {
    // 지도의 비탈: 네 궤도를 지나는 면 위에 앉히고, 한 궤도만 솟은 만큼(잔해·적 차량)은 원본의 비율로 든다.
    const along = ((hFL + hFR) - (hRL + hRR)) / 13, across = ((hFL + hRL) - (hFR + hRR)) / 15.6, base = hAvg - along * 1.2;
    const over = Math.max(hFL - base - along * 4.45 - across * 2.75, hFR - base - along * 4.45 + across * 2.75, hRL - base + along * 2.05 - across * 5.05, hRR - base + along * 2.05 + across * 5.05);
    targetGroundY = base + Math.max(0, over) * 0.62 + seat;
  }
  if (field.ready) targetGroundY = field.fordHeight(targetGroundY, dt);
  const dry = field.ready && field.ford.wet ? 1 - field.ford.phase : 1;
  const lean = field.ready ? field.fordLean() : undefined;
  tankRoot.userData.leanDeg = lean ? THREE.MathUtils.radToDeg(Math.hypot(lean.pitch, lean.roll)) : 0;
  const targetSlopePitch = (lean ? lean.pitch : 0) + dry * -Math.atan2((hFL + hFR) * 0.5 - (hRL + hRR) * 0.5, 6.5);
  const targetSlopeRoll  = (lean ? lean.roll : 0) + dry * Math.atan2((hFL + hRL) * 0.5 - (hFR + hRR) * 0.5, 7.8);

  const suspAlpha = 1 - Math.exp(-dt * 9.5);
  if (typeof tankRoot.userData.surfY !== 'number') {
    tankRoot.userData.surfY = 0; tankRoot.userData.surfPitch = 0; tankRoot.userData.surfRoll = 0;
  }
  if (field.ready && field.ford.phase) tankRoot.userData.fall = 0;
  if (!(field.ready && !field.ford.phase && field.tankFalls(targetGroundY, dt))) tankRoot.userData.surfY += (targetGroundY - tankRoot.userData.surfY) * suspAlpha;
  tankRoot.userData.surfPitch += (targetSlopePitch - tankRoot.userData.surfPitch) * suspAlpha;
  tankRoot.userData.surfRoll  += (targetSlopeRoll  - tankRoot.userData.surfRoll)  * suspAlpha;
  tankRoot.position.y = tankRoot.userData.surfY;

  // Subtle grade resistance on steep uphill climbs (Seoul mountain roads & vehicle climb-over)
  const fwdVel = (steeringPolicy.vL + steeringPolicy.vR) * 0.5;
  const uphillGrade = -tankRoot.userData.surfPitch;
  if (Math.abs(uphillGrade) > 0.03 && Math.abs(fwdVel) > 0.2) {
    const gradeDrag = Math.sin(uphillGrade) * 3.8 * dt;
    steeringPolicy.vL -= gradeDrag;
    steeringPolicy.vR -= gradeDrag;
  }

  late.hullRock = settleRock(late.hullRock, dt);
  chassisPivot.rotation.x = rockPitch(late.hullRock, turretYaw.rotation.y) + steeringPolicy.pitchAng + tankRoot.userData.surfPitch;
  chassisPivot.rotation.z =  rockRoll(late.hullRock, turretYaw.rotation.y) + steeringPolicy.rollAng  + tankRoot.userData.surfRoll;

  if (field.ready && (field.ford.phase || field.tankSpeed() < 1)) {
    const floor = field.fordSupport(chassisPivot.rotation.x, chassisPivot.rotation.z);
    tankRoot.position.y = tankRoot.userData.surfY = Math.max(tankRoot.position.y, floor);
  }

  wheelMeshes.forEach(w => {
    const v = w.side > 0 ? drive.vL : drive.vR;
    w.mesh.rotation.x += (v * dt) / w.radius;
  });
  // Scroll continuous steel track-band textures independently for left & right sides
  const uvOffL = steeringPolicy.trackDistL / TRACK_PITCH;
  const uvOffR = steeringPolicy.trackDistR / TRACK_PITCH;
  trackBandMaps.mapL.offset.y = uvOffL; trackBandMaps.nrmL.offset.y = uvOffL;
  trackBandMaps.mapR.offset.y = uvOffR; trackBandMaps.nrmR.offset.y = uvOffR;

  // Update all sculpted 3D track shoes in a single InstancedMesh buffer
  for (let i = 0; i < trackShoeInstances.length; i++) {
    const c = trackShoeInstances[i];
    const dist = c.side > 0 ? steeringPolicy.trackDistL : steeringPolicy.trackDistR;
    const pt = evalPolyLoop(c.segs, c.totalLen, c.phase - dist / c.totalLen, shoeAt);
    shoeDummy.position.set(c.px, pt.y, c.pz + pt.z);
    shoeDummy.rotation.set(pt.rx, 0, 0);
    shoeDummy.scale.set(c.widthX, 1, 1);
    shoeDummy.updateMatrix();
    trackShoeMesh.setMatrixAt(i, shoeDummy.matrix);
  }
  trackShoeMesh.instanceMatrix.needsUpdate = true;

  // --- DUAL RETICLE & 3D TARGET/IMPACT RING PROJECTION ---
  const showReticles = !field.ready && (activeAim !== 'manual' && activeAim !== 'stowed' && !late.draggedMod);
  aimTargetRing.visible = showReticles;
  gunImpactRing.visible = showReticles;
  if (showReticles) {
    const ringScale = THREE.MathUtils.clamp(late.camDist * 0.042, 0.9, 6.2);
    aimTargetRing.position.set(aimTargetWorld.x, aimTargetWorld.y + 0.14, aimTargetWorld.z);
    aimTargetRing.scale.setScalar(ringScale);

    // Raycast actual center barrel (barrels[1]) to find real-time barrel aim point
    barrels[1].grp.updateWorldMatrix(true, false);
    const bOrigin = _tmpBOrigin.set(0, 0, 7.98).applyMatrix4(barrels[1].grp.matrixWorld);
    const bDir = _tmpBDir.set(0, 0, 1).transformDirection(barrels[1].grp.matrixWorld).normalize();
    barrelRaycaster.set(bOrigin, bDir);
    const bHits = field.ready ? field.hits(barrelRaycaster.ray) : barrelRaycaster.intersectObjects(aimableObjects, false).filter(h => isWorldVisible(h.object));
    if (bHits.length > 0) {
      gunImpactWorld.copy(bHits[0].point);
    } else {
      const rangeEst = Math.max(30, bOrigin.distanceTo(aimTargetWorld));
      gunImpactWorld.copy(bOrigin).addScaledVector(bDir, Math.min(220, rangeEst));
    }
    gunImpactRing.position.set(gunImpactWorld.x, Math.max(0.16, gunImpactWorld.y + 0.16), gunImpactWorld.z);
    gunImpactRing.scale.setScalar(ringScale * 0.85);

    const alignErrDeg = THREE.MathUtils.radToDeg(Math.hypot(yawErr, pitchErr));
    const isLocked = alignErrDeg < 1.8;
    gunRingMat.color.setHex(isLocked ? 0x4ae898 : 0xffae42);

    const projectToScreen = (worldPt) => {
      const p = _tmpP.copy(worldPt).project(camera);
      return { x: (p.x * 0.5 + 0.5) * viewW, y: (-p.y * 0.5 + 0.5) * viewH, visible: p.z < 1.0 };
    };
    const camScr = projectToScreen(aimTargetWorld);
    if (camScr.visible) {
      reticleCamEl.style.display = 'block';
      reticleCamEl.style.left = camScr.x + 'px';
      reticleCamEl.style.top = camScr.y + 'px';
    } else {
      reticleCamEl.style.display = 'none';
    }
    const gunScr = projectToScreen(gunImpactWorld);
    if (gunScr.visible) {
      const rangeM = Math.round(bOrigin.distanceTo(aimTargetWorld));
      reticleGunEl.style.display = 'block';
      reticleGunEl.style.left = gunScr.x + 'px';
      reticleGunEl.style.top = gunScr.y + 'px';
      reticleGunEl.classList.toggle('locked', isLocked);
      say(reticleGunLblEl, isLocked ? `LOCK · ${rangeM}m` : `선회 중 · ${rangeM}m`);
    } else {
      reticleGunEl.style.display = 'none';
    }
  } else if (!field.ready) {
    reticleCamEl.style.display = 'none';
    reticleGunEl.style.display = 'none';
  }

  if (!panel) return;
  const camAltM = Math.round(camera.position.y);
  if (late.freeLook) {
    say(aimModeBadgeEl, `자유시점 (우클릭 · 포탑 고정) · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#ffbd66');
  } else if (activeAim === 'manual') {
    say(aimModeBadgeEl, `조준계: 수동 슬라이더 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#c7b89c');
  } else if (activeAim === 'cursor') {
    say(aimModeBadgeEl, `조준계: ${late.aimMode === 'auto' ? '고도 자동 → ' : ''}전술 3D 커서 조준 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#7cd4ff');
  } else {
    say(aimModeBadgeEl, `조준계: 고도 자동 → 근접 중앙 조준경 · 고도 ${camAltM}m · 거리 ${Math.round(late.camDist)}m`);
    tint(aimModeBadgeEl, '#6df2ae');
  }
}
