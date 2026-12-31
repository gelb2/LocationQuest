// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 내 전차가 541화소와 158화소에서 덜 자세한 모형으로, 100화소에서 그림판으로 바뀌는지, 바뀌는 동안 점을 나눠 갖고 그림자와 빛은 그대로인지 본다. 찍은 그림은 대역이다.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { fleet, mode, stockAll } from './battle-unit-stock.fixture.mjs';
import { stride } from './cards/paint.js';
import { armoryOnMap } from './battle/on-map/armory.js';
import { unitLayer } from './shared/unit-layers.js';
import { lodSeconds } from './world-real/lod.js';

const { fuseModule, fuseTank } = await import('./battle/units.js'), { camera, drawn, layer, scene } = await import('./battle/scene.js'), { coarse } = await import('./render/coarse.js');
const { shtoraHalo, tankRoot } = await mode('tank/hull.js'), { createWeaponModule, weaponModules } = await mode('tank/modules.js'), { SECONDARY_IDS } = await mode('weapons/catalog.js'), { field } = await mode('field/hook.js');
fuseTank();
const made = await stockAll({ list: [{ kind: 'heavy', spec: fleet.heavy[0] }], cards: true }), { player } = made, { mesh } = made.cards.cards, { array } = mesh.geometry.attributes.cardState.data;
scene.draw(tankRoot);
layer(tankRoot); field.ford = { phase: 0, surface: 0 };
const undo = made.drawWith(drawn, { clear() {}, lay() {}, ahead: () => () => {} });
after(() => { undo(); made.dispose(); });
Object.assign(camera, { fov: 44, aspect: 16 / 9, near: .5, far: 9500 }); camera.updateProjectionMatrix();
camera.position.set(0, 60, 150); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
let time = 10;
/** 전차가 `pixels` 길이로 보이는 장을 `wait` 초 뒤에 그린다. */
const see = (pixels, wait = 2) => { time += wait; player.see(camera, pixels / 19.7 * camera.position.distanceTo(tankRoot.position), time); };
function frame() {
  drawn.begin();
  const flat = scene.children, own = flat.filter(({ name, layers }) => name.startsWith('Player ') && layers.isEnabled(unitLayer));
  const sum = own.reduce((all, { geometry, count = 1 }) => all + (geometry.index?.count ?? geometry.attributes.position.count) / 3 * count, 0);
  const got = { meshes: own.length, triangles: sum, lights: flat.filter(({ isLight }) => isLight).length, shades: flat.filter(({ userData }) => userData.shadowOnly).length, cards: mesh.visible ? mesh.geometry.instanceCount : 0 };
  drawn.end();
  return got;
}
const part = name => tankRoot.children.find(child => child.name === 'Player ' + name && !child.userData.lodOutgoing), body = part('body'), shoes = part('shoes');
const covers = () => Array.from({ length: mesh.geometry.instanceCount }, (_, i) => array[i * stride + 25]);
const mounted = weaponModules.filter(({ userData }) => userData.slot).length;

test('541화소부터 모서리를 모은 모형을, 158화소 아래에서는 궤도판을 뺀 모형을, 100화소 아래에서는 그림판을 그린다', () => {
  for (let i = 0; i < 4; i++) see(700);
  const near = frame();
  assert.equal(player.state.level, 0); assert.equal(near.cards, 0);
  assert.ok(near.meshes <= 11 && near.triangles <= 20_000, `${near.meshes}콜 ${near.triangles}개`);
  see(400); see(400); see(400);
  const middle = frame();
  assert.equal(player.state.level, 1);
  assert.ok(middle.triangles < near.triangles * .75 && shoes.layers.isEnabled(unitLayer), `${near.triangles} → ${middle.triangles}`);
  see(140); see(140); see(140);
  const far = frame();
  assert.equal(player.state.level, 2);
  assert.ok(far.triangles < near.triangles * .4, `${near.triangles} → ${far.triangles}`);
  assert.ok(!shoes.layers.isEnabled(unitLayer), '궤도판은 그리지 않는다');
  see(90); see(90); see(90);
  const card = frame();
  assert.deepEqual([player.state.level, card.meshes], [3, 0]);
  // 차체, 포탑, 포신, 미사일 포드, 레이더와 부포마다 받침과 머리.
  assert.equal(card.cards, 5 + mounted * 2);
  assert.ok(covers().every(cover => cover === 1));
  // 그림자를 드리우는 도형과 빛의 수가 바뀌면 그림자가 끊기거나 모든 셰이더를 다시 엮는다.
  assert.deepEqual([far.lights, far.shades, card.lights, card.shades], [near.lights, near.shades, near.lights, near.shades]);
});

test('바뀌는 0.25초 동안 두 모습이 점을 나눠 갖고, 끝나면 제 재질로 돌아온다', () => {
  const paint = mesh => mesh.material;
  for (let i = 0; i < 4; i++) see(700);
  const own = paint(body);
  see(140); see(140, lodSeconds * .4);
  const twins = tankRoot.children.filter(({ userData, visible }) => userData.lodOutgoing && visible);
  assert.ok(twins.length && twins[0].geometry !== body.geometry && paint(body) !== own);
  see(140);
  assert.ok(paint(body) === own && twins.every(({ visible }) => !visible));
  see(90); see(90, lodSeconds * .4); frame();
  assert.ok(covers().every(cover => Math.abs(cover - .4) < 1e-6) && body.layers.isEnabled(unitLayer));
  see(90); see(140); see(140, lodSeconds * .4); frame();
  assert.ok(covers().every(cover => Math.abs(cover + .4) < 1e-6));
  for (let i = 0; i < 4; i++) see(700);
  frame();
  assert.ok(paint(body) === own && shoes.layers.isEnabled(unitLayer) && shtoraHalo.layers.isEnabled(unitLayer) && !player.halo.visible);
});

test('시계가 멈춘 화면(무장고)에서는 가까운 모형으로 바로 바뀐다', () => {
  see(90); see(90); see(90);
  assert.equal(player.state.level, 3);
  see(700, 0);
  assert.equal(player.state.level, 0);
  assert.equal(frame().cards, 0);
});

test('모든 종류의 부포를 로딩에서 찍어 두고, 물을 건너는 동안에는 물 아래를 그리지 않는다', () => {
  assert.ok(SECONDARY_IDS.length >= 10);
  const kinds = new Set(player.shots().map(({ of }) => of));
  for (const id of ['tank', 'mount', ...SECONDARY_IDS]) assert.ok(kinds.has(id), id);
  see(90); see(90); see(90);
  field.ford = { phase: 1, surface: 1.5 }; frame();
  const { array: rows } = mesh.geometry.attributes.cardX.data;
  assert.ok(Math.abs(rows[43] + camera.position.y - 1.5) < 1e-4);
  field.ford = { phase: 0, surface: 1.5 }; frame();
  assert.ok(rows[43] < -1e5);
  see(700, 0);
});

test('부포의 받침은 모든 종류가 같다. 한 번만 찍어 함께 쓴다', () => {
  const mount = ({ userData: { steps }, children }) => steps.shots.filter(({ object }) => children.includes(object)).map(({ object: { geometry: { attributes: { position } } } }) => [...position.array].map(v => v.toFixed(4)).join());
  const [first, ...rest] = [...weaponModules, ...SECONDARY_IDS.filter(id => !weaponModules.some(({ userData }) => userData.id === id)).map(id => { const mod = createWeaponModule(id); fuseModule(mod); return mod; })].map(mount);
  assert.ok(first.length && rest.length === SECONDARY_IDS.length - 1);
  for (const each of rest) assert.deepEqual(each, first);
});

test('먼 모형은 자리를 모으는 폭만큼만 움직이고, 부품의 재질 줄이 다른 정점을 잇지 않는다', () => {
  const geometry = new T.BoxGeometry(2, 2, 2, 20, 20, 20), { count } = geometry.attributes.position, line = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) line[i * 4] = geometry.attributes.position.getX(i) > 0 ? 1 : 0;
  geometry.clearGroups(); geometry.setAttribute('part', new T.BufferAttribute(line, 4));
  const small = coarse(geometry, .5), { position, part, normal } = small.attributes;
  assert.ok(small.index.count < geometry.index.count / 10);
  small.computeBoundingBox();
  assert.ok(small.boundingBox.min.distanceTo(new T.Vector3(-1, -1, -1)) < .5 && small.boundingBox.max.distanceTo(new T.Vector3(1, 1, 1)) < .5);
  for (let i = 0; i < position.count; i++) assert.equal(part.getX(i), position.getX(i) > .1 ? 1 : part.getX(i));
  assert.ok(Math.abs(Math.hypot(normal.getX(0), normal.getY(0), normal.getZ(0)) - 1) < 1e-6);
});

test('작전 경로에서 무장고를 다시 열고 화면을 돌려도 원본은 빠지고 현재 자세의 전차만 남는다', async t => {
  const none = () => {}, before = scene.children, aspect = camera.aspect, visible = tankRoot.visible;
  const pose = drawn.placed, position = tankRoot.position.clone();
  let placed = 0, updated = 0, frames = 0, done, fail = false;
  drawn.placed = () => { pose(); placed++; };
  t.after(() => {
    drawn.end(); drawn.placed = pose;
    camera.aspect = aspect; camera.updateProjectionMatrix();
    tankRoot.visible = visible; tankRoot.position.copy(position); tankRoot.updateMatrixWorld(true);
  });
  function meshes() {
    const list = [];
    scene.traverseVisible(object => {
      if (object.isMesh && object.layers.isEnabled(unitLayer)) list.push(object);
    });
    return list;
  }
  const prepared = {
    view: { tank: tankRoot.position }, camera, drawn, position: none, previewLights(on) { tankRoot.visible = on; },
    armory: {
      open: () => new Promise(resolve => { done = resolve; }), shut() { done(); },
      frame() { tankRoot.position.x++; see(700, 0); frames++; },
    },
  };
  const world = {
    prepareBattle: none, prepareBattleDetails: none, approach: none,
    update() { assert.equal(drawn.drawing, false); updated++; },
    film: { render() {
      const list = meshes();
      assert.equal(list.filter(mesh => mesh === body).length, 1);
      assert.equal(list.filter(mesh => mesh.unseen).length, 0, '합친 모델과 함께 원본도 그렸다');
      assert.equal(placed, frames);
      assert.equal(updated, frames);
      assert.equal(body.matrixWorld.elements[12], tankRoot.position.x);
      if (fail) throw Error('그리기 중단');
    } },
  };
  const preview = armoryOnMap({ session: { prepared }, gate: { mark: none }, world, flight: {}, spots: { point: none } });
  for (let pass = 0; pass < 2; pass++) {
    const life = new AbortController(), opened = preview.open([0, 0], undefined, life.signal);
    await new Promise(resolve => setImmediate(resolve));
    try {
      assert.ok(meshes().some(mesh => mesh.unseen), '평소 장면에는 원본도 남아 있어야 한다');
      for (const ratio of [1366 / 1024, 1024 / 1366, 1366 / 1024]) {
        camera.aspect = ratio; camera.updateProjectionMatrix();
        preview.over.frame(frames * 16);
        assert.equal(scene.children, before);
      }
      fail = true;
      assert.throws(() => preview.over.frame(frames * 16), /그리기 중단/);
      fail = false;
      assert.equal(scene.children, before);
      assert.equal(drawn.drawing, false);
    } finally { life.abort(); await opened; }
    assert.equal(preview.over, undefined);
  }
  assert.equal(placed, 8);
});
