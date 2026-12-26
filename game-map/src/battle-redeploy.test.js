// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';
import { roadSpawns } from './battle/road-spawn.js';
import { deckReach } from './battle/bridge-route.js';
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
    if (/\/battle\/roads(\.js|\/)/.test(context.parentURL) && (id.includes('game-mode/src/') || id.endsWith('/scene.js')))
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
    travelYaw: () => 0, driven: () => false, ready2: () => true, deckAt: () => undefined, deckReach: (p, deckY, free) => deckReach(field, p, deckY, free),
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
  Object.assign(field, { tick: 0, height: () => 0, near: () => [], sees: () => true });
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

test('헬기는 주포가 닿지 않을 만큼 높은 건물을 넘지 않고 도는 원을 좁혀 비켜 가며, 낮은 건물은 지금처럼 8m 위로 넘는다', t => {
  scenario(t, 0, 0);
  const policy = late.steeringPolicy;
  late.steeringPolicy = { maxFwd: 8.4 };
  t.after(() => { late.steeringPolicy = policy; });
  // 전차에서 62m 떨어진 원의 동쪽에 너비 40m 건물이 서 있다.
  const run = h => {
    const tower = { state: 'intact', baseY: 0, h };
    Object.assign(field, { tick: 0, clock: 0, sees: () => true, height: () => 0,
      near: (x, z, pad) => Math.abs(x - 62) < 20 + pad && Math.abs(z) < 20 + pad ? [tower] : [] });
    const e = { id: 3, kind: 'air', alive: true, aimY: 1, alt: 17, anchorX: 0, anchorZ: 0, orbitAng: 0, orbitSpd: 10.5 / 62, orbitDist: 62, orbitGoal: 62, orbitAlt: 17,
      root: { position: new THREE.Vector3(0, 17, 62), rotation: new THREE.Euler() } };
    let highest = 0, least = Infinity;
    for (let i = 0; i < 20 * 120; i++) {
      field.tick++; field.clock += .05;
      field.moveEnemy(e, .05, 0);
      highest = Math.max(highest, e.orbitAlt); least = Math.min(least, e.orbitDist);
    }
    return { highest, least };
  };
  const low = run(60), high = run(330);
  assert.equal(low.least, 62);
  assert.ok(low.highest > 67 && low.highest <= 68, '낮은 건물 위 ' + low.highest);
  assert.ok(high.least < 47 && high.least >= 15, '좁힌 원 ' + high.least);
  assert.ok(high.highest < Math.sqrt(148 ** 2 - 62 ** 2), '높이 ' + high.highest);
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
  wireRoads({ frame: { half: 480 } }, worker, { wave: 1 }, () => worker);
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

/** 전차가 `line` 을 따라 달린 뒤 적 하나가 `seconds` 초 동안 쫓아온다. 도로망은 `nodes`·`links` 하나다. */
function pursuit(t, { nodes, links, line, from, yaw = 0, seconds }) {
  scenario(t, 0, 0);
  enemies.length = 0;
  const policy = late.steeringPolicy, net = packNetwork({ nodes, links, spawns: roadSpawns(nodes, links) });
  late.steeringPolicy = { maxFwd: 8.4 };
  t.after(() => { late.steeringPolicy = policy; tankRoot.position.x = tankRoot.position.z = 0; });
  Object.assign(field, { tick: 0, near: () => [], cellOf: () => [], sees: () => false, note() {}, onFall() {} });
  const worker = { postMessage({ id }) { if (id) this.onmessage({ data: { id, out: { heavy: net, light: net } } }); } };
  wireRoads({ frame: { half: 480 } }, worker);
  field.closeRoads();
  for (let i = 1; i < line.length; i++) for (let k = 0; k <= 40; k++) {
    tankRoot.position.x = line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k / 40; tankRoot.position.z = line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k / 40;
    field.refreshRoads();
  }
  const e = { id: 1, kind: 'heavy', speed: 1.6, alive: true, hullRock: 0, root: { position: new THREE.Vector3(from[0], 0, from[1]), rotation: new THREE.Euler(0, yaw, 0) } };
  enemies.push(e);
  let turned = 0;
  for (let i = 0; i < seconds * 30; i++) { field.clock += 1 / 30; field.tick++; const before = e.root.rotation.y; field.moveEnemy(e, 1 / 30, 0); turned += Math.abs(e.root.rotation.y - before); }
  return { away: Math.hypot(e.root.position.x - tankRoot.position.x, e.root.position.z - tankRoot.position.z), turned };
}

test('길을 모으는 도중 조각이 내려가도 멈추지 않고 남은 조각으로 답을 받은 뒤 다시 모은다', t => {
  scenario(t, 0, 0);
  enemies.length = 0;
  const sent = [], worker = { postMessage: message => sent.push(message) }, tile = field.tiles.get(0), asks = () => sent.filter(message => message.id);
  const next = { ...tile, id: 1, offset: [960, 0] };
  field.tiles.set(1, next);
  t.after(() => field.tiles.delete(1));
  wireRoads({ frame: { half: 480 } }, worker);
  field.refreshRoads(1);
  next.houses = undefined;
  for (let i = 0; i < 20 && field.gatheringRoads(); i++) field.refreshRoads(1);
  assert.equal(asks().length, 1);
  worker.onmessage({ data: { id: asks()[0].id, out: {} } });
  field.refreshRoads();
  assert.equal(asks().length, 2);
});

test('도로가 끊긴 곳을 전차가 지나가도 중전차가 지나온 길로 쫓아온다', t => {
  const { away } = pursuit(t, { nodes: [[0, 0], [300, 0], [300, 90], [600, 90]], links: [0, 1, 300, 2, 3, 300], line: [[0, 0], [300, 0], [300, 90], [600, 90]], from: [100, 0], yaw: Math.PI / 2, seconds: 50 });
  assert.ok(away < 150, `${Math.round(away)}m 남음`);
});

test('촘촘히 꺾인 갈림길에서 길의 점 둘레를 맴돌지 않고 쫓아온다', t => {
  // 도로와 갈림길이 만나는 자리의 길목은 몇 미터 간격으로 앞뒤로 꺾인다.
  const nodes = [[0, 0]], links = [];
  for (const [x, z] of [[14, 0], [28, 0], [31, 6], [27, 8], [30, 13], [26, 15], [31, 20], [28, 24], [33, 28], [46, 30], [400, 30]]) { const [a, b] = nodes.at(-1); links.push(nodes.length - 1, nodes.length, Math.hypot(x - a, z - b)); nodes.push([x, z]); }
  const { away, turned } = pursuit(t, { nodes, links, line: [[380, 30], [400, 30]], from: [4, 0], yaw: -Math.PI / 2, seconds: 34 });
  assert.ok(away < 150, `${Math.round(away)}m 남음`);
  assert.ok(turned < Math.PI * 4, `${(turned / Math.PI / 2).toFixed(1)}바퀴`);
});
