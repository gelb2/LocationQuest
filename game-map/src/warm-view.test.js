// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 로딩에서 준비하는 메시가 어디에 서 있어도 카메라가 보고, 준비한 메시와 버퍼와 셰이더의 수가 카메라 앞에 세웠을 때와 같은지 본다. 하나라도 빠지면 플레이 중에 끊긴다. 그리는 것은 진짜 three.js 다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { fleet, stockAll } from './battle-unit-stock.fixture.mjs';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';

const { unitWarm } = await import('./battle/unit-warm.js'), { tileWarmth } = await import('./world-real/tile-warm.js'), { surfaceUploader } = await import('./world-real/tile-stream.js');

/** 진짜 렌더러와 장면. `sent(일)` 은 그 일이 그린 물체, 그리기 명령과 버퍼를 올린 수를 준다. */
function studio(t) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), sun = new T.DirectionalLight();
  renderer.shadowMap.enabled = true;
  scene.add(sun, sun.target);
  const camera = new T.PerspectiveCamera(44, .46, .5, 900), output = new T.WebGLRenderTarget(8, 8);
  camera.position.set(12, 30, 40); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  t.after(() => { output.dispose(); renderer.dispose(); });
  let pending = Promise.resolve();
  return {
    renderer, scene, camera, output,
    sent(work) {
      const run = async () => {
        const objects = [], plain = renderer.renderBufferDirect;
        gl.log = [];
        renderer.renderBufferDirect = function (from, map, geometry, material, object, group) { objects.push(object); return plain.call(this, from, map, geometry, material, object, group); };
        try {
          await work();
          const { log } = gl;
          return { objects, draws: log.filter(line => line.startsWith('draw') && !line.startsWith('drawBuffers')), buffers: log.filter(line => line.startsWith('bufferData')).length, programs: renderer.info.programs.length };
        } finally {
          renderer.renderBufferDirect = plain;
          gl.log = null;
        }
      };
      const done = pending.then(run, run);
      pending = done.catch(() => {});
      return done;
    },
  };
}

const triangle = () => new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0]), 3));
const paint = () => new T.MeshStandardMaterial();
/** 준비에 오는 물체의 갈래. 조각의 물체는 좌표가 도형 안에 있기도 하고, 묶음은 줄을 아직 적지 않았거나 하나도 보이지 않기도 하다. */
const kinds = {
  '보통 메시': () => new T.Mesh(new T.BoxGeometry(), paint()),
  '그림자를 지는 메시': () => Object.assign(new T.Mesh(new T.BoxGeometry(), paint()), { castShadow: true }),
  '좌표가 먼 도형': () => new T.Mesh(new T.BoxGeometry().translate(700, 5, -900), paint()),
  '줄을 적지 않은 묶음': () => Object.assign(new T.InstancedMesh(new T.BoxGeometry(), paint(), 5), { count: 0, castShadow: true }),
  '멀리 흩어진 묶음': () => { const mesh = new T.InstancedMesh(new T.BoxGeometry(), paint(), 3); for (let i = 0; i < 3; i++) mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(i * 900, 0, 0)); return Object.assign(mesh, { castShadow: true }); },
  '빈 공을 가진 묶음': () => Object.assign(new T.InstancedMesh(new T.BoxGeometry(), paint(), 2), { boundingSphere: new T.Sphere() }),
  '점': () => new T.Points(triangle(), new T.PointsMaterial()),
  '선': () => new T.Line(triangle(), new T.LineBasicMaterial()),
  '빛 번짐': () => new T.Sprite(new T.SpriteMaterial()),
  '숨은 메시': () => Object.assign(new T.Mesh(new T.BoxGeometry(), new T.MeshLambertMaterial()), { visible: false }),
};
const places = { '카메라 앞': [0, 0, 0], '멀리': [6000, 40, -9000], '카메라 뒤': [60, 150, 200], '땅속': [0, -5000, 0] };
const shapeOf = ({ geometry }) => geometry.getAttribute('position').data ?? geometry;

test('조각의 물체는 어디에 서 있어도 카메라 앞에 있을 때와 같은 수로 준비하고 되돌린다', async t => {
  const totals = {};
  for (const [place, at] of Object.entries(places)) {
    const { renderer, scene, camera, output, sent } = studio(t), cleanup = [];
    const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => cleanup.push(work) } });
    for (const [kind, make] of Object.entries(kinds)) {
      const mesh = make(), name = `${place}, ${kind}`;
      mesh.position.set(...at);
      const { count, visible, boundingSphere } = mesh, ball = boundingSphere?.clone(), { drawRange } = mesh.geometry, range = { ...drawRange };
      const { objects, draws, buffers, programs } = await sent(() => warm([mesh], camera, output, work => work(), () => false));
      assert.ok(objects.length > 0 && objects.every(object => object === mesh), name + ': 그렸다');
      assert.equal(objects.length, mesh.castShadow ? 2 : 1, name + ': 그림자');
      assert.deepEqual([mesh.count, mesh.visible, mesh.frustumCulled, { ...drawRange }], [count, visible, true, range], name + ': 되돌린다');
      assert.ok(mesh.boundingSphere === boundingSphere && (!ball || ball.equals(boundingSphere)), name + ': 준비하며 잰 공을 남기지 않는다');
      if (!mesh.isSprite) assert.equal(shapeOf(mesh).boundingSphere, null, name);
      (totals[kind] ??= []).push([draws, buffers, programs]);
    }
    for (const work of cleanup) work();
  }
  for (const [kind, counts] of Object.entries(totals)) for (const each of counts) assert.deepEqual(each, counts[0], kind + ': 그리기와 버퍼와 셰이더의 수');
  // 화면 밖 판정을 끄고 준비하던 때(2026-12-28 까지)에 같은 물체로 센 수다.
  assert.deepEqual(Object.values(totals).map(([[draws, buffers, programs]]) => [draws.length, buffers, programs]), [[1, 4, 1], [2, 4, 2], [1, 4, 2], [2, 5, 4], [2, 5, 4], [1, 5, 4], [1, 1, 5], [1, 1, 6], [1, 2, 7], [1, 4, 8]]);
});

test('유닛의 준비 그림은 맡은 물체를 하나도 빠뜨리지 않고, 하나만 그리며 잰 묶음의 공을 남기지 않는다', async t => {
  const { renderer, scene, camera, output, sent } = studio(t), tally = { asked: 0, drawn: 0 };
  camera.layers.enableAll();
  const pass = unitWarm(renderer, scene, output, camera);
  const list = ['heavy', 'light', 'heli', 'jet'].filter(kind => fleet[kind]).map(kind => ({ kind, spec: fleet[kind][0] }));
  await stockAll({ list, pass: {
    material: () => new T.MeshDepthMaterial(),
    async draw(items, compile) {
      if (compile) return void await pass.draw(items, true);
      // 새로 멈춘 그림자의 묶음은 쓸 때만 층을 켠다(shadow.js 의 lay). 층이 꺼진 것은 어느 카메라에도 나오지 않는다.
      const balls = items.map(({ object }) => object.boundingSphere), wanted = new Set(items.map(({ object }) => object).filter(({ layers }) => layers.mask)), { objects } = await sent(() => pass.draw(items)), drawn = new Set(objects);
      for (const object of wanted) assert.ok(drawn.has(object), (object.name || object.type) + ' 를 그리지 않았다');
      for (const [i, { object, geometry }] of items.entries()) assert.ok(object.boundingSphere === balls[i] && object.frustumCulled && (geometry.boundingSphere || object.boundingSphere || object.isSprite || !wanted.has(object)), `${object.type} ${object.name}`);
      tally.asked += wanted.size; tally.drawn += drawn.size;
    },
  } });
  assert.equal(tally.drawn, tally.asked);
  // 네 기종으로 중복 1·2단계 사본·전환 재질 및 이미 컴파일된 사본·포·잔해 그리기(`onlyNew`)를 덜어낸 뒤 물체 156개, 셰이더 28개다. 부품이 바뀌면 함께 바뀌므로 너무 적지 않은지만 본다.
  assert.ok(tally.drawn > 120 && renderer.info.programs.length > 20, `${tally.drawn} ${renderer.info.programs.length}`);
  pass.dispose();
});

test('조각의 버퍼는 좌표가 카메라에서 멀어도 모두 올린다', async t => {
  const { renderer, output, sent } = studio(t), uploader = surfaceUploader(renderer, () => output);
  const plain = at => new T.Mesh(new T.PlaneGeometry(40, 40).translate(...at), paint());
  const crowd = new T.InstancedMesh(new T.BoxGeometry(), paint(), 4), group = new T.Group().add(plain([0, 0, -5]), plain([480, 30, -480]), plain([-900, -200, 900]), crowd);
  const shapes = group.children.slice(0, 3).map(({ geometry }) => geometry), whole = await sent(() => uploader.upload(group));
  assert.equal(whole.objects.length, 3);
  // 도형마다 좌표, 법선, 그림 좌표, 색인 넷이다.
  assert.equal(whole.buffers, 12);
  assert.ok(shapes.every(({ drawRange }) => drawRange.count === Infinity));
  const parts = [], next = new T.Group().add(plain([700, 0, 700]), new T.InstancedMesh(new T.BoxGeometry().translate(-4000, 0, 0), paint(), 4));
  uploader.each(next, 1e6, part => parts.push(part), () => {});
  const pieces = await sent(() => { for (const { run } of parts) run(); });
  // 나눠 올릴 때는 두 도형의 속성 여섯, 줄의 행렬, 나르는 도형의 좌표를 먼저 올리고 보통 메시의 색인을 마지막에 올린다. 묶음의 색인은 묶음을 그릴 때 올린다.
  assert.deepEqual([pieces.objects.length, pieces.buffers], [parts.length, 9]);
  uploader.dispose();
});
