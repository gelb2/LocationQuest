// 안내: [탱크와 적을 그리는 방법](../../game-mode/README.md#탱크와-적을-그리는-방법)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const three = import.meta.resolve('three');
const data = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map([
  ['../compat/three.js', three],
  ['../scene.js', data(`import { Scene } from '${three}'; export const scene = new Scene()`)],
  ['./hull.js', data(`import { Group } from '${three}'; export const chassisPivot = new Group(), turretYaw = new Group()`)],
  ['./materials.js', data(`import { BoxGeometry, Mesh, MeshStandardMaterial } from '${three}';
    const mat = () => new MeshStandardMaterial();
    export const appliqueMat = mat(), armorMat = mat(), darkSteelMat = mat(), glowAmberMat = mat(), glowRedMat = mat(), glowTealMat = mat(), gunMetalMat = mat();
    export const makeBeveledBox = (w, h, d, material) => new Mesh(new BoxGeometry(w, h, d), material);`)],
]);
const hook = registerHooks({ resolve(id, context, next) {
  // 부포 모형은 tank/ 와 그 아래 폴더에 있다. 같은 파일을 가리키는 이름을 tank/ 에서 부른 이름으로 맞춘다.
  const inside = /\/tank\/(?:modules[a-z-]*|losat)\.js$/.test(context.parentURL ?? ''), below = /\/tank\/losat\/[a-z]+\.js$/.test(context.parentURL ?? '');
  const near = below ? id.replace(/^\.\.\/(?=\.\.)/, '').replace(/^\.\.\/(?=materials|hull)/, './') : id;
  if ((inside || below) && stubs.has(near)) return { shortCircuit: true, url: stubs.get(near) };
  return next(id, context);
} });
const brush = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => brush }) };
await import('../../game-mode/src/field/player-state.js');
const { configurePlayerScene } = await import('../../game-mode/src/tank/scene-port.js');
const { scene } = await import(stubs.get('../scene.js'));
configurePlayerScene({ attach: object => scene.add(object) });
const { createWeaponModule, weaponModules } = await import('../../game-mode/src/tank/modules.js');
delete globalThis.document;
hook.deregister();

const meshes = root => { const list = []; root.traverse(part => { if (part.isMesh && !part.userData.isHitProxy) list.push(part); }); return list; };

test('같은 부포를 여러 개 만들면 포탑과 상태는 따로, 지오메트리와 재질은 함께 쓴다', () => {
  assert.deepEqual(weaponModules.map(mod => mod.userData.id), ['agl', 'hmg', 'cram', 'kashtan', 'flamer']);
  for (const first of weaponModules) {
    const { id } = first.userData, one = createWeaponModule(id), two = createWeaponModule(id);
    for (const mod of [one, two]) {
      assert.deepEqual(Object.keys(mod.userData).filter(key => key !== 'homePos'), Object.keys(first.userData).filter(key => key !== 'homePos'));
      const a = meshes(first), b = meshes(mod);
      assert.equal(a.length, b.length);
      a.forEach((mesh, i) => { assert.equal(b[i].geometry, mesh.geometry); assert.equal(b[i].material, mesh.material); assert.notEqual(b[i], mesh); });
    }
    for (const part of ['head', 'spinPart', 'barrelGrp', 'barrelGrps', 'recoils']) {
      if (first.userData[part]) assert.notEqual(one.userData[part], two.userData[part], `${id} ${part}`);
    }
    one.userData.head.rotation.y = 1; one.userData.fireCd = 3; one.userData.target = first;
    assert.equal(two.userData.head.rotation.y, 0);
    assert.equal(two.userData.fireCd, 0);
    assert.equal(first.userData.target, null);
  }
  assert.throws(() => createWeaponModule('없는 것'), /모르는 부포/);
});

test('잔해로 여는 부포 5종도 같은 상태 모양이고 여러 문이 지오메트리를 함께 쓴다', () => {
  const base = Object.keys(weaponModules[0].userData);
  for (const id of ['losat', 'mlrs', 'autocannon30', 'mortar120', 'flak20']) {
    const one = createWeaponModule(id), two = createWeaponModule(id);
    assert.equal(one.userData.id, id);
    for (const key of ['id', 'slot', 'head', 'target', 'fireCd']) assert.ok(base.includes(key) && key in one.userData, `${id} ${key}`);
    const a = meshes(one), b = meshes(two);
    assert.ok(a.length > 0 && a.length === b.length);
    a.forEach((mesh, i) => assert.equal(b[i].geometry, mesh.geometry));
    assert.notEqual(one.userData.head, two.userData.head);
  }
});
