// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as T from 'three';
import { openPicking } from './cheat/gate/picking.js';
import { clashes, switchOf } from './cheat/parts/kinds.js';
import { desk, packSteps, spanSender } from './world-real/part-spans.js';
import { drain } from './world-real/steps.js';

const camera = globalThis.solidEye = new T.PerspectiveCamera(50, 2, .5, 2000);
const hook = registerHooks({ resolve: (id, context, next) => id.endsWith('/battle/scene.js') && context.parentURL?.endsWith('/solid-order.js') ? { shortCircuit: true, url: 'data:text/javascript,export const camera = globalThis.solidEye;' } : next(id, context) });
const { openSolidOrder } = await import('./cheat/gate/solid-order.js').finally(() => hook.deregister());
const wide = 128, high = 64, colours = new Map();

/** 재질이 같은 상자들을 게임과 같은 방법으로 한 메시에 묶는다. 저마다 다른 64m 칸에 선다. */
function packed(name, material, boxes) {
  const mesh = drain(packSteps(boxes.map(([x, y, z, w, h, d], i) => { const one = new T.Mesh(new T.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), material); one.userData.house = name + i; return one; }), { facing: 'closed' }));
  return Object.assign(mesh, { name });
}
/** three.js 가 하는 차례대로 한 장을 그린다: 정렬, 그리기 직전의 처리, 보내기. 색 칸에는 재질의 번호가 남는다. */
function stage(t) {
  desk.pixels = 0;
  let order, state;
  const painted = { ground: 0, houses: 0 }, colour = new Int32Array(wide * high), depth = new Float32Array(wide * high), sent = [], acts = new Set(), counts = {}, full = new T.Matrix4(), at = [0, 0, 0].map(() => new T.Vector4());
  class Multi { multiDrawElementsWEBGL(_mode, sizes, a, type, places, b, n) { for (let i = 0; i < n; i++) lay(places[b + i] / (type === 5123 ? 2 : 4), sizes[a + i]); } }
  const multi = new Multi(), gl = { drawingBufferHeight: high, getExtension: () => multi, drawElements: (_mode, count, type, from) => lay(from / (type === 5123 ? 2 : 4), count), drawArrays() {} };
  /** 삼각형을 화소마다 칠한다. 깊이가 같으면 나중 것이 보인다. */
  function lay(from, count) {
    const { geometry: { index, attributes: { position } }, material, object } = state, own = material.isGround ? 'ground' : 'houses';
    sent.push({ name: object.name, material, from, count });
    full.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(object.matrixWorld);
    for (let i = from; i < from + count; i += 3) {
      at.forEach((v, k) => { v.fromBufferAttribute(position, index.array[i + k]).setW(1).applyMatrix4(full); });
      if (at.some(({ w }) => w < camera.near)) continue;
      const [a, b, c] = at.map(({ x, y, z, w }) => [(x / w + 1) / 2 * wide, (y / w + 1) / 2 * high, z / w + (material.polygonOffset ? 1e-6 : 0)]), area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (area <= 0) continue;
      for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
        const u = ((b[0] - x - .5) * (c[1] - y - .5) - (b[1] - y - .5) * (c[0] - x - .5)) / area, v = ((c[0] - x - .5) * (a[1] - y - .5) - (c[1] - y - .5) * (a[0] - x - .5)) / area, z = u * a[2] + v * b[2] + (1 - u - v) * c[2], pixel = y * wide + x;
        if (u < 0 || v < 0 || u + v > 1 || z > depth[pixel]) continue;
        if (material.depthWrite) depth[pixel] = z;
        if (material.colorWrite) { colour[pixel] = colours.get(object.name); painted[own]++; }
      }
    }
  }
  const renderer = {
    info: { update() {} }, properties: { get: material => ({ __version: material.version }) }, getContext: () => gl, getRenderTarget: () => null, getDrawingBufferSize: size => size.set(wide, high),
    setOpaqueSort(next) { order = next; },
    renderBufferDirect(_camera, _from, geometry, material, object) { state = { geometry, material, object }; if (geometry.index) gl.drawElements(4, geometry.index.count, geometry.index.array instanceof Uint16Array ? 5123 : 5125, 0); },
  };
  const ground = Object.assign(new T.MeshStandardMaterial(), { isGround: true }), wall = new T.MeshStandardMaterial(), roof = new T.MeshStandardMaterial(), faded = new T.MeshStandardMaterial();
  faded.customProgramCacheKey = () => 'facade|battle-cover';
  const scene = new T.Scene(), land = new T.Mesh(new T.PlaneGeometry(600, 600, 60, 60).rotateX(-Math.PI / 2), ground), rows = [-20, -90, -160, -230].map((z, i) => [i * 7 - 10, 10, z, 30, 20, 10]);
  land.name = 'ground';
  // 먼 집이 앞에 오도록 거꾸로 담는다.
  const houses = [packed('walls', wall, rows.toReversed()), packed('roofs', roof, rows.map(([x, , z]) => [x, 21, z, 32, 2, 12])), packed('walls faded', faded, [[30, 8, -40, 12, 16, 12]])];
  for (const { name } of [land, ...houses]) colours.set(name, colours.size + 1);
  scene.add(land, ...houses);
  scene.updateMatrixWorld();
  camera.position.set(0, 9, 30); camera.lookAt(0, 6, -60); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const spans = spanSender(renderer); spans.attach(scene);
  const before = { send: renderer.renderBufferDirect, draw: multi.multiDrawElementsWEBGL };
  const solid = openSolidOrder({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene, sorting: { ofMap: ({ name }) => name.split(' ')[0] } });
  t.after(() => solid.close());
  const plain = (a, b) => a.renderOrder - b.renderOrder || a.material.id - b.material.id || a.z - b.z || a.id - b.id;
  return {
    solid, scene, houses, ground, wall, counts, multi, renderer, before, sorted: () => order,
    set(...names) { acts.clear(); for (const name of names) acts.add(name); solid.changed(); },
    /** 한 장. 화면과 칠한 화소 수, 보낸 명령을 돌려준다. */
    frame(eye = camera) {
      const list = [], more = [];
      solid.frame(more);
      // three.js 는 카메라가 보지 않는 물체의 그리기 직전 처리를 부르지 않는다.
      if (eye === camera) for (const mark of more) assert.ok(mark.frustumCulled && mark.intersectsFrustum(new T.Frustum().setFromProjectionMatrix(full.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse))));
      scene.traverseVisible(object => { if (object.isMesh) more.push(object); });
      for (const object of more) list.push({ object, geometry: object.geometry, material: object.material, groupOrder: 0, renderOrder: object.renderOrder, materialVariant: 0, id: object.id, z: object.geometry.boundingSphere?.center.clone().applyMatrix4(full.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)).z ?? 0 });
      colour.fill(0); depth.fill(1); sent.length = painted.ground = painted.houses = 0;
      for (const { object, geometry, material } of list.sort(order || plain)) { object.onBeforeRender(renderer, scene, eye, geometry, material, null); renderer.renderBufferDirect(eye, scene, geometry, material, object, null); object.onAfterRender(renderer, scene, eye, geometry, material, null); }
      return { colour: colour.join(), ...painted, sent: [...sent] };
    },
  };
}

test('건물의 깊이를 먼저 적으면 화면은 화소까지 같고, 가려진 땅과 벽은 칠하지 않는다. 끄면 보내는 명령도 처음과 같다', t => {
  const at = stage(t), first = at.frame(), bare = ({ sent }) => sent.map(({ name, material, from, count }) => [name, material.id, from, count]);
  at.set('solidFirst');
  at.frame();
  const next = at.frame();
  assert.equal(next.colour, first.colour);
  assert.ok(first.ground - next.ground > 400 && next.houses < first.houses, `땅 ${first.ground} → ${next.ground}, 건물 ${first.houses} → ${next.houses}`);
  const early = next.sent.filter(({ material }) => !material.colorWrite);
  assert.deepEqual([...new Set(early.map(({ name }) => name))].toSorted(), ['roofs', 'walls'], '화소를 버리는 재질은 먼저 적지 않는다');
  assert.ok(early.every(({ material }) => material.depthWrite && material.polygonOffset && !material.userData.skinned));
  assert.ok(at.solid.told() > 0 && at.counts.solidFirst > 0);
  at.set();
  const last = at.frame();
  assert.equal(last.colour, first.colour);
  assert.deepEqual([bare(last), last.ground, last.houses], [bare(first), first.ground, first.houses]);
});
test('가까운 것부터는 건물을 땅보다 먼저, 한 메시 안에서도 가까운 칸부터 보낸다. 끄면 차례를 되돌린다', t => {
  const at = stage(t), first = at.frame();
  assert.equal(first.sent[0].name, 'ground');
  at.set('solidNear');
  const next = at.frame(), names = next.sent.map(({ name }) => name);
  assert.equal(next.colour, first.colour);
  assert.ok(names.indexOf('ground') > names.lastIndexOf('walls') && names.indexOf('ground') > names.lastIndexOf('roofs'));
  assert.ok(first.ground - next.ground > 400 && next.houses < first.houses);
  const { position } = at.houses[0].geometry.attributes, { array } = at.houses[0].geometry.index, far = next.sent.filter(({ name }) => name === 'walls').map(({ from }) => -position.getZ(array[from]));
  assert.deepEqual(far, far.toSorted((a, b) => a - b));
  at.set();
  assert.deepEqual([at.sorted(), at.frame().sent.map(({ name, from, count }) => [name, from, count])], [null, first.sent.map(({ name, from, count }) => [name, from, count])]);
});
test('장면에서 떠난 건물과 숨긴 건물, 다른 카메라의 그림에는 깊이를 적지 않는다', t => {
  const at = stage(t), [walls, roofs] = at.houses, early = ({ sent }) => sent.filter(({ material }) => !material.colorWrite).length;
  at.set('solidFirst');
  at.frame();
  assert.ok(early(at.frame()) > 0);
  walls.removeFromParent(); roofs.visible = false;
  const gone = at.frame();
  assert.equal(early(gone), 0);
  at.scene.add(walls); roofs.visible = true;
  at.frame();
  assert.equal(early(at.frame(camera.clone())), 0);
});
test('켜기 전에는 색도 깊이도 적지 않고 재질마다 한 번만 엮는다', t => {
  const at = stage(t), first = at.frame();
  at.solid.ready(new Set(['solidFirst']));
  at.frame();
  const warm = at.frame(), early = warm.sent.filter(({ material }) => !material.colorWrite);
  assert.equal(warm.colour, first.colour);
  assert.ok(early.length > 0 && early.every(({ material }) => !material.depthWrite));
  assert.equal(at.frame().sent.length, first.sent.length);
  assert.equal(at.counts.solidFirst, undefined);
});
test('닫으면 보내는 함수와 정렬을 되돌리고, 재질을 지우면 깊이 재질도 지운다', t => {
  const at = stage(t);
  let gone = 0;
  at.set('solidFirst'); at.frame();
  at.frame().sent.find(({ material }) => !material.colorWrite).material.addEventListener('dispose', () => gone++);
  at.wall.dispose(); at.houses[1].material.dispose();
  assert.equal(gone, 1);
  at.set('solidNear');
  at.solid.close();
  assert.deepEqual([at.sorted(), at.renderer.renderBufferDirect === at.before.send, at.multi.multiDrawElementsWEBGL === at.before.draw, Object.hasOwn(at.multi, 'multiDrawElementsWEBGL')], [null, true, true, false]);
  assert.deepEqual(clashes(['solid.first', 'solid.near']).length, 1);
  assert.equal(clashes(['solid.first', '9']).length, 1);
  assert.deepEqual(switchOf('solid.first').acts, ['solidFirst']);
});
test('깊이 재질은 꼭짓점 셰이더를 그대로 쓰고, 이름으로 가르지 못한 버리는 명령이 있으면 아무것도 적지 않는다', t => {
  const at = stage(t);
  at.wall.onBeforeCompile = shader => { shader.vertexShader += '// 끝'; if (at.cut) shader.fragmentShader += 'if (hole) discard;'; };
  at.set('solidFirst'); at.frame();
  const { material } = at.frame().sent.find(({ name }) => name === 'walls'), text = () => { const shader = { ...T.ShaderLib.standard }; material.onBeforeCompile(shader, {}); return shader; };
  assert.deepEqual([text().vertexShader.endsWith('// 끝'), text().fragmentShader], [true, 'void main() { gl_FragColor = vec4(1.); }']);
  assert.notEqual(material.customProgramCacheKey(), at.wall.customProgramCacheKey());
  at.cut = true;
  assert.equal(text().fragmentShader, 'void main() { discard; }');
  assert.ok(at.frame().sent.every(({ name, material: { colorWrite } }) => name !== 'walls' || colorWrite), '다음 장부터 뺀다');
});
test('고른 구간은 넓은 면만 남기거나 가까운 것부터 놓고, 이어진 것은 명령 하나로 붙인다', () => {
  const mesh = packed('walls', new T.MeshStandardMaterial(), [[0, 5, -300, 10, 10, 10], [0, 5, -20, 10, 10, 10], [0, 5, -150, 10, 10, 10], [4, 1, -8, .4, .4, .4]]), { spans } = mesh.geometry.userData, picking = openPicking(), whole = mesh.geometry.index.count, eye = new T.Vector3();
  const starts = Int32Array.of(0), counts = Int32Array.of(whole), read = n => Array.from({ length: n }, (_, i) => [picking.out.starts[i], picking.out.counts[i]]);
  assert.equal(spans.count, 3);
  const near = read(picking.nearest(spans, starts, counts, 1, 1, eye)), away = near.map(([from]) => -mesh.geometry.attributes.position.getZ(mesh.geometry.index.array[from]));
  assert.ok(away[0] < 30 && near.reduce((sum, [, n]) => sum + n, 0) === whole);
  assert.deepEqual(away, away.toSorted((a, b) => a - b));
  assert.deepEqual(read(picking.widest(spans, starts, counts, 1, 1, eye, 1e6)), [[0, whole]], '모두 넓으면 처음과 같은 명령 하나다');
  assert.equal(read(picking.widest(spans, starts, counts, 1, 1, eye, 100)).reduce((sum, [, n]) => sum + n, 0), whole - 36, '화면에서 좁은 상자 하나가 빠진다');
});
