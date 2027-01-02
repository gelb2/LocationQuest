import * as THREE from '../compat/three.js';
import { audio } from '../audio/index.js';
import { spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { bombShape } from '../enemies/jet-art.js';
import { ordnance } from '../enemies/ordnance.js';
import { renewState } from '../enemies/station.js';
import { flyingSize } from '../enemies/units/index.js';
import { late } from '../late.js';
import { scene } from '../scene.js';
import { spawnProjectile } from '../weapons/guns.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { field } from './hook.js';

// 한 호출 안에서만 쓰는 좌표와 방향. 보관할 값은 발사체·입자 칸에 복사한다.
const _tmpDropPos = new THREE.Vector3(), _tmpOffset = new THREE.Vector3();
const _tmpDropVel = new THREE.Vector3(), _tmpPosition = new THREE.Vector3();
const _tmpOffset2 = new THREE.Vector3(), _tmpPoint = new THREE.Vector3();
const _tmpParticlePos = new THREE.Vector3(), _tmpParticleVel = new THREE.Vector3();
const _tmpParticlePos2 = new THREE.Vector3(), _tmpParticleVel2 = new THREE.Vector3();
const _tmpParticlePos3 = new THREE.Vector3(), _tmpParticleVel3 = new THREE.Vector3();
const _tmpLookPt = new THREE.Vector3(), _tmpParticlePos4 = new THREE.Vector3();
const _tmpParticleVel4 = new THREE.Vector3();

let ordnancePool;

export function createEnemyOrdnance(bombs, flares) {
  const pool = ordnance(scene, bombShape, bombs, flares);
  ordnancePool = pool;
  return {
    ...pool,
    dispose() {
      if (ordnancePool === pool) ordnancePool = undefined;
      pool.dispose();
    },
  };
}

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

function resetPass(e) {
  e.jetPass.loop?.stop();
  e.jetPass.loop = null;
  e.jetPass.over = e.jetPass.away = false;
}

function resetPayload(e) {
  e.pylonBombs.forEach(b => { b.visible = true; });
}

function pose(e, pitchRad, bankRad, yaw, abScale, dt) {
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
}

function strafe(e, first) {
  if (first) audio.playJetStrafe(e.root.position);
  const muzzle = _tmpDropPos.copy(e.root.position).addScaledVector(e.jetDir, e.radius + 5);
  const target = e.prey.root.position, vel = _tmpDropVel.set(target.x, target.y + e.prey.aimY, target.z).sub(muzzle).normalize().multiplyScalar(102).add(e.jetVel);
  vel.x += (Math.random() - 0.5) * 4.2; vel.y += (Math.random() - 0.5) * 3.0; vel.z += (Math.random() - 0.5) * 4.2;
  spawnProjectile({ pos: muzzle, vel, kind: 'tracer', owner: e, targetMode: 'ground' });
}

function payload(e, index) {
  if (e.pylonBombs[index]) e.pylonBombs[index].visible = false;
  const dropPos = _tmpDropPos.copy(e.root.position).add(_tmpOffset.set((Math.random() - 0.5) * 2.2 * (e.waveLevel?.spread ?? 1), -1.2, (Math.random() - 0.5) * 2.2 * (e.waveLevel?.spread ?? 1)));
  const dropVel = _tmpDropVel.copy(e.jetVel).multiplyScalar(0.56);
  dropVel.y = Math.min(-14, dropVel.y * 0.7);
  ordnancePool.drop(dropPos, dropVel, e, field.seeded);
}

function flare(e, sgn) {
  const sideX = -e.jetDir.z, sideZ = e.jetDir.x;
  ordnancePool.flare(
    _tmpPosition.copy(e.root.position).add(_tmpOffset2.set(0, -0.6, 0)),
    _tmpPoint.set(e.jetDir.x * 16 + sideX * sgn * 14, -4 - Math.random() * 5, e.jetDir.z * 16 + sideZ * sgn * 14)
  );
}

function vapor(e, side) {
  const { x, y, z } = e.root.position;
  const rightX = -e.jetDir.z, rightZ = e.jetDir.x;
  const span = side * 6.4 * flyingSize.jet;
  spawnSprite({
    pos: _tmpParticlePos.set(x + rightX * span, y, z + rightZ * span),
    vel: _tmpParticleVel.set((Math.random() - 0.5) * 0.8, 0.3, (Math.random() - 0.5) * 0.8),
    color: 0xe2e8ee, size0: 0.45, size1: 2.4,
    life: e.jetPhase === 'pullup' ? 0.85 : 0.48,
    drag: 0.96, grav: 0.05, opacity: e.jetPhase === 'pullup' ? 0.42 : 0.22, useCloud: true
  });
}

function orient(fb) {
  const lookPt = _tmpLookPt.copy(fb.grp.position).add(fb.vel);
  fb.grp.lookAt(lookPt);
}

function flareTrail(fl) {
  spawnSprite({
    pos: _tmpParticlePos2.copy(fl.pos), vel: _tmpParticleVel2.set((Math.random() - 0.5) * 1.2, 0.5, (Math.random() - 0.5) * 1.2),
    color: 0xfff0b0, colorEnd: 0xff8a24, size0: 1.05, size1: 0.25, life: 0.16, additive: true, opacity: 0.95
  });
  spawnSprite({
    pos: _tmpParticlePos3.copy(fl.pos), vel: _tmpParticleVel3.set((Math.random() - 0.5) * 0.9, 1.0, (Math.random() - 0.5) * 0.9),
    color: 0xd8dce0, size0: 0.5, size1: 2.8, life: 0.95, drag: 0.95, grav: 0.2, opacity: 0.36, useCloud: true
  });
}

function bombTrail(fb) {
  spawnSprite({
    pos: _tmpParticlePos4.copy(fb.grp.position), vel: _tmpParticleVel4.set(0, 0.2, 0),
    color: 0xc2c6ca, size0: 0.35, size1: 1.5, life: 0.38, drag: 0.94, grav: 0, opacity: 0.25, useCloud: true
  });
}

function playerImpact(intensity) {
  late.hullRock = Math.min(0.11, late.hullRock + 0.045 * intensity);
  late.steeringPolicy.pitchVel += (Math.random() - 0.5) * 0.65 * intensity;
  late.steeringPolicy.rollVel += (Math.random() - 0.5) * 0.55 * intensity;
  audio.playArmorRicochet(true);
}

export function createEnemyFlight(spawns) {
  function takeJet(spec) {
    const jm = spawns.takeUnit('jet', spec);
    if (!jm) return;
    const e = jm.state;
    renewState(e, 0, 0, spawns.clock());
    e.id = spawns.nextId();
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
    const motion = jm.flight;
    e.jetPass = motion.pass;
    e.jetDir = motion.jetDir;
    e.jetAim = motion.jetAim;
    e.jetVel = motion.jetVel.set(0, 0, 0);
    return e;
  }
  return {
    hasRoom: spawns.hasRoom,
    takeJet,
    jetSize: flyingSize.jet,
    resetPass, resetPayload, pose, shadow: placeJetShadow,
    hideShadow: e => { e.shadowMesh.visible = false; },
    pass: (e, seconds) => audio.playJetPass(e.jetPass, seconds, e.root.position),
    strafe, payload, whistle: () => audio.playBombWhistle(), flare, vapor,
    bombPosition: bomb => bomb.grp.position,
    orient, flareTrail, bombTrail, explode: spawnImpactExplosion,
    shake: value => { late.camShake = Math.min(0.65, late.camShake + value); },
    playerImpact,
    setBlame: value => { field.blame = value; },
    damage: (enemy, amount, position) => late.damageEnemy(enemy, amount, position),
    squadBombed: (position, measure) => field.squad?.bombed(position, measure),
    countEscortBomb: () => { field.stats.escort.bombs++; },
  };
}
