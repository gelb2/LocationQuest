// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { sunLight } from './lighting.js';
import { mappedLighting } from './world-real/lighting.js';
import { fightSeat } from './world-real/shadow-area.js';
import { recast } from './world-real/shadow-casters.js';
import { joinEye, mostEyes } from './world-real/shadow-seat.js';
import { landingShadow } from './world-real/shadow-steps.js';
import { openStages } from './world-real/stage-pick.js';

/** 그림자 맵을 그리는 순서만 따르는 렌더러. `baked` 는 지도나 조각을 구울 때마다 그 빛을 받는다. */
function recorder(baked) {
  const shadowMap = { needsUpdate: false, autoUpdate: false, render(lights) {
    if (!shadowMap.needsUpdate && !shadowMap.autoUpdate) return;
    for (const light of lights) { light.shadow.updateMatrices(light); baked?.(light); }
    shadowMap.needsUpdate = false;
  } };
  // 깊이만 붙인 프레임버퍼를 만들고 옮기는 부름은 받기만 한다.
  const gl = { FRAMEBUFFER_COMPLETE: 1, createFramebuffer: () => ({}), deleteFramebuffer() {}, framebufferTexture2D() {}, drawBuffers() {}, readBuffer() {}, checkFramebufferStatus: () => 1, blitFramebuffer() {} };
  return { shadowMap, capabilities: {}, extensions: { has: () => false }, getContext: () => gl, state: { bindFramebuffer() {} }, properties: { get: () => ({}) }, initTexture() {},
    setRenderTargetFramebuffer() {}, initRenderTarget() {}, copyTextureToTexture() {}, getRenderTarget: () => null, setRenderTarget() {} };
}

test('넓은 그림자를 나눠 그리는 동안 전차 그림자를 얹는 카메라는 쓰고 있는 그림자 맵과 맞는다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0);
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 1150 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 16 / 9, .5, 9500), { shadow } = lighting.sun;
  const look = away => { camera.position.set(0, 2 + Math.sin(.36) * away, Math.cos(.36) * away); camera.lookAt(0, 2, 0); camera.updateMatrixWorld(); };
  const frame = staged => { scene.updateMatrixWorld(); lighting.follow(camera, true, staged); scene.updateMatrixWorld(); renderer.shadowMap.render([lighting.sun], scene, camera); };
  const read = new Vector3(), put = new Vector3(), reaches = new Set();
  look(34);
  frame(false);
  for (const away of [34, 120, 60, 185, 34]) {
    look(away);
    for (let step = 0; step < 12; step++) {
      frame(true);
      reaches.add(shadow.camera.right);
      for (const at of [[3, 2, 0], [-40, 0, 25]]) {
        read.set(...at).applyMatrix4(shadow.matrix);
        put.set(...at).applyMatrix4(shadow.camera.matrixWorldInverse).applyMatrix4(shadow.camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
        assert.ok(read.distanceTo(put) < 1e-6, `${away}m ${step}번째 장면: ${read.distanceTo(put).toFixed(4)}`);
      }
    }
  }
  assert.ok(reaches.size >= 3);
});

test('하늘에서 내려온 전투는 첫 지도만 네 조각으로 나누고, 그 뒤로는 부술 때마다 한 장에 한 번만 그린다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0), descent = landingShadow(lighting.sun), { shadowMap } = renderer;
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 800 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 16 / 9, .5, 9500);
  camera.position.set(0, 14, 32); camera.lookAt(0, 2, 0); camera.updateMatrixWorld();
  assert.equal(descent.staged(true), false, '바로 연 전투는 나누지 않는다');
  descent.land();
  /** 0.2초마다 부수는 `frames` 장 가운데 서 있는 것의 그림자를 그린 장. */
  const drew = (frames, fighting) => {
    let whole = 0;
    for (let i = 0; i < frames; i++) {
      if (i % 8 === 0) shadowMap.needsUpdate = true;
      scene.updateMatrixWorld(); lighting.follow(camera, i % 2 === 0, descent.staged(fighting)); scene.updateMatrixWorld();
      let sent = 0; const { render } = shadowMap; Object.defineProperty(shadowMap, 'needsUpdate', { configurable: true, enumerable: true, get: () => due, set(value) { if (due && !value) sent++; due = value; } });
      render.call(shadowMap, [lighting.sun], scene, camera);
      if (sent) whole++;
    }
    return whole;
  };
  let due = shadowMap.needsUpdate;
  assert.equal(drew(8, true), 4, '첫 지도는 네 조각이다');
  drew(8, true);
  assert.equal(drew(80, true), 10, '그 뒤로는 0.2초에 한 장이다');
  assert.ok(drew(80, false) >= 36, '탐색은 전처럼 나눈다');
  descent.land();
  assert.ok(descent.staged(true), '다시 내려오면 첫 지도를 또 나눈다');
});

test('들고 나는 조각은 지금의 그림자 지도에 걸칠 때만 지도를 다시 그리게 한다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0), { shadowMap } = renderer;
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 800 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 16 / 9, .5, 9500);
  camera.position.set(0, 14, 32); camera.lookAt(0, 2, 0); camera.updateMatrixWorld();
  lighting.follow(camera, true, false);
  assert.equal(shadowMap.needsUpdate, true);
  scene.updateMatrixWorld(); shadowMap.render([lighting.sun], scene, camera);
  const asks = (x, cast) => {
    const group = new Group(), mesh = new Mesh(new BoxGeometry(20, 20, 20));
    mesh.castShadow = cast; mesh.geometry.computeBoundingSphere(); mesh.position.x = x;
    group.add(mesh); group.updateMatrixWorld(true);
    shadowMap.needsUpdate = false; recast(renderer, lighting.sun, group);
    return shadowMap.needsUpdate;
  };
  assert.equal(asks(0, true), true);
  assert.equal(asks(2000, true), false, '지도 밖이다');
  assert.equal(asks(0, false), false, '그림자를 드리우지 않는다');
});

test('전투의 그림자 지도는 들어온 자리에서 이어 가다가 전차가 멀어질 때마다 옮기고, 나가면 탐색의 자리로 돌아온다', () => {
  const renderer = recorder(), scene = new Scene(), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0), { shadowMap } = renderer, seat = fightSeat(lighting.sun);
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 800 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  const camera = new PerspectiveCamera(44, 844 / 390, .5, 9500), tank = new Vector3();
  const go = (z, fighting = true, seconds = 0) => {
    tank.set(0, 2, z); camera.position.set(0, 16, z + 37); camera.lookAt(tank); camera.updateMatrixWorld();
    shadowMap.needsUpdate = false;
    seat.watch(camera, fighting ? tank : undefined, seconds);
    lighting.follow(camera, true, false);
    return shadowMap.needsUpdate;
  };
  assert.equal(go(0, false), true);
  go(0);
  // 60m/s로 600m를 달린다. 반폭 130m의 4분의 1마다 한 번이다.
  let redrawn = 0;
  for (let i = 1; i <= 400; i++) if (go(-i * 1.5, true, i / 40)) redrawn++;
  assert.ok(redrawn >= 16 && redrawn <= 19, String(redrawn));
  assert.ok(Math.abs(lighting.sun.target.position.z + 600) < 130 * .4);
  assert.equal(lighting.sun.shadow.camera.right, 130);
  // 나갔다가 같은 자리로 다시 들어와도 지도는 전차를 따라간다.
  go(-600, false, 11); go(-600, true, 12);
  redrawn = 0;
  for (let i = 1; i <= 100; i++) if (go(-600 - i * 1.5, true, 12 + i / 40)) redrawn++;
  assert.ok(redrawn >= 4 && redrawn <= 6, String(redrawn));
});

/** 땅에서 `x` 만 옮기는 눈과 그 지도. `room` 은 구울 때마다 뺀 칸까지 남은 거리로 적는 값이다. 구울 때마다 [통째·조각·덧붙임, 눈의 x]를 `bakes` 에 적는다. 덧붙임의 눈은 새로 더한 눈이다. */
function walk(room) {
  const bakes = [], post = new Mesh(), renderer = recorder(light => {
    const { eye } = light.shadow.camera.userData, adding = eye?.adding;
    bakes.push([light === lighting.sun ? '통째' : adding ? '덧붙임' : '조각', adding ? eye.more[(eye.count - 1) * 3] : eye?.x]);
    if (!eye) return;
    eye.room = Math.min(eye.room, room);
    if (!adding && room < Infinity) eye.meshes.push(post);
  });
  const scene = new Scene().add(post), lighting = mappedLighting(scene, renderer, { around: () => ({ x: 0, z: 0 }) }, () => 0), camera = new PerspectiveCamera(44, 844 / 390, .5, 9500), tank = new Vector3(0, 2, 0), seat = fightSeat(lighting.sun), { sun } = lighting;
  lighting.apply(undefined, { ...sunLight({ day: 225, minute: 800 }), key: undefined }, { wet: {}, facades: [] }, { light() {} }, { light() {} });
  camera.position.set(0, 16, 37); camera.lookAt(tank);
  const frame = (x, step = true, at = 0) => {
    tank.x = at; camera.position.x = x; camera.updateMatrixWorld();
    openStages(camera, 663, { battle: true, touch: true });
    seat.watch(camera, tank, 0); lighting.follow(camera, step, false);
    scene.updateMatrixWorld(); renderer.shadowMap.render([sun], scene, camera);
    sun.userData.recast = false;
  };
  /** 지도의 자리는 두고 눈만 옮긴 장. `whole` 이면 이 장에 통째로 굽는다. */
  const shoot = (x, { y = 16, whole = false } = {}) => {
    camera.position.set(x, y, 37); camera.updateMatrixWorld();
    openStages(camera, 663, { battle: true, touch: true });
    if (whole) renderer.shadowMap.needsUpdate = true;
    scene.updateMatrixWorld(); renderer.shadowMap.render([sun], scene, camera);
    sun.userData.recast = false;
  };
  frame(0); bakes.length = 0;
  return { bakes, frame, shoot, sun, renderer, eye: () => sun.shadow.camera.userData.eye };
}

test('눈이 여유를 넘은 장에만 지금 눈을 더해 덧붙이고, 기준 눈과 지도는 그대로 둔다. 되돌아오는 길에는 그리지 않는다', () => {
  const { bakes, frame, sun, eye } = walk(23.1), { matrix } = sun.shadow, before = matrix.clone();
  for (const x of [10, 19, 23]) frame(x);
  assert.equal(bakes.length, 0, '여유 안에서는 그리지 않는다');
  frame(24);
  assert.deepEqual(bakes, [['덧붙임', 24]]);
  for (const x of [24, 40, 24, 10, 0, -20, 0, 30, 47]) frame(x);
  assert.equal(bakes.length, 1, '더한 눈의 여유 안이다');
  frame(48); frame(60);
  assert.deepEqual(bakes.slice(1), [['덧붙임', 48]]);
  assert.deepEqual([eye().x, eye().count, Boolean(sun.userData.casting), sun.userData.stepped], [0, 2, false, undefined]);
  assert.ok(matrix.elements.every((value, i) => Math.abs(value - before.elements[i]) < 1e-9), '빛의 자리는 그대로다');
});

test('같은 자리를 통째로 다시 구우면 더한 눈을 지키고, 지도가 옮겨 가면 비운다', () => {
  const { bakes, frame, renderer, eye } = walk(23.1);
  frame(24);
  renderer.shadowMap.needsUpdate = true; frame(48);
  assert.deepEqual([bakes, eye().x, eye().count], [[['덧붙임', 24], ['통째', 0]], 0, 2], '굽는 장의 눈도 함께 담아 덧붙일 것이 없다');
  frame(400, true, 400);
  assert.deepEqual([bakes.slice(2), eye().x, eye().count], [[['통째', 400]], 400, 0]);
});

test('눈이 한 번에 멀리 옮겨 가면 덧붙이기만 하고, 통째로 구울 때에야 옛 눈을 버린다', () => {
  const { bakes, shoot, eye } = walk(23.1);
  shoot(24); shoot(144);
  assert.deepEqual([bakes, eye().x, eye().count], [[['덧붙임', 24], ['덧붙임', 144]], 0, 2], '통째로 굽지 않는 장에는 쓰고 있는 지도의 눈을 지킨다');
  shoot(144, { whole: true });
  assert.deepEqual([bakes.slice(2), eye().x, eye().count], [[['통째', 144]], 144, 0]);
  // 뺀 칸이 없어 여유가 끝없는 지도에서도 같은 거리로 버린다.
  const free = walk(Infinity);
  free.shoot(144, { whole: true });
  assert.deepEqual([free.bakes, free.eye().x], [[['통째', 144]], 144]);
});

test('높이만 달라진 옛 눈도 64m를 넘으면 버리고, 그 안이면 지킨다', () => {
  for (const [rise, count] of [[60, 1], [64, 1], [65, 0]]) {
    const { bakes, shoot, eye } = walk(23.1);
    shoot(0, { y: 16 + rise });
    assert.equal(eye().count, 1);
    shoot(0, { whole: true });
    assert.deepEqual([bakes.at(-1), eye().y, eye().count], [['통째', 0], 16, count], `${rise}m`);
  }
});

test('먼 곳에서 더한 눈은 목록의 가운데에 있어도, 제자리로 돌아와 통째로 구울 때 버린다', () => {
  const { bakes, shoot, eye } = walk(23.1);
  shoot(24); shoot(144); shoot(48); shoot(0);
  assert.deepEqual([bakes.length, eye().count], [3, 3], '돌아오는 것만으로는 버리지 않는다');
  shoot(0, { whole: true });
  assert.deepEqual([bakes.slice(3), eye().x, eye().count], [[['통째', 0]], 0, 0]);
  shoot(24);
  assert.deepEqual(bakes.slice(4), [['덧붙임', 24]], '버린 눈의 칸은 다시 다가가면 덧붙인다');
});

test('60m 안을 오가는 동안에는 통째로 구워도 눈을 모두 지켜 다시 덧붙이지 않는다', () => {
  const { bakes, shoot, eye } = walk(23.1);
  for (const x of [24, 48, 60]) shoot(x);
  for (const x of [60, 0]) shoot(x, { whole: true });
  for (const x of [24, 48, 60, 0]) shoot(x);
  assert.deepEqual([bakes, eye().count], [[['덧붙임', 24], ['덧붙임', 48], ['통째', 0], ['통째', 0]], 2]);
});

test('더한 눈의 자리가 다 차면 한 번만 통째로 굽고 새로 센다', () => {
  const { bakes, frame, sun, eye } = walk(23.1), descent = landingShadow(sun);
  descent.land();
  for (let i = 0; i < mostEyes; i++) assert.equal(joinEye(eye(), { x: 5000 + i, y: 0, z: 0 }), true);
  assert.equal(joinEye(eye(), { x: 0, y: 0, z: 0 }), false);
  frame(24);
  assert.deepEqual([bakes, eye().count], [[['통째', 24]], 0]);
  frame(24);
  assert.equal(bakes.length, 1);
  assert.equal(descent.staged(true), true, '눈 때문에 구운 지도는 내려선 뒤의 첫 지도로 세지 않는다');
});

test('해의 지도에 끝 밖의 칸이 없으면 눈이 움직여도 굽지 않고, 같은 자리의 통째 굽기는 기준 눈을 지킨다', () => {
  const free = walk(Infinity);
  for (const x of [10, 30, 60, 20]) free.frame(x);
  assert.equal(free.bakes.length, 0);
  const { bakes, frame, renderer, eye } = walk(23.1);
  frame(15);
  renderer.shadowMap.needsUpdate = true; frame(15);
  assert.deepEqual([bakes, eye().x], [[['통째', 0]], 0]);
});

test('덧붙인 장은 내려선 뒤의 첫 지도로 세지 않는다', () => {
  const { bakes, frame, sun } = walk(23.1), descent = landingShadow(sun);
  descent.land();
  frame(41);
  assert.deepEqual([bakes, sun.userData.stepped], [[['덧붙임', 41]], undefined]);
  assert.equal(descent.staged(true), true);
});
