// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차) · [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 호위전차와 강하 컨테이너가 541, 181, 79화소에서 모형과 그림판을 바꾸고, 화면 밖과 끝에서 빠지는지 본다. 찍은 그림은 대역이다.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { fleet, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { stride } from './cards/paint.js';
import { lodSeconds } from './world-real/lod.js';

const { camera, drawn, scene } = await import('./battle/scene.js'), { openEscort } = await import('./battle/escort.js');
const { made: slims, slimmed } = await import('./battle/escort-slim.js'), { unpack } = await import('../../game-mode/src/enemies/factory/slim-list.js');
const gone = [], made = await stockAll({ list: [{ kind: 'heavy', spec: fleet.heavy[0] }], cards: true }), { mesh } = made.cards.cards, { array } = mesh.geometry.attributes.cardState.data;
const escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime: { defer: run => gone.push(run) } }), { draw, tanks, drop: { pods } } = escort;
scene.draw(draw.group); made.accompany(draw); await made.cards.settled();
const undo = made.drawWith(drawn, { clear() {}, lay() {}, ahead: () => () => {} });
after(() => { undo(); for (const run of gone.reverse()) run(); made.dispose(); });
Object.assign(camera, { fov: 44, aspect: 16 / 9, near: .5, far: 9500 }); camera.updateProjectionMatrix();
const origin = new T.Vector3(), scale = 820;
let time = 10;
function look(away) { camera.position.set(0, away * .5, away * Math.sqrt(.75)); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true); }
/** 네 대를 화면 가운데에 `apart` m 간격으로 나란히 세운다. */
function line(apart = 7) {
  tanks.forEach((tank, i) => { const { root, turretYaw } = tank; root.visible = turretYaw.visible = true; tank.soot = 0; root.position.set((i - 1.5) * apart, 0, 0); root.rotation.set(0, i, 0); turretYaw.rotation.y = i * .7; });
  for (const { root, frontDoor } of pods) root.visible = frontDoor.visible = false;
}
/** `wait` 초 뒤의 한 장. 본 화면에 보내는 메시와 삼각형, 그림판의 수를 준다. */
function frame(wait = 2) {
  time += wait;
  draw.sync(origin, camera.position, scale, time);
  drawn.begin();
  const own = scene.children.filter(({ name }) => name.startsWith('Escort '));
  const drawnOf = ({ geometry: { drawRange, index, instanceCount } }) => Math.min(drawRange.count, index.count) / 3 * instanceCount;
  const names = Object.fromEntries(own.map(each => [each.name.slice(7), each.geometry.instanceCount]));
  const got = { calls: own.length, triangles: own.reduce((sum, each) => sum + drawnOf(each), 0), names, cards: mesh.visible ? mesh.geometry.instanceCount : 0 };
  drawn.end();
  return got;
}
const rest = away => { look(away); for (let i = 0; i < 5; i++) frame(); return frame(); };
const settings = at => Array.from({ length: 4 }, (_, k) => array[at * stride + 24 + k]);

test('멀어질수록 가벼운 모형으로, 79화소 아래에서는 그림판으로 바꾼다', () => {
  line(1);
  const near = rest(11), mid = rest(30), far = rest(70), card = rest(130);
  assert.deepEqual(draw.stages.map(({ level }) => level), [3, 3, 3, 3]);
  assert.equal(near.names['body 0'], 4); assert.equal(mid.names['body 1'], 4); assert.equal(far.names['body 2'], 4);
  assert.ok(near.names.shoes && !mid.names.shoes, '궤도판은 가까운 기체만 그린다');
  // 흙받이에 잠기는 윗줄의 판은 보내지 않는다. 고리의 셋에 하나쯤이다.
  const plates = near.names.shoes / 4 / tanks[0].shoes.length;
  assert.ok(plates > .6 && plates < .72, String(plates));
  assert.ok(mid.triangles < near.triangles * .5 && far.triangles < mid.triangles * .75, [near, mid, far].map(({ triangles }) => triangles).join(' → '));
  for (const { calls } of [near, mid, far]) assert.ok(calls <= 15, calls + '콜');
  // 차체, 포탑, 부포가 저마다 한 장이고 모두 유닛의 그림판 하나에 든다. 남는 것은 빛 하나다.
  assert.deepEqual([card.cards, Object.keys(card.names)], [12, ['lights']]);
  // 그림자는 shadow-own.js 의 몫이라 여기에는 하나도 없다.
  draw.group.traverse(({ isMesh, castShadow, userData }) => assert.ok(!isMesh || !castShadow && !userData.shadowOnly));
});
test('바꾸는 0.25초 동안 두 모형이 점을 나눠 갖고 끝나면 한 벌만 남는다', () => {
  line(); rest(30); look(70);
  assert.deepEqual([frame().names['body 1 fade'], frame(lodSeconds * .4).names['body 2 fade']], [4, 4]);
  const done = frame(lodSeconds);
  assert.deepEqual([done.names['body 1'], done.names['body 2'], done.names['body 2 fade']], [undefined, 4, undefined]);
  look(130); frame(); const half = frame(lodSeconds * .5);
  assert.equal(half.cards, 12); assert.equal(half.names['body 2 fade'], 4);
  assert.ok(Math.abs(settings(0)[1] - .5) < .01, '그림판도 같은 만큼 나타난다');
});
test('화면 밖의 기체와 560m 밖의 기체는 본 화면에 보내지 않는다', () => {
  line(); tanks[0].root.position.set(400, 0, 0); tanks[1].root.position.set(0, 0, 90);
  const { names } = rest(30);
  assert.equal(names['body 1'], 2); assert.deepEqual([...draw.shown], [0, 0, 1, 1]);
  line(); const none = rest(620);
  assert.deepEqual([none.cards, none.names], [0, {}]);
});
test('격파되면 그림판도 검게 하고 떨어져 나간 포탑은 그 자리에 놓는다', () => {
  line(); for (const { root } of tanks.slice(1)) root.visible = false;
  tanks[0].soot = 1; tanks[0].turretYaw.position.x += 20;
  const { cards } = rest(130);
  assert.equal(cards, 3); assert.ok(Math.abs(settings(0)[3] - .13) < 1e-6);
  const at = i => array[i * stride + 3]; assert.ok(at(1) - at(0) > 5);
  tanks[0].turretYaw.position.x -= 20; tanks[0].turretYaw.visible = false;
  assert.equal(rest(130).cards, 1); line();
});
test('컨테이너도 같은 단계를 따르고 노즐 불꽃은 켜졌을 때만 보낸다', () => {
  line(); for (const { root } of tanks) root.visible = false;
  const [{ root, frontDoor }] = pods; root.visible = frontDoor.visible = true; root.position.set(0, 0, 0); frontDoor.position.set(0, 0, 0);
  const near = rest(12), far = rest(70); pods[0].burn = .8; const lit = frame(); pods[0].burn = 0;
  assert.deepEqual([Object.keys(near.names), Object.keys(far.names)], [['containers 0', 'stencil'], ['containers 2', 'stencil']]);
  assert.ok(far.triangles < near.triangles * .4); assert.ok(lit.names.lights === 1 && lit.triangles > far.triangles);
  const card = rest(150); assert.deepEqual([card.cards, card.names], [2, {}]);
  root.visible = frontDoor.visible = false;
});
test('구운 목록이 지금의 모형과 맞아 단계마다 보내는 삼각형이 예산 안이다', async () => {
  const { buildEscortTankMesh } = await mode('escort/mesh.js'), { createMolotDrop } = await mode('escort/molot.js'), { escortPosts } = await mode('escort/landing.js'), { pbr } = await mode('tank/materials.js');
  const { fusedMaterial } = await import('./render/merge.js'), { podParts, tankParts } = await import('./battle/escort-parts.js');
  const squad = escortPosts.map(({ slot }) => buildEscortTankMesh(slot)), drop = createMolotDrop({ tanks: squad, center: new T.Vector3(), ground: {}, random: () => .5 }), fused = fusedMaterial('escort', pbr);
  const tank = tankParts({ tanks: squad, fused, moduleRow: 40, moduleBones: 4, slims: {} }), { hull, door } = podParts({ pods: drop.pods, fused, slims: {} });
  const whole = { body: tank.body, ...Object.fromEntries(tank.mounts.map(([mod], i) => [mod.userData.id, tank.guns[i]])), pod: hull, door }, most = { body: [4500, 2900, 1600], kashtan: [1700, 1200, 550], pod: [1700, 900, 420] };
  assert.deepEqual(Object.keys(whole).sort(), Object.keys(slims).sort());
  const count = shapes => shapes.reduce((sum, { index, attributes }) => sum + (index ?? attributes.position).count / 3, 0);
  for (const [name, { parts }] of Object.entries(whole)) {
    const full = parts.map(({ levels }) => levels[0]), sent = slims[name].map(text => { assert.equal(unpack(text).base, count(full), name + ' 의 모형이 구울 때와 다릅니다. slim/escort.mjs 로 다시 굽습니다'); return slimmed(full, text); });
    const each = sent.map(count);
    assert.ok(each[0] < count(full) * .6 && each[1] < each[0] && each[2] < each[1], name + ' ' + each.join(' → '));
    each.forEach((sum, tier) => assert.ok(sum <= (most[name]?.[tier] ?? 600), name + ' ' + tier + ' ' + sum));
    // 재질 표의 줄과 바퀴 축은 지은 도형의 것 그대로다.
    const keys = ({ attributes: { part } }) => { const all = new Set(); for (let i = 0; i < part.count; i++) all.add(part.array.subarray(i * 4, i * 4 + 4).join()); return all; };
    sent.forEach(shapes => shapes.forEach((shape, i) => { const known = keys(full[i]); for (const key of keys(shape)) assert.ok(known.has(key), name + ' ' + key); }));
  }
  // 모형이 바뀌어 삼각형의 수가 달라지면 지은 그대로 그린다.
  const [one] = whole.hmg.parts, own = [one.levels[0]];
  assert.equal(slimmed(own, slims.body[0]), own);
});
