// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 임포스터 묶음의 셈: 방향 고르기, 오려 붙이기, 자리 적기와 컬링. 그림은 GPU 대신 정해 둔 필름으로 갈음한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { cardRenderer, filmOf } from './cards.fixture.mjs';
import { openCards } from './cards/index.js';
import { columns, cropCells, layPage, lopsided, pageWidth, shelve } from './cards/page.js';
import { cardPaint, stride } from './cards/paint.js';
import { aimOf, axesOf, beside, pick, sourceOf, spans, viewsOf } from './cards/views.js';
import { halfFacing, halfPicture, keepThin } from './pictures/astc-rgba.js';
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

test('이웃 칸은 눈이 치우친 쪽이고, 높이는 절반만 친다', () => {
  const views = viewsOf({ turns: 16, rises: 3 }), at = (turn, rise) => { const yaw = turn * Math.PI / 180, pitch = rise * Math.PI / 180; return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]; };
  const next = (turn, rise) => { const eye = at(turn, rise), own = pick(views, ...eye); return [own, beside(views, own, ...eye)]; };
  assert.deepEqual(next(9, 12.5), [0, 1]);
  assert.deepEqual(next(-9, 12.5), [0, 15]);
  // 높이가 10도 어긋나고 방향이 6도 어긋나면 옆 칸, 방향이 거의 맞으면 위 칸이다.
  assert.deepEqual(next(6, 22.5), [0, 1]);
  assert.deepEqual(next(1, 22.5), [0, 16]);
  // 가장 낮은 줄의 아래와 가장 높은 줄의 위에는 칸이 없다.
  assert.deepEqual(next(1, 2), [0, 1]);
  assert.deepEqual(next(1, 85), [32, 33]);
});

test('한 화소보다 가는 줄은 줄인 단계에서도 끊기지 않는다', () => {
  const w = 32, h = 16, pixels = new Uint8Array(w * h * 4);
  for (let x = 4; x < 28; x++) pixels[(7 * w + x) * 4 + 3] = 70;
  for (const [data, wide, tall] of [[keepThin(pixels, w, h), w, h], [keepThin(halfPicture(pixels, w, h), w / 2, h / 2), w / 2, h / 2]]) {
    for (let x = 4 * wide / w; x < 28 * wide / w; x++) assert.ok(Array.from({ length: tall }, (_, y) => data[(y * wide + x) * 4 + 3]).some(alpha => alpha >= 115), `${wide} ${x}`);
  }
});

test('줄인 단계에서도 다른 쪽을 보는 면의 법선은 섞지 않는다', () => {
  const row = (x, y) => [Math.round((x + 1) * 127.5), Math.round((y + 1) * 127.5), 100, 200], up = row(0, .8), side = row(.9, -.2), near = row(.1, .75);
  const half = (...four) => [...halfFacing(new Uint8Array(four.flat()), 2, 2, .8)], apart = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  assert.ok(apart(half(up, up, up, side), up) <= 1, '한 화소만 벽이면 지붕이다');
  assert.ok(Math.min(apart(half(up, up, side, side), up), apart(half(up, up, side, side), side)) <= 1, '반반이면 둘 가운데 하나다');
  const smooth = half(up, near, up, near);
  assert.ok(smooth[0] > up[0] && smooth[0] < near[0], '비슷한 쪽을 보는 면은 섞는다');
  assert.deepEqual(smooth.slice(2), [100, 200], '거칠기와 금속은 고르게 섞는다');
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

test('쪽은 들어가는 가장 높은 기둥에 쌓고, 자리가 없으면 주지 않는다', () => {
  const free = columns(512, 100);
  assert.deepEqual([free.take(60), free.take(30), free.take(40)], [{ x: 0, y: 0 }, { x: 0, y: 60 }, { x: 256, y: 0 }]);
  assert.equal(free.full, .65);
  assert.equal(free.take(61), undefined);
  assert.deepEqual(free.take(60), { x: 256, y: 40 }, '낮은 기둥에는 큰 쪽이 들어간다');
});

function stand({ capacity = 8, size = [512, 512], relief = true } = {}) {
  const renderer = cardRenderer(), { sent } = renderer, gone = [];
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
  for (const [, level, x, y] of second.slice(0, 3)) assert.deepEqual([x, y], [0, cards.pieces[0].tall >> level]);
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
  const { cards, shot } = stand(), id = await cards.shoot(shot), { array } = cards.mesh.geometry.attributes.cardX.data, stage = metres => { cards.begin(lookAt(0, 0, metres), 820); cards.put(id, new T.Matrix4()); return array[31] % 8; };
  // 10m 기체를 한 칸(`rule.cell`)의 화소로 찍었다. `same` m 떨어지면 화면의 화소가 찍은 화소와 같다.
  const same = 820 / (rule.cell / 10);
  assert.ok(Math.abs(stage(same + 1) - 0) < .02);
  assert.ok(Math.abs(stage(same * 2 + 1) - 1) < .02);
  assert.equal(stage(40), 0);
});

test('깊이를 따라가는 걸음은 옮겨 가는 화소만큼만 걷는다', async () => {
  const { cards, shot } = stand(), id = await cards.shoot(shot), { array } = cards.mesh.geometry.attributes.cardX.data;
  const { views, centre } = cards.pieces[id], [, , rise] = aimOf(views, 0), flat = Math.sqrt(1 - rise * rise);
  const steps = (turn, metres) => { cards.begin(lookAt(centre.x + Math.sin(turn) * flat * metres, centre.y + rise * metres, centre.z + Math.cos(turn) * flat * metres), 820); cards.put(id, new T.Matrix4()); const both = Math.floor(array[31] / 8); return [both % 16, both >> 4]; };
  // 찍은 방향에서 보면 옮겨 갈 것이 없고, 두 방향의 가운데(11.25도)에서 가장 많이 옮긴다.
  const [[straight], [aside, next], [small]] = [steps(0, 103), steps(.19, 103), steps(.19, 240)];
  assert.equal(straight, 2);
  assert.ok(aside > straight && aside <= 8 && next >= aside && next <= 15);
  assert.ok(small < aside, '작게 보이면 덜 걷는다');
});

test('지금 three 의 셰이더에서 바꿀 자리를 모두 찾는다', () => {
  for (const [relief, shift] of [[undefined, 0], [new T.Texture(), 0], [new T.Texture(), 8]]) {
    const material = cardPaint(new T.MeshStandardMaterial(), { colour: new T.Texture(), surface: new T.Texture(), relief }, { shift }), shader = { uniforms: {}, vertexShader: T.ShaderLib.standard.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader };
    material.onBeforeCompile(shader);
    assert.ok(shader.uniforms.cardColour && Boolean(shader.uniforms.cardRelief) === Boolean(relief));
    assert.ok(!/gl_FragDepth/.test(shader.fragmentShader), '화소에서 깊이를 적지 않는다');
  }
});
