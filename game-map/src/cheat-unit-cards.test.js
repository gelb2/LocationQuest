// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { copyOf, gunDetail, levelsOf } from './battle/unit-copy.js';

const burnt = { heavy: new T.MeshStandardMaterial({ name: 'burnt heavy' }), air: new T.MeshStandardMaterial({ name: 'burnt air' }) };
const world = globalThis.cardWorld = {
  crushedWrecks: [], tankRoot: new T.Group(), camera: new T.PerspectiveCamera(), scene: new T.Group(), enemyGroup: new T.Group(), fleet: { heavy: [{ id: 'tank' }], jet: [{ id: 'plane' }] },
  applyScorchedWreckMaterials({ kind, root }) { root.traverse(mesh => { if (mesh.isMesh) mesh.material = burnt[kind]; }); },
};
world.scene.add(world.enemyGroup);
const stubs = { '/enemies/assets.js': ['crushedWrecks', 'enemyGroup', 'applyScorchedWreckMaterials'], '/units/index.js': ['fleet'], '/escort/mesh.js': ['escortMoves'], '/tank/hull.js': ['tankRoot'], '/battle/scene.js': ['camera', 'scene'] };
const hook = registerHooks({ resolve(id, context, next) {
  const end = /\/cheat\/gate\/(?:lod-acts|cards|unit-cards|escort-acts|solid-order)\.js$/.test(context.parentURL) && Object.keys(stubs).find(each => id.endsWith(each));
  return end ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[end].map(name => `export const ${name} = globalThis.cardWorld.${name};`).join('')) } : next(id, context);
} });
const edge = 80, [{ openLodActs }, { eyeOf, face }] = await Promise.all([import('./cheat/gate/lod-acts.js'), import('./cheat/gate/cards.js')]).finally(() => hook.deregister());

const stepped = (material, ...size) => { const mesh = new T.Mesh(new T.BoxGeometry(...size), material); levelsOf.set(mesh, [mesh.geometry, new T.BoxGeometry(...size), new T.BoxGeometry(...size)]); return mesh; };
/** 몸체, 따로 도는 포탑, 바퀴(인스턴스), 체력 막대를 가진 기종 하나. `turret` 이 없으면 비행기다. */
function kindOf(id, long, turret = true) {
  const paint = new T.MeshStandardMaterial({ name: 'Fused ' + id }), root = new T.Group(), body = stepped(paint, 3, 1, long), fill = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial()), unit = { spec: { id, size: { length: long } }, root, fill, fillMat: fill.material, body };
  body.position.y = 1; root.add(body, fill);
  if (turret) { unit.turretGrp = new T.Group(); unit.turretGrp.position.set(0, 2, 0); unit.gun = stepped(paint, 1, 1, 4); unit.gun.position.z = 1; unit.turretGrp.add(unit.gun); root.add(unit.turretGrp); }
  const gear = new T.InstancedMesh(new T.BoxGeometry(), paint, 1); gear.setMatrixAt(0, new T.Matrix4()); levelsOf.set(gear, [gear.geometry, null, null]); root.add(gear); unit.gear = gear;
  return unit;
}
/** 메시를 그대로 견주면 어긋났을 때 장면 전체를 적느라 끝나지 않는다. 이름표로 견준다. */
const ids = list => list.map(({ uuid }) => uuid);
/** 그린 것과 그때의 상태를 적는 렌더러. */
function drawer() {
  const log = [], state = { target: 'screen', colour: new T.Color('#123456'), alpha: 1 }, shade = () => {}, send = () => {};
  return {
    log, state, shade, send, info: { render: { calls: 7, triangles: 8, points: 9, lines: 10 } }, autoClear: true, shadowMap: { render: shade }, renderBufferDirect: send,
    getRenderTarget: () => state.target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget(target) { state.target = target; },
    getClearColor: out => out.copy(state.colour), getClearAlpha: () => state.alpha, setClearColor(colour, alpha) { state.colour = new T.Color(colour); state.alpha = alpha; }, clear() {},
    render(scene, lens) { this.info.render.calls++; log.push({ target: state.target, at: state.target.viewport.toArray(), lens: lens.position.clone(), quiet: this.shadowMap.render !== shade, lights: scene.children.filter(each => each.isLight).length,
      meshes: scene.children.filter(each => each.isMesh).map(({ geometry, material, name, matrixWorld }) => ({ geometry, material, name, at: matrixWorld.toArray() })) }); },
  };
}
function opened(t) {
  const field = { clock: 0 }, owner = new Map(), acts = new Set(), counted = {}, renderer = drawer(), map = new T.Scene(), kinds = [kindOf('tank', 9), kindOf('plane', 15, false)];
  map.add(new T.DirectionalLight(), new T.HemisphereLight());
  world.enemyGroup.clear(); world.crushedWrecks.length = 0; world.tankRoot.position.set(0, 0, 0); world.camera.position.set(0, 0, 0);
  const make = (unit, x) => { const copy = copyOf(unit, () => {}); copy.renew(); copy.made.root.position.set(x, 0, 0); copy.made.root.updateMatrixWorld(true); world.enemyGroup.add(copy.made.root); return copy; };
  const tank = make(kinds[0], 200), wreck = make(kinds[0], 210), plane = make(kinds[1], 300);
  // 창고에 숨겨 둔 사본. 그림은 여기서 찍는다.
  for (const unit of kinds) make(unit, 0).made.root.visible = false;
  for (const copy of [tank, wreck, plane]) owner.set(copy.made.root, copy);
  // 게임은 부서지기 전에 잔해의 재질을 준비해 두고, 부서질 때 갈아 끼운다.
  wreck.prepareWreck([burnt.heavy]); world.applyScorchedWreckMaterials({ kind: 'heavy', root: wreck.made.root });
  world.crushedWrecks.push({ root: wreck.made.root });
  globalThis.__battle = { field, units: { owner, roll(scale) { for (const copy of owner.values()) copy.see(scale * copy.made.spec.size.length / copy.made.root.position.length(), field.clock); } } };
  const lods = openLodActs({ renderer, acts, root: () => map, count: (name, n = 1) => { counted[name] = (counted[name] ?? 0) + n; } });
  t.after(() => { lods.close(); delete globalThis.__battle; });
  return {
    lods, renderer, tank, wreck, plane, counted, kinds,
    set(...names) { acts.clear(); for (const name of names) acts.add(name); lods.changed(); },
    /** 한 장. 게임처럼 보이는 메시의 목록을 새로 만들어 준다. */
    frame() {
      field.clock += 2; globalThis.__battle.units.roll(1000);
      const list = []; world.enemyGroup.traverseVisible(object => { if (object.isMesh) list.push(object); });
      const before = [...list]; lods.frame(list); return { list, before, gone: before.filter(mesh => !list.includes(mesh)), cards: list.filter(mesh => !before.includes(mesh)) };
    },
  };
}

test('어느 쪽에서 보아도 그 방향에서 찍은 칸을 고르고, 판에 붙인 점이 실제 점과 화면에서 겹친다', () => {
  const place = new T.Matrix4().compose(new T.Vector3(40, 3, -20), new T.Quaternion().setFromEuler(new T.Euler(.2, 1.1, -.15)), new T.Vector3(1.1, 1.1, 1.1)), centre = new T.Vector3(.3, 1.2, -.4), reach = 5, out = new T.Matrix4();
  const lens = new T.OrthographicCamera();
  for (let index = 0; index < 24; index++) {
    const eye = eyeOf(index).multiplyScalar(90).add(centre).applyMatrix4(place);
    assert.equal(face(out, place, centre, reach, eye), index);
    lens.position.copy(eyeOf(index)).multiplyScalar(15).add(centre); lens.lookAt(centre); lens.updateMatrixWorld();
    for (const [u, v] of [[0, 0], [.7, .2], [-.5, .8], [.1, -.9]]) {
      // 사진의 (u, v) 자리에 찍힌 점.
      const real = new T.Vector3(u * reach, v * reach, -15).applyMatrix4(lens.matrixWorld).applyMatrix4(place).sub(eye).normalize(), card = new T.Vector3(u, v, 0).applyMatrix4(out).sub(eye).normalize();
      assert.ok(real.angleTo(card) < 1e-6, `${index} ${u} ${v}`);
    }
  }
  const above = new T.Vector3(0, 60, 0).add(centre).applyMatrix4(place);
  assert.equal(Math.floor(face(out, place, centre, reach, above) / 8), 2); assert.ok(out.elements.every(Number.isFinite), '바로 위에서도 판이 선다');
});
test('그림은 켜기 전에 기종마다 한 번만 찍고, 렌더러와 원래 재질은 처음 상태로 돌아온다', t => {
  const at = opened(t), { renderer, kinds } = at, { renderBufferDirect } = renderer, paints = kinds.map(({ body }) => body.material);
  at.lods.ready(new Set(['wreckCard'])); at.lods.ready(new Set(['wreckCard']));
  const strips = renderer.log.filter(({ meshes }) => meshes.some(({ material }) => Object.values(burnt).includes(material)));
  assert.equal(strips.length, 3 * 24, '탱크의 몸체와 포탑, 비행기를 스물네 방향에서 찍는다');
  assert.deepEqual([...new Set(strips.map(({ meshes }) => meshes[0].material.name))], ['burnt heavy', 'burnt air']);
  assert.ok(strips.every(({ quiet, lights }) => quiet && lights === 2), '본 화면의 빛을 쓰고 그림자 지도는 다시 그리지 않는다');
  assert.equal(new Set(strips.slice(0, 24).map(each => each.at.join())).size, 24, '방향마다 다른 칸이다');
  assert.ok(strips.every(({ meshes }) => meshes.every(({ at: place }) => place[12] > 3900)), '서 있는 그림자 밖에서 찍는다');
  assert.deepEqual([renderer.state.target, renderer.state.colour.getHexString(), renderer.state.alpha, renderer.autoClear, renderer.shadowMap.render === renderer.shade, renderer.renderBufferDirect === renderBufferDirect], ['screen', '123456', 1, true, true, true]);
  assert.deepEqual(renderer.info.render, { calls: 7, triangles: 8, points: 9, lines: 10 }, '찍은 드로우콜은 세지 않는다');
  assert.deepEqual(ids(kinds.map(({ body }) => body.material)), ids(paints));
  assert.deepEqual([at.tank, at.plane].map(({ made: { body } }) => body.material.name), ['Fused tank', 'Fused plane']);
});
test('멀리 있는 잔해만 그림 한 묶음으로 바꾸고, 끄면 다음 장부터 처음 목록 그대로다', t => {
  const at = opened(t); at.frame(); at.frame(); // 처음 고르는 단계의 점묘가 끝난 뒤부터 본다.
  const plain = at.frame();
  assert.deepEqual(ids([...plain.gone, ...plain.cards]), []);
  at.set('wreckCard');
  const { gone, cards: [card], cards } = at.frame(), { body, gun, fill } = at.wreck.made;
  assert.equal(cards.length, 1); assert.equal(card.count, 2, '몸체와 포탑이다');
  assert.deepEqual(ids(gone).sort(), ids([body, gun]).sort()); assert.ok(!gone.includes(fill), '체력 막대는 남는다');
  assert.equal(at.counted.wreckCard, 1);
  assert.ok(new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(card.instanceMatrix.array)).distanceTo(at.wreck.made.root.position) < 12);
  // 포탑이 떨어져 나가 다른 곳에 있으면 그림도 그 자리에 선다.
  at.wreck.made.turretGrp.matrixWorldAutoUpdate = false; at.wreck.made.turretGrp.matrixWorld.makeTranslation(180, 0, 30); at.frame();
  assert.ok(new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(card.instanceMatrix.array, 16)).distanceTo(new T.Vector3(180, 0, 30)) < 6);
  at.wreck.made.turretGrp.visible = false; assert.equal(at.frame().cards[0].count, 1, '사라진 포탑은 그리지 않는다');
  at.wreck.made.turretGrp.visible = true;
  at.set(); const after = at.frame(); assert.deepEqual(ids([...after.gone, ...after.cards]), []); assert.deepEqual(ids(after.list), ids(plain.list));
});
test('카메라에서 가까우면 모형으로 두고, 문턱 언저리에서 오락가락하지 않는다', t => {
  const at = opened(t), far = 9000 / edge, taken = away => { at.tank.made.root.position.set(away, 0, 0); at.tank.made.root.updateMatrixWorld(true); return at.frame().gone.includes(at.tank.made.body); };
  at.set('foeCard');
  assert.deepEqual([far * .9, far * 1.05, far * 1.1, far * 1.05, far * .95, far * .9].map(taken), [false, false, true, true, true, false]);
  assert.ok(at.frame().gone.includes(at.plane.made.body)); assert.ok(!at.frame().gone.includes(at.wreck.made.body));
  // 게임은 전차에서 잰 거리로 단계를 고르지만 그림은 보는 자리에서 잰다.
  world.camera.position.set(290, 0, 0); assert.ok(!at.frame().gone.includes(at.plane.made.body));
  const { cards, levels } = at.lods.told(); assert.ok(cards.enemies > 0 && cards.wrecks === 0 && cards.without === 0 && levels.enemies.some(Boolean));
});
test('찍어 둔 그림이 없는 기종은 모형으로 그리고 따로 센다', t => {
  const at = opened(t); at.lods.ready(new Set(['foeCard']));
  const unit = kindOf('tank', 9), late = copyOf(unit, () => {}); late.renew(); late.made.root.position.set(250, 0, 0); late.made.root.updateMatrixWorld(true); world.enemyGroup.add(late.made.root); globalThis.__battle.units.owner.set(late.made.root, late);
  at.set('foeCard'); assert.ok(!at.frame().gone.includes(late.made.body));
  assert.equal(at.lods.told().cards.without, 1);
});
test('닫으면 그림과 묶음을 모두 버린다', t => {
  const at = opened(t); at.set('wreckCard'); const [card] = at.frame().cards; let gone = 0;
  for (const each of [card, card.geometry, card.material]) each.addEventListener('dispose', () => gone++);
  at.lods.close(); assert.equal(gone, 3); assert.ok(card.parent === null);
  assert.equal(gunDetail(at.wreck.made.body).other.visible, false);
});
