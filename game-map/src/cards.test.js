// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 임포스터 묶음의 셈: 방향 고르기, 오려 붙이기, 자리 적기와 컬링. 그림은 GPU 대신 정해 둔 필름으로 갈음한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { openCards } from './cards/index.js';
import { columns, cropCells, layPage, lopsided, pageWidth, shelve } from './cards/page.js';
import { cardPaint, stride } from './cards/paint.js';
import { aimOf, axesOf, pick, sourceOf, spans, viewsOf } from './cards/views.js';
import { pictures } from './shared/draw-rules.js';

const rule = pictures.unit, dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

test('찍은 방향에서 보면 그 칸을 고르고, 방향 사이에서는 가까운 칸을 고른다', () => {
  for (const span of Object.values(spans)) {
    const views = viewsOf(rule, span);
    assert.equal(views.count, 48);
    for (let i = 0; i < views.count; i++) {
      const { right, up, eye } = axesOf(aimOf(views, i));
      assert.equal(pick(views, ...eye.map(v => v * 90)), i);
      for (const [a, b] of [[right, up], [up, eye], [eye, right]]) assert.ok(Math.abs(dot(a, b)) < 1e-12);
      for (const axis of [right, up, eye]) assert.ok(Math.abs(dot(axis, axis) - 1) < 1e-12);
    }
  }
  const views = viewsOf(rule), side = degrees => pick(views, Math.sin(degrees * Math.PI / 180), .22, Math.cos(degrees * Math.PI / 180));
  assert.deepEqual([side(0), side(11), side(12), side(-12), side(359)], [0, 0, 1, 15, 0]);
  assert.equal(pick(views, 0, 1, 0) >> 4, 2, '바로 위에서는 가장 높은 줄이다');
  assert.equal(pick(views, 1, -1, 0) >> 4, 0, '아래에서는 가장 낮은 줄이다');
});

test('좌우가 같은 조각은 아홉 방향, 도는 날개는 네 방향만 담는다', () => {
  const views = viewsOf(rule), every = Array.from({ length: views.count }, (_, i) => i), kept = how => new Set(every.map(i => sourceOf(views, how, i)));
  assert.equal(kept({ same: true }).size, rule.mirrored * rule.rises);
  assert.equal(kept({ spins: true }).size, 4 * rule.rises);
  assert.equal(kept({}).size, views.count);
  for (const i of every) {
    const { eye } = axesOf(aimOf(views, i)), source = sourceOf(views, { same: true }, i), other = axesOf(aimOf(views, source)).eye;
    assert.ok(Math.abs(eye[0] - (source === i ? other[0] : -other[0])) < 1e-12 && Math.abs(eye[2] - other[2]) < 1e-12);
  }
});

/** 칸마다 네모 하나를 그린 필름. `at(칸)` 이 [x, y, 폭, 높이, 색] 을 준다. */
function filmOf(count, cell, shape, across = 9) {
  const band = cell * 2.5, width = across * cell, pixels = new Uint8Array(width * Math.ceil(count / across) * band * 4), at = i => [i % across * cell, Math.floor(i / across) * band], small = i => [at(i)[0] / 2, at(i)[1] + cell * 2];
  for (let i = 0; i < count; i++) {
    const [x0, y0, w, h, colour, deep = 200] = shape(i), [left, low] = at(i), [halfLeft, halfLow] = small(i);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      pixels.set([...typeof colour === 'function' ? colour(x, y) : colour, 255], ((low + y) * width + left + x) * 4);
      pixels.set([128, 128, 90, 20], ((low + cell + y) * width + left + x) * 4);
      pixels.set([deep, 0, 40, 0], ((halfLow + (y >> 1)) * width + halfLeft + (x >> 1)) * 4);
    }
  }
  return { pixels, width, face: cell, at, small };
}

test('네모만 오려 겹치지 않게 붙이고, 빈 곳은 이웃한 색으로 채운다', () => {
  const cell = 64, count = 27, film = filmOf(count, cell, i => [5 + i % 3, 7, 30 + i, 20 + i % 5, [40, 90, 160], 60 + i]), every = Array.from({ length: count }, (_, i) => i);
  const rects = cropCells(film, every, cell), tall = shelve(rects), page = layPage(film, rects, tall);
  assert.equal(tall % 16, 0);
  for (const [i, rect] of rects.entries()) {
    assert.ok(rect.x <= 5 + i % 3 && rect.x + rect.w >= 5 + i % 3 + 30 + i && rect.y <= 7 && rect.y + rect.h >= 27 + i % 5);
    assert.ok([rect.x, rect.y, rect.w, rect.h, rect.u, rect.v].every(v => v % 2 === 0), '깊이 그림의 절반 자리에 맞는다');
    assert.ok(rect.u + rect.w <= pageWidth && rect.v + rect.h <= tall);
    assert.ok(Math.abs(rect.near[0] - (60 + i) / 255) < .01);
    for (const other of rects.slice(i + 1)) assert.ok(rect.u + rect.w <= other.u || other.u + other.w <= rect.u || rect.v + rect.h <= other.v || other.v + other.h <= rect.v, '겹치지 않는다');
  }
  const covered = page.color.filter((_, i) => i % 4 === 3).reduce((sum, v) => sum + (v > 0), 0);
  assert.equal(covered, every.reduce((sum, i) => sum + (30 + i) * (20 + i % 5), 0));
  for (let i = 0; i < page.color.length; i += 4) assert.deepEqual([...page.color.subarray(i, i + 3)], [40, 90, 160]);
  assert.equal(page.relief.length, page.color.length / 4);
  assert.equal(layPage(film, rects, tall, false).relief, undefined);
});

test('형상이 같아도 도장이 다르면 좌우가 다른 조각이다', () => {
  const views = viewsOf(rule), cell = 64, mirrored = side => side > 8 ? 16 - side : side;
  const plain = filmOf(48, cell, i => { const turn = i % 16, w = 20 + mirrored(turn) * 2, x = turn > 8 ? cell - 10 - w : 10; return [x, 12, w, 30, [120, 110, 80]]; });
  assert.ok(lopsided(plain, views, cell, plain.at) < .001);
  const painted = filmOf(48, cell, i => { const turn = i % 16, w = 20 + mirrored(turn) * 2, x = turn > 8 ? cell - 10 - w : 10; return [x, 12, w, 30, at => at < 32 ? [160, 150, 110] : [40, 50, 40]]; });
  assert.ok(lopsided(painted, views, cell, painted.at) > .2);
});

test('쪽은 가장 낮은 기둥에 쌓고, 자리가 없으면 주지 않는다', () => {
  const free = columns(512, 100);
  assert.deepEqual([free.take(60), free.take(30), free.take(40)], [{ x: 0, y: 0 }, { x: 256, y: 0 }, { x: 256, y: 30 }]);
  assert.equal(free.full, .65);
  assert.equal(free.take(48), undefined);
});

/** 찍는 대신 정해 둔 필름을 돌려주는 렌더러. */
function stand({ capacity = 8, size = [512, 512], relief = true } = {}) {
  const sent = [], gone = [];
  const renderer = { autoClear: true, extensions: { has: () => false }, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: out => out, getClearAlpha: () => 0, setClearColor() {}, clear() {}, render() {}, initTexture() {},
    copyTextureToTexture(from, to, area, at, before, level) { sent.push([to, level, at.x, at.y, from.image.width, from.image.height]); },
    async readRenderTargetPixelsAsync(target, x, y, w, h, out) { const rows = h / (128 * 2.5), { pixels } = filmOf(Math.min(48, rows * 9), 128, () => [44, 50, 40, 20, [90, 90, 60]]); out.set(pixels.subarray(0, out.length)); } };
  const cards = openCards({ renderer, lifetime: { defer: run => gone.push(run) }, rule, size, capacity, layer: 7, name: 'Impostor enemy', paint: new T.MeshStandardMaterial(), relief, shift: 8 });
  const mesh = new T.Mesh(new T.BoxGeometry(4, 2, 8), new T.MeshStandardMaterial()); mesh.matrixWorld.makeTranslation(0, 1, 0);
  return { cards, sent, gone, shot: { meshes: [mesh], burnt: [new T.MeshStandardMaterial()], length: 10 } };
}
const lookAt = (x, y, z, far = 2000) => { const camera = new T.PerspectiveCamera(44, 2, .5, far); camera.position.set(x, y, z); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true); camera.updateProjectionMatrix(); return camera; };

test('찍은 그림은 단계마다 제자리에 올리고, 재질과 메시는 처음 그대로 돌려놓는다', async () => {
  const { cards, sent, shot } = stand(), { material } = shot.meshes[0], id = await cards.shoot(shot);
  assert.equal(id, 0);
  assert.equal(shot.meshes[0].material, material);
  assert.equal(cards.pieces[0].shots, rule.mirrored * rule.rises);
  // 색과 겉은 세 단계, 절반 크기인 깊이는 두 단계다.
  assert.deepEqual(sent.map(([, level]) => level), [0, 1, 2, 0, 1, 2, 0, 1]);
  await cards.shoot(shot);
  const second = sent.slice(8);
  for (const [, level, x, y] of second.slice(0, 3)) assert.deepEqual([x, y], [256 >> level, 0]);
  assert.equal(cards.bytes, (512 * 512 * (1 + 1 / 4 + 1 / 16) * 2 + 256 * 256 * 1.25) * 4);
});

test('그림에 자리가 없으면 번호를 주지 않는다', async () => {
  const { cards, shot } = stand({ size: [256, 128] });
  assert.equal(await cards.shoot(shot), undefined);
  assert.equal(cards.pieces.length, 0);
});

test('화면 안의 그림판만 적고, 묶음의 경계는 적은 것을 모두 감싼다', async () => {
  const { cards, shot } = stand({ capacity: 3 }), id = await cards.shoot(shot), camera = lookAt(0, 20, 100), at = (x, z) => new T.Matrix4().makeRotationY(.4).setPosition(x, 0, z);
  const { mesh } = cards, { array } = mesh.geometry.attributes.cardX.data;
  cards.begin(camera, 820);
  assert.equal(cards.put(id, at(0, 0)), true);
  assert.equal(cards.put(id, at(0, 300)), false, '카메라 뒤');
  assert.equal(cards.put(id, at(900, 0)), false, '화면 옆');
  assert.equal(cards.put(id, at(20, -30), -.25, 1, .5), true);
  cards.end();
  assert.equal(mesh.visible, true);
  assert.equal(mesh.frustumCulled, true);
  assert.equal(mesh.geometry.instanceCount, 2);
  assert.deepEqual(mesh.geometry.attributes.cardX.data.updateRanges, [{ start: 0, count: stride * 2 }]);
  assert.deepEqual([...array.subarray(stride + 25, stride + 28)], [-.25, 1, .5]);
  assert.ok(array.subarray(12, 16).every(v => v >= 0 && v <= 1));
  const sphere = mesh.geometry.boundingSphere.clone().translate(camera.position), { reach } = cards.pieces[id];
  for (const [x, z] of [[0, 0], [20, -30]]) assert.ok(sphere.center.distanceTo(new T.Vector3(x, 1, z)) + reach <= sphere.radius + 1e-3);
  cards.begin(camera, 820);
  assert.deepEqual([0, 1, 2, 3].map(i => cards.put(id, at(i * 5, 0))), [true, true, true, false], '정한 수를 넘기지 않는다');
  cards.begin(camera, 820); cards.end();
  assert.equal(mesh.visible, false);
});

test('멀어질수록 그림의 작은 단계를 고른다', async () => {
  const { cards, shot } = stand(), id = await cards.shoot(shot), { array } = cards.mesh.geometry.attributes.cardX.data, stage = metres => { cards.begin(lookAt(0, 0, metres), 820); cards.put(id, new T.Matrix4()); return array[31]; };
  // 10m 기체를 80화소로 찍었다. 820 / 102.5 = 8화소/m 가 찍은 화소와 같다.
  assert.ok(Math.abs(stage(103.5) - 0) < .02);
  assert.ok(Math.abs(stage(206) - 1) < .02);
  assert.equal(stage(40), 0);
});

test('지금 three 의 셰이더에서 바꿀 자리를 모두 찾는다', () => {
  for (const [relief, shift] of [[undefined, 0], [new T.Texture(), 0], [new T.Texture(), 8]]) {
    const material = cardPaint(new T.MeshStandardMaterial(), { colour: new T.Texture(), surface: new T.Texture(), relief }, { shift }), shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader);
    assert.ok(shader.uniforms.cardColour && Boolean(shader.uniforms.cardRelief) === Boolean(relief));
    assert.ok(!/gl_FragDepth/.test(shader.fragmentShader), '화소에서 깊이를 적지 않는다');
  }
});
