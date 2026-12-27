// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { escortPosts, landing, pickLanding } from '../../game-mode/src/escort/landing.js';

// ── 컨테이너의 모양은 화면에서 견준다. 여기서는 강하의 차례와 피해, 자리만 본다. ──
const three = import.meta.resolve('three'), data = source => 'data:text/javascript,' + encodeURIComponent(source);
const world = globalThis.escortWorld = { buildings: [], enemies: [], sprites: 0, calls: [], blames: [], field: { ready: true, height: () => 0 } };
const paint = `import { BoxGeometry, Mesh, MeshStandardMaterial, MeshBasicMaterial } from '${three}'; const mat = () => new MeshStandardMaterial();
  export const appliqueMat = mat(), armorMat = mat(), darkSteelMat = mat(), glowAmberMat = mat(), glowRedMat = mat(), gunMetalMat = mat(), trussMat = mat(), pbr = {};
  export const makeBeveledBox = (w, h, d, material) => new Mesh(new BoxGeometry(w, h, d), material);`;
const say = name => `(...args) => { escortWorld.calls.push(['${name}', ...args]); }`;
const stubs = new Map([
  ['../compat/three.js', three],
  ['../late.js', data(`export const late = { camShake: 0, damageEnemy(enemy, damage) { escortWorld.blames.push(escortWorld.field.blame); enemy.hp = Math.max(0, enemy.hp - damage); if (!enemy.hp) enemy.alive = false; } }`)],
  ['../field/hook.js', data('export const field = escortWorld.field')],
  ['../audio/index.js', data(`export const audio = { playEscortCannon: ${say('문')}, playVehicleCrush: ${say('뚜껑')} }`)],
  ['../tank/materials.js', data(paint)],
  ['../world/terrain.js', data('export const sampleTerrainHeight = (x, z, y) => escortWorld.field.height(x, z, y)')],
  ['../world/buildings.js', data(`export const refBuildings = { visible: true }, buildingsNear = () => [...escortWorld.buildings], buildingGap = (b, x, z) => Math.max(0, Math.hypot(b.x - x, b.z - z) - b.r);
    export const collapseBuilding = b => { b.state = 'collapsing'; }, damageBuilding = (b, damage) => { b.hp -= damage; };`)],
  ['../effects/spawn.js', data(`export const spawnSprite = () => { escortWorld.sprites++; }, spawnImpactExplosion = ${say('착지')}`)],
  ['../enemies/assets.js', data('export const enemies = escortWorld.enemies')],
]);
const hook = registerHooks({ resolve(id, context, next) {
  if (context.parentURL?.endsWith('/escort/molot.js') && stubs.has(id)) return { shortCircuit: true, url: stubs.get(id) };
  return next(id, context);
} });
const brush = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => brush }) };
const { createMolotDrop, molot } = await import('../../game-mode/src/escort/molot.js');

const open = { ready: () => true, height: () => 0, water: () => 0, buildings: () => 0 };
const tankOf = () => { const root = new Group(); root.visible = false; return { root, tracks: { left: 0, right: 0 }, roll(left, right) { this.tracks.left += left; this.tracks.right += right; } }; };
function scene(ground = open) {
  world.buildings.length = world.enemies.length = world.calls.length = world.blames.length = world.sprites = 0;
  const tanks = escortPosts.map(tankOf), ready = [], center = new Vector3(100, 0, -40);
  let clock = 0;
  const drop = createMolotDrop({ tanks, center, ground, random: Math.random, onReady: (index, position, heading) => ready.push({ index, at: clock, position: position.clone(), heading }) });
  const go = (seconds, watch) => { for (let i = 0; i < Math.round(seconds * 60); i++) { clock += 1 / 60; drop.update(1 / 60); watch?.(clock); } };
  return { tanks, ready, center, drop, go };
}

test('네 기는 우리 전차의 북·서·동·남 15~18m 에 서로 떨어져 내리고 밖을 본다', () => {
  const { drop, center } = scene();
  assert.equal(drop.deploy(), true);
  drop.pods.forEach(({ spot }, i) => {
    const dx = spot.x - center.x, dz = spot.z - center.z, away = Math.hypot(dx, dz);
    assert.ok(away >= landing.near - 1e-6 && away <= landing.far + 1e-6);
    assert.ok(Math.abs(dx / away - escortPosts[i].x) < 1e-6 && Math.abs(dz / away - escortPosts[i].z) < 1e-6);
    assert.ok(Math.abs(Math.sin(spot.heading) - escortPosts[i].x) < 1e-6 && Math.abs(Math.cos(spot.heading) - escortPosts[i].z) < 1e-6);
  });
  assert.deepEqual(escortPosts.map(post => post.slot), ['agl', 'kashtan', 'cram', 'hmg']);
  assert.equal(drop.deploy(), false);
});

test('부른 뒤 정한 시간이 지나야 떨어지고, 자리는 그 순간의 전차 둘레다', () => {
  const { drop, center, go } = scene();
  assert.equal(drop.deploy(undefined, .5), true);
  assert.equal(drop.deploy(), false, '기다리는 동안 다시 불렀다');
  go(.4, () => center.x += 1);
  assert.ok(drop.active && drop.pods.every(pod => pod.state === 'called' && !pod.root.visible));
  go(.2);
  assert.equal(drop.pods[0].state, 'falling');
  for (const { spot } of drop.pods) assert.ok(Math.hypot(spot.x - center.x, spot.z - center.z) <= landing.far + 1e-6);
  drop.clear();
  go(1);
  assert.equal(drop.active, false);
});

test('건물과 물과 상판 가장자리를 비켜 돌고, 거리는 지킨다', () => {
  const wet = { ...open, water: (x, z) => z < -8 ? 1 : 0 }, block = { ...open, buildings: (x, z, reach) => Math.hypot(x - 17, z) < 7 + reach ? 1 : 0 };
  const bridge = { ...open, height: (x, z) => Math.abs(z) < 14 ? 6 : 0, water: (x, z) => Math.abs(z) < 14 ? 0 : 1 };
  for (const [ground, post, dry] of [[wet, 0, spot => spot.z > -8], [block, 2, spot => Math.hypot(spot.x - 17, spot.z) > 7], [bridge, 3, spot => Math.abs(spot.z) < 14 - 4.8]]) {
    const taken = [], center = { x: 0, y: ground === bridge ? 6 : 0, z: 0 };
    const spot = pickLanding(ground, center, escortPosts[post], taken, {});
    assert.ok(dry(spot), JSON.stringify(spot));
    assert.ok(Math.hypot(spot.x, spot.z) >= landing.near - 1e-6 && Math.hypot(spot.x, spot.z) <= landing.far + 1e-6);
  }
});

test('시차를 두고 감속 없이 떨어져 문을 날리고, 전차가 밖으로 나온 뒤 한 번씩 알린다', () => {
  const { drop, go, ready, tanks, center } = scene(), landed = [], fastest = [];
  drop.deploy();
  go(4, clock => drop.pods.forEach((pod, i) => {
    if (pod.state === 'falling') { assert.ok(pod.vy <= -(fastest[i] ?? 96)); fastest[i] = -pod.vy; assert.equal(tanks[i].root.visible, false); }
    if (pod.state === 'landed' && landed[i] === undefined) landed[i] = clock;
  }));
  for (let i = 1; i < 4; i++) { const gap = landed[i] - landed[i - 1]; assert.ok(gap >= .06 && gap <= .14, String(gap)); }
  assert.deepEqual(ready.map(({ index }) => index), [0, 1, 2, 3]);
  ready.forEach(({ index, position }) => {
    const out = Math.hypot(position.x - center.x, position.z - center.z);
    assert.ok(Math.abs(out - 16.5 - landing.rollout) < 1e-6);
    assert.equal(tanks[index].root.visible, true);
    assert.ok(Math.abs(tanks[index].tracks.left - landing.rollout) < 1e-6);
    const { frontDoor } = drop.pods[index];
    assert.ok(Math.hypot(frontDoor.position.x - center.x, frontDoor.position.z - center.z) > 20);
    assert.ok(Math.abs(Math.cos(frontDoor.rotation.x)) < .02 && Math.abs(frontDoor.rotation.z) < .02);
  });
  assert.deepEqual(['착지', '문', '뚜껑'].map(name => world.calls.filter(([each]) => each === name).length), [4, 4, 4]);
  go(10 + molot.sink);
  assert.equal(drop.active, false);
  assert.ok(drop.pods.every(pod => !pod.root.visible && !pod.frontDoor.visible));
  assert.equal(drop.deploy([1]), true);
});

test('착지 충격은 건물과 땅의 적만 맞는다. 다리 상판과 공중의 적, 호위전차는 그대로다', () => {
  const { drop, go, tanks } = scene();
  drop.deploy([2]);
  const { x, z } = drop.pods[2].spot, unit = (kind, far) => ({ alive: true, kind, hp: 1000, root: { position: { x: x + far, z } } });
  world.buildings.push({ x: x + 10, z, r: 6, hp: 900, state: 'intact' }, { x: x - 20, z, r: 10, hp: 900, state: 'intact' }, { x, z: z + 30, r: 10, hp: 900, state: 'intact' }, { x, z, r: 5, hp: 900, state: 'intact', isDeck: true }, { x, z, r: 1, hp: 900, state: 'intact', isPier: true });
  world.enemies.push(unit('heavy', 6), unit('light', 14), unit('light', 15), unit('air', 3));
  go(1.6);
  assert.deepEqual(world.buildings.map(b => [b.state, b.hp]), [['collapsing', 900], ['intact', 640], ['intact', 900], ['intact', 900], ['intact', 900]]);
  assert.deepEqual(world.enemies.map(e => e.hp), [1, 860, 1000, 1000]);
  assert.deepEqual([...new Set(world.blames)], ['escortDeploy']);
  assert.equal(world.field.blame, undefined);
  assert.ok(tanks.every((tank, i) => i === 2 || !tank.root.visible));
});

test('전투를 닫으면 내려오던 것이 남지 않고 다시 부를 수 있다', () => {
  const { drop, go, tanks } = scene();
  drop.deploy();
  go(1.9);
  drop.clear();
  assert.ok(!drop.active && tanks.every(tank => !tank.root.visible));
  assert.equal(drop.deploy(), true);
});

test('강하 말풍선과 무전 두 줄은 원문 그대로이고 네 언어에 다 있다', async () => {
  const rows = readFileSync(new URL('./battle/argos/original/argos-breach.txt', import.meta.url), 'utf8').split('ESCORT_DEPLOY 35%\n')[1].split('\n\n')[0].split('\n').map(line => line.slice(2));
  for (const language of ['ko', 'en', 'ja', 'de']) {
    const { argos: { breach } } = await import(`./shared/copy/${language}.js`);
    assert.equal(breach.radio.escortDeploy.length, 2);
    if (language === 'ko') assert.deepEqual([breach.notes.escortDeploy, ...breach.radio.escortDeploy.map(([channel, text]) => `[${channel}] ${text}`)], rows);
    else assert.ok(!/[가-힣]/.test(JSON.stringify([breach.notes.escortDeploy, breach.radio.escortDeploy])));
  }
});
