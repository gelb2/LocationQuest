// 정본: [멀리 있는 폭발](../../design/RENDERING-STRATEGY-CANON.md#먼지가-칠하는-넓이)
// 카메라 뒤와 바로 앞의 먼지는 셰이더가 지운다. 그 줄을 보내지 않는지, 보이는 줄은 하나도 빠지지 않는지 실제 셰이더를 돌려 견준다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene } from 'three';
import { looksOf } from '../../verification/draw-rules/paint.mjs';
import { makeShooter } from '../../verification/draw-rules/shots.mjs';

test('눈앞에서 다 옅어진 먼지는 보내지 않고, 보이는 먼지는 하나도 빠지지 않는다', async t => {
  const ctx = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} };
  globalThis.location = { search: '?battle&seed=17' };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { delete globalThis.location; delete globalThis.document; });
  const { field } = await import('../../game-mode/src/field/hook.js'), { makeDust } = await import('./battle/dust.js'), { view } = await import('./battle/effect-view.js');
  field.height = field.land = () => 0;
  let seed = 29;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * random();
  t.mock.method(Math, 'random', random);
  const dust = makeDust(new Uint8Array(4)), shooter = makeShooter(), scene = new Scene(), camera = new PerspectiveCamera(44, 2, .5, 2000), height = 663, renderer = { ...shooter.stand, getContext: () => shooter.gl, getRenderTarget: () => null, domElement: { height } };
  scene.add(dust.mesh);
  camera.position.set(0, 3, 0); camera.lookAt(0, 3, -10); camera.updateMatrixWorld(); dust.mesh.layers.enable(0);
  /** 보낸 줄 가운데 셰이더가 그리는 수와 지우는 수. */
  const count = () => { const [draw] = shooter.shoot(renderer, scene, camera); if (!draw) return [0, 0]; const { looks, dead } = looksOf(draw, { camera, height, scene, renderer }); return [looks.length, dead]; };
  let kept = 0, dropped = 0;
  for (let round = 0; round < 24; round++) {
    const start = round * 10;
    dust.update(start);
    // 한 폭발의 덩이가 카메라의 앞뒤로 흩어진다. 셰이더를 돌려 보는 수(32줄)를 넘지 않는다.
    const from = between(-14, 0);
    for (let i = 0; i < 30; i++) field.puff(between(-3, 3), between(.5, 4), from + between(-4, 4), between(-4, 4), between(0, 3), between(-9, 9), between(.4, 2), between(3, 9), between(2, 4), between(.2, .9), .5, false, 0, i % 3 ? 0 : .7);
    for (const age of [.05, .4, 1.1, 1.9]) {
      dust.update(start + age);
      view.rest(); dust.look();
      const [all] = count();
      view.look(camera, height); dust.look();
      const [shown, wasted] = count();
      assert.equal(shown, all, `${round}번째 폭발 ${age}초 뒤에 보이는 먼지가 빠졌다`);
      // 문턱의 1% 안에 걸린 것은 소수의 오차로 갈릴 수 있어 보낸다.
      assert.ok(wasted <= 2, `${round}번째 폭발 ${age}초 뒤에 지워질 먼지 ${wasted}줄을 보낸다`);
      kept += shown; dropped += 30 - shown;
    }
  }
  assert.ok(kept > 500 && dropped > 500, `${kept} ${dropped}`);
  // 불티는 화소가 버린다(불투명도 .01 아래). 눈앞의 것은 보내지 않고 멀어진 것은 보낸다.
  dust.update(1000);
  for (const z of [3, -2, -12]) field.puff(0, 3, z, 0, 0, 0, .2, .2, 2, .9, .5, true);
  dust.update(1000.2); view.look(camera, height); dust.look();
  assert.equal(dust.puffs.counts().sent, 1);
});
