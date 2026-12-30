// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
// 전차가 지나간 다리가 끊기거나 뚫고 지난 건물이 다시 서면, 적은 끊긴 자취 대신 도로로 돌아오고 호위전차도 전차까지 온다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { deckReach } from './battle/bridge-route.js';
import { packNetwork } from './battle/road-net.js';
import { roadSpawns } from './battle/road-spawn.js';

// 모형과 렌더러만 대신한다. 도로, 자취, 이동은 지도 코드를 그대로 쓴다.
const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, tankRoot = {}, camera = {}, crushedWrecks = [], enemies = [], enemyGroup = {}, fleet = { heavy: [], light: [], air: [], jet: [] };
  export const foeOf = () => undefined, seesFoe = () => false, FCS_SPECS = { main: { minRange: 14, maxRange: 148 } };
  export const addEnemyInstance = () => {}, planFighterJetSortie = () => {}, spawnFighterJetSortie = () => {}, spawnSprite = () => {};
`);
const { field, late, tankRoot, enemies } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    const from = context.parentURL ?? '';
    const roads = /\/battle\/roads(?:\.js|\/)/.test(from);
    const march = from.endsWith('/battle/march-links.js') && id.endsWith('/field/hook.js');
    if (march || roads && (id.includes('game-mode/src/') || id.endsWith('/scene.js'))) {
      return { shortCircuit: true, url: stub };
    }
    return next(id, context);
  },
});
const [{ wireRoads }] = await Promise.all([
  import('./battle/roads.js'), import('./battle/march-links.js'),
]).finally(() => hook.deregister());
const { createMarch } = await import('../../game-mode/src/escort/move.js');

// 전차는 (0, 0) 에서 (400, 0) 까지 곧장 가고, 가운데 180~220m 가 끊긴다. 도로는 z = 120 으로 돌아간다.
const nodes = [[0, 0], [180, 0], [220, 0], [400, 0], [0, 120], [400, 120]], around = [0, 1, 180, 2, 3, 180, 0, 4, 120, 4, 5, 400, 5, 3, 120], whole = [1, 2, 40, ...around];
// 가장 오래 버티는 건물(battle/hold.js). 호위전차는 이만큼 밀면 무너뜨리고 지나간다.
const wall = { state: 'intact', baseY: 0, h: 10, hold: 9, box: [190, -15, 210, 15] }, within = (x, z) => x > 190 && x < 210 && Math.abs(z) < 15;
const cases = {
  '다리가 끊기면': { before: whole, broke() { field.water = (x, z) => x > 190 && x < 210 && Math.abs(z) < 60 ? 1 : 0; field.deckAt = () => undefined; } },
  '뚫고 지난 건물이 다시 서면': { before: around, broke() { field.cellOf = (x, z) => within(x, z) ? [wall] : []; field.near = (x, z, r, out = []) => { out.length = 0; if (Math.abs(x - 200) < 10 + r && Math.abs(z) < 15 + r) out.push(wall); return out; }; } },
};

function drive({ before, broke }) {
  enemies.length = 0;
  Object.assign(wall, { state: 'intact', hold: 9 });
  Object.assign(tankRoot, { position: new THREE.Vector3(), rotation: new THREE.Euler(0, Math.PI / 2, 0) });
  late.steeringPolicy = { maxFwd: 8.4 };
  const pack = links => packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  let net = pack(before);
  const flat = { deckAt: () => undefined, deckReach: (p, deckY, free) => deckReach(field, p, deckY, free), water: () => 0, cellOf: () => [], near: (x, z, r, out = []) => { out.length = 0; return out; } };
  for (const name in field) delete field[name];
  Object.assign(field, flat, {
    seed: 2, clock: 0, tick: 0, stats: { lost: 0, stuck: 0, retired: 0, noSpawn: 0 }, tour: { fight: true }, ford: { phase: 0, ahead: 0 },
    tiles: new Map([[0, { id: 0, houses: [], offset: [0, 0], data: { mobility: { roads: [], bridges: [] }, surface: { water: [] } } }]]),
    travelYaw: () => 0, driven: () => false, sees: () => false, ready2: () => true, waterBody: (x, z) => field.water(x, z), waterDepth: (x, z) => field.water(x, z) ? 2 : -1, waterY: (x, z) => field.water(x, z) ? 0 : undefined, height: () => 0, land: () => 0, note() {}, onFall() {},
    gap: (_, x, z) => Math.hypot(Math.max(0, Math.abs(x - 200) - 10), Math.max(0, Math.abs(z) - 15)),
    touch: (_, x, z) => [Math.max(190, Math.min(210, x)), Math.max(-15, Math.min(15, z))], 
    breakInto(b, dt) { b.hold -= dt; if (b.hold <= 0) b.state = 'collapsing'; return b.hold <= 0; },
  });
  wireRoads({ frame: { half: 480 } }, { postMessage({ id }) { if (id) this.onmessage({ data: { id, out: { heavy: structuredClone(net), light: structuredClone(net), civil: structuredClone(net) } } }); } });
  field.unseen = () => false; // 화면 안에서는 호위전차를 옮기지 않는다
  return { field, broken() { broke(); net = pack(around); field.closeRoads(); field.refreshRoads(); } };
}
const run = (each, seconds, track) => { for (let i = 0; i < seconds * 30; i++) { field.clock += 1 / 30; field.tick++; if (field.tick % 30 === 1) field.refreshRoads(); track?.(); each(1 / 30); } };
const toTank = p => Math.hypot(p.x - tankRoot.position.x, p.z - tankRoot.position.z);
const heavy = (x, z) => ({ id: 1, kind: 'heavy', speed: 1.6, alive: true, hullRock: 0, root: { visible: true, position: new THREE.Vector3(x, 0, z), rotation: new THREE.Euler(0, Math.PI / 2, 0) } });

for (const [name, each] of Object.entries(cases)) {
  test(`${name} 적은 돌아가는 도로로 전차까지 온다`, () => {
    const world = drive(each);
    for (let x = 0; x <= 400; x += 4) { tankRoot.position.x = x; field.refreshRoads(); }
    world.broken();
    const e = heavy(60, 0);
    enemies.push(e);
    run(dt => field.moveEnemy(e, dt, 0), 240);
    assert.ok(toTank(e.root.position) < 45, `${Math.round(toTank(e.root.position))}m 남기고 섰다`);
    assert.equal(field.stats.stuck + field.stats.lost, 0);
  });
  test(`${name} 끊긴 자리와 전차 사이의 적은 자취를 그대로 따라온다`, () => {
    const world = drive(each);
    for (let x = 0; x <= 400; x += 4) { tankRoot.position.x = x; field.refreshRoads(); }
    world.broken();
    // 도로가 이 자리에서 멀어 자취가 유일한 길이다.
    for (let z = 4; z <= 160; z += 4) { tankRoot.position.z = -z; field.refreshRoads(); }
    const way = field.roadTo('heavy', { x: 400, y: 0, z: -80 });
    assert.ok(way && way.metres < 100, `남은 자취로 ${way?.metres}m`);
  });
  test(`${name} 호위전차도 전차까지 온다`, () => {
    const world = drive(each), root = { position: new THREE.Vector3(20, 0, 0), rotation: new THREE.Euler(0, Math.PI / 2, 0) };
    const unit = { live: true, root, post: new THREE.Vector3(1, 0, 0), ford: { phase: 0, ahead: 0 }, guns: [], shape: {}, feet: [], speed: 0, way: 'wait', step: 0, goalX: 20, goalZ: 0, aside: 0, reach: 16, gait: 1, reformAt: 0, thinkAt: 1e9, forceUntil: 0, roadAt: 0, lostFor: 0, markAt: 0, markX: 20, markZ: 0 };
    const march = createMarch({ field, tank: tankRoot, enemies, units: [unit], policy: late.steeringPolicy });
    for (let x = 0; x <= 400; x += 4) { tankRoot.position.x = x; field.refreshRoads(); field.clock += .5; march.track(.5); }
    world.broken();
    unit.thinkAt = 0;
    run(dt => march.step(unit, dt), 240, () => march.track(1 / 30));
    assert.ok(toTank(root.position) < 45, `${unit.way} ${Math.round(root.position.x)}, ${Math.round(root.position.z)} 에서 ${Math.round(toTank(root.position))}m 남기고 섰다`);
  });
}

test('갈 길이 물에 막혀 8초 동안 못 간 적은 막힌 적으로 센다', () => {
  const world = drive(cases['다리가 끊기면']);
  field.water = x => x > 100 && x < 120 ? 1 : 0;   // 도로 자료가 모르는 물
  tankRoot.position.set(170, 0, 0);
  field.refreshRoads();
  const e = heavy(60, 0);
  enemies.push(e);
  run(dt => field.moveEnemy(e, dt, 0), 60);
  assert.ok(e.root.position.x < 101);
  assert.deepEqual([field.stats.stuck, e.stuck], [1, true]);
  assert.ok(world);
});
