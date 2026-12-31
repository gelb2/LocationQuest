// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 그림판을 찍는 자리가 칸의 화소를 바꿀 때 셰이더를 다시 엮지 않고, 쓴 것을 모두 놓는지 본다. 셰이더를 엮는 일은 진짜 three.js 가 한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { filmOf } from './cards.fixture.mjs';
import { openCards } from './cards/index.js';
import { openStudio } from './cards/shoot.js';
import { viewsOf } from './cards/views.js';
import { pictures } from './shared/draw-rules.js';

const small = pictures.unit, large = { ...small, cell: pictures.player.cell }, roomOf = ({ cell }) => Math.ceil(cell * 1.6 / 8) * 8;
/** 필름의 폭으로 칸의 화소를 안다. */
const rooms = new Map([small, large].map(roomOf).map(room => [Math.floor(2048 / (room * 4)) * room, room]));

/** 빈 GL 에서 도는 진짜 렌더러. `links()` 는 셰이더를 엮은 횟수, `used` 는 쓴 렌더 타깃과 찍는 재질마다 놓은 횟수다. */
function machine(t) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), { linkProgram } = gl;
  let links = 0;
  gl.linkProgram = program => { links++; linkProgram(program); };
  const renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), { render, setRenderTarget } = renderer, used = new Map(), shots = [], hooks = {};
  t.after(() => renderer.dispose());
  const watch = each => { if (!each || used.has(each)) return; used.set(each, 0); each.addEventListener('dispose', () => used.set(each, used.get(each) + 1)); };
  renderer.setRenderTarget = (target, ...rest) => { watch(target); setRenderTarget.call(renderer, target, ...rest); };
  renderer.render = (scene, camera) => {
    hooks.render?.();
    for (const { material } of scene.children) { watch(material); if (material.name === 'Card shot') shots.push([material, material.color.getHexString()]); }
    render.call(renderer, scene, camera);
  };
  renderer.initTexture = renderer.copyTextureToTexture = () => {};
  renderer.readRenderTargetPixelsAsync = async ({ width }, x, y, w, h, out) => {
    await hooks.read?.();
    const room = rooms.get(width);
    if (!room) return;
    const across = width / room, { pixels } = filmOf(h / (room * 2.5) * across, room, () => [44, 50, 40, 20, [90, 90, 60]], across);
    out.set(pixels.subarray(0, out.length));
  };
  return { renderer, hooks, used, shots, links: () => links, released: () => [...used.values()].every(times => times === 1) };
}
const boxOf = colour => new T.Mesh(new T.BoxGeometry(4, 2, 8), new T.MeshStandardMaterial({ color: colour }));
function stand(t, turn) {
  const made = machine(t), gone = [], cards = openCards({ renderer: made.renderer, lifetime: { defer: run => gone.push(run) }, rule: small, size: [1024, 4096], capacity: 8, layer: 0, name: 'Impostor enemy', paint: new T.MeshStandardMaterial(), turn });
  const shotOf = (mesh, rule) => ({ meshes: [mesh], burnt: [mesh.userData.burnt ??= new T.MeshStandardMaterial({ color: '#332211' })], length: 10, rule });
  return { ...made, cards, shoot: (mesh, rule) => cards.shoot(shotOf(mesh, rule)), close: () => { for (const run of gone.toReversed()) run(); } };
}

test('칸의 화소가 바뀌어도 셰이더를 다시 엮지 않는다. 앞의 필름은 바로, 재질은 다 찍은 뒤에 놓는다', async t => {
  const { renderer, cards, shoot, used, shots, links, released, close } = stand(t), tank = boxOf('#808000'), enemy = boxOf('#004080');
  assert.equal(await shoot(tank, large), 0);
  const first = links(), targets = [...used.keys()].filter(each => each.isWebGLRenderTarget), own = [...used.keys()].filter(each => each.isMaterial);
  assert.ok(first > 0 && targets.length === 3 && own.length === 3, '두 줄과 필름, 찍는 재질 둘과 줄이는 재질');
  shots.length = 0;
  assert.equal(await shoot(enemy, small), 1);
  assert.deepEqual([...new Set(shots.map(([, colour]) => colour))].sort(), ['004080', '332211'], '다른 원본의 색으로 찍지 않는다');
  assert.ok(shots.every(([material]) => !own.includes(material)));
  assert.ok(targets.every(target => used.get(target) === 1), '앞의 필름은 바로 놓는다');
  assert.ok(own.every(material => used.get(material) === 0), '찍는 재질은 이어 쓴다');
  shots.length = 0;
  assert.equal(await shoot(tank, large), 2);
  assert.ok(shots.every(([material]) => own.includes(material)));
  assert.equal(links(), first, '크기를 두 번 바꿔도 새로 엮지 않는다');
  await cards.done();
  assert.ok(released(), '필름과 재질을 한 번씩 놓는다');
  assert.equal(renderer.info.programs.length, 0);
  close();
  assert.ok(released(), '닫을 때 두 번 놓지 않는다');
});

test('늦게 읽히는 필름은 칸의 화소가 바뀐 뒤에도 찍을 때의 자리로 읽는다', async t => {
  const { hooks, shoot, close, cards } = stand(t), tank = boxOf('#808000'), enemy = boxOf('#004080'), waiting = [];
  hooks.read = () => new Promise(resolve => waiting.push(resolve));
  const both = [shoot(tank, large), shoot(enemy, small)];
  while (waiting.length < 2) await new Promise(resolve => setImmediate(resolve));
  waiting[1](); await both[1];
  waiting[0](); await both[0];
  assert.deepEqual((await Promise.all(both)).toSorted(), [0, 1]);
  hooks.read = undefined;
  const plain = await shoot(tank, large), late = cards.pieces[await both[0]], again = cards.pieces[plain];
  // 앞의 넷은 그림에서의 자리다. 나머지는 찍은 네모와 방향이므로 늦게 읽어도 같다.
  const facts = ({ cells }) => [...cells].filter((_, i) => i % 16 > 1);
  assert.deepEqual([facts(late), late.dense, late.shots], [facts(again), again.dense, again.shots]);
  close();

  const { renderer } = machine(t), studio = openStudio(renderer, 32), mesh = boxOf('#ffffff');
  const film = await studio.take({ meshes: [mesh], centre: new T.Vector3(), reach: 5, views: viewsOf(small), asked: [0, 1, 20], scale: 2 }, work => work()), at = () => [0, 1, 20].map(index => [film.at(index), film.small(index)]), before = at();
  assert.equal(studio.room, 32);
  for (let turn = 0; turn < 2; turn++) {
    studio.resize(64);
    assert.equal(studio.room, 64, '같은 크기를 다시 넣어도 그대로다');
  }
  assert.deepEqual(at(), before);
  studio.close();
});

test('원본의 값이 바뀌면 새 값으로, 셰이더 처리가 바뀌면 새 재질로 찍는다', async t => {
  const { shoot, shots, used, released, cards } = stand(t), tank = boxOf('#808000');
  await shoot(tank, large);
  const [[own]] = shots;
  tank.material.color.set('#ff0000');
  shots.length = 0;
  await shoot(tank, small);
  assert.deepEqual([shots[0][0] === own, shots[0][1], own.name, own.blending], [true, 'ff0000', 'Card shot', T.NoBlending]);
  tank.material.onBeforeCompile = shader => { shader.fragmentShader = '// 다른 글\n' + shader.fragmentShader; };
  shots.length = 0;
  await shoot(tank, large);
  assert.notEqual(shots[0][0], own);
  assert.equal(used.get(own), 1, '쓰지 않는 사본은 바로 놓는다');
  await cards.done();
  assert.ok(released());
});

test('찍다가 닫거나 실패해도 남는 것이 없고 메시는 처음 그대로다', async t => {
  let open;
  const held = [], stopped = stand(t, work => open ? work() : new Promise(resolve => held.push(() => resolve(work())))), tank = boxOf('#808000'), { material } = tank;
  const cut = stopped.shoot(tank, large), next = stopped.shoot(tank, small), step = async () => { while (!held.length) await new Promise(resolve => setImmediate(resolve)); held.shift()(); };
  await step();
  while (!held.length) await new Promise(resolve => setImmediate(resolve));
  const count = stopped.used.size;
  assert.ok(count > 0);
  stopped.close(); open = true; await step();
  assert.deepEqual(await Promise.all([cut, next]), [undefined, undefined]);
  assert.equal(stopped.used.size, count, '닫은 뒤에는 새로 만들지 않는다');
  assert.ok(stopped.released());
  assert.equal(tank.material, material);

  const broken = stand(t);
  broken.hooks.render = () => { throw new Error('그리지 못함'); };
  await assert.rejects(broken.shoot(tank, large), /그리지 못함/);
  assert.equal(tank.material, material);
  broken.hooks.render = undefined;
  assert.equal(await broken.shoot(tank, small), 0, '실패한 다음 조각도 찍는다');
  await broken.cards.done();
  assert.ok(broken.released());
});
