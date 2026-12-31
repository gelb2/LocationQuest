// 정본: [멀리 있는 폭발](../../design/RENDERING-STRATEGY-CANON.md#먼지가-칠하는-넓이)
// 화면에 걸친 폭발의 잔조각은 하나씩 고른다. 사라질 때까지 화면 밖인 것만 빠지는지, 다른 카메라에는 그대로 나가는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, PerspectiveCamera, Scene, Vector3 } from 'three';
import { frustumOf, makeShooter } from '../../verification/draw-rules/shots.mjs';

const pen = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {} }, height = 663;
globalThis.location ??= { search: '?battle&seed=17' };
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
const { caps, chipReach, makeDust } = await import('./battle/dust.js'), { view } = await import('./render/effect-view.js');

/** `from` 에서 `aim` 을 보는 카메라. (0, 5, 60)에서 앞을 보면 z 0 에서 가로 ±48.5m, 세로 5±24.2m 가 든다. */
function eye(from = [0, 5, 60], aim = [0, 5, 0]) {
  const camera = new PerspectiveCamera(44, 2, .5, 2000);
  camera.position.set(...from); camera.lookAt(...aim); camera.updateMatrixWorld();
  return camera;
}
function stage(t) {
  const dust = makeDust(new Uint8Array(4)), { grit, chips } = dust, { geometry } = grit, scene = new Scene().add(grit), shooter = makeShooter();
  const renderer = { ...shooter.stand, getContext: () => shooter.gl, getRenderTarget: () => null, domElement: { height } };
  grit.layers.enable(0);
  t.after(() => { view.rehearse(false); view.rest(); });
  let clock = 0;
  return { dust, grit, chips,
    /** 이름이 `name` 인 조각. `speed` 를 비우면 제자리에 멈춰 있고, 주면 5m 를 떨어지며 날아간다. */
    chip(name, x, y, z, speed, life = 100) { const [vx, vy, vz] = speed ?? [0, 0, 0]; chips.put(x, y, z, clock, vx, vy, vz, life, .3, .3, .3, speed ? y - 5 : y, name, 0, 0, 1); },
    look(camera, now = clock) { clock = now; dust.update(now); view.look(camera, height); dust.look(); },
    /** 본 화면에 보내는 조각의 이름. 보내는 차례 그대로다. */
    sent: () => Array.from({ length: chips.counts().sent }, (_, i) => geometry.attributes.from.data.array[i * 16 + 12]),
    /** 이 카메라로 그릴 때 실제로 나가는 줄의 수. 드로우콜이 없으면 비어 있다. */
    drawn: camera => shooter.shoot(renderer, scene, camera).map(({ instances }) => instances) };
}

test('화면에 걸친 폭발에서 사라질 때까지 밖인 조각만 빼고, 들어오거나 나가는 조각은 처음부터 보낸다', t => {
  const { chip, look, sent, drawn, grit } = stage(t), camera = eye();
  chip(1, 44, 5, 0); chip(2, 54, 5, 0); chip(3, 54, 5, 0, [-10, 0, 0]); chip(4, 45, 5, 0, [30, 0, 0]);
  look(camera);
  assert.deepEqual(sent(), [1, 3, 4]);
  assert.deepEqual(drawn(camera), [3]);
  // 물의 거울처럼 본 화면이 아닌 카메라는 뺀 조각까지 그린다. 그 뒤의 본 화면은 다시 셋이다.
  assert.deepEqual([drawn(eye([54, 5, 60], [54, 5, 0])), drawn(camera), grit.visible], [[4], [3], true]);
  // 시야 밖으로 돌았다가 돌아오면 같은 줄이 같은 차례로 선다.
  look(eye([0, 5, 60], [0, 5, 400]));
  assert.deepEqual([sent(), grit.visible], [[], false]);
  look(camera);
  assert.deepEqual(sent(), [1, 3, 4]);
  look(eye([10, 5, 60], [10, 5, 0]));
  assert.deepEqual(sent(), [1, 2, 3, 4], '카메라가 다가가면 뺐던 조각이 제자리로 돌아온다');
});

test('폭발의 네모만 화면 모서리에 걸치고 조각은 모두 밖이면, 본 화면에 빈 드로우콜을 보내지 않는다', t => {
  const { chip, look, sent, drawn } = stage(t), camera = eye();
  chip(1, 43, 31, 0); chip(2, 51, 25, 0);
  look(camera);
  assert.deepEqual([sent(), drawn(camera), drawn(eye([48, 28, 60], [48, 28, 0]))], [[], [], [2]]);
});

test('카메라가 멈춰 있으면 다시 견주지 않고, 새 조각이 난 폭발만 다시 본다', t => {
  const { chip, look, sent } = stage(t), camera = eye();
  chip(1, 44, 5, 0); chip(2, 54, 5, 0); chip(3, -44, 5, 0); chip(4, -54, 5, 0); chip(5, 0, 5, 0); chip(6, 1, 5, 0);
  const { mock } = t.mock.method(view, 'frames'), asked = () => { const count = mock.callCount(); mock.resetCalls(); return count; };
  look(camera);
  assert.deepEqual([asked(), sent()], [2 * 3 + 1, [1, 3, 5, 6]], '다 드는 폭발은 네모 하나만 본다');
  for (const now of [.1, .2, .3]) { look(camera, now); assert.equal(asked(), 0, `${now}초`); }
  chip(7, 54, 5, 0); chip(8, 53, 5, 0, [-10, 0, 0]);
  look(camera);
  assert.deepEqual([asked(), sent()], [3, [1, 3, 5, 6, 8]]);
});

test('탐색과 준비 그림에서는 고르지 않고, 준비를 마치면 본 화면의 줄을 다시 고른다', t => {
  const { dust, chip, look, sent, drawn } = stage(t), camera = eye();
  chip(1, 44, 5, 0); chip(2, 54, 5, 0);
  look(camera);
  assert.deepEqual(sent(), [1]);
  view.rehearse(true); dust.look();
  assert.deepEqual(sent(), [1, 2], '같은 카메라로 바로 준비해도 모두 보낸다');
  view.rehearse(false); dust.look();
  assert.deepEqual(sent(), [1]);
  view.rest(); dust.look();
  assert.deepEqual(sent(), [1, 2]);
  assert.deepEqual(drawn(camera), [2]);
  view.look(camera, height); view.rehearse(true);
  dust.chips.rehearse(new Vector3(0, 5, 0));
  assert.deepEqual(drawn(camera), [1]);
  view.rehearse(false); look(camera);
  assert.deepEqual([sent(), drawn(camera)], [[1], [1]]);
});

test('보관소를 돌려 쓰고 카메라가 옮겨 다녀도, 보내는 줄은 제 네모가 화면에 걸치는 줄과 같다', t => {
  const { chips: { data }, chip, look, sent } = stage(t), box = new Float64Array(6), bounds = new Box3(), low = new Vector3(), high = new Vector3(), spot = new Vector3();
  let seed = 29, name = 0, kept = 0, dropped = 0;
  const random = () => (seed = seed * 48271 % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * random();
  for (let round = 0; round < 14; round++) {
    look(eye(), round);
    for (let blast = 0; blast < 10; blast++) {
      const x = between(-60, 60), y = between(6, 30), z = between(-40, 50);
      for (let i = 0; i < 20; i++) chip(++name, x + between(-4, 4), y + between(-4, 4), z + between(-4, 4), [between(-9, 9), between(-3, 9), between(-9, 9)]);
    }
    for (const turn of [0, 1, 2]) {
      const from = [between(-20, 20), between(3, 40), between(55, 70)], camera = eye(from, turn ? [between(-60, 60), between(0, 30), 0] : undefined), frustum = frustumOf(camera), wanted = [];
      look(camera);
      const shown = sent(), held = new Set(shown);
      for (let row = 0; row < Math.min(name, caps.grit); row++) {
        const i = row * 16, id = data[i + 12];
        chipReach(data, i, box);
        if (frustum.intersectsBox(bounds.set(low.fromArray(box, 0), high.fromArray(box, 3)))) wanted.push(id); else dropped++;
        // 셰이더와 같은 움직임으로 땅에 닿을 때까지 따라가 본다.
        const [vx, vy, vz] = data.subarray(i + 4, i + 7), land = (vy + Math.sqrt(vy * vy + 28 * Math.max(0, data[i + 1] - data[i + 11]))) / 14;
        for (let step = 0; step <= 12; step++) {
          const at = land * step / 12;
          spot.set(data[i] + vx * at, data[i + 1] + vy * at - 7 * at * at, data[i + 2] + vz * at);
          if (frustum.containsPoint(spot)) assert.ok(held.has(id), `${round}번째 ${id}: ${at.toFixed(2)}초에 화면에 드는 조각이 빠졌다`);
        }
      }
      assert.deepEqual(shown, wanted, `${round}번째 시점 ${turn}`);
      kept += shown.length;
    }
  }
  assert.ok(name > caps.grit && kept > 500 && dropped > 500, `${name} ${kept} ${dropped}`);
});
