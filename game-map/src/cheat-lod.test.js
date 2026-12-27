// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { copyOf, gunDetail, levelsOf } from './battle/unit-copy.js';

const world = globalThis.lodWorld = { crushedWrecks: [], tankRoot: new T.Group(), camera: new T.PerspectiveCamera(), scene: new T.Group(), enemyGroup: new T.Group(), fleet: { heavy: [{ id: 'one' }], jet: [{ id: 'two' }] },
  applyScorchedWreckMaterials({ kind, root }) { root.traverse(mesh => { if (mesh.isMesh) mesh.material = burnt[kind] ??= new T.MeshStandardMaterial({ name: 'burnt ' + kind }); }); } }, burnt = {};
const stubs = { '/enemies/assets.js': ['crushedWrecks', 'enemyGroup', 'applyScorchedWreckMaterials'], '/units/index.js': ['fleet'], '/escort/mesh.js': ['escortMoves'], '/tank/hull.js': ['tankRoot'], '/battle/scene.js': ['camera', 'scene'] };
const hook = registerHooks({ resolve(id, context, next) {
  const end = /\/cheat\/gate\/(?:lod-acts|cards|unit-cards|escort-acts|solid-order)\.js$/.test(context.parentURL) && Object.keys(stubs).find(each => id.endsWith(each));
  return end ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[end].map(name => `export const ${name} = globalThis.lodWorld.${name};`).join('')) } : next(id, context);
} });
const { openLodActs } = await import('./cheat/gate/lod-acts.js').finally(() => hook.deregister());

/** 단계가 셋인 차체와, 가까울 때만 있는 잔부품을 가진 유닛 하나. */
function unit() {
  const root = new T.Group(), fill = new T.Mesh(), body = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial()), bits = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  levelsOf.set(body, [body.geometry, new T.BoxGeometry(), new T.BoxGeometry()]);
  levelsOf.set(bits, [bits.geometry, null, null]);
  root.add(body, bits, fill);
  return { spec: { id: 'one', size: { length: 9 } }, root, fill, fillMat: fill.material, body, bits };
}
/** 게임의 units.js 에 적힌 `roll` 을 그대로 읽어 돌린다. 식이 바뀌면 시험도 바뀐 식으로 돈다. */
const text = readFileSync(new URL('./battle/units.js', import.meta.url), 'utf8'), body = /\n {4}(roll\(scale\) \{[\s\S]*?\n {4}\}),/.exec(text)[1];
const field = { clock: 0 }, scale = 1000;

/** 전차에서 20m 떨어진 적과 잔해 하나씩. `frame(초)` 는 그만큼 지난 뒤 한 장을 그린다. */
function opened(t) {
  const owner = new Map(), acts = new Set(), counted = {}, info = { render: { calls: 0 } };
  const [foe, wreck] = [0, 1].map(i => { const copy = copyOf(unit(), () => {}); copy.renew(); copy.made.root.position.set(20, 0, i); owner.set(copy.made.root, copy); return copy; });
  world.tankRoot.position.set(0, 0, 0); world.camera.position.set(0, 9, 0);
  world.crushedWrecks.splice(0, Infinity, { root: wreck.made.root });
  const units = { owner, ...new Function('recycle', 'owner', 'tankRoot', 'field', 'return {' + body + '}')({ prepareOne() {} }, owner, world.tankRoot, field) }, plain = units.roll;
  globalThis.__battle = { units, field };
  const before = [foe, wreck].map(copy => copy.see);
  const lods = openLodActs({ renderer: { info }, acts, count: (name, n = 1) => { counted[name] = (counted[name] ?? 0) + n; } });
  t.after(() => { lods.close(); delete globalThis.__battle; });
  const level = copy => { const { levels, object } = gunDetail(copy.made.body); return levels.indexOf(object.geometry); };
  return {
    lods, units, plain, foe, wreck, counted, level, before,
    /** 화면에 보이는 것 전부. 켜고 끈 뒤에 견준다. */
    look: () => [foe, wreck].map(({ made: { body, bits } }) => [body, bits].map(mesh => { const { levels, other } = gunDetail(mesh); return [levels.indexOf(mesh.geometry), mesh.visible, other.visible, mesh.material.uuid]; })),
    put(copy, away) { copy.made.root.position.set(away, 0, 0); },
    set(...names) { acts.clear(); for (const name of names) acts.add(name); lods.changed(); },
    eye(height) { world.camera.position.set(0, height, 0); },
    frame(seconds = .016, calls = 100) { field.clock += seconds; units.roll(scale); lods.frame(); info.render.calls = calls + (gunDetail(foe.made.body).other.visible ? 4 : 0); lods.drawn(); },
  };
}

test('카메라가 멀면 가장 단순한 단계, 9m 까지 당기면 가장 자세한 단계이고, 끄면 게임이 고르던 단계다', t => {
  const at = opened(t), settle = () => { for (let i = 0; i < 8; i++) at.frame(.3); };
  at.eye(185); settle();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [0, 0], '게임은 전차에서 20m 라 가장 자세한 모형을 그린다');
  at.set('unitEye'); settle();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [2, 2]);
  assert.ok(at.counted.unitEye > 0);
  assert.deepEqual(world.tankRoot.position.toArray(), [0, 0, 0], '전차의 자리는 그대로다');
  at.eye(9); settle();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [0, 0]);
  at.eye(100); settle();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [1, 1], '문턱은 게임의 240화소와 80화소다');
  at.set(); settle();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [0, 0]);
  assert.deepEqual([at.foe.made.body.visible, at.foe.made.bits.visible, gunDetail(at.foe.made.body).other.visible], [true, true, false]);
});
test('전차와 카메라가 같은 단계를 고르면 바뀐 것으로 세지 않는다', t => {
  const at = opened(t);
  at.eye(9); at.set('unitEye'); at.frame();
  assert.equal(at.counted.unitEye, undefined);
});
test('잔해만, 또는 살아 있는 적만 가장 단순한 단계로 그리고, 끄면 그 장에 처음 모습으로 돌아온다', t => {
  const at = opened(t); at.frame(2); at.frame(2);
  const plain = at.look();
  at.set('wreckLowest'); at.frame();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck), at.wreck.made.bits.visible, at.counted], [0, 2, false, { wreckLowest: 1 }]);
  assert.deepEqual(at.look()[0], plain[0], '살아 있는 적은 그대로다');
  at.set(); assert.deepEqual(at.look(), plain); at.frame(); assert.deepEqual(at.look(), plain);
  at.set('foeLowest'); at.frame();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck), at.counted.foeLowest], [2, 0, 1]);
  for (let i = 0; i < 6; i++) at.frame(1);
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [2, 0], '시간이 지나도 그대로다');
  at.set(); assert.deepEqual(at.look(), plain);
  assert.deepEqual([at.foe.see, at.wreck.see], at.before, '게임의 함수도 그대로다');
  at.lods.close(); assert.equal(at.units.roll, at.plain);
});
test('절반은 단계가 바뀌는 거리를 절반으로 당기고, 같은 단계를 고르는 것은 세지 않는다', t => {
  // 길이 9m 라 게임은 37.5m 와 112.5m 언저리에서 단계를 바꾼다.
  const at = opened(t), seen = {};
  for (const away of [10, 25, 50, 70, 130]) {
    at.set(); at.put(at.wreck, away); for (let i = 0; i < 4; i++) at.frame(2);
    const own = at.level(at.wreck), before = at.counted.wreckHalf ?? 0;
    at.set('wreckHalf'); at.frame();
    seen[away] = [own, at.level(at.wreck), (at.counted.wreckHalf ?? 0) - before];
  }
  assert.deepEqual(seen, { 10: [0, 0, 0], 25: [0, 1, 1], 50: [1, 1, 0], 70: [1, 2, 1], 130: [2, 2, 0] });
});
test('문턱 언저리에 서 있던 적도 끄면 켜기 전의 단계로 돌아온다', t => {
  // 39m 는 가까이에서 멀어졌으면 가장 자세한 단계, 멀리서 다가왔으면 가운데 단계인 거리다.
  for (const [from, level] of [[10, 0], [60, 1]]) {
    const at = opened(t);
    for (const away of [from, 39]) { at.put(at.foe, away); for (let i = 0; i < 4; i++) at.frame(2); }
    assert.equal(at.level(at.foe), level);
    for (const name of ['foeLowest', 'foeHalf', 'unitEye']) { at.set(name); at.frame(); at.set(); at.frame(); assert.equal(at.level(at.foe), level, name); }
    at.lods.close();
  }
});
test('전투가 멈춰 걸음이 오지 않아도 켜고 끈 장에 바로 바뀌고, 점묘에 걸려 두 벌로 남지 않는다', t => {
  const at = opened(t); at.frame(2); at.frame(2); at.lods.told();
  const plain = at.look(), still = () => { at.lods.frame(); at.lods.drawn(); };
  at.set('wreckLowest'); still(); still();
  assert.deepEqual([at.level(at.wreck), at.lods.told().twice.frames], [2, 0]);
  at.eye(185); at.set('unitEye'); still();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [2, 2]);
  at.set(); still(); assert.deepEqual([at.look(), at.lods.told().twice.frames], [plain, 0]);
});
test('도는 동안 부서진 적과 새로 나온 적도 지금 켠 스위치를 따른다', t => {
  const at = opened(t); at.frame(2); at.frame(2);
  at.set('foeLowest'); at.frame(2);
  world.crushedWrecks.push({ root: at.foe.made.root });
  for (let i = 0; i < 4; i++) at.frame(1);
  assert.equal(at.level(at.foe), 0, '부서지면 살아 있는 적의 스위치에서 벗어난다');
  const fresh = copyOf(unit(), () => {}); fresh.renew(); fresh.made.root.position.set(20, 0, 3); at.units.owner.set(fresh.made.root, fresh); at.frame();
  assert.deepEqual([at.level(fresh), gunDetail(fresh.made.body).other.visible], [2, false], '나온 장부터 가장 단순하다');
  const see = fresh.see; at.units.owner.delete(fresh.made.root); at.frame(); assert.notEqual(fresh.see, see, '거둔 사본에는 남기지 않는다');
});
test('줌을 밀 때 한꺼번에 바뀐 수와, 두 벌로 그린 장과 그때의 드로우콜을 센다', t => {
  const at = opened(t);
  at.eye(9); at.set('unitEye'); at.frame(2); at.frame(2); at.lods.told();
  at.eye(185);
  at.frame(2); at.frame(.1); at.frame(.1); at.frame(.1); at.frame(.1);
  const told = at.lods.told();
  assert.deepEqual(told.changed, { enemies: 1, wrecks: 1 });
  // 유닛마다 차체와 잔부품의 앞 단계가 남아 있다. 0.25초 동안의 세 장이다.
  assert.deepEqual(told.twice, { frames: 3, meshes: 4, most: 4, calls: 104, callsMost: 104 });
  assert.deepEqual(told.plain, { frames: 2, calls: 100 });
  assert.deepEqual(told.levels, { enemies: [0, 0, 1], wrecks: [0, 0, 1] });
  assert.deepEqual(at.lods.told().changed, { enemies: 0, wrecks: 0 }, '읽으면 새로 센다');
});
test('적의 사본을 볼 수 없는 판에서는 없다고 답하고 아무것도 건드리지 않는다', () => {
  const lods = openLodActs({ renderer: { info: { render: { calls: 0 } } }, acts: new Set(['unitEye']), count: assert.fail });
  lods.changed(); lods.frame(); lods.drawn();
  assert.deepEqual([lods.has('unitEye'), lods.has('shadow')], [false, undefined]);
  lods.close();
});
