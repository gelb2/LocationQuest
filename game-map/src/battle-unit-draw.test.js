// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import { Session } from 'node:inspector';
import test, { after } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { unitLayer } from './shared/unit-layers.js';
import { openShadowSight } from './battle/shadow-sight.js';
import { lodSeconds, rules, unitStage } from './world-real/lod.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { camera: view, drawn, scene } = await import('./battle/scene.js'), { unitDraw } = await import('./battle/unit-draw.js'), { marks } = await import('./battle/unit-draw-shape.js'), { mostBones } = await import('./render/unit-draw-pose.js');

const { makeWatch } = await import('./cheat/gate/shadow-dirty.js');
const { knockOut, retireHull } = await mode('enemies/wrecks.js'), { stepWrecks } = await mode('effects/falling-wrecks.js'), { dropDebris } = await mode('effects/collapse.js'), { sprites } = await import('./battle/scene.js');
const effects = game.prepareBattleEffects(sprites);

const all = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec })));
const made = await stockAll(), { crowd } = made;
const together = on => { unitDraw.wrecks = unitDraw.enemies = on; };
together(true);
const camera = new T.PerspectiveCamera(44, 16 / 9, .5, 9500), sun = new T.OrthographicCamera(-900, 900, 900, -900, 1, 4000);
camera.position.set(0, 420, .01); camera.lookAt(0, 0, 0);
sun.position.set(300, 900, 200); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
/** 그림자 사본이 하는 일의 대역. 사본을 새로 그려 달라고 한 수를 센다. */
const shadows = { clear() {}, lay() {} };
drawn.placed = () => crowd.arrange(camera, shadows);
after(() => { effects(); made.dispose(); });

let seed = 5;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, angle = () => random() * Math.PI * 2;
/** 실제 전투처럼 자리와 방향, 포탑, 반동, 바퀴, 회전날개를 저마다 다르게 둔다. */
function pose(unit, x, z) {
  unit.root.visible = true;
  unit.root.position.set(x, random() * 8, z);
  unit.root.rotation.set(random() * .2, angle(), random() * .2);
  if (unit.turretGrp) unit.turretGrp.rotation.y = angle();
  if (unit.barrelRecoilGrp) unit.barrelRecoilGrp.position.z = -random() * .8;
  if (unit.chinGunGrp) unit.chinGunGrp.rotation.set(random(), random(), 0);
  for (const rotor of [unit.mainRotor, unit.upperRotor]) if (rotor) rotor.rotation.y = angle();
  if (unit.tailRotor) unit.tailRotor.rotation.x = angle();
  if (unit.wheels?.length) unit.wheels[0].rotation.x = angle() * 9;
}
function takeAll() {
  return all.map(({ kind, spec }, i) => {
    const unit = game.late.takeUnit(kind, spec);
    pose(unit, i % 8 * 24 - 84, Math.floor(i / 8) * 26 - 40);
    return { kind, spec, unit, copy: made.owner.get(unit.root) };
  });
}
function wreck({ kind, unit }) {
  assets.applyScorchedWreckMaterials({ root: unit.root, kind: kind === 'jet' ? 'air' : kind, hpGroup: unit.hpGroup });
  unit.hpGroup.visible = false;
}
function back(list) { for (const { unit } of list) { unit.root.visible = false; if (unit.turretGrp) unit.turretGrp.matrixWorldAutoUpdate = true; } made.collect(); for (let i = 0; i < 300; i++) made.roll(1); }
/** 거리 단계 하나로 맞춘다. */
let time = 10;
function level(list, pixels) { for (let i = 0; i < 6; i++) { time += 2; for (const { copy } of list) copy.see(pixels, time); } }
function begin() { for (const { made: { wheels }, roll } of made.owner.values()) if (wheels) roll(); drawn.begin(); const list = [...scene.children]; drawn.end(); return list; }
const rowTexels = 1 + 3 * mostBones;
/** 셰이더가 하는 일을 그대로 한다: 정점의 무리 번호로 표의 행렬을 읽어 옮긴다. */
function shifted(geometry, i, row, out) {
  const bone = Math.floor(geometry.attributes.receives.array[i] / marks.bone), at = (row * rowTexels + 1 + bone * 3) * 4, { table: t } = crowd.table, { x, y, z } = out.fromBufferAttribute(geometry.attributes.position, i);
  return out.set(t[at] * x + t[at + 1] * y + t[at + 2] * z + t[at + 3], t[at + 4] * x + t[at + 5] * y + t[at + 6] * z + t[at + 7], t[at + 8] * x + t[at + 9] * y + t[at + 10] * z + t[at + 11]).add(crowd.table.anchor);
}
const rowOf = copy => { for (const kind of crowd.kinds) for (const unit of kind.units) if (unit.copy === copy) return unit; };
const rowsOf = list => Array.from({ length: list.count }, (_, i) => list.place.array[i * 2]);
/** 묶음이 그리는 것을 (줄, 버퍼, 구간)으로 푼다. */
function groupsOf(list, layer) {
  const found = [];
  for (const mesh of list) if (mesh.parent === crowd.group && mesh.geometry.isInstancedBufferGeometry && mesh.layers.isEnabled(layer)) {
    const { place } = mesh.geometry.attributes, { start, count } = mesh.geometry.drawRange;
    for (let i = 0; i < mesh.geometry.instanceCount; i++) found.push({ mesh, row: place.array[i * 2], way: place.array[i * 2 + 1], index: mesh.geometry.index, start, end: start + count });
  }
  return found;
}

/** 옛 방식의 목록에 있던 부품이 새 방식에서 정확히 한 번씩, 같은 자리에 그려지는지 본다. */
function compare(list, state) {
  together(false);
  const old = begin();
  assert.ok(!old.some(object => object.parent === crowd.group), '옛 방식에서는 묶음을 그리지 않는다');
  together(true);
  const now = begin();
  for (const mesh of now) if (mesh.name.startsWith('Unit shadows')) assert.ok(mesh.visible);
  const point = new T.Vector3(), was = new T.Vector3(), units = new Map(list.map(each => [each.unit.root, rowOf(each.copy)]));
  let parts = 0, most = 0;
  {
    const groups = groupsOf(now, unitLayer), left = new Set(now);
    for (const mesh of old) {
      if (left.has(mesh) || !mesh.layers.isEnabled(unitLayer)) continue;
      let root = mesh; while (root && !units.has(root)) root = root.parent;
      if (!root) { assert.fail('어느 기체의 것인지 모르는 물체: ' + mesh.name); }
      const unit = units.get(root);
      if (mesh.parent === unit.hpGroup) continue;
      const { drawRange: { start, count }, index } = mesh.geometry, own = groups.filter(each => each.row === unit.row && each.index === index && each.start <= start && each.end >= start + count);
      assert.equal(own.length, 1, `${state}: ${mesh.name} 을(를) 그리는 묶음은 하나다`);
      parts++;
      const outgoing = mesh.userData.lodOutgoing, fading = unit.copy.blend >= 0;
      assert.equal(own[0].way, fading ? outgoing ? -1 : 1 : 0);
      for (let k = 0; k < 24; k++) {
        const i = index.array[start + Math.floor(k / 24 * count)];
        was.fromBufferAttribute(mesh.geometry.attributes.position, i).applyMatrix4(mesh.matrixWorld);
        most = Math.max(most, shifted(own[0].mesh.geometry, i, own[0].row, point).distanceTo(was));
      }
    }
    // 구간을 다 더하면 옛 방식의 삼각형 수와 같다. 더 그리는 것도 없다.
    const total = groups.reduce((sum, { start, end }) => sum + end - start, 0), before = old.filter(mesh => mesh.layers.isEnabled(unitLayer) && !left.has(mesh) && !mesh.geometry.parameters).reduce((sum, { geometry }) => sum + geometry.drawRange.count, 0);
    assert.equal(total, before, `${state}: 그리는 색인의 수`);
  }
  assert.ok(most < 1e-4, `${state}: 정점의 차이 ${most}`);
  // 그림자는 저마다 한 번씩만 드리운다. 도형은 battle-unit-shades.test.js 가 본다.
  shadeWith(sun, false);
  const cast = [crowd.shades.near, crowd.shades.far].flatMap(rowsOf);
  assert.deepEqual(cast.sort((a, b) => a - b), list.map(({ copy }) => rowOf(copy)).filter(({ shown, laid }) => shown && !laid).map(({ row }) => row).sort((a, b) => a - b), `${state}: 그림자를 드리우는 줄`);
  return { old, now, parts };
}

/** 해의 카메라를 정하고 그림자의 목록을 만든다. 그림자 지도의 가로는 2,048칸이다. */
const sight = openShadowSight(), shadeWith = (from, redrawn, patch) => { sight.take(camera, from, 2048); crowd.shade(sight, redrawn, shadows, patch); };

test('32기종의 모든 부품이 세 단계 모두 같은 자리에, 한 번씩 그려진다', () => {
  const list = takeAll();
  for (const pixels of [2000, 150, 20]) {
    level(list, pixels);
    const { old, now, parts } = compare(list, '살아 있는 적');
    assert.ok(parts >= 32 * 4, String(parts));
    assert.ok(now.length < old.length / 2, `${old.length} → ${now.length}`);
  }
  assert.equal(crowd.bars.count, 64, '체력 막대는 바탕과 눈금이 한 기에 하나씩이다');
  back(list);
});

test('단계를 바꾸는 동안 앞뒤 두 단계를 같은 정도로 나눠 그린다', () => {
  const list = takeAll();
  level(list, 2000);
  time += 2;
  for (const { copy } of list) { copy.see(150, time); copy.see(150, time + lodSeconds * .4); }
  compare(list, '단계 전환');
  for (const { copy } of list) assert.ok(Math.abs(crowd.table.table[rowOf(copy).row * rowTexels * 4 + 1] - .4) < 1e-6);
  back(list);
});

test('잔해도 묶는다: 유리까지 그을린 장갑이 되고, 날아간 포탑과 우그러진 차체, 가라앉음을 따른다', () => {
  const list = takeAll();
  level(list, 150);
  for (const each of list) {
    wreck(each);
    const { unit } = each;
    if (unit.bodyPivot) { unit.bodyPivot.scale.set(1.14, .5, 1.1); unit.bodyPivot.rotation.set(.14, 0, -.2); }
    unit.root.position.y -= 1.2;
    if (unit.turretGrp) { unit.turretGrp.matrixWorldAutoUpdate = false; unit.turretGrp.matrixWorld.makeRotationFromEuler(new T.Euler(1, 2, .5)).setPosition(unit.root.position.x + 9, 6, unit.root.position.z - 4); unit.turretGrp.matrixWorldNeedsUpdate = true; }
  }
  const { now } = compare(list, '잔해');
  assert.equal(now.filter(mesh => mesh.name.startsWith('Wrecks ')).length, 32, '한 기종의 잔해는 한 번에 그린다');
  assert.equal(now.filter(mesh => mesh.name.startsWith('Enemies ')).length, 0);
  assert.equal(crowd.bars.count, 0);
  // 어두운 강철과 그을린 장갑의 구분은 옛 방식이 나눈 묶음과 같다.
  for (const { copy, kind } of list) for (const { object } of rowOf(copy).parts) {
    if (object.userData.shadowOnly || !object.visible) continue;
    const { geometry, material } = object, [dark] = assets.charredPair(kind === 'jet' ? 'air' : kind), noted = i => Boolean(geometry.attributes.receives.array[geometry.index.array[i]] & marks.dark);
    const spans = Array.isArray(material) ? geometry.groups.map(({ start, count, materialIndex }) => [start, count, materialIndex === 0]) : [[geometry.drawRange.start, geometry.drawRange.count, material === dark || material.uuid !== assets.charredPair(kind === 'jet' ? 'air' : kind)[1].uuid]];
    for (const [start, count, black] of spans) for (let i = start; i < start + count; i += 7) assert.equal(noted(i), black);
  }
  // 부품이 없는 재질은 묶음을 달지 않아 삼각형 없는 드로우콜이 나가지 않고, 단 묶음은 도형을 빈틈없이 채운다.
  for (const { copy } of list) for (const { levels } of rowOf(copy).parts) for (const geometry of levels ?? []) if (geometry?.groups.length) {
    assert.ok(geometry.groups.every(({ count }) => count > 0));
    assert.equal(geometry.groups.reduce((sum, { count }) => sum + count, 0), geometry.drawRange.count);
  }
  back(list);
});

test('화면 밖의 적은 묶음에 넣지 않고, 멀리 날아간 포탑이 보이면 넣는다', () => {
  const [each] = takeAll().filter(({ kind }) => kind === 'heavy'), list = [...made.owner.values()].map(copy => ({ unit: copy.made, copy }));
  for (const { unit } of list) if (unit !== each.unit) unit.root.visible = false;
  const count = () => { const now = begin(); return groupsOf(now, unitLayer).length; };
  each.unit.root.position.set(0, 0, 0);
  assert.ok(count() > 0);
  each.unit.root.position.set(4000, 0, 0);
  assert.equal(count(), 0);
  each.unit.turretGrp.matrixWorldAutoUpdate = false;
  each.unit.turretGrp.matrixWorld.makeTranslation(0, 3, 0);
  assert.ok(count() > 0);
  shadeWith(sun, false);
  const near = new T.OrthographicCamera(-20, 20, 20, -20, 1, 100);
  near.position.set(500, 50, 500); near.updateMatrixWorld();
  shadeWith(near, false);
  assert.ok(crowd.shades.all.every(({ meshes }) => meshes.every(mesh => !mesh.visible)), '해의 카메라 밖이면 그림자도 그리지 않는다');
  back(list);
});

test('숨은 무리는 그리지 않는다: 떨어뜨린 폭탄과 거둔 포탑', () => {
  const list = takeAll(), jet = list.find(({ unit }) => unit.pylonBombs?.length), tank = list.find(({ kind }) => kind === 'heavy');
  jet.unit.pylonBombs[0].visible = false;
  tank.unit.turretGrp.visible = false;
  begin();
  const zero = (each, object) => { const unit = rowOf(each.copy), at = (unit.row * rowTexels + 1 + unit.bones.indexOf(object) * 3) * 4; return unit.bones.includes(object) && crowd.table.table.subarray(at, at + 12).every(value => value === 0); };
  assert.ok(zero(jet, jet.unit.pylonBombs[0]));
  assert.ok(zero(tank, tank.unit.turretGrp));
  if (rowOf(tank.copy).bones.includes(tank.unit.barrelRecoilGrp)) assert.ok(zero(tank, tank.unit.barrelRecoilGrp), '숨은 포탑의 포신도 숨는다');
  back(list);
});

test('체력 막대의 자리와 색은 원래 물체와 같다', () => {
  const list = takeAll().slice(0, 5), others = [...made.owner.values()].filter(copy => !list.some(each => each.copy === copy));
  for (const { made: { root } } of others) root.visible = false;
  list.forEach(({ unit }, i) => { unit.hpGroup.lookAt(camera.position); unit.fill.scale.x = .2 * (i + 1); unit.fill.position.x = -i * .3; unit.fillMat.color.setHex([0xff5a45, 0xffaa33, 0xffe066, 0xff4d4d, 0xffd044][i]); });
  begin();
  const at = new T.Matrix4(), corner = new T.Vector3(), real = new T.Vector3(), hue = new T.Color();
  assert.equal(crowd.bars.count, 10);
  const wanted = crowd.kinds.flatMap(({ units }) => units).filter(({ root }) => list.some(({ unit }) => unit.root === root)).flatMap(({ hpGroup }) => hpGroup.children);
  for (const [i, bar] of wanted.entries()) {
    crowd.bars.getMatrixAt(i, at); crowd.bars.getColorAt(i, hue);
    const { width, height } = bar.geometry.parameters;
    for (const [x, y] of [[-.5, -.5], [.5, .5]]) assert.ok(corner.set(x, y, 0).applyMatrix4(at).add(crowd.table.anchor).distanceTo(real.set(x * width, y * height, 0).applyMatrix4(bar.matrixWorld)) < 1e-4);
    for (const key of 'rgb') assert.ok(Math.abs(hue[key] - bar.material.color[key]) < 1e-6);
  }
  back([...list, ...others.map(copy => ({ unit: copy.made }))]);
});

test('죽고 되살아나기를 되풀이해도 줄이 새지 않고, 그리는 기체는 늘 나와 있는 기체와 같다', () => {
  const rows = new Set(crowd.kinds.flatMap(({ units }) => units.map(({ row }) => row)));
  assert.equal(rows.size, 232);
  assert.equal(Math.max(...rows), 231);
  for (let round = 0; round < 12; round++) {
    const list = takeAll(), half = list.filter((_, i) => (i + round) % 2);
    level(list, 150);
    half.forEach(wreck);
    const now = begin(), lines = groupsOf(now, unitLayer).filter(({ mesh }) => !mesh.name.includes('fade'));
    assert.deepEqual(new Set(lines.map(({ row }) => row)), new Set(list.map(({ copy }) => rowOf(copy).row)));
    assert.deepEqual(new Set(lines.filter(({ mesh }) => mesh.name.startsWith('Wrecks')).map(({ row }) => row)), new Set(half.map(({ copy }) => rowOf(copy).row)));
    back(list);
    assert.equal(begin().filter(mesh => mesh.parent === crowd.group).length, 0, '거둔 뒤에는 아무것도 그리지 않는다');
    assert.equal(made.owner.size, 0);
  }
  assert.equal(made.inventory().free, 232);
});

test('끄고 켜는 도구가 적과 잔해를 따로 뺀다', () => {
  const list = takeAll();
  list.filter((_, i) => i % 2).forEach(wreck);
  const names = () => { const now = begin(); shadeWith(sun, false); return [groupsOf(now, unitLayer).map(({ mesh }) => mesh.name.split(' ')[0]), crowd.shades.near.count + crowd.shades.far.count]; };
  assert.deepEqual([new Set(names()[0]), names()[1]], [new Set(['Enemies', 'Wrecks']), 32]);
  unitDraw.hidden.wrecks = true;
  assert.deepEqual([new Set(names()[0]), names()[1]], [new Set(['Enemies']), 16]);
  Object.assign(unitDraw.hidden, { enemies: true, wrecks: false });
  assert.deepEqual([new Set(names()[0]), names()[1]], [new Set(['Wrecks']), 16]);
  unitDraw.hidden.enemies = false;
  back(list);
});

/** 묶음의 목록과 메시가 지금 들고 있는 것. */
const held = () => crowd.kinds.flatMap(({ lists }) => lists.map(({ count, box, meshes, place }) => [count, ...box.min.toArray(), ...box.max.toArray(), place.version, ...meshes.flatMap(mesh => [mesh.visible, mesh.geometry.uuid, mesh.geometry.instanceCount, mesh.geometry.drawRange.start, mesh.geometry.drawRange.count])].join()));
/** 한 장을 그리고, 모든 기종을 다시 비워 적어도 아무것도 달라지지 않는지 본다. 기종마다 담긴 수를 준다. */
function settled(state) {
  begin();
  const passed = held();
  for (const kind of crowd.kinds) kind.filled = true;
  begin();
  assert.deepEqual(held(), passed, state);
  return crowd.kinds.map(({ lists }) => lists.reduce((sum, { count }) => sum + count, 0));
}

test('나온 기체가 없는 기종은 건드리지 않아도 모두 비워 적은 것과 같다', () => {
  back(takeAll());
  const none = () => crowd.kinds.map(() => 0);
  assert.deepEqual(settled('아무도 없다'), none());
  const list = takeAll();
  level(list, 150);
  assert.ok(settled('모두 나온다').every(count => count > 0));
  list.filter((_, i) => i % 2).forEach(wreck);
  assert.ok(settled('절반이 부서진다').every(count => count > 0));
  const [one] = list, its = crowd.kinds.findIndex(({ units }) => units.some(({ copy }) => copy === one.copy));
  one.unit.root.visible = false;
  assert.equal(settled('한 기종의 마지막 한 기가 사라진다')[its], 0);
  assert.equal(settled('빈 채로 한 장 더')[its], 0);
  one.unit.root.visible = true;
  assert.ok(settled('다시 나온다')[its] > 0);
  assets.enemyGroup.visible = false;
  assert.deepEqual(settled('무리를 숨긴다'), none());
  assets.enemyGroup.visible = true;
  assert.ok(settled('무리를 보인다')[its] > 0);
  for (const key of ['enemies', 'wrecks']) { unitDraw.hidden[key] = true; settled(key + ' 숨김'); unitDraw.hidden[key] = false; settled(key + ' 보임'); }
  // 비어 있는 기종도 묶기를 끄면 기체의 부품을 원래 물체로 돌리고, 끈 채 다시 나오면 보인다.
  one.unit.root.visible = false;
  settled('끄기 전에 비운다');
  together(false);
  begin();
  const parts = rowOf(one.copy).parts;
  assert.ok(parts.every(({ object }) => !object.grouped), '빈 기종의 기체도 묶음에서 푼다');
  one.unit.root.visible = true;
  assert.ok(begin().length > 0 && parts.every(({ object }) => !object.grouped));
  together(true);
  assert.ok(settled('다시 묶는다')[its] > 0);
  back(list);
  assert.deepEqual(settled('거둔다'), none());
});

test('멈춘 잔해는 행렬을 맞추지도 단계를 다시 재지도 않고, 움직이면 그 장에 바로 따라온다', () => {
  const list = takeAll(), seen = Object.fromEntries(['copy', 'group'].map(key => [key, 0]));
  level(list, 150);
  list.forEach(wreck);
  for (let i = 0; i < 5; i++) begin();
  assert.ok(list.every(({ unit }) => unit.root.still && unit.root.grouped));
  const resting = begin().filter(object => { let at = object; while (at && !at.userData.unit) at = at.parent; return Boolean(at); });
  assert.ok(resting.every(object => !rowOf(list.find(({ unit }) => { let at = object; while (at && at !== unit.root) at = at.parent; return at; }).copy).parts.some(part => part.object === object)), '묶음이 그리는 부품은 목록에 없다');

  const [first] = list, body = rowOf(first.copy).bones[1] ?? rowOf(first.copy).bones[0], { updateMatrixWorld } = body;
  const child = first.unit.root.children.find(({ isMesh, visible, children }) => visible && (isMesh || children.length));
  let walked = 0;
  const { updateMatrix } = child; child.updateMatrix = function() { walked++; updateMatrix.call(this); };
  for (let i = 0; i < 10; i++) begin();
  assert.equal(walked, 0, '쉬는 잔해의 부품은 훑지 않는다');
  for (const move of [({ position }) => { position.y -= .3; }, ({ rotation }) => { rotation.y += .2; }]) {
    const at = first.unit.root.matrixWorld.elements.slice();
    move(first.unit.root);
    begin();
    assert.ok(!first.unit.root.still && walked > 0);
    assert.notDeepEqual([...first.unit.root.matrixWorld.elements], [...at]);
    compare(list, '움직인 잔해');
    for (let i = 0; i < 5; i++) begin();
    assert.ok(first.unit.root.still, '다시 멈추면 다시 쉰다');
    walked = 0;
  }
  const { turretGrp } = first.unit;
  turretGrp.matrixWorldAutoUpdate = false;
  turretGrp.position.set(3, 4, 5); turretGrp.updateMatrix(); turretGrp.matrixWorld.copy(turretGrp.matrix); turretGrp.matrixWorldNeedsUpdate = true;
  begin();
  assert.ok(!first.unit.root.still);
  compare(list, '날아가는 포탑');
  for (let i = 0; i < 5; i++) begin();
  turretGrp.visible = false;
  begin();
  assert.ok(!first.unit.root.still, '포탑을 거두면 다시 적는다');
  delete child.updateMatrix;
  assert.equal(body.updateMatrixWorld, updateMatrixWorld);
  back(list);
  assert.ok([...crowd.kinds].every(({ units }) => units.every(({ root }) => !root.still && !root.grouped)));
});

test('쉬는 잔해의 거리 단계는 매 장 다시 잴 때와 같다', () => {
  const [one] = takeAll(), others = [...made.owner.values()].filter(copy => copy !== one.copy), length = one.spec.size.length ?? 8;
  for (const { made: { root } } of others) root.visible = false;
  wreck(one);
  one.unit.root.position.set(0, 0, 0);
  const eye = view.position, scale = 900, twin = { level: 0, since: undefined, settled: -Infinity };
  const { field } = game, clock = field.clock;
  let looks = 0, steps = 0;
  const { waits } = one.copy;
  one.copy.waits = (...at) => { const answer = waits(...at); if (!answer) looks++; return answer; };
  field.clock = 100;
  for (let i = 0; i < 6; i++) { made.roll(scale); begin(); }
  for (let i = 0; i < 2400; i++) {
    field.clock += 1 / 60;
    eye.set(8 + 120 * Math.abs(Math.sin(i / 190)), 0, 0);
    made.roll(scale); begin();
    // 매 장 재는 옛 방식의 셈.
    const pixels = scale * length / Math.max(1, eye.length());
    if (twin.since !== undefined && field.clock - twin.since >= lodSeconds) { twin.since = undefined; twin.settled = field.clock; }
    if (twin.since === undefined) { const next = unitStage(rules.wreck, twin.level, pixels); if (next !== twin.level && field.clock - twin.settled >= (next > twin.level ? lodSeconds : 1.25)) { twin.level = next; twin.since = field.clock; steps++; } }
    assert.equal(one.copy.level, twin.level, `${i}번째 장`);
    assert.equal(one.copy.blend >= 0, twin.since !== undefined);
  }
  assert.ok(steps >= 6, String(steps));

  assert.ok(looks < 1200, `2400장에 ${looks}번 쟀다`);
  one.copy.waits = waits;
  field.clock = clock;
  back([one, ...others.map(copy => ({ unit: copy.made }))]);
});

test('재는 도구가 단계 고르기를 바꿔 끼우면 쉬는 잔해도 바로 따르고, 되돌리면 게임의 단계로 돌아온다', () => {
  const taken = takeAll(), { field } = game, clock = field.clock, scale = 900, second = () => { for (let i = 0; i < 90; i++) { field.clock += 1 / 60; made.roll(scale); begin(); } };
  taken.forEach((each, i) => { wreck(each); each.unit.root.position.set(12 + i, 0, 0); });
  view.position.set(0, 0, 0);
  field.clock = 200;
  for (let i = 0; i < 4; i++) second();
  const plain = taken.map(({ copy }) => copy.level), drawnLevels = () => {
    const found = new Map();
    for (const { wreck: tiers } of crowd.kinds) tiers.forEach(([list], tier) => { for (let i = 0; i < list.count; i++) found.set(list.place.array[i * 2], tier); });
    return taken.map(({ copy }) => found.get(rowOf(copy).row));
  };
  assert.ok(taken.every(({ unit }) => unit.root.still) && plain.some(level => level < 2));
  // 늘 가장 단순한 단계, 화면에 드는 크기를 절반으로 보는 단계.
  for (const share of [0, .5]) {
    const sees = taken.map(({ copy }) => copy.see);
    taken.forEach(({ copy }, i) => { copy.see = (pixels, time) => sees[i].call(copy, pixels * share, time); });
    second(); second(); second();
    const wanted = taken.map(({ spec, unit }, i) => unitStage(rules.wreck, plain[i], share * scale * (spec.size.length ?? 8) / unit.root.position.length()));
    assert.deepEqual(taken.map(({ copy }) => copy.level), wanted);
    assert.deepEqual(drawnLevels(), wanted);
    assert.ok(taken.every(({ unit }) => unit.root.still), '단계가 바뀌어도 잔해는 쉰다');
    // 게임의 단계로 되돌아온 뒤에는 다시 재지 않고 기다린다.
    taken.forEach(({ copy }, i) => { copy.see = sees[i]; });
    second(); second(); second();
    assert.deepEqual(taken.map(({ copy }) => copy.level), taken.map(({ spec, unit }, i) => unitStage(rules.wreck, wanted[i], scale * (spec.size.length ?? 8) / unit.root.position.length())));
    assert.ok(taken.every(({ copy }) => copy.waits(view.position, scale)));
  }
  field.clock = clock;
  back(taken);
});

test('쏘던 순간에 부서진 적의 포구 불꽃은 잔해에 남지 않는다', () => {
  const taken = takeAll(), flashes = ({ unit }) => [unit.muzzleFlash, unit.mgFlash, unit.coaxFlash].filter(Boolean), lit = taken.filter(each => flashes(each).length);
  assert.ok(lit.length > 10);
  for (const each of lit) { for (const flash of flashes(each)) flash.visible = true; wreck(each); }
  const wrecks = lit.map(({ unit }) => knockOut(unit, 0, .6, 8, 2.2));
  assert.ok(lit.every(each => flashes(each).every(({ visible }) => !visible)));
  for (const each of wrecks) retireHull(each);
  back(taken);
});

test('묶은 잔해가 멈추면 그림자를 사본에 한 번만 얹고, 가라앉기 전과 밀려날 때 되돌린다', () => {
  const taken = takeAll(), list = taken.filter((_, i) => i % 4 === 0), dt = 1 / 30, width = rowTexels * 4;
  for (const { kind, unit } of list) if (kind === 'heavy' || kind === 'light') { unit.root.position.y = 0; unit.root.rotation.set(0, unit.root.rotation.y, 0); }
  for (const each of taken) each.unit.root.visible = list.includes(each);
  unitDraw.rest = true;
  const wrecks = list.map(each => { wreck(each); assets.detachAndFlingTurret(each.unit, undefined, .85); return knockOut(each.unit, each.unit.root.position.y, .6, 8, 2.2); });
  // 그림자 사본에 남아 있는 것: 줄마다 얹을 때의 표 값.
  const copy = new Map(), poses = row => crowd.table.table.slice(row * width + 4, (row + 1) * width).join();
  let gone = 0, now = 0, drawnEach = 0, laidOnce = 0, most = 0;
  const plain = { ...shadows };
  // 상자를 받으면 다음 장에 해가 보는 네모 하나만 지우고 다시 그린다(battle/shadow-patch.js).
  const asked = [], patch = new T.OrthographicCamera(), corner = new T.Vector3(), nook = new T.Frustum(), middle = ({ place: { bounds: b } }) => corner.set(b[0] + b[3], b[1] + b[4], b[2] + b[5]).multiplyScalar(.5);
  const aim = box => {
    const seen = new T.Box3();
    for (let i = 0; i < 8; i++) seen.expandByPoint(corner.set(box[i & 1 ? 3 : 0], box[i & 2 ? 4 : 1], box[i & 4 ? 5 : 2]).applyMatrix4(sun.matrixWorldInverse));
    Object.assign(patch, { left: seen.min.x, right: seen.max.x, bottom: seen.min.y, top: seen.max.y, near: sun.near, far: sun.far });
    patch.matrixAutoUpdate = false; patch.matrix.copy(sun.matrixWorld); patch.matrixWorld.copy(sun.matrixWorld); patch.matrixWorldInverse.copy(sun.matrixWorldInverse);
    patch.updateProjectionMatrix();
    nook.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(patch.projectionMatrix, patch.matrixWorldInverse));
    return patch;
  };
  Object.assign(shadows, { clear(box) { gone++; asked.push(box.slice()); }, lay(mesh) { mesh.geometry.laid = true; } });
  for (let f = 0; f < 340; f++) {
    now += dt; stepWrecks(dt); dropDebris(dt);
    if (f === 150 && wrecks[0].root) wrecks[0].root.position.x += .5;
    begin();
    // 지도를 통째로 다시 그리는 장이 하나 섞인다.
    const redrawn = f === 200, box = redrawn ? undefined : asked.shift();
    if (redrawn) { asked.length = 0; copy.clear(); }
    if (box) { aim(box); for (const each of list) if (nook.containsPoint(middle(rowOf(each.copy)))) copy.delete(rowOf(each.copy).row); }
    shadeWith(sun, redrawn, box && patch);
    const moving = new Set();
    const { near, far, still, newly } = crowd.shades;
    for (const row of [...rowsOf(near), ...rowsOf(far)]) { moving.add(row); drawnEach++; }
    for (const row of rowsOf(still)) copy.set(row, poses(row));
    for (const row of rowsOf(newly)) { assert.ok(newly.meshes[0].geometry.laid); copy.set(row, poses(row)); laidOnce++; }
    for (const each of list) {
      const { row, shown, laid } = rowOf(each.copy);
      if (!shown) continue;
      assert.notEqual(moving.has(row), laid, '움직이는 그림자와 사본 가운데 한쪽에만 있다');
      if (laid) assert.equal(copy.get(row), poses(row), '사본의 그림자는 지금의 자리와 같다');
    }
    // 가라앉는 동안에는 앞서 얹은 그림자가 남아 있지 않다.
    if (!asked.length) for (let i = 0; i < wrecks.length; i++) if (wrecks[i].root === list[i].unit.root && wrecks[i].age > wrecks[i].holdDur) assert.ok(!copy.has(rowOf(list[i].copy).row));
    most = Math.max(most, unitDraw.resting);
  }
  assert.equal(most, list.length, '모든 잔해가 한 번은 쉰다');
  assert.ok(laidOnce <= list.length + 1, `새로 얹은 수 ${laidOnce}`);
  assert.ok(drawnEach < 340 * list.length * .6, `장마다 그린 수 ${drawnEach}`);
  assert.equal(copy.size, 0);
  assert.ok(gone >= list.length, '빠진 잔해마다 제 상자를 지우게 한다');
  Object.assign(shadows, plain);
  unitDraw.rest = false;
  back(taken);
});

test('움직이지 않은 장의 그림자를 건너뛰는 스위치와 함께 켜도 바뀐 장을 놓치지 않는다', () => {
  const list = takeAll(), watch = makeWatch(() => [crowd.table.poses]), sunny = { camera: sun };
  list.forEach(wreck);
  sun.updateProjectionMatrix();
  /** 그림자를 얹어야 하는 장인지. 얹는 장에는 게임처럼 목록을 고른다. */
  const frame = () => { drawn.begin(); const same = watch.rests(sunny, scene); if (!same) shadeWith(sun, false); drawn.end(); return !same; };
  for (let i = 0; i < 6; i++) frame();
  assert.ok(!frame(), '모두 멈춰 있으면 건너뛴다');
  const change = (name, run) => { run(); assert.ok(frame(), name); for (let i = 0; i < 4; i++) frame(); assert.ok(!frame(), `${name} 뒤에는 다시 건너뛴다`); };
  change('밀려남', () => { list[3].unit.root.position.x += .05; });
  change('가라앉음', () => { list[4].unit.root.position.y -= .05; });
  change('사라짐', () => { list[5].unit.root.visible = false; });
  change('다시 나옴', () => { list[5].unit.root.visible = true; });
  back(list);
});

test('끄면 옛 방식으로 돌아가고 아무 일도 하지 않는다', () => {
  const list = takeAll();
  list.forEach(wreck);
  for (let i = 0; i < 5; i++) begin();
  together(false);
  const old = begin(), { version } = crowd.table.poses;
  assert.ok(!old.some(object => object.parent === crowd.group));
  assert.ok(list.every(({ unit }) => !unit.root.still && !unit.root.grouped));
  list[0].unit.root.position.x += 5;
  begin();
  assert.equal(crowd.table.poses.version, version);
  together(true);
  back(list);
});

test('멈춘 잔해만 있으면 표를 다시 올리지 않고, 프레임마다 객체를 만들지 않는다', () => {
  const list = takeAll();
  level(list, 150);
  list.forEach(wreck);
  begin();
  const { version } = crowd.table.poses;
  for (let i = 0; i < 5; i++) begin();
  assert.equal(crowd.table.poses.version, version);
  list[0].unit.root.position.y -= .1;
  begin();
  assert.equal(crowd.table.poses.version, version + 1);

  // 장마다 도는 코드가 만드는 것을 파일별로 센다. 셈하는 도중의 three.js 몫은 세지 않는다. 엔진이 코드를 다시 엮는 동안에는 수가 잠깐 객체가 되므로 세 번까지 재어 가장 작은 값을 본다.
  const turn = count => { for (let i = 0; i < count; i++) { list[i % 32].unit.root.rotation.y += .01; crowd.arrange(camera, shadows); shadeWith(sun, i % 60 === 0); } }, session = new Session();
  session.connect();
  const ask = (name, options) => { let answer; session.post('HeapProfiler.' + name, options, (error, value) => { assert.ifError(error); answer = value; }); return answer; };
  const sizeOf = ({ callFrame, selfSize, children }) => (/\/(?:unit-draw[\w-]*|unit-piece-view|unit-shades|shadow-sight|unit-copy|shown)\.js$/.test(callFrame.url) ? selfSize : 0) + children.reduce((sum, child) => sum + sizeOf(child), 0);
  let own = Infinity;
  for (let round = 0; round < 3 && own >= 1; round++) {
    turn(3000);
    ask('startSampling', { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    turn(2000);
    own = Math.min(own, sizeOf(ask('stopSampling').profile.head) / 2000);
  }
  session.disconnect();
  assert.ok(own < 1, `한 장에 ${own}바이트`);
  back(list);
});
