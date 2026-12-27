// 정본: [호위전차](../../design/BATTLE-CANON.md#호위전차) · [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 호위전차와 강하 컨테이너가 541, 181, 79화소에서 모형과 그림판을 바꾸고, 화면 밖과 끝에서 빠지며, 그림자는 그대로 남는지 본다. 찍은 그림은 대역이다.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { fleet, stockAll } from './battle-unit-stock.fixture.mjs';
import { stride } from './cards/paint.js';
import { unitLayer } from './shared/unit-layers.js';
import { lodSeconds } from './world-real/lod.js';

const { camera, drawn, scene } = await import('./battle/scene.js'), { openEscort } = await import('./battle/escort.js');
const gone = [], made = await stockAll({ list: [{ kind: 'heavy', spec: fleet.heavy[0] }], cards: true }), { mesh } = made.cards.cards, { array } = mesh.geometry.attributes.cardState.data;
const escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime: { defer: run => gone.push(run) } }), { draw, tanks, drop: { pods } } = escort;
scene.draw(draw.group); made.accompany(draw); await made.cards.settled();
const undo = made.drawWith(drawn, { owe() {}, lay() {} });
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
  const flat = scene.children, all = flat.filter(({ name }) => name.startsWith('Escort ')), own = all.filter(({ layers }) => layers.isEnabled(unitLayer));
  const drawnOf = ({ geometry: { drawRange, index, instanceCount } }) => Math.min(drawRange.count, index.count) / 3 * instanceCount;
  const names = Object.fromEntries(own.map(each => [each.name.slice(7), each.geometry.instanceCount]));
  const got = { calls: own.length, triangles: own.reduce((sum, each) => sum + drawnOf(each), 0), names, shades: Object.fromEntries(all.filter(each => !own.includes(each)).map(each => [each.name.slice(7), each.geometry.instanceCount])), cards: mesh.visible ? mesh.geometry.instanceCount : 0 };
  drawn.end();
  return got;
}
const rest = away => { look(away); for (let i = 0; i < 5; i++) frame(); return frame(); };
const settings = at => Array.from({ length: 4 }, (_, k) => array[at * stride + 24 + k]);

test('멀어질수록 가벼운 모형으로, 79화소 아래에서는 그림판으로 바꾸고 그림자는 그대로 둔다', () => {
  line(1);
  const near = rest(11), mid = rest(30), far = rest(70), card = rest(130);
  assert.deepEqual(draw.stages.map(({ level }) => level), [3, 3, 3, 3]);
  assert.equal(near.names['body 0'], 4); assert.equal(mid.names['body 1'], 4); assert.equal(far.names['body 2'], 4);
  assert.ok(near.names.shoes === 4 * tanks[0].shoes.length && !mid.names.shoes, '궤도판은 가까운 기체만 그린다');
  assert.ok(mid.triangles < near.triangles * .5 && far.triangles < mid.triangles * .75, [near, mid, far].map(({ triangles }) => triangles).join(' → '));
  for (const { calls } of [near, mid, far]) assert.ok(calls <= 15, calls + '콜');
  // 차체, 포탑, 부포가 저마다 한 장이고 모두 유닛의 그림판 하나에 든다. 남는 것은 빛 하나다.
  assert.deepEqual([card.cards, Object.keys(card.names)], [12, ['lights']]);
  for (const { shades } of [mid, far, card]) assert.deepEqual(shades, near.shades);
  assert.deepEqual(near.shades, { 'body shadow': 4, 'guns shadow': 1 });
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
  const { names, shades } = rest(30);
  assert.equal(names['body 1'], 2); assert.deepEqual([...draw.shown], [0, 0, 1, 1]);
  assert.equal(shades['body shadow'], 4, '화면 밖에 선 기체의 그림자는 화면에 들 수 있다');
  line(); const none = rest(620);
  assert.deepEqual([none.cards, none.names, none.shades], [0, {}, {}]);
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
  const card = rest(150); assert.deepEqual([card.cards, card.names, card.shades], [2, {}, { 'containers shadow': 1 }]);
  root.visible = frontDoor.visible = false;
});
