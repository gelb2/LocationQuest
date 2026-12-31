import { bindWreckEffects } from '../effects/falling-wrecks.js';
import { spawnImpactExplosion, spawnSprite } from '../effects/spawn.js';
import { bindEnemyDebris } from '../enemies/assets.js';
import { spawnWreckDebris } from '../enemies/combat.js';
import { bindEnemySpawns } from '../enemies/meshes.js';
import { bindEnemyRules } from '../enemies/rule-ports.js';
import { bindPartEffects } from '../enemies/parts.js';
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { buildingsNear, collapseBuilding, concreteDebris, overBuilding, refBuildings } from '../world/buildings.js';
import { sampleTerrainHeight } from '../world/terrain.js';
import { createEnemyRulePorts } from './enemy-ports.js';
import { field } from './hook.js';

let active;
export function openEnemySession(takeUnit) {
  const spawns = {
    hasRoom: () => !field.hasRoom || field.hasRoom(),
    takeUnit: (kind, spec) => late.takeUnit(kind, spec),
    nextId: () => late.enemySeq++,
    heightAt: sampleTerrainHeight,
    clock: () => field.clock,
    playerRoot: () => tankRoot,
  };
  const close = [];
  const release = () => { for (let i = close.length - 1; i >= 0; i--) close[i](); };
  try {
    close.push(bindEnemySpawns(spawns));
    close.push(bindPartEffects({ spawnSprite }));
    close.push(bindWreckEffects({
      spawnSprite, spawnImpactExplosion, spawnWreckDebris,
      buildingsVisible: () => refBuildings.visible,
      buildingsNear, overBuilding, collapseBuilding,
      heightAt: sampleTerrainHeight,
      crashed: position => field.squad?.crashed(position),
    }));
    close.push(bindEnemyDebris({ concreteDebris }));
    close.push(bindEnemyRules(createEnemyRulePorts(spawns)));
    late.takeUnit = takeUnit;
    active = spawns;
  } catch (error) {
    release();
    throw error;
  }
  return () => {
    if (active === spawns) {
      active = undefined;
      if (late.takeUnit === takeUnit) late.takeUnit = undefined;
    }
    release();
  };
}
