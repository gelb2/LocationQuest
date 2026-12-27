// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해) · [호위전차](../../design/BATTLE-CANON.md#호위전차)
// 게임이 만든 호위전차 네 대로, 궤도판과 그림 한 장을 켜고 끈 뒤 그리는 수와 단계가 처음과 같은지 본다.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { camera, drawn, scene } = await import('./battle/scene.js'), { openEscort } = await import('./battle/escort.js'), { openCards } = await import('./cheat/gate/cards.js'), { openEscortActs } = await import('./cheat/gate/escort-acts.js');
const gone = [], escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime: { defer: run => gone.push(run) } }), { draw, tanks } = escort, plain = draw.sync, scale = 900;
scene.draw(draw.group);
after(() => { for (const run of gone.reverse()) run(); });
const part = name => draw.meshes.find(mesh => mesh.name === 'Escort ' + name), table = () => part('body').material, plates = tanks[0].shoes.length;

/** `far` 는 기체마다 카메라에서의 거리(m)다. 80화소는 90m, 240화소는 30m 다. */
function opened(t, far) {
  const acts = new Set(), counted = {}, map = new T.Scene(), shots = [];
  map.add(new T.DirectionalLight(), scene);
  camera.position.set(0, 0, 0);
  tanks.forEach((tank, i) => { const { root, turretYaw } = tank; root.visible = true; root.position.set(far[i], 0, 0); root.rotation.set(0, i, 0); turretYaw.matrixWorldAutoUpdate = turretYaw.visible = true; tank.soot = 0; root.updateMatrixWorld(true); });
  const renderer = { info: { render: {} }, shadowMap: { render() {} }, renderBufferDirect() {}, getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, getClearColor: out => out, getClearAlpha: () => 0, setClearColor() {}, clear() {},
    render({ children }) { shots.push(children.filter(mesh => mesh.isMesh).map(({ material, geometry }) => [material, geometry.instanceCount])); } };
  globalThis.__battle = { escort };
  const cards = openCards({ renderer, root: () => map }), own = openEscortActs({ acts, count: (name, n = 1) => { counted[name] = (counted[name] ?? 0) + n; }, cards });
  t.after(() => { own.close(); cards.close(); delete globalThis.__battle; });
  const look = () => draw.meshes.map(mesh => [mesh.name, mesh.visible, mesh.geometry.instanceCount]);
  return {
    own, counted, shots, look, sync: () => draw.sync(new T.Vector3(), camera.position, scale),
    set(...names) { acts.clear(); for (const name of names) acts.add(name); own.changed(); },
    /** 게임이 만든 목록에 스위치를 거친 뒤의 것. */
    frame() { drawn.begin(); const flat = scene.children, before = [...flat]; own.frame(flat); const now = [...flat]; drawn.end(); return { cards: now.filter(mesh => !before.includes(mesh)), gone: before.filter(mesh => !now.includes(mesh)).map(({ name }) => name) }; },
  };
}
const shown = look => Object.fromEntries(look.map(([name, visible, n]) => [name.slice(7), visible ? n : 0]));

test('궤도판을 늘 빼거나 절반 거리로 당기고, 끄면 처음 그리던 수로 돌아온다', t => {
  const at = opened(t, [4, 9, 11.5, 60]); at.sync(); at.sync();
  const before = at.look(); assert.equal(shown(before).shoes, 3 * plates);
  // 멈춘 전투처럼 게임의 부름이 없어도 바로 바뀐다.
  at.set('escortLowest'); at.frame(); assert.equal(shown(at.look()).shoes, 0); assert.equal(at.counted.escortLowest, 3);
  at.sync(); assert.equal(shown(at.look()).shoes, 0); assert.equal(shown(at.look()).body, 4, '차체는 그대로 그린다');
  at.set(); assert.deepEqual(at.look(), before);
  at.set('escortHalf'); at.sync(); at.frame(); assert.equal(shown(at.look()).shoes, plates, '6.7m 안의 한 대만 남는다'); assert.equal(at.counted.escortHalf, 2);
  at.set(); at.sync(); assert.deepEqual(at.look(), before);
});
test('문턱의 여유 안에 있던 기체도 켜기 전의 단계로 돌아온다', t => {
  const at = opened(t, [8, 11, 60, 61]); at.sync();
  // 13.3m 문턱을 7.5% 안쪽에서만 넘나든다. 가까운 단계로 들어온 것은 14m 에서도 그 단계다.
  tanks[1].root.position.x = 14; at.sync(); const near = at.look(); assert.equal(shown(near).shoes, 2 * plates);
  for (const name of ['escortLowest', 'escortHalf', 'escortCard']) { at.set(name); at.sync(); at.frame(); at.set(); assert.deepEqual(at.look(), near, name); at.sync(); assert.deepEqual(at.look(), near, name); }
  tanks[1].root.position.x = 40; at.sync(); tanks[1].root.position.x = 13; at.sync(); const far = at.look(); assert.equal(shown(far).shoes, plates);
  at.set('escortCard'); at.sync(); at.set(); assert.deepEqual(at.look(), far);
});
test('먼 기체만 차체와 포탑의 그림으로 바꾸고, 그림자와 부포는 네 대 모두 그린다', t => {
  const at = opened(t, [20, 60, 120, 200]); at.sync(); const before = at.look(), pose = tanks.map(({ chassis, turretYaw }) => [chassis, turretYaw].map(({ matrixWorld }) => matrixWorld.toArray()));
  at.own.ready(new Set(['escortCard'])); assert.deepEqual(at.look(), before, '그림을 찍은 뒤에도 그리는 수가 같다');
  assert.deepEqual(tanks.map(({ chassis, turretYaw }) => [chassis, turretYaw].map(({ matrixWorld }) => matrixWorld.toArray())), pose);
  const strips = at.shots.filter(list => list.some(([material]) => material === table())); assert.equal(strips.length, 2 * 24); assert.ok(strips.every(list => list.length === 3 && list.every(([, n]) => n === 1)), '한 대의 차체, 궤도 띠, 렌즈만 찍는다');
  at.set('escortCard'); at.sync(); const { cards: [card], cards, gone: out } = at.frame(), seen = shown(at.look());
  assert.equal(cards.length, 1); assert.equal(card.count, 4); assert.deepEqual(out, []); assert.equal(at.counted.escortCard, 2); assert.equal(at.own.told(), 2);
  assert.deepEqual([seen.body, seen.bands, seen.lens, seen['body shadow'], seen.guns], [2, 2, 2, 4, 1]);
  const placed = i => new T.Vector3().setFromMatrixPosition(new T.Matrix4().fromArray(card.instanceMatrix.array, i * 16)); assert.ok(placed(0).distanceTo(tanks[2].root.position) < 9 && placed(2).distanceTo(tanks[3].root.position) < 9);
  // 격파되면 검게 하고, 떨어져 나간 포탑은 그 자리에 그린다.
  tanks[3].soot = 1; const { turretYaw } = tanks[3]; turretYaw.matrixWorldAutoUpdate = false; turretYaw.matrixWorld.makeTranslation(190, 0, 40); at.sync(); at.frame();
  assert.ok(Math.abs(card.instanceColor.array[9] - .13) < 1e-6 && card.instanceColor.array[0] === 1); assert.ok(placed(3).distanceTo(new T.Vector3(190, 0, 40)) < 9);
  tanks[3].soot = 0; turretYaw.matrixWorldAutoUpdate = true;
  at.set(); assert.deepEqual(at.look(), before); assert.deepEqual(at.frame(), { cards: [], gone: [] });
});
test('네 대가 모두 멀면 차체를 목록에서 빼고, 닫으면 게임의 함수로 돌아간다', t => {
  const at = opened(t, [150, 160, 170, 180]); at.sync(); at.set('escortCard'); at.sync();
  assert.deepEqual(at.frame().gone.sort(), ['Escort bands', 'Escort body', 'Escort lens']);
  at.own.close(); assert.ok(draw.sync === plain); assert.equal(shown(at.look()).body, 4);
});
