// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
// 장면 검사의 렌더러 대역(shots.mjs)이 그림자 패스에서 세는 명령을, three.js 의 그림자 패스(WebGLShadowMap)를 그대로 돌린 것과 견준다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, DepthTexture, DirectionalLight, InstancedMesh, LessEqualCompare, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, UnsignedShortType, WebGLRenderTarget } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { depthOnly } from '../../game-map/src/world-real/depth-target.js';
import { cellSpans, spanSender } from '../../game-map/src/world-real/part-spans.js';
import { fitShadow, shadowSteps } from '../../game-map/src/world-real/shadow-steps.js';
import { openStages } from '../../game-map/src/world-real/stage-pick.js';
import { softRenderer } from '../shadow-patch/soft-depth.mjs';
import { shadowOf } from './counts.mjs';
import { makeShooter, trianglesOf } from './shots.mjs';

const size = 512, born = () => [];

/** 벽이 늘어선 거리에 탑, 여럿 세운 기둥, 재질이 여섯인 집, 그림자가 없는 것, 꺼 둔 것, 지도 밖의 것을 세운다. `real` 이면 three.js 의 그림자 패스, 아니면 장면 검사의 대역이 그린다. `stepped` 면 게임의 나눠 그리기(shadow-steps.js)로 감싼다. */
function yard(real, stepped = false) {
  const scene = new Scene(), camera = new PerspectiveCamera(44, 2, .8, 4000), sun = new DirectionalLight(), paint = new MeshStandardMaterial(), map = new WebGLRenderTarget(size, size), noted = [];
  sun.position.set(0, 400, .001); sun.castShadow = true; sun.shadow.mapSize.setScalar(size);
  sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  fitShadow(sun.shadow, { left: -128, right: 128, top: 128, bottom: -128, near: 10, far: 900, bias: 0, normalBias: 0 });
  map.depthTexture = Object.assign(new DepthTexture(size, size, UnsignedShortType), { compareFunction: LessEqualCompare });
  sun.shadow.map = map;
  const shooter = makeShooter(), renderer = real ? softRenderer({ paint: false, note: draw => noted.push(draw) }).renderer
    : { ...shooter.stand, info: { update() {} }, state: { setScissorTest() {} }, getContext: () => shooter.gl, getRenderTarget: () => map, setRenderTarget() {} };
  if (real) depthOnly(renderer, map);
  const stand = (name, mesh, x, z) => { mesh.name = name; mesh.castShadow = true; mesh.position.set(x, 5, z); scene.add(mesh); return mesh; };
  const boxes = [];
  for (let x = 40; x <= 120; x += 10) for (let z = -60; z <= 60; z += 30) boxes.push(new BoxGeometry(8, 10, 8).translate(x, 0, z));
  const walls = stand('Facade all', new Mesh(mergeGeometries(boxes), paint), 0, 0);
  walls.geometry.userData.spans = Object.assign(cellSpans(walls.geometry), { kind: 'wall' });
  stand('Tower', new Mesh(new BoxGeometry(12, 30, 12), paint), -60, 0);
  const posts = stand('Posts', new InstancedMesh(new BoxGeometry(), paint, 3), -30, 0);
  for (let i = 0; i < 3; i++) posts.setMatrixAt(i, new Matrix4().makeTranslation(i * 4, 0, 0));
  stand('House', new Mesh(new BoxGeometry(9, 9, 9), Array.from({ length: 6 }, () => new MeshStandardMaterial())), -90, 30);
  stand('Lit only', new Mesh(new BoxGeometry(), paint), 0, 0).castShadow = false;
  stand('Hidden', new Mesh(new BoxGeometry(), paint), 0, 9).visible = false;
  stand('Outside', new Mesh(new BoxGeometry(), paint), 4000, 0);
  scene.updateMatrixWorld();
  spanSender(renderer).attach(walls);
  if (stepped) shadowSteps(renderer, scene, sun, 2, () => { throw new Error('나눠 굽지 않는다'); });
  const { shadowMap } = renderer;
  /** 한 장의 그림자. 부탁(`needsUpdate`)과 늘 그리기(`autoUpdate`)를 켠 채 부르고 나간 명령을 준다. */
  function shade(x, { needs = false, auto = false } = {}) {
    camera.position.set(x, 20, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    openStages(camera, 663, { battle: true, touch: true });
    noted.length = 0; shadowMap.needsUpdate = needs; shadowMap.autoUpdate = auto;
    const work = () => shadowMap.render([sun], scene, camera);
    let draws;
    try { if (real) { work(); draws = noted.slice(); } else draws = shooter.frame(renderer, [['그림자', work]]); }
    finally { assert.deepEqual([shadowMap.needsUpdate, shadowMap.autoUpdate], [false, auto]); shadowMap.autoUpdate = false; }
    return draws;
  }
  return { scene, camera, sun, shadowMap, shooter, renderer, shade };
}
/** 명령마다 [이름, 구간, 인스턴스, 삼각형]. */
const told = draws => draws.map(draw => [draw.object.name, draw.ranges, draw.instances, trianglesOf(draw)]);
const triangles = draws => draws.reduce((sum, draw) => sum + trianglesOf(draw), 0);

test('부탁이 있거나 늘 그리기가 켜져 있으면 three.js 와 같은 명령을 빠짐없이 세고, 둘 다 없으면 세지 않는다', () => {
  const real = yard(true), stand = yard(false), whole = told(real.shade(-200, { needs: true }));
  // 벽, 탑, 기둥 셋, 재질 여섯인 집. 벽을 뺀 삼각형은 12 + 36 + 12 다.
  assert.deepEqual(whole.map(([name]) => name), ['Facade all', 'Tower', 'Posts', ...Array(6).fill('House')]);
  assert.equal(whole.slice(1).reduce((sum, [, , , count]) => sum + count, 0), 60);
  assert.ok(whole[0][3] > 0);
  for (const how of [{ needs: true }, { auto: true }, { needs: true, auto: true }]) {
    assert.deepEqual(told(real.shade(-200, how)), whole);
    assert.deepEqual(told(stand.shade(-200, how)), whole, JSON.stringify(how));
  }
  assert.deepEqual([real.shade(-200), stand.shade(-200)], [[], []]);
});

test('새 칸만 덧붙인 장은 그 칸의 명령만 three.js 와 같게 세고, 통째로 그린 장으로 치지 않는다', () => {
  const real = yard(true, true), stand = yard(false, true), both = (x, how) => { const [a, b] = [real, stand].map(each => each.shade(x, how)); assert.deepEqual(told(b), told(a)); return b; };
  const first = both(-250, { needs: true }), added = both(-200), about = { scene: stand.scene, born };
  assert.deepEqual(added.map(({ object, cast }) => [object.name, cast]), [['Facade all', true]]);
  assert.ok(triangles(added) > 0);
  assert.deepEqual([both(-200), both(-250)], [[], []], '되돌아온 장에는 보내지 않는다');
  const whole = both(-200, { needs: true });
  assert.equal(whole.length, first.length);
  assert.equal(triangles(whole), triangles(first) + triangles(added), '빠지거나 겹친 삼각형이 없다');
  const [full, part] = [whole, added].map(draws => shadowOf(draws, about));
  assert.deepEqual([full.again, part.again, part.patched, part.calls, part.triangles], [true, false, false, 1, triangles(added)]);
});

test('세는 동안이 아니면 늘 그리기가 켜져 있어도 전처럼 아무것도 그리지 않고 부탁만 내린다', () => {
  const { shadowMap, sun, scene, camera, shooter, renderer } = yard(false);
  shadowMap.needsUpdate = shadowMap.autoUpdate = true;
  let asked = 0;
  scene.children[0].onBeforeShadow = () => { asked++; };
  shadowMap.render([sun], scene, camera);
  assert.deepEqual([asked, shadowMap.needsUpdate, shooter.frame(renderer, [])], [0, false, []]);
});
