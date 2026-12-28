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
/** 사본에 게임이 잔해에 입히는 [어두운 강철, 그을린 장갑]을 입힌다. 게임은 이 재질을 보고 잔해의 조건으로 단계를 고른다. */
const charred = ['dark', 'charred'].map(name => new T.MeshStandardMaterial({ name }));
function burn(copy) { copy.prepareWreck([charred]); for (const mesh of [copy.made.body, copy.made.bits]) mesh.material = charred; }
/** 게임의 units.js 에 적힌 `roll` 과 그것이 부르는 `rollCopies` 를 그대로 읽어 돌린다. 식이 바뀌면 시험도 바뀐 식으로 돈다. */
const text = readFileSync(new URL('./battle/units.js', import.meta.url), 'utf8'), body = /\n {4}(roll\(scale\) \{[\s\S]*?\n {4}\}),/.exec(text)[1], copies = /\n(function rollCopies\(owner, crowd, scale\) \{[\s\S]*?\n\})\n/.exec(text)[1];
const field = { clock: 0 }, scale = 1000;

/** 카메라에서 10m 떨어진 적과 잔해 하나씩. `frame(초)` 는 그만큼 지난 뒤 한 장을 그린다. */
function opened(t) {
  const owner = new Map(), acts = new Set(), counted = {}, info = { render: { calls: 0 } };
  const [foe, wreck] = [0, 1].map(i => { const copy = copyOf(unit(), () => {}); copy.renew(); copy.made.root.position.set(10, 0, i); owner.set(copy.made.root, copy); return copy; });
  world.camera.position.set(0, 0, 0); burn(wreck);
  world.crushedWrecks.splice(0, Infinity, { root: wreck.made.root });
  // 묶어 그리는 쪽(unit-draw.js)의 대역. `out` 이면 쉬는 잔해가 화면 밖이라고 답하고, 받은 부름을 차례로 적는다.
  const crowd = { out: false, asked: [], aim(camera) { this.asked.push(camera); }, apart(copy) { this.asked.push(copy); return this.out; } };
  const units = { owner, ...new Function('recycle', 'owner', 'crowd', 'camera', 'field', 'player', copies + '\nreturn {' + body + '}')({ prepareOne() {} }, owner, crowd, world.camera, field) }, plain = units.roll;
  globalThis.__battle = { units, field };
  const before = [foe, wreck].map(copy => copy.see);
  const lods = openLodActs({ renderer: { info }, acts, count: (name, n = 1) => { counted[name] = (counted[name] ?? 0) + n; } });
  t.after(() => { lods.close(); delete globalThis.__battle; });
  const level = copy => { const { levels, object } = gunDetail(copy.made.body); return levels.indexOf(object.geometry); };
  return {
    lods, units, plain, foe, wreck, counted, level, before, crowd,
    /** 화면에 보이는 것 전부. 켜고 끈 뒤에 견준다. */
    look: () => [foe, wreck].map(({ made: { body, bits } }) => [body, bits].map(mesh => { const { levels, other } = gunDetail(mesh); return [levels.indexOf(mesh.geometry), mesh.visible, other.visible, [mesh.material].flat().map(({ uuid }) => uuid).join()]; })),
    put(copy, away) { copy.made.root.position.set(away, 0, 0); },
    set(...names) { acts.clear(); for (const name of names) acts.add(name); lods.changed(); },
    eye(height) { world.camera.position.set(0, height, 0); },
    frame(seconds = .016, calls = 100) { field.clock += seconds; units.roll(scale); lods.frame(); info.render.calls = calls + (gunDetail(foe.made.body).other.visible ? 4 : 0); lods.drawn(); },
  };
}

test('게임은 카메라에서 본 크기로 단계를 고른다. 줌을 밀면 가장 단순하게, 당기면 가장 자세하게 그린다', t => {
  const at = opened(t), settle = () => { for (let i = 0; i < 8; i++) at.frame(.3); };
  // 길이 9m 를 10m 앞에서 보면 900화소다. 높이 30m 에서는 285화소, 40m 에서는 218화소, 185m 에서는 49화소다. 산 적은 541과 181화소, 잔해는 700과 280화소에서 바뀐다.
  for (const [height, foe, wreck] of [[0, 0, 0], [30, 1, 1], [40, 1, 2], [185, 2, 2], [26, 1, 1], [4, 0, 0]]) {
    at.eye(height); settle();
    assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [foe, wreck], `높이 ${height}m`);
  }
  assert.deepEqual([at.foe.made.body.visible, at.foe.made.bits.visible, gunDetail(at.foe.made.body).other.visible], [true, true, false]);
});
test('쉬는 잔해만 화면 밖인지 묻고, 카메라는 한 장에 한 번 맞춘다. 화면 밖이면 자세한 모형을 미루고 들어온 장에 바로 바꾼다', t => {
  const at = opened(t), { foe, wreck, crowd } = at;
  burn(foe); at.eye(40); for (let i = 0; i < 4; i++) at.frame(2);
  assert.deepEqual([foe.level, wreck.level, crowd.asked.length], [2, 2, 0], '움직이는 잔해는 묻지 않는다');
  foe.made.root.still = wreck.made.root.still = crowd.out = true;
  const asks = () => crowd.asked.splice(0).map(each => [world.camera, foe, wreck].indexOf(each));
  at.eye(4);
  for (let i = 0; i < 2; i++) { at.frame(2); assert.deepEqual([asks(), foe.level, wreck.level], [[0, 1, 2], 2, 2]); }
  crowd.out = false; at.frame();
  assert.deepEqual([asks(), foe.level, wreck.level, foe.blend, wreck.blend], [[0, 1, 2], 0, 0, -1, -1]);
  at.frame(2); assert.deepEqual(asks(), [], '카메라가 그대로면 다시 재지 않는다');
});
test('그림판이 준비된 사본만 79화소(잔해는 93화소) 아래에서 모형을 끄고, 0.25초 동안 앞 모형을 점묘로 지운다', t => {
  const at = opened(t), { foe, wreck } = at, other = gunDetail(foe.made.body).other;
  foe.carded = true;
  at.eye(60); for (let i = 0; i < 4; i++) at.frame(2);
  assert.deepEqual([foe.level, wreck.level, foe.made.body.visible], [2, 2, true], '148화소는 모형으로 그린다');
  at.eye(185); at.frame(2); at.frame(.1);
  assert.deepEqual([foe.level, foe.prior, foe.blend > 0 && foe.blend < 1, foe.made.body.visible, other.visible, other.geometry === gunDetail(foe.made.body).levels[2]], [3, 2, true, false, true, true]);
  assert.deepEqual([wreck.level, wreck.blend, wreck.made.body.visible], [2, -1, true], '그림판이 없으면 가장 단순한 모형에 머문다');
  at.frame(.3);
  assert.deepEqual([foe.level, foe.blend, foe.made.body.visible, other.visible], [3, -1, false, false]);
  at.eye(60); for (let i = 0; i < 4; i++) at.frame(2);
  assert.deepEqual([foe.level, foe.made.body.visible, other.visible], [2, true, false]);
  wreck.carded = true; at.eye(112); at.frame(2); at.frame(.3);
  assert.deepEqual([foe.level, wreck.level, wreck.made.body.visible], [2, 3, false], '80화소는 잔해만 그림판이다');
});
test('게임이 이미 고른 단계와 같으면 바뀐 것으로 세지 않는다', t => {
  const at = opened(t);
  at.eye(185); at.frame(2); at.frame(2); at.set('foeLowest', 'wreckLowest'); at.frame();
  assert.deepEqual(at.counted, {});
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
  // 길이 9m 라 게임은 잔해의 단계를 12.9m 와 32.1m 언저리에서 바꾼다.
  const at = opened(t), seen = {};
  for (const away of [5, 10, 14.5, 25, 70]) {
    at.set(); at.put(at.wreck, away); for (let i = 0; i < 4; i++) at.frame(2);
    const own = at.level(at.wreck), before = at.counted.wreckHalf ?? 0;
    at.set('wreckHalf'); at.frame();
    seen[away] = [own, at.level(at.wreck), (at.counted.wreckHalf ?? 0) - before];
  }
  assert.deepEqual(seen, { 5: [0, 0, 0], 10: [0, 1, 1], 14.5: [1, 1, 0], 25: [1, 2, 1], 70: [2, 2, 0] });
});
test('문턱 언저리에 서 있던 적도 끄면 켜기 전의 단계로 돌아온다', t => {
  // 산 적의 17m, 잔해의 13m 는 가까이에서 멀어졌으면 가장 자세한 단계, 멀리서 다가왔으면 가운데 단계인 거리다.
  for (const [kind, edge, names] of [['foe', 17, ['foeLowest', 'foeHalf']], ['wreck', 13, ['wreckLowest', 'wreckHalf']]]) for (const [from, level] of [[10, 0], [60, 1]]) {
    const at = opened(t), copy = at[kind];
    for (const away of [from, edge]) { at.put(copy, away); for (let i = 0; i < 4; i++) at.frame(2); }
    assert.equal(at.level(copy), level);
    for (const name of names) { at.set(name); at.frame(); at.set(); assert.equal(at.level(copy), level, name); at.frame(); assert.deepEqual([at.level(copy), gunDetail(copy.made.body).other.visible], [level, false], name + ': 끈 뒤에 다시 바뀌지 않는다'); }
    at.lods.close();
  }
});
test('전투가 멈춰 걸음이 오지 않아도 켜고 끈 장에 바로 바뀌고, 점묘에 걸려 두 벌로 남지 않는다', t => {
  const at = opened(t); at.frame(2); at.frame(2); at.lods.told();
  const plain = at.look(), still = () => { at.lods.frame(); at.lods.drawn(); };
  at.set('wreckLowest'); still(); still();
  assert.deepEqual([at.level(at.wreck), at.lods.told().twice.frames], [2, 0]);
  at.set('foeLowest', 'wreckHalf'); still();
  assert.deepEqual([at.level(at.foe), at.level(at.wreck)], [2, 1]);
  at.set(); still(); assert.deepEqual([at.look(), at.lods.told().twice.frames], [plain, 0]);
});
test('도는 동안 부서진 적과 새로 나온 적도 지금 켠 스위치를 따른다', t => {
  const at = opened(t); at.frame(2); at.frame(2);
  at.set('foeLowest'); at.frame(2);
  world.crushedWrecks.push({ root: at.foe.made.root }); burn(at.foe);
  for (let i = 0; i < 4; i++) at.frame(1);
  assert.equal(at.level(at.foe), 0, '부서지면 살아 있는 적의 스위치에서 벗어난다');
  const fresh = copyOf(unit(), () => {}); fresh.renew(); fresh.made.root.position.set(10, 0, 3); at.units.owner.set(fresh.made.root, fresh); at.frame();
  assert.deepEqual([at.level(fresh), gunDetail(fresh.made.body).other.visible], [2, false], '나온 장부터 가장 단순하다');
  const see = fresh.see; at.units.owner.delete(fresh.made.root); at.frame(); assert.notEqual(fresh.see, see, '거둔 사본에는 남기지 않는다');
});
test('줌을 밀 때 한꺼번에 바뀐 수와, 두 벌로 그린 장과 그때의 드로우콜을 센다', t => {
  const at = opened(t);
  at.eye(9); at.frame(2); at.frame(2); at.lods.told();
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
  const lods = openLodActs({ renderer: { info: { render: { calls: 0 } } }, acts: new Set(['foeHalf']), count: assert.fail });
  lods.changed(); lods.frame(); lods.drawn();
  assert.deepEqual([lods.has('foeHalf'), lods.has('shadow')], [false, undefined]);
  lods.close();
});
test('units.model 은 게임의 그림판을 가장 단순한 모형으로 바꾸고, 끄면 그림판으로 돌아온다', t => {
  const at = opened(t), { foe, wreck } = at;
  assert.equal(at.lods.has('unitModel'), false, '그림판이 준비되지 않은 판에는 없는 일이다');
  foe.carded = wreck.carded = true;
  assert.equal(at.lods.has('unitModel'), true);
  at.eye(185); at.frame(2); at.frame(2);
  assert.deepEqual([foe.level, wreck.level], [3, 3]);
  at.set('unitModel'); at.frame(); at.frame();
  assert.deepEqual([foe.level, wreck.level, foe.blend, foe.made.body.visible, at.counted.unitModel], [2, 2, -1, true, 4]);
  assert.deepEqual([foe.see, wreck.see], at.before, '멈춘 잔해를 건너뛰는 게임의 셈이 그대로 돈다'); assert.equal(at.lods.has('unitModel'), true, '켠 동안에도 있는 일이다');
  at.eye(30); at.frame(2); at.frame(2);
  assert.deepEqual([foe.level, at.counted.unitModel], [1, 4], '가까이서는 바꿀 그림판이 없다');
  at.eye(185); at.frame(2); at.frame(2); at.set(); at.frame();
  assert.deepEqual([foe.carded, wreck.carded, foe.level, wreck.level], [true, true, 3, 3]);
  at.set('unitModel'); at.lods.close(); assert.deepEqual([foe.carded, wreck.carded], [true, true]);
});
test('그림판이 있는 사본에서도 스위치를 끈 뒤 게임이 곧바로 단계를 고른다', t => {
  for (const name of ['foeLowest', 'foeHalf']) {
    const at = opened(t), { foe } = at; foe.carded = true;
    at.eye(185); at.frame(2); at.frame(2); at.set(name); at.frame(); at.set(); at.frame();
    assert.equal(foe.level, 3, name);
    at.eye(9); for (let i = 0; i < 8; i++) at.frame(.4);
    assert.equal(foe.level, 0, name + ': 3초 안에 가까운 모형으로 바뀐다');
    at.lods.close();
  }
});
