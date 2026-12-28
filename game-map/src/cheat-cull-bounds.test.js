// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건) · [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 치트 검증판이 찍는 그림과 놓는 그림판, 촬영 도구의 화면 판이 화면 밖 판정을 켠 채로 빠짐없이 그려지는지 본다. 그리는 것은 진짜 three.js 다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { after, test } from 'node:test';
import * as T from 'three';
import { fleet, stockAll } from './battle-unit-stock.fixture.mjs';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { pictures } from './shared/draw-rules.js';

const { camera, scene } = await import('./battle/scene.js'), { openEscort } = await import('./battle/escort.js'), { openCards, eyeOf } = await import('./cheat/gate/cards.js');
const { openCards: openGameCards } = await import('./cards/index.js'), { openUnitCards } = await import('./cheat/gate/unit-cards.js');
const hook = registerHooks({ resolve: (id, context, next) => id.startsWith('/__src/') ? next(new URL(id.slice(7), import.meta.url).href, context) : next(id, context) });
const { cast } = await import('../tools/film/rig.js').finally(() => hook.deregister());
const made = await stockAll({ list: Object.entries(fleet).map(([kind, [spec]]) => ({ kind, spec })) });
after(() => made.dispose());

/** `shots` 에 그림마다 [그릴 물체, 그린 물체]를 적는 진짜 렌더러. */
function studio(t) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), { render, renderBufferDirect: send } = renderer, shots = [], map = new T.Scene();
  let drawn;
  renderer.renderBufferDirect = function (from, map, geometry, material, object, group) { drawn?.add(object); return send.call(this, from, map, geometry, material, object, group); };
  renderer.render = function (from, eye) {
    drawn = new Set();
    try { render.call(this, from, eye); } finally { shots.push([new Set([from, ...from.children].filter(({ isMesh, visible, layers }) => isMesh && visible && layers.test(eye.layers))), drawn]); drawn = undefined; }
  };
  map.add(new T.DirectionalLight(), scene);
  t.after(() => renderer.dispose());
  return { renderer, shots, map, cards: openCards({ renderer, root: () => map }) };
}
const whole = shots => { for (const [wanted, drawn] of shots) { assert.ok(wanted.size > 0); assert.deepEqual([...wanted].filter(mesh => !drawn.has(mesh)).map(({ name, type }) => type + ' ' + name), []); } };

// 그린 뒤에는 도형이 좌표 배열을 놓으므로 먼저 잰다.
test('찍을 조각의 공은 바꿔 단 도형의 꼭짓점과 묶음의 줄을 모두 담는다', () => {
  const at = new T.Vector3(), row = new T.Matrix4(), taken = [];
  let seen = 0;
  openUnitCards({ shoot: (_, pieces) => pieces.map((piece, page) => { taken.push(piece.stand()); return { page }; }), begin() {} }).shoot('foeCard', false);
  for (const { meshes, centre, reach, free } of taken) {
    for (const mesh of meshes) {
      const { position } = mesh.geometry.attributes, { index, drawRange: { start, count } } = mesh.geometry, end = Math.min(index?.count ?? position.count, start + count);
      for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) for (let k = start; k < end; k += 7) {
        at.fromBufferAttribute(position, index ? index.getX(k) : k);
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, row); at.applyMatrix4(row); }
        assert.ok(at.distanceTo(mesh.boundingSphere.center) <= mesh.boundingSphere.radius + 1e-3, mesh.name);
        assert.ok(at.applyMatrix4(mesh.matrixWorld).distanceTo(centre) <= reach + 1e-3, mesh.name);
        seen++;
      }
    }
    free();
  }
  assert.ok(taken.length > 4 && seen > 1000);
});

test('적을 스물네 방향에서 찍을 때 조각을 하나도 빠뜨리지 않는다', t => {
  const { shots, cards } = studio(t);
  t.after(() => cards.close());
  camera.position.set(300, 40, -200);
  openUnitCards(cards).shoot('foeCard', false);
  assert.ok(shots.length > 25 * Object.keys(fleet).length);
  whole(shots);
});
// 호위전차와 컨테이너의 그림판은 치트가 아니라 게임이 찍는다(escort-draw.js 의 `shots`). 게임의 규격으로 찍는다.
test('호위전차와 컨테이너를 게임이 찍는 마흔여덟 방향에서 찍을 때 조각을 하나도 빠뜨리지 않는다', async t => {
  const { renderer, shots } = studio(t), gone = [], lifetime = { defer: run => gone.push(run) }, escort = openEscort({ field: {}, tank: new T.Vector3(), lifetime });
  t.after(() => { for (const run of gone.reverse()) run(); });
  renderer.readRenderTargetPixelsAsync = async () => {};
  const cards = openGameCards({ renderer, lifetime, rule: pictures.unit, size: [1024, 1024], capacity: 1, layer: 0, name: 'Impostor escort container', paint: new T.MeshStandardMaterial() });
  // 차체, 포탑, 부포와 컨테이너의 몸체, 문이다.
  assert.ok(escort.draw.shots.length >= 5);
  for (const shot of escort.draw.shots) {
    shots.length = 0;
    await cards.shoot(shot);
    whole(shots);
    assert.equal(shots.filter(([wanted]) => shot.meshes.every(mesh => wanted.has(mesh))).length, pictures.unit.turns * pictures.unit.rises);
  }
});

test('놓은 그림판은 칸을 모두 감싼 공으로 거르고, 새 장에는 앞 장의 자리가 남지 않는다', t => {
  const { cards } = studio(t), piece = { stand: () => ({ meshes: [new T.Mesh(new T.BoxGeometry(6, 4, 6), new T.MeshBasicMaterial())], centre: new T.Vector3(0, 1, 0), reach: 5 }) };
  t.after(() => cards.close());
  camera.position.set(0, 30, 0); camera.lookAt(0, 0, -100); camera.updateMatrixWorld();
  const [card] = cards.shoot('test', [piece]), frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), list = [];
  const place = (...spots) => { list.length = 0; cards.begin('test'); for (const spot of spots) cards.put('test', card, new T.Matrix4().makeTranslation(...spot)); cards.push('test', list); return list[0]; };
  const sheet = place([-40, 0, -160], [30, 0, -90], [0, 5, -240]), corner = new T.Vector3(), row = new T.Matrix4(), ball = sheet.boundingSphere;
  assert.ok(sheet.frustumCulled && sheet.count === 3 && sheet.intersectsFrustum(frustum));
  for (let i = 0; i < 3; i++) { sheet.getMatrixAt(i, row); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) assert.ok(corner.set(x, y, 0).applyMatrix4(row).distanceTo(ball.center) <= ball.radius + 1e-4); }
  assert.ok(!place([0, 0, 200], [10, 0, 260]).intersectsFrustum(frustum), '카메라 뒤에만 놓은 장');
  assert.ok(sheet.boundingSphere === ball && ball.radius < 60, '앞 장의 자리를 감싸지 않는다');
  assert.ok(place([0, 0, 200], [0, 0, -120]).intersectsFrustum(frustum), '하나라도 보이는 장');
  assert.ok(eyeOf(0).lengthSq() > .99);
});

test('촬영 도구의 화면 판은 촬영 카메라가 어디를 보아도 그려진다', t => {
  const { renderer, shots } = studio(t), eye = new T.PerspectiveCamera(30, 1.6, .5, 900);
  const quad = new T.Mesh(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), new T.MeshBasicMaterial());
  for (const [from, to] of [[[0, 2, 0], [0, 0, -50]], [[-6073, 14, -3956], [-6000, 200, -3956]], [[3163, 180, 2279], [3163, 0, 2280]]]) {
    eye.position.set(...from); eye.lookAt(...to);
    cast(renderer, quad, eye);
  }
  assert.equal(shots.length, 3);
  whole(shots);
});
