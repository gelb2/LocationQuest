import { crushedWrecks, enemies, FCS_SPECS } from '../../../../game-mode/src/enemies/assets.js';
import { planFighterJetSortie, spawnFighterJetSortie } from '../../../../game-mode/src/enemies/jets.js';
import { addEnemyInstance } from '../../../../game-mode/src/enemies/meshes.js';
import { foeOf, seesFoe } from '../../../../game-mode/src/escort/foe.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { late } from '../../../../game-mode/src/late.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { nearbyRoadSpawns, roadDeck } from '../road-spawn.js';
import { seat } from './seat.js';

function prioritize(roster) { field.prioritizeUnits?.(roster); }

export function createRoadPorts() {
  return {
    enemies,
    playerPosition: () => tankRoot.position,
    position: e => e.root.position,
    rotation: e => e.root.rotation,
    visible: e => e.root.visible,
    setVisible: (e, value) => { e.root.visible = value; },
    hideShadow: e => { if (e.shadowMesh) e.shadowMesh.visible = false; },
    hasWreck: e => crushedWrecks.some(w => w.root === e.root),

    clock: () => field.clock,
    tick: () => field.tick,
    seed: () => field.seed,
    roadsTurn: () => field.roadsTurn,
    maxRange: () => FCS_SPECS.main.maxRange,
    maxForward: () => late.steeringPolicy.maxFwd,
    fireEnabled: () => late.enemyFireEnabled,
    fighting: () => field.tour.fight,
    driven: () => field.driven(),
    travelYaw: () => field.travelYaw(),
    spoofing: () => field.spoofing?.() ?? false,

    foeOf, seesFoe, sees: e => field.sees(e), seat,
    water: (x, z) => field.water(x, z),
    deckAt: (x, z, y) => field.deckAt(x, z, y),
    height: (x, z, y) => field.height(x, z, y),
    land: (x, z) => field.land(x, z),
    cellOf: (x, z) => field.cellOf(x, z),
    near: (x, z, radius) => field.near(x, z, radius),
    gap: (b, x, z) => field.gap(b, x, z),
    ready2: (x, z) => field.ready2(x, z),
    roadDeck: (x, z, y) => roadDeck(field, x, z, y),
    nearbyRoadSpawns,

    availability: spec => field.unitAvailability?.(spec),
    get prioritize() { return field.prioritizeUnits ? prioritize : undefined; },
    spawn: addEnemyInstance,
    planJet: planFighterJetSortie,
    spawnJet: spawnFighterJetSortie,
    onSpawn: (enemy, wave, group) => field.onSpawn(enemy, wave, group),
    note: (message, position) => field.note(message, position),
    stats: field.stats,
    trace: field.spawnTrace,
    now: () => performance.now(),
  };
}
