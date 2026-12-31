import * as THREE from '../compat/three.js';
import { CRUSHER_LEVEL, crushedWrecks, enemies, FCS_SPECS } from '../enemies/assets.js';
import { addEnemyInstance } from '../enemies/meshes.js';
import { rollTrack, rollWheels, settleRecoil, spinRotors, turnChinGun, turnTurret } from '../enemies/parts.js';
import { foeOf, seesFoe } from '../escort/foe.js';
import { late } from '../late.js';
import { camera } from '../scene.js';
import { tankRoot } from '../tank/hull.js';
import { weaponModules } from '../tank/modules.js';
import { lobSeconds } from '../weapons/added-shots.js';
import { matchesTargetMode, turretModes } from '../weapons/guns.js';
import { buildingGap, buildingsNear, damageBuilding, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { enemyFire } from './enemy-fire.js';
import { createEnemyFlight } from './enemy-flight.js';
import { enemyImpact } from './enemy-impact.js';
import { field } from './hook.js';

/** 다른 부포가 겨누고 있는 적. 같은 부포가 여러 문이면 자기 포를 뺀다. */
function heldByOther(enemy, key, self) {
  for (let i = 0; i < weaponModules.length; i++) {
    const data = weaponModules[i].userData;
    if ((self ? data !== self : data.id !== key) && data.target === enemy) return true;
  }
  return false;
}

const velocity = new THREE.Vector3();
const blast = new THREE.Vector3(), direction = new THREE.Vector3();
const doorstep = { root: { position: new THREE.Vector3() } };

export function createEnemyRulePorts(spawns) {
  return {
    state: {
      enemies, wrecks: crushedWrecks,
      ready: () => field.ready,
      clock: spawns.clock,
      seeded: () => field.seeded,
      fireEnabled: () => late.enemyFireEnabled,
      crusherLevel: CRUSHER_LEVEL,
      position: e => e.root.position,
      rotation: e => e.root.rotation,
      visible: e => e.root.visible,
      setVisible: (e, value) => { e.root.visible = value; },
      playerPosition: () => tankRoot.position,
      playerYaw: () => tankRoot.rotation.y,
      playerSpeed: () => (late.steeringPolicy.vL + late.steeringPolicy.vR) * 0.5,
      wreckPosition: wreck => wreck.root.position,
      spawnWave: () => field.spawnWave(),
      spawn: addEnemyInstance,
      onDamage: fraction => field.onDamage?.(fraction),
      onKill: (e, crushed) => crushed ? field.onKill?.(e, crushed) : field.onKill?.(e),
      attackDelay: (low, high, level, roll) => field.attackDelay ? field.attackDelay(low, high, level, roll) : low + (high - low) * roll,
    },
    terrain: {
      heightAt: spawns.heightAt,
      skyline: (x, z, dx, dz) => field.skyline(x, z, dx, dz),
      buildingsVisible: () => refBuildings.visible,
      buildingsNear, overBuilding, buildingGap,
      damageBuilding: (b, damage, point, push) => damageBuilding(b, damage, blast.copy(point), direction.copy(push)),
    },
    targets: {
      foeOf, seesFoe,
      sees: e => field.sees(e),
      enemyTarget(kind, country, by) {
        if (!by?.spawnPosition) return field.enemyTarget?.(kind, country, by);
        doorstep.root.position.copy(by.spawnPosition);
        return field.enemyTarget?.(kind, country, doorstep);
      },
      attacking: e => !field.attacking || field.attacking(e),
      velocity(e, out) {
        const v = field.velocity(e, velocity) ?? velocity;
        out.x = v.x; out.y = v.y; out.z = v.z;
        return out;
      },
      spec: key => FCS_SPECS[key],
      mode: (key, self) => turretModes[self ? self.slot?.id : key] || 'both',
      matches: matchesTargetMode,
      heldByOther,
      driven: () => field.driven(),
      hasStops: () => Boolean(field.navigation?.stops.length),
      travelYaw: () => field.travelYaw(),
      selectMain(current, mode, control) {
        const yaw = field.navigation?.stops.length ? field.travelYaw() : tankRoot.rotation.y;
        return field.targetLock.select(enemies, tankRoot.position, yaw, field.driven(), matchesTargetMode, mode, current, control);
      },
      setMainInRange: value => { field.mainInRange = value; },
      lobSeconds,
    },
    motion: {
      move: (e, dt, ts) => field.moveEnemy(e, dt, ts),
      rollWheels, rollTrack, turnTurret, spinRotors, settleRecoil, turnChinGun,
      hasTurret: e => Boolean(e.turretGrp),
      hasChinGun: e => Boolean(e.chinGunGrp),
      faceHealth: e => e.hpGroup.lookAt(camera.position),
    },
    impact: enemyImpact,
    fire: enemyFire,
    flight: createEnemyFlight(spawns),
    random: () => Math.random(),
  };
}
