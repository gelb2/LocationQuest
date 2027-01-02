import { audio } from '../audio/index.js';
import { armCruise } from '../effects/cruise-flight.js';
import { configureEscort } from '../escort/escort-port.js';
import { brassCasingMat, projectiles, spawnImpactExplosion, spawnShellCasing, spawnSprite, steelCasingMat } from '../effects/spawn.js';
import { detachAndFlingTurret, enemies, FCS_SPECS, mainFcsLine } from '../enemies/assets.js';
import { computeLeadAimPos, getEnemyAimPos, pickTargetForTurret, sampleSurfaceHeight, spawnWreckDebris } from '../enemies/combat.js';
import { stretch } from '../enemies/fcs-line.js';
import { knockOut, releaseWrecks } from '../enemies/wrecks.js';
import { late } from '../late.js';
import { configureDrive } from '../tank/drive-port.js';
import { configureFire } from '../weapons/fire-port.js';
import { aimableObjects, buildingGap, buildingsNear, collapseBuilding, damageBuilding, isWorldVisible, refBuildings, resolveTankBuildingCollisions } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { after, field } from './hook.js';

configureDrive({
  get ready() { return field.ready; },
  helm: (dt, throttle, steer, hand) => field.helm(dt, throttle, steer, hand),
  tankSpeed: () => field.tankSpeed(),
  limitTank: policy => field.limitTank(policy),
  get ford() { return field.ford; },
  deckAt: (x, z, y) => field.deckAt(x, z, y),
  deckReach: (position, deckY) => field.deckReach(position, deckY),
  supportedHeight: (deck, x, z, surface, seat) => field.supportedHeight(deck, x, z, surface, seat),
  height: (x, z, y) => field.height(x, z, y),
  fordHeight: (groundY, dt) => field.fordHeight(groundY, dt),
  fordLean: (pitch, roll, dt) => field.fordLean(pitch, roll, dt),
  fordSupport: (pitch, roll) => field.fordSupport(pitch, roll),
  tankFalls: (height, dt) => field.tankFalls(height, dt),
  sampleSurfaceHeight, resolveTankBuildingCollisions, spawnSprite,
  updateDriveAudio: (left, right, pivot) => audio.updateDriveAudio(left, right, pivot),
  playHatchSound: open => audio.playHatchSound(open),
});

configureFire({
  projectiles, brassCasingMat, steelCasingMat, spawnShellCasing, spawnSprite, armCruise,
  audio: {
    playCannonBlast: barrel => audio.playCannonBlast(barrel),
    playHatchSound: open => audio.playHatchSound(open),
    playMissileLaunch: () => audio.playMissileLaunch(),
    playMlrsShot: () => audio.playMlrsShot(),
    playNamed: (name, at) => audio.playNamed(name, at),
    playShellWhoosh: (delay, at) => audio.playShellWhoosh(delay, at),
  },
  flak: at => field.flak(at),
  spit: (at, forward, size) => field.spit(at, forward, size),
  FCS_SPECS, getMainFcsLine: () => mainFcsLine, stretch,
  getEnemyAimPos, computeLeadAimPos, pickTargetForTurret, aimableObjects, isWorldVisible,
  driven: () => field.driven(),
  hits: ray => field.hits(ray),
  get obstacle() { return field.obstacle; },
  get mainAligned() { return field.mainAligned; },
  set mainAligned(value) { field.mainAligned = value; },
  get mainInRange() { return field.mainInRange; },
  set mainInRange(value) { field.mainInRange = value; },
  get mainPitchBlocked() { return field.mainPitchBlocked; },
  set mainPitchBlocked(value) { field.mainPitchBlocked = value; },
});

configureEscort({
  get clock() { return field.clock; },
  get tick() { return field.tick; },
  get squad() { return field.squad; },
  enemyTarget: (kind, country, enemy) => field.enemyTarget?.(kind, country, enemy),
  march: (eye, direction, reach, stride, from) => field.march(eye, direction, reach, stride, from),
  sees: target => field.sees(target),
  get ready() { return field.ready; },
  spoofing: () => field.spoofing?.(),
  note: (text, point) => field.note(text, point),
  get stats() { return field.stats; },
  get shooter() { return field.shooter; },
  set shooter(unit) { field.shooter = unit; },
  get blame() { return field.blame; },
  set blame(value) { field.blame = value; },
  muzzle: (at, forward, right, up) => field.muzzle?.(at, forward, right, up),
  spit: (at, forward, size) => field.spit?.(at, forward, size),
  rockUnit: unit => field.rockUnit?.(unit),
  floorDust: (x, y, z, radius, count) => field.floorDust?.(x, y, z, radius, count),
  after,
  sampleTerrainHeight, buildingGap, buildingsNear, collapseBuilding, damageBuilding, refBuildings,
  enemies, FCS_SPECS, getEnemyAimPos, computeLeadAimPos,
  damageEnemy: (enemy, damage, point) => late.damageEnemy(enemy, damage, point),
  detachAndFlingTurret, spawnWreckDebris, knockOut, releaseWrecks,
  brassCasingMat, spawnShellCasing, spawnImpactExplosion, spawnSprite,
  audio: {
    playEscortCannon: at => audio.playEscortCannon(at),
    playHmgShot: at => audio.playHmgShot(at),
    playShellWhoosh: (delay, at) => audio.playShellWhoosh(delay, at),
    playVehicleCrush: heavy => audio.playVehicleCrush(heavy),
  },
});
