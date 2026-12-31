// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 멀어서 작게 보이는 적과 잔해가 그림판 한 묶음으로 바뀌는지, 끊기거나 겹치지 않고 바뀌는지 본다. 찍은 그림은 대역이다.
import './battle/flight-profile.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { leans, stride } from './cards/paint.js';
import { unitLayer } from './shared/unit-layers.js';
import { lodSeconds, rules } from './world-real/lod.js';

const { camera, drawn, scene } = await import('./battle/scene.js'), { unitDraw } = await import('./battle/unit-draw.js'), { bury, floorOf } = await import('./battle/unit-cards.js'), { crushedWrecks } = assets;
const all = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec })));
const { openPrecisionDraw } = await import('./battle/precision-draw.js');
const support = openPrecisionDraw({ clock: () => 0 });
support.craft(); support.craft();
let supportIds;
const guest = { ...support, take(ids) { supportIds = ids; support.take(ids); } };
const made = await stockAll({ cards: true, companions: [guest] }), { crowd, cards } = made;
test('정밀공습 두 기체가 모든 기종의 그림판에서 같은 조각을 쓴다', () => {
  assert.equal(supportIds?.length, 1);
  assert.ok(Number.isInteger(supportIds[0]));
});
unitDraw.wrecks = unitDraw.enemies = true;
const shadows = { clear() {}, lay() {}, ahead: () => () => {} }, undo = made.drawWith(drawn, shadows);
after(() => { undo(); made.dispose(); support.dispose(); });

Object.assign(camera, { fov: 44, aspect: 16 / 9, near: .5, far: 9500 }); camera.updateProjectionMatrix();
camera.position.set(0, 160, 220); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
const units = all.map(({ kind, spec }, i) => {
  const unit = game.late.takeUnit(kind, spec);
  unit.root.visible = true; unit.root.position.set(i % 8 * 18 - 63, 1, Math.floor(i / 8) * 18 - 40); unit.root.rotation.y = i;
  return { kind, spec, unit, copy: made.owner.get(unit.root) };
});
const partsOf = ({ unit }) => ['root', 'turretGrp', 'mainRotor', 'upperRotor'].filter(name => unit[name]).length, { mesh } = cards.cards, { array } = mesh.geometry.attributes.cardState.data;
let time = 10;
const see = (pixels, wait = 2) => { time += wait; for (const { copy } of units) copy.see(pixels, time, 200); };
function frame() {
  drawn.begin();
  const drawnUnits = crowd.group.children.filter(({ name, visible, geometry, layers }) => visible && layers.isEnabled(unitLayer) && geometry.instanceCount && name !== 'Impostor enemy bars').length;
  drawn.end();
  return { models: drawnUnits, cards: mesh.visible ? mesh.geometry.instanceCount : 0 };
}
/** 그림판 줄마다 나타난 정도와 그을음. */
const states = () => Array.from({ length: mesh.geometry.instanceCount }, (_, i) => [array[i * stride + 25], array[i * stride + 26]]);

test('로딩에서 모든 기종의 몸체와 포탑과 회전 날개를 찍어 둔다', () => {
  for (const { units: [{ copy }], pictured } of crowd.kinds) {
    assert.deepEqual(pictured.map(({ part }) => part), ['root', 'turretGrp', 'mainRotor', 'upperRotor'].filter(name => copy.made[name]));
    assert.ok(pictured.every(({ id }) => Number.isInteger(id)));
  }
  assert.ok(crowd.kinds.flatMap(({ units: copies }) => copies).every(({ copy }) => copy.carded));
});

test('79화소보다 작아지면 모형 대신 그림판을 한 번에 그리고, 바뀌는 동안에는 점을 나눠 그린다', () => {
  const parts = units.reduce((sum, unit) => sum + partsOf(unit), 0);
  for (let i = 0; i < 4; i++) see(120);
  const near = frame();
  assert.ok(near.models > all.length); assert.equal(near.cards, 0);
  see(60); see(60, lodSeconds * .4);
  const between = frame();
  assert.ok(between.models > all.length && between.cards === parts);
  assert.ok(states().every(([cover]) => Math.abs(cover - .4) < 1e-6));
  see(60);
  assert.deepEqual(frame(), { models: 0, cards: parts });
  assert.ok(states().every(([cover, burnt]) => cover === 1 && burnt === 0));
  // 돌아올 때는 모형이 나타나는 만큼 그림판의 점을 버린다.
  see(120); see(120, lodSeconds * .4);
  assert.equal(frame().cards, parts);
  assert.ok(states().every(([cover]) => Math.abs(cover + .4) < 1e-6));
  for (let i = 0; i < 3; i++) see(60);
});

test('부서진 기체는 같은 묶음에서 그을음으로 그리고, 떨어져 나간 포탑은 제자리에 선다', () => {
  const [{ kind, unit }] = units, before = frame().cards;
  assets.applyScorchedWreckMaterials({ root: unit.root, kind, hpGroup: unit.hpGroup });
  unit.hpGroup.visible = false;
  assert.equal(frame().cards, before);
  assert.equal(states().filter(([, burnt]) => burnt === 1).length, partsOf(units[0]));
  // 숨은 조각은 그리지 않는다.
  unit.turretGrp.visible = false;
  assert.equal(frame().cards, before - 1);
  unit.turretGrp.visible = true;
});

test('땅에 묻힌 잔해는 땅 높이 아래를 그리지 않는다', () => {
  const [{ unit }] = units, floors = () => Array.from({ length: mesh.geometry.instanceCount }, (_, i) => [array[i * stride + 23], array[i * stride + 43]]), eye = camera.position;
  assert.ok((frame(), floors()).every(([, floor]) => floor === -1e9), '땅 위에 선 것');
  const wreck = { root: unit.root, baseY: 1, isFallingAir: false, crashed: true };
  crushedWrecks.push(wreck);
  unit.root.position.y = .4; frame();
  const [low, ...rest] = floors().filter(([, floor]) => floor !== -1e9);
  assert.equal(rest.length, partsOf(units[0]) - 1);
  assert.equal(low[0], leans(0, 0)); assert.ok(Math.abs(low[1] - (1 - eye.y)) < 1e-4);
  crushedWrecks.pop(); unit.root.position.y = 1; unit.root.floor = -Infinity;
  // 비탈에 선 차는 제 기울기로, 떨어진 헬기는 둘레의 땅으로 잰다.
  const root = new T.Object3D(), lean = .3, up = new T.Vector3(-lean, 1, .1).normalize();
  root.position.set(20, .5, -8); root.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), up); root.updateMatrixWorld();
  bury({ ...wreck, root });
  assert.ok(Math.abs(root.leanX - lean) < 1e-9 && Math.abs(root.leanZ + .1) < 1e-9);
  bury({ ...wreck, root, isFallingAir: true }, (x, z) => x * .25 - z * .5);
  assert.ok(Math.abs(root.leanX - .25) < 1e-9 && Math.abs(root.leanZ + .5) < 1e-9);
  assert.equal(floorOf({ ...wreck, isFallingAir: true, crashed: false }), -Infinity, '떨어지는 중');
  const falling = readFileSync(new URL('../../game-mode/src/effects/falling-wrecks.js', import.meta.url), 'utf8'), [, lift] = /w\.baseY = gy \+ ([\d.]+);/.exec(falling);
  assert.equal(floorOf({ ...wreck, isFallingAir: true }), 1 - Number(lift));
});

test('화면 밖이거나 끝을 지난 기체는 그림판도 없다', () => {
  const before = frame().cards;
  units[1].unit.root.position.x += 5000;
  assert.equal(frame().cards, before - partsOf(units[1]));
  units[1].unit.root.position.x -= 5000;
  time += 2; units[2].copy.see(12, time, rules.enemy.end.m * 1.1); time += 2; units[2].copy.see(12, time, rules.enemy.end.m * 1.1);
  assert.equal(frame().cards, before - partsOf(units[2]));
});

test('항법등은 모든 거리에서, 분사 불꽃은 그림판과 함께 한 번씩만 그린다', () => {
  for (let i = 0; i < 4; i++) see(60);
  const jets = units.filter(({ kind }) => kind === 'jet'), helis = units.filter(({ kind }) => kind === 'air');
  for (const { unit } of helis) unit.navStrobe.visible = true;
  helis[0].unit.navStrobe.visible = false;
  drawn.begin();
  const list = [...scene.children]; drawn.end();
  const own = [...helis.map(({ unit }) => unit.navStrobe), ...jets.flatMap(({ unit }) => unit.abCones)];
  assert.ok(own.every(object => !list.includes(object)));
  const [lights, flames] = ['Impostor enemy lights', 'Impostor enemy flames'].map(name => list.find(object => object.name === name));
  assert.equal(lights.count, helis.length - 1);
  assert.equal(flames.count, jets.reduce((sum, { unit }) => sum + unit.abCones.length, 0));
  // 모아 그린 자리와 굵기가 따로 그리던 것과 같다.
  const matrix = new T.Matrix4(), tip = new T.Vector3(), other = new T.Vector3(), cones = jets.flatMap(({ unit }) => unit.abCones);
  cones.forEach((cone, i) => {
    flames.getMatrixAt(i, matrix); matrix.premultiply(flames.matrixWorld);
    for (const at of [0, 20]) assert.ok(tip.fromBufferAttribute(flames.geometry.attributes.position, at).applyMatrix4(matrix).distanceTo(other.fromBufferAttribute(cone.geometry.attributes.position, at).applyMatrix4(cone.matrixWorld)) < 1e-3);
  });
  assert.ok(mesh.matrixWorld.elements[13] === camera.position.y, '그리는 장의 눈 자리에 놓는다');
  // 가까워지면 분사 불꽃은 저마다 제 것을 다시 그리고, 항법등은 그대로 모아 그린다.
  for (let i = 0; i < 4; i++) see(120);
  drawn.begin();
  assert.ok(cones.filter(({ visible }) => visible).every(object => scene.children.includes(object))); assert.ok(!flames.visible);
  assert.ok(helis.every(({ unit }) => !scene.children.includes(unit.navStrobe))); assert.deepEqual([lights.visible, lights.count], [true, helis.length - 1]);
  drawn.end();
  // 기체가 화면에 걸쳐 있어도 화면 밖에 있는 불빛은 보내지 않는다.
  const { position } = helis[1].unit.navStrobe; position.x += 5000;
  drawn.begin(); assert.equal(lights.count, helis.length - 2); drawn.end();
  position.x -= 5000;
});

test('그림판만 남은 적의 포구 불꽃은 한 번에 모아 그리고, 자리와 크기는 따로 그리던 것과 같다', () => {
  const keys = ['muzzleFlash', 'mgFlash', 'coaxFlash'], armed = units.filter(({ unit }) => unit.muzzleFlash), flashes = armed.flatMap(({ unit }) => keys.map(key => unit[key]).filter(Boolean));
  for (let i = 0; i < 4; i++) see(60);
  for (const { unit } of armed) for (const key of keys) if (unit[key]) unit[key].visible = true;
  for (const { unit } of armed) unit.muzzleFlash.scale.setScalar(1.3);
  drawn.begin();
  const list = [...scene.children], bursts = list.find(({ name }) => name === 'Impostor enemy bursts'); drawn.end();
  assert.ok(flashes.length > 20 && flashes.every(({ children }) => children.every(mesh => !list.includes(mesh))));
  assert.equal(bursts.count, flashes.length);
  assert.ok(bursts.isInstancedMesh && bursts.material.transparent && flashes.some(({ children: [{ material }] }) => material.color.equals(bursts.material.color) && material.opacity === bursts.material.opacity && material.blending === bursts.material.blending));
  // 꼭짓점마다 견준다. 원뿔 하나와 판 둘의 삼각형을 이어 놓은 차례다. 기종의 차례가 달라 가장 가까운 불꽃과 견준다.
  const matrix = new T.Matrix4(), point = new T.Vector3(), { position } = bursts.geometry.attributes, corners = flash => flash.children.flatMap(({ geometry, matrixWorld }) => Array.from({ length: geometry.index.count }, (_, i) => new T.Vector3().fromBufferAttribute(geometry.attributes.position, geometry.index.getX(i)).applyMatrix4(matrixWorld)));
  const wanted = flashes.map(corners);
  for (let i = 0; i < bursts.count; i++) {
    bursts.getMatrixAt(i, matrix); matrix.premultiply(bursts.matrixWorld);
    const made = Array.from({ length: position.count }, (_, k) => point.fromBufferAttribute(position, k).applyMatrix4(matrix).clone());
    assert.ok(wanted.some(each => each.length === made.length && each.every((at, k) => at.distanceTo(made[k]) < 1e-3)), `${i}번째 불꽃의 자리가 다르다`);
  }
  // 꺼진 불꽃과 화면 밖의 불꽃은 빠지고, 가까워지면 저마다 제 것을 그린다.
  armed[0].unit.muzzleFlash.visible = false;
  drawn.begin(); assert.equal(bursts.count, flashes.length - 1); drawn.end();
  for (let i = 0; i < 4; i++) see(120);
  drawn.begin(); assert.ok(!bursts.visible && armed[1].unit.muzzleFlash.children.every(mesh => scene.children.includes(mesh))); drawn.end();
  for (const flash of flashes) flash.visible = false;
});
