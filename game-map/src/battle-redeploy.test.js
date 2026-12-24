// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { roadSpawns } from './battle/road-spawn.js';
import { packNetwork } from './battle/road-net.js';

// 모형과 렌더러만 대신한다. 도로, 출현 준비, 생존 수, 웨이브는 지도 코드를 그대로 쓴다.
const stub = 'data:text/javascript,' + encodeURIComponent(`
  export const field = {}, late = {}, tankRoot = { position: {} }, camera = {};
  export const foeOf = () => undefined, seesFoe = e => field.sees(e);
  export const FCS_SPECS = { main: { minRange: 14, maxRange: 148 } };
  export const crushedWrecks = [], enemies = [], enemyGroup = {};
  export const fleet = Object.fromEntries(['heavy','light','air','jet'].map(id => [id,[{ id, country: id }]]));
  export function addEnemyInstance({ kind, spec, x, y, z }) {
    const e = { kind, spec, alive: true, maxHp: 1, root: { position: { x, y, z } } };
    enemies.push(e);
    return e;
  }
  export const planFighterJetSortie = () => ({ x: 170, y: 90, z: 0 });
  export const spawnFighterJetSortie = (_, {spec, site}) => addEnemyInstance({ kind: 'jet', spec, ...site });
  export const spawnSprite = () => {};
`);
const { field, late, tankRoot, camera, enemies, enemyGroup, crushedWrecks } = await import(stub);
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/roads.js') && (id.includes('game-mode/src/') || id === './scene.js'))
      return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
const { wireRoads } = await import('./battle/roads.js').finally(() => hook.deregister());

function scenario(t, oldX, oldZ, redeploy = true, seen = false) {
  const scene = new THREE.Group(), shadows = new THREE.Group();
  globalThis.document = { body: { hasAttribute: () => false } };
  t.after(() => { delete globalThis.document; enemies.length = crushedWrecks.length = 0; });
  Object.assign(camera, new THREE.PerspectiveCamera(55, 1, .5, seen ? 9000 : 50));
  Object.assign(field, {
    seed: 2, clock: 0, stats: { retired: 0, noSpawn: 0 }, tour: { fight: true },
    tiles: new Map([[0, { id: 0, houses: [], offset: [0, 0], data: { mobility: { roads: [], bridges: [] }, surface: { water: [] } } }]]),
    travelYaw: () => 0, driven: () => false, ready2: () => true, deckAt: () => undefined,
    height: () => 0, land: () => 0, water: () => 0, cellOf: () => [], near: () => [], onSpawn: () => {},
  });
  const nodes = [[0, 0], [0, 200], [0, -200], [200, 0], [-200, 0]];
  const links = [0, 1, 200, 0, 2, 200, 0, 3, 200, 0, 4, 200];
  const road = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  const worker = { postMessage({ id }) { if (id) this.onmessage({ data: { id, out: { heavy: road, light: road } } }); } };
  wireRoads({ frame: { half: 480 } }, worker);
  const waves = field.waves;
  waves.step(0, 0, () => true);
  waves.step(20, 5, () => true);
  assert.equal(waves.number, 1);
  enemyGroup.remove = root => root.removeFromParent();
  const old = Array.from({ length: 4 }, (_, i) => {
    const root = new THREE.Group(), shadowMesh = new THREE.Group();
    root.position.set(oldX + i * 20, 0, oldZ);
    root.visible = seen;
    scene.add(root);
    shadows.add(shadowMesh);
    return { alive: true, kind: 'heavy', aimY: 1, radius: 4, root, shadowMesh };
  });
  enemies.push(...old);
  Object.assign(tankRoot.position, { x: 0, y: 0, z: 0 });
  field.refreshRoads();
  const turn = field.roadsTurn;
  if (redeploy) field.redeployRoads();
  else field.closeRoads();
  field.refreshRoads();
  assert.equal(field.roadsTurn, turn + 1);
  for (let i = 0; i < 60; i++) {
    field.clock = 24 + i;
    for (const _ of waves.upcoming()) field.prepareSpawns();
    field.advanceWave(true);
    if (waves.number > 1 && !waves.more) break;
  }
  return { old, scene, shadows, waves };
}

for (const [direction, x, z] of [['뒤', 0, -2000], ['옆', 2000, 0], ['앞', 0, 2000]]) {
  test('멀리 재투입한 뒤 이전 작전이 ' + direction + '에 있어도 다음 웨이브를 시작한다', t => {
    const { old, scene, shadows, waves } = scenario(t, x, z);
    assert.equal(waves.number, 2);
    assert.equal(field.stats.retired, 4);
    assert.ok(old.every(e => !enemies.includes(e) && e.root.parent === scene && e.shadowMesh.parent === shadows && !e.root.visible && !e.shadowMesh.visible));
    assert.equal(scene.children.length + shadows.children.length, old.length * 2);
    assert.equal(enemies.length, 7);
  });
}
test('가까운 기존 무리가 네 대 남으면 다음 웨이브를 미룬다', t => {
  const { waves, old } = scenario(t, 30, 30);
  assert.equal(waves.number, 1);
  assert.equal(field.stats.retired, 0);
  assert.deepEqual(enemies, old);
});

test('조각 교체와 주행 중에는 먼 곳이라도 앞에 있는 무리를 제거하지 않는다', t => {
  const { waves, old } = scenario(t, 0, 2000, false);
  assert.equal(waves.number, 1);
  assert.equal(field.stats.retired, 0);
  assert.deepEqual(enemies, old);
});

// 카메라는 -z, 전차는 +z를 향한다. 복귀길에서 카메라가 전차 뒤를 비추던 자리와 같다.
test('카메라가 뒤를 비춰도 도로망 밖으로 처진 무리는 거두고 다음 웨이브를 시작한다', t => {
  const { waves, old } = scenario(t, 0, -760, false, true);
  assert.equal(waves.number, 2);
  assert.equal(field.stats.retired, 4);
  assert.ok(old.every(e => !enemies.includes(e) && !e.root.visible));
});

test('도로망 안에서 화면에 보이는 뒤쪽 무리는 거두지 않는다', t => {
  const { waves, old } = scenario(t, 0, -600, false, true);
  assert.equal(waves.number, 1);
  assert.equal(field.stats.retired, 0);
  assert.deepEqual(enemies, old);
});

test('재투입을 반복해도 이전 무리와 그림자를 중복 제거하거나 쌓아 두지 않는다', t => {
  const { waves, old, scene, shadows } = scenario(t, 0, 2000, false);
  const wreck = new THREE.Group();
  scene.add(wreck);
  crushedWrecks.push({ root: wreck });
  const near = { alive: true, root: new THREE.Group() };
  near.root.position.set(720, 0, 0);
  scene.add(near.root);
  enemies.push(near);
  for (let i = 1; i <= 100; i++) {
    field.redeployRoads();
    field.redeployRoads();
    assert.equal(field.waves, waves);
    assert.equal(waves.number, 1);
    assert.deepEqual(enemies, [near]);
    assert.deepEqual(scene.children, [...old.map(e => e.root), wreck, near.root]);
    assert.deepEqual(scene.children.filter(mesh => mesh.visible), [wreck, near.root]);
    assert.equal(shadows.children.length, old.length);
    assert.ok(shadows.children.every(mesh => !mesh.visible));
    assert.equal(field.stats.retired, i * old.length);
    if (i < 100) for (const e of old) {
      e.root.visible = e.shadowMesh.visible = true;
      enemies.push(e);
    }
  }
});

test('주포가 닿지 않는 적만 우리 전차보다 빠른 속도로 쫓아온다', t => {
  scenario(t, 0, 0);
  const policy = late.steeringPolicy;
  late.steeringPolicy = { maxFwd: 8.4 };
  t.after(() => { late.steeringPolicy = policy; });
  Object.assign(field, { tick: 0, height: () => 0, near: () => [] });
  const shift = (x, z) => {
    const e = { id: 1, kind: 'air', alive: true, aimY: 1, anchorX: x, anchorZ: z, orbitAng: 0, orbitSpd: .2, orbitDist: 0, orbitAlt: 17,
      root: { position: new THREE.Vector3(x, 17, z), rotation: new THREE.Euler() } };
    field.moveEnemy(e, 1, 0);
    return [Math.hypot(e.anchorX - x, e.anchorZ - z), e.orbitAng].map(v => +v.toFixed(6));
  };
  assert.deepEqual(shift(0, 100), [4, .2], '앞에 있고 사거리 안');
  assert.deepEqual(shift(0, -100), [12.6, .63], '뒤로 처짐');
  assert.deepEqual(shift(0, 200), [12.6, .63], '사거리 밖');
  // 느린 전차도 12.6m/s로 쫓고, 세 배가 더 빠른 장갑차는 세 배로 달린다.
  const chase = (kind, speed) => {
    const e = { id: 1, kind, speed, alive: true, stationary: true, hullRock: 0, root: { position: new THREE.Vector3(0, 0, -100), rotation: new THREE.Euler() } };
    field.moveEnemy(e, 1, 0);
    return +(e.pace * speed).toFixed(6);
  };
  assert.deepEqual([chase('heavy', 1.3), chase('heavy', 1.6), chase('light', 5.6)], [12.6, 12.6, 16.8]);
  field.driven = () => true;
  assert.deepEqual(shift(0, -100), [4, .2], '직접 몰 때는 둘레 전체를 쏜다');
});

/** 3km 떨어진 곳에 다시 세우고 도로 작업 스레드의 답을 `delay` 초 늦춘다. */
function faraway(t, delay, seconds) {
  const { waves } = scenario(t, 0, 0);
  enemies.length = 0;
  const net = (x, z) => {
    const nodes = [[x, z], [x, z + 200], [x, z - 200], [x + 200, z], [x - 200, z]], links = [0, 1, 200, 0, 2, 200, 0, 3, 200, 0, 4, 200];
    return packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  };
  const mail = [];
  const worker = { postMessage({ id }) { if (id) { const { x, z } = tankRoot.position; mail.push({ due: field.clock + (x ? delay : 0), data: { id, out: { heavy: net(x, z), light: net(x, z) } } }); } } };
  const pump = () => { for (const letter of mail.splice(0)) if (letter.due <= field.clock) worker.onmessage(letter); else mail.push(letter); };
  field.stats = { retired: 0, noSpawn: 0 };
  tankRoot.position.x = 0;
  wireRoads({ frame: { half: 480 } }, worker, 1, () => worker);
  field.refreshRoads(); pump();
  assert.ok(field.roadsReady());
  tankRoot.position.x = 3000; field.tiles.get(0).offset = [3000, 0];
  t.after(() => { tankRoot.position.x = 0; });
  field.redeployRoads();
  const from = field.clock;
  for (let i = 0; i < seconds * 60 && !field.waves.group; i++) {
    field.clock += 1 / 60;
    pump();
    if (i % 30 === 1 || field.gatheringRoads()) field.refreshRoads(1);
    field.prepareSpawns();
    field.advanceWave(true);
  }
  return { count: kind => enemies.filter(e => e.kind === kind).length, excluded: field.stats.spawnSlots.excluded, took: field.clock - from };
}
for (const delay of [0, 7, 20]) test(`다시 세운 곳의 도로망이 ${delay}초 뒤에 와도 첫 무리의 전차와 장갑차가 빠지지 않는다`, t => {
  const { count, excluded } = faraway(t, delay, 60);
  assert.deepEqual([count('heavy'), count('light'), count('air')], [3, 1, 1]);
  assert.deepEqual(excluded, { candidate: 0, tile: 0, outside: 0 });
});
test('도로망의 답이 끝내 오지 않아도 공중 적과 웨이브는 이어진다', t => {
  const { count, took } = faraway(t, Infinity, 80);
  assert.equal(count('air'), 1);
  assert.ok(took > 45 && took < 60, String(took));
});

test('새 작전은 앞 작전의 가까운 적을 거두고 1웨이브의 첫 무리부터 보낸다', t => {
  const { waves, old } = scenario(t, 30, 30);
  assert.equal(waves.number, 1);
  waves.step(field.clock, 0, () => true);
  field.restartWaves();
  assert.deepEqual([waves.number, field.stats.waves, enemies.length], [0, 0, 0]);
  assert.ok(old.every(e => !e.root.visible));
  for (let i = 0; i < 60 && !waves.group; i++) {
    field.clock += .1;
    for (const _ of waves.upcoming()) field.prepareSpawns();
    field.advanceWave(true);
  }
  assert.equal(waves.number, 1);
  assert.deepEqual(enemies.map(e => e.kind).sort(), ['air', 'heavy', 'heavy', 'heavy', 'light']);
});

test('옮기기 전에 보낸 요청의 답으로는 새 자리의 웨이브를 열지 않는다', t => {
  scenario(t, 0, 0);
  enemies.length = 0;
  const asked = [], out = {};
  const worker = { postMessage({ id }) { if (id) asked.push(id); } };
  const answer = () => worker.onmessage({ data: { id: asked.at(-1), out } });
  wireRoads({ frame: { half: 480 } }, worker);
  assert.equal(field.roadsReady(), false);
  field.refreshRoads(1); // 길을 모으는 도중에 옮긴다
  field.redeployRoads();
  field.refreshRoads(); answer();
  assert.equal(field.roadsReady(), false);
  field.refreshRoads(); answer();
  assert.equal(asked.length, 2);
  assert.equal(field.roadsReady(), true);
});
