// 정본: [지도 거리 단계](../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { lampHead, lampPost, signalLight, signalPost } from './world-real/street-objects.js';
import { instanceDither } from './world-real/lod.js';
import { detailLayer } from './world-real/detail-range/names.js';
import { flatWhileDrawing } from './battle/shown.js';

function street() {
  const scene = new T.Scene(), tiles = new Map(), camera = new T.PerspectiveCamera(48, 2, .5, 1000);
  const battle = new T.Group(), drawn = flatWhileDrawing(battle);
  scene.add(battle);
  camera.layers.enable(detailLayer);
  camera.position.set(0, 5, 185);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  function tile(x) {
    const tile = { id: x, group: new T.Group() };
    tile.group.position.x = x;
    tiles.set(x, tile);
    scene.add(tile.group);
    return tile;
  }
  function place(tile, name, geometry, color, n = 2) {
    const material = new T.MeshStandardMaterial({ name, color, emissive: color, emissiveIntensity: .2 });
    const object = new T.InstancedMesh(geometry, material, n);
    object.name = name;
    object.receiveShadow = true;
    object.layers.set(detailLayer);
    geometry.setAttribute('lodDither', new T.InstancedBufferAttribute(new Float32Array(n).fill(1.4), 1));
    instanceDither(material);
    for (let i = 0; i < n; i++) object.setMatrixAt(i, new T.Matrix4().makeTranslation(i + 1, 0, 2));
    object.computeBoundingSphere();
    tile.group.add(object);
    scene.updateMatrixWorld(true);
    return object;
  }
  async function stage(limit = 128, stock = []) {
    const { streetPlans, farStreets } = await import('./battle/far-streets.js');
    const { farDraws } = await import('./battle/far-draws.js');
    const plans = streetPlans(tiles, stock);
    for (const plan of plans) {
      const geometry = plan.shape.clone(), material = plan.source.clone();
      geometry.setAttribute('lodDither', new T.InstancedBufferAttribute(new Float32Array(limit), 1));
      geometry.setAttribute('pieceNumber', new T.InstancedBufferAttribute(new Uint8Array(limit), 1));
      plan.mesh = new T.InstancedMesh(geometry, material, limit);
    }
    const streets = farStreets(plans, tiles);
    drawn.project = farDraws(camera, [], undefined, undefined, streets);
    return { streets, plans };
  }
  return { scene, battle, drawn, camera, tiles, tile, place, stage };
}

test('가로등을 조각 경계 너머까지 묶고 기둥·불빛·거리 점묘·그림자 판정을 지킨다', async () => {
  const { battle, drawn, tile, place, stage } = street(), a = tile(5), b = tile(-15);
  const one = place(a, 'Street posts', lampPost(), 0x999999), two = place(b, 'Street posts', lampPost(), 0x999999);
  place(a, 'Street posts', signalPost(), 0x999999);
  const lamp = place(a, 'Street lamps', lampHead(), 0xffff00);
  const other = place(b, 'Street lamps', lampHead(), 0xffff00);
  two.geometry.attributes.lodDither.array.set([1.2, 1.8]);
  const { plans } = await stage();
  assert.equal(plans.length, 3);
  drawn.begin();
  assert.equal(battle.children.length, 2);
  const posts = battle.children.find(o => o.material.name === 'Street posts');
  assert.equal(posts.count, 4);
  assert.equal(one.layers.mask, 0);
  assert.equal(two.layers.mask, 0);
  assert.equal(posts.layers.isEnabled(detailLayer), true);
  assert.equal(posts.castShadow, false);
  assert.equal(posts.receiveShadow, true);
  assert.deepEqual([...posts.geometry.attributes.pieceNumber.array.slice(0, 4)], [0, 0, 1, 1]);
  assert.deepEqual(posts.geometry.attributes.lodDither.array.slice(0, 4), new Float32Array([1.4, 1.4, 1.2, 1.8]));
  assert.deepEqual(posts.instanceMatrix.array.slice(32, 64), two.instanceMatrix.array);
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
  posts.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader, /lodCover = lodDither/);
  assert.deepEqual(shader.uniforms.pieceWorld.value.slice(16, 32), new Float32Array(two.matrixWorld.elements));
  drawn.end();
  assert.equal(one.layers.mask, 1 << detailLayer);
  assert.equal(two.layers.mask, 1 << detailLayer);
  const version = posts.instanceMatrix.version;
  lamp.material.emissiveIntensity = .5;
  drawn.begin();
  assert.equal(battle.children.length, 1);
  assert.equal(other.layers.mask, 1 << detailLayer);
  assert.equal(posts.instanceMatrix.version, version);
  drawn.end();
  two.count = 1;
  two.geometry.attributes.lodDither.array[0] = 1.75;
  two.geometry.attributes.lodDither.needsUpdate = true;
  drawn.begin();
  assert.equal(posts.count, 3);
  assert.equal(posts.geometry.attributes.lodDither.array[2], 1.75);
  drawn.end();
  a.group.visible = false;
  drawn.begin();
  assert.equal(battle.children.length, 0);
  assert.equal(two.layers.mask, 1 << detailLayer);
  drawn.end();
});

test('신호 색과 꺼진 조각, 새로 들어온 조각을 구별하고 칸을 넘긴 시설은 원래 자리에 남긴다', async () => {
  const { battle, drawn, tile, place, stage } = street(), a = tile(5), b = tile(-15);
  const light = (t, red) => place(t, 'Signal light', signalLight(red ? 0 : 2, true), red ? 0xff0000 : 0x00ff00);
  const red = light(a, true), green = light(b, false);
  const { streets } = await stage(4);
  const c = tile(7), late = light(c, true), d = tile(8), over = light(d, true);
  streets.join(c, c.group);
  streets.join(d, d.group);
  drawn.begin();
  assert.equal(battle.children.length, 1);
  assert.equal(red.layers.mask, 0);
  assert.equal(late.layers.mask, 0);
  assert.equal(green.layers.mask, 1 << detailLayer);
  assert.equal(over.layers.mask, 1 << detailLayer);
  drawn.end();
  streets.forgetTile(c);
  drawn.begin();
  assert.equal(late.layers.mask, 1 << detailLayer);
  assert.equal(over.layers.mask, 0);
  drawn.end();
  streets.forgetTile(d);
  drawn.begin();
  assert.equal(battle.children.length, 0);
  drawn.end();
  assert.equal(red.layers.mask, 1 << detailLayer);
});

test('등록된 원형만 다시 쓰고 다른 조각의 거리 점묘와 원본 층을 예외 뒤에도 돌려놓는다', async () => {
  const { battle, drawn, tile, place, stage } = street(), a = tile(1), b = tile(15);
  const first = place(a, 'Street posts', lampPost(), 0xffffff);
  const next = place(b, 'Street posts', lampPost(), 0xffffff);
  const template = first.clone();
  template.geometry = lampPost();
  for (const o of [first, next]) for (const [key, attr] of Object.entries(o.geometry.attributes)) if (key !== 'lodDither') attr.array = null;
  const { plans } = await stage(4, [template]);
  assert.equal(plans.length, 1);
  assert.equal(plans[0].shape, template.geometry);
  assert.throws(() => {
    drawn.begin();
    try {
      assert.equal(first.layers.mask, 0);
      assert.equal(battle.children.length, 1);
      throw new Error('그리는 동안 중단');
    } finally { drawn.end(); }
  }, /그리는 동안 중단/);
  assert.equal(first.layers.mask, 1 << detailLayer);
  assert.equal(next.layers.mask, 1 << detailLayer);
  assert.equal(drawn.drawing, false);
});

test('정류장 이름판·쉼터의 다른 모형·점묘 전환을 가까운 화면에서 따로 보존한다', async () => {
  const { stopShapes } = await import('./world-real/bus-stops.js');
  const { battle, drawn, tile, place, stage } = street(), a = tile(0), b = tile(1);
  const stop = stopShapes.find(([name]) => name === 'Bus stops')[1];
  const poles = [a, b].map(t => place(t, 'Bus stops', stop(), 0xffffff));
  for (const p of poles) p.userData.range = [62, 400];
  const sign = place(b, 'Bus stop names', new T.PlaneGeometry(), 0xffffff);
  const close = place(b, 'Bus stops', stop(), 0xffffff);
  close.userData.range = [0, 62];
  const { plans } = await stage();
  assert.equal(plans.length, 1);
  const submit = drawn.project;
  drawn.begin();
  assert.equal(battle.children.length, 1);
  assert.equal(battle.children[0].count, 4);
  assert.equal(sign.layers.mask, 1 << detailLayer);
  assert.equal(close.layers.mask, 1 << detailLayer);
  drawn.end();
  drawn.project = undefined;
  drawn.begin();
  assert.equal(battle.children.length, 0);
  for (const o of [...poles, close, sign]) assert.equal(o.layers.mask, 1 << detailLayer);
  drawn.end();
  drawn.project = submit;
});

test('등록 뒤 색이나 재질이 달라진 신호등은 다른 불빛과 섞지 않는다', async () => {
  const { battle, drawn, tile, place, stage } = street();
  const first = place(tile(4), 'Signal light', signalLight(0, true), 0xff0000);
  const next = place(tile(5), 'Signal light', signalLight(0, true), 0xff0000);
  await stage();
  next.material.color.setHex(0x00ff00);
  drawn.begin();
  assert.equal(battle.children.length, 0);
  drawn.end();
  next.material.color.copy(first.material.color);
  drawn.begin();
  assert.equal(battle.children.length, 1);
  drawn.end();
  next.material = first.material.clone();
  next.material.transparent = true;
  drawn.begin();
  assert.equal(battle.children.length, 0);
  drawn.end();
});
