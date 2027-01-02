import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createWaveRules } from './battle/waves.js';
import { enemyDriving } from './battle/roads/drive.js';
import { waveSpawns } from './battle/roads/spawns.js';
import { clearAllEnemies, damageEnemy } from '../../game-mode/src/enemies/combat.js';
import { clearOrdnance, configureOrdnance, freeFallBombs, planFighterJetSortie, prepareOrdnance } from '../../game-mode/src/enemies/jets.js';
import { bindEnemyRules, rulePorts } from '../../game-mode/src/enemies/rule-ports.js';
import { stepEnemies } from '../../game-mode/src/enemies/step.js';

const point = (x = 0, y = 0, z = 0) => ({ x, y, z });
const rows = [{ first: [1, 0, 0, 0], second: [1, 0, 0, 0], slots: 1, health: 1 }];
const { waveRoster, waveQueue } = createWaveRules(() => rows);
const nothing = () => {};
const no = () => false;
const empty = () => [];
const zero = () => 0;
const position = e => e.at;

test('all 19 enemy rule modules load in Node without DOM, rendering or audio setup', async () => {
  const map = [
    'waves', 'approach', 'detour', 'roads/attackers', 'roads/blocked', 'roads/drive',
    'roads/fly', 'roads/level', 'roads/retire', 'roads/spawns', 'roads/spots',
  ];
  const game = ['combat', 'crush', 'floors', 'gunfire', 'jet-path', 'jets', 'step', 'rule-ports'];
  assert.equal(typeof document, 'undefined');
  assert.equal(typeof window, 'undefined');
  const modules = await Promise.all([
    ...map.map(name => import('./battle/' + name + '.js')),
    ...game.map(name => import('../../game-mode/src/enemies/' + name + '.js')),
  ]);
  assert.equal(modules.length, 19);
  assert.ok(modules.every(module => Object.keys(module).length > 0));
});

function scenario(seed) {
  const trace = [], enemies = [], player = point();
  let calls = 0, clock = 10;
  const random = () => {
    calls++;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const road = {
    enemies, position, rotation: e => e.rot, playerPosition: () => player,
    clock: () => clock, tick: () => clock, maxRange: () => 148, maxForward: () => 8.4,
    water: zero, deckAt: nothing, height: zero, near: empty, cellOf: empty,
    seat: nothing, driven: () => true, foeOf: nothing, sees: () => true, seesFoe: () => true,
  };
  const { move, velocity } = enemyDriving((_kind, p) => ({ points: [[p.x, p.z], [p.x, 22], [0, 0]] }), road);
  const fleet = { heavy: [{ id: 'one', country: 'A' }, { id: 'two', country: 'B' }] };
  const waves = waveQueue(number => waveRoster(fleet, seed, number));
  const ports = {
    ...road, seed: () => seed, roadsTurn: zero, travelYaw: zero, fighting: () => true,
    stats: { noSpawn: 0 }, prioritize: nothing, availability: nothing,
    spawn({ spec, x, y, z }) {
      const enemy = {
        id: 1, kind: 'heavy', at: point(x, y, z), rot: point(0, Math.PI, 0),
        maxHp: 100, alive: true, aimY: 1, crushLevel: 0, radius: 4, hullRock: 0,
        mgBurstLeft: 1, mgShotCd: 0,
      };
      trace.push(['spawn', spec.id]);
      enemies.push(enemy);
      return enemy;
    },
    onSpawn: (e, number, group) => trace.push(['wave', number, group, e.hp]),
  };
  const spawns = waveSpawns({
    nets: { ready: () => true }, waves, ports, liveCount: () => enemies.length,
    spots: { updateView: nothing, recheck: nothing, ground: (_, slot) => { slot.spot = point(0, 0, 80); } },
  });
  const close = bindEnemyRules({
    state: {
      enemies, position, fireEnabled: () => true, attackDelay: (a, b, _, roll) => a + (b - a) * roll,
      playerPosition: () => player, ready: () => true, crusherLevel: 1,
      onDamage: amount => trace.push(['damage', amount]),
    },
    terrain: { heightAt: zero },
    targets: { attacking: () => true, foeOf: nothing, seesFoe: () => true },
    motion: {
      move, rollWheels: nothing, rollTrack: nothing, hasTurret: () => true, turnTurret: zero,
      spinRotors: nothing, settleRecoil: nothing, faceHealth: nothing,
    },
    impact: { localPosition: (_, out) => Object.assign(out, point(90)), health: (_, frac) => trace.push(['health', frac]) },
    fire: {
      tankCannon: (_, aim) => trace.push(['cannon', { ...aim }]),
      tankMachineGun: (_, aim) => trace.push(['mg', { ...aim }]),
    },
    random,
  });
  const restoreRandom = Math.random;
  Math.random = random;
  try {
    spawns.prepare();
    spawns.advance();
    const [enemy] = enemies;
    clock = 11;
    stepEnemies(5, 1000, { vL: 0, vR: 0 });
    const out = point();
    assert.equal(velocity(enemy, out), out);
    damageEnemy(enemy, 30);
    return { trace, calls, at: enemy.at, velocity: out, hp: enemy.hp };
  } finally {
    Math.random = restoreRandom;
    close();
  }
}

test('wave levels rebuild only when the course rows are replaced', () => {
  let current = rows;
  const { waveLevel } = createWaveRules(() => current);
  const level = waveLevel(1);
  assert.equal(waveLevel(1), level);
  current = [{ ...rows[0], health: 2 }];
  assert.equal(waveLevel(1).health, 2);
  assert.notEqual(waveLevel(1), level);
});

test('a seed repeats roster, spawning, movement, firing, damage and random consumption', () => {
  const observed = scenario(1984);
  assert.deepEqual(scenario(1984), observed);
  assert.notDeepEqual(scenario(1985), observed);
  assert.deepEqual(observed.trace.map(entry => entry[0]), ['spawn', 'wave', 'cannon', 'mg', 'damage', 'health']);
  assert.equal(observed.calls, 5);
  assert.equal(observed.hp, 70);
  assert.notEqual(observed.at.z, 80);
  assert.notEqual(observed.velocity.z, 0);
});

test('lab state stops and resumes reservations, with land preparation first when roads are missing', () => {
  const roster = [{ kind: 'heavy', spec: { id: 'one' } }, { kind: 'heavy', spec: { id: 'two' } }];
  const waves = waveQueue(() => [roster, roster]), seen = [];
  let lab = false, roadsReady = false;
  const spawns = waveSpawns({
    nets: { ready: () => roadsReady }, waves, liveCount: zero,
    ports: {
      enemies: [], stats: {}, playerPosition: () => point(), travelYaw: zero, roadsTurn: zero,
      fighting: () => true, driven: () => true, prioritize: nothing, availability: spec => { seen.push(spec.id); },
    },
    spots: { readyLand: () => seen.push('land'), ground: nothing, updateView: nothing },
  });
  const prepare = () => spawns.prepare(lab);
  lab = true; prepare();
  roadsReady = true;
  lab = false; prepare();
  lab = true; prepare();
  lab = false; prepare();
  assert.deepEqual(seen, ['land', 'one', 'two']);
});

test('model and pool waits do not use the six seconds reserved for site search', () => {
  const waves = waveQueue(() => [['heavy'], ['heavy']]);
  const slot = { checked: true, reason: 'model' };
  const tick = now => waves.step(now, 0, no, [slot]);
  tick(0); tick(20);
  slot.reason = 'pool';
  tick(40);
  assert.equal(waves.stats.pending, 1);
  slot.reason = 'candidate';
  tick(50); tick(55.99);
  assert.equal(waves.stats.pending, 1);
  tick(56);
  assert.equal(waves.stats.pending, 0);
  assert.equal(waves.stats.excluded.candidate, 1);
});

test('closing an old session leaves the currently registered rules active', t => {
  const first = { state: { position: () => point(1) } }, second = { state: { position: () => point(2) } };
  const closeA = bindEnemyRules(first);
  const closeB = bindEnemyRules(second);
  t.after(closeB);
  closeA();
  assert.equal(rulePorts, second);
  closeB();
  assert.equal(rulePorts, undefined);
});

test('sortie planning distinguishes player, no target, and an explicit target', t => {
  const player = point(), enemy = { at: point(60) };
  let target, calls = 0;
  t.after(bindEnemyRules({
    state: { playerPosition: () => player, playerYaw: zero, playerSpeed: zero, ready: no, position },
    terrain: { heightAt: zero },
    targets: { enemyTarget: () => target, velocity: (_, out) => Object.assign(out, point()) },
    random: () => { calls++; return .5; },
  }));
  assert.equal(planFighterJetSortie().aimX, 0);
  assert.equal(calls, 3);
  target = null;
  assert.equal(planFighterJetSortie(), undefined);
  assert.equal(calls, 3);
  target = enemy;
  assert.equal(planFighterJetSortie().prey, enemy);
  assert.equal(planFighterJetSortie().aimX, 60);
});

test('the preview and map can prepare ordnance on either side of enemy session setup', t => {
  const seen = [];
  configureOrdnance((bombs, flares) => {
    assert.equal(bombs, freeFallBombs);
    assert.deepEqual(flares, []);
    seen.push(rulePorts ? 'map' : 'preview');
    return { inventory: () => bombs, clear: () => { bombs.length = 0; }, dispose: () => seen.push('dispose') };
  });
  t.after(() => configureOrdnance(undefined));
  const preview = prepareOrdnance();
  const closePreview = bindEnemyRules({});
  assert.equal(preview.inventory(), freeFallBombs);
  preview.dispose();
  closePreview();
  const closeMap = bindEnemyRules({});
  t.after(closeMap);
  const map = prepareOrdnance();
  const owner = {};
  freeFallBombs.push({ owner });
  assert.equal(map.inventory()[0].owner, owner);
  clearOrdnance();
  assert.deepEqual(map.inventory(), []);
  map.dispose();
  assert.deepEqual(seen, ['preview', 'dispose', 'map', 'dispose']);

  const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(source('../../game-mode/src/main.js'), /ordnance = prepareOrdnance\(\), opponents = rawStock\(\)/);
  assert.match(source('./battle/index.js'), /stockUnits\(renderer, models, prepare\)[\s\S]*const ordnance = prepareOrdnance\(\)/);
});

test('clearing all enemies earns no salvage or strike gauge, while a normal kill does', t => {
  const enemy = (id, alive = true) => ({ id, alive, hp: alive ? 100 : 0, maxHp: 100, at: point(id) });
  const first = enemy(1), second = enemy(2), dead = enemy(3, false), wreck = {};
  const enemies = [first, second, dead], wrecks = [wreck];
  const paid = [], destroyed = [], retired = [];
  t.after(bindEnemyRules({
    state: { enemies, wrecks, position, onDamage: amount => paid.push(['damage', amount]), onKill: e => paid.push(['kill', e.id]) },
    impact: {
      hideShadow: nothing, health: nothing, hit: nothing, hideHealth: nothing, destroyed: e => destroyed.push(e.id),
      retireHull: hull => { retired.push(hull); wrecks.splice(wrecks.indexOf(hull), 1); },
    },
  }));
  clearAllEnemies();
  assert.deepEqual(paid, []);
  assert.deepEqual(destroyed, [1, 2]);
  assert.deepEqual([first, second].map(e => [e.alive, e.hp]), [[false, 0], [false, 0]]);
  assert.equal(enemies.length, 0);
  assert.deepEqual(retired, [wreck]);

  damageEnemy(enemy(4), 100);
  assert.deepEqual(paid, [['damage', 1], ['kill', 4]]);
});
