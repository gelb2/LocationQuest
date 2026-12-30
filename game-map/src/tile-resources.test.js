// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Scene, Texture } from 'three';
import { keepOnGpuOnly, sceneLifetime, sceneResources } from './webgl-resources.js';
import { lampGlowTextures, makeLampGlow } from './world-real/lamp-glow.js';
import { tileResources } from './world-real/tile-resources.js';
import { trafficGlowTextures } from './world-real/traffic.js';

/** 읽을 때마다 `tick` ms 가 흐르는 시계로 나눠 비운다. 맥이 바빠도 한 걸음에 비우는 수가 같다. */
function fixture(tick = .1) {
  let time = 0;
  const scene = new Scene(), resources = sceneResources(scene), lifetime = sceneLifetime();
  const counts = new Map();
  function track(thing) {
    counts.set(thing, 0);
    thing.addEventListener('dispose', () => counts.set(thing, counts.get(thing) + 1));
    return thing;
  }
  const shared = track(new Texture()), bark = track(new MeshStandardMaterial({ map: shared }));
  const kit = { pictures: { shared }, twigs: {}, leaves: [], barks: [bark] };
  const { retire, release } = tileResources(resources, kit, undefined, () => time += tick);
  lifetime.defer(() => resources.release());
  lifetime.defer(retire.finish);
  const common = [shared, bark];
  function group(size = 128) {
    const group = new Group(), items = [], picture = track(new Texture()), shape = track(new BoxGeometry());
    const coat = track(new MeshStandardMaterial({ map: picture }));
    const layer = track(new MeshStandardMaterial({ map: shared }));
    layer.userData.extraTextures = [shared, picture];
    items.push(shape, coat, picture, layer);
    const branch = new Group();
    group.add(branch);
    for (let i = 0; i < size; i++) {
      const tree = track(new InstancedMesh(shape, bark, 1));
      tree.customDepthMaterial = layer;
      branch.add(tree);
      items.push(tree);
    }
    group.add(new Mesh(shape, [layer, coat, bark]));
    return { group, items };
  }
  const check = (items, n) => { for (const item of items) assert.equal(counts.get(item), n); };
  return { scene, lifetime, group, common, counts, check, retire, release };
}

test('시야에서 벗어난 조각 하나만 나눠 비우고 필수 조각의 자리는 즉시 돌려준다', () => {
  const { lifetime, group, common, counts, check, retire, release } = fixture();
  const old = group(), urgent = group(2);
  retire.start('left', old.group);
  assert.equal(retire.busy, true);
  check(old.items, 0);
  retire.advance();
  const some = old.items.filter(item => counts.get(item)).length;
  assert.ok(some > 0 && some < old.items.length);
  release(urgent.group);
  check(urgent.items, 1);
  check(common, 0);
  retire.finish('other');
  assert.equal(retire.busy, true);
  let steps = 0;
  while (retire.busy && steps++ < 256) retire.advance();
  assert.ok(steps > 0 && steps < 256);
  check(old.items, 1);
  check(common, 0);
  lifetime.close();
  check([...old.items, ...urgent.items, ...common], 1);
});

test('같은 조각으로 곧바로 돌아와도 전에 쓰던 조각만 끝까지 비운다', () => {
  const { scene, lifetime, group, common, check, retire } = fixture();
  const old = group(), fresh = group(3);
  retire.start('same', old.group);
  retire.advance();
  retire.finish('same');
  assert.equal(retire.busy, false);
  scene.add(fresh.group);
  retire.advance();
  check(old.items, 1);
  check([...common, ...fresh.items], 0);
  lifetime.close();
  check([...old.items, ...fresh.items, ...common], 1);
});

test('컨텍스트 유실이나 도중 오류가 있어도 나머지를 닫고 해제를 반복하지 않는다', () => {
  for (const fail of [false, true]) {
    const { lifetime, group, common, check, retire } = fixture();
    const old = group();
    const failure = new Error('조각 버퍼 해제');
    if (fail) old.items[6].addEventListener('dispose', () => { throw failure; });
    retire.start('closing', old.group);
    retire.advance();
    if (fail) assert.throws(() => lifetime.close(), error => error.errors[0].errors[0] === failure);
    else lifetime.close();
    assert.equal(retire.busy, false);
    retire.finish();
    lifetime.close();
    check([...old.items, ...common], 1);
  }
});

test('한 걸음이 정한 시간을 넘겨도 하나씩은 나아가 끝까지 비운다', () => {
  const { lifetime, group, common, check, retire } = fixture(5);
  const old = group(8);
  retire.start('left', old.group);
  let steps = 0;
  while (retire.busy && steps++ < 256) retire.advance();
  assert.ok(steps > 8 && steps < 256, String(steps));
  check(old.items, 1);
  check(common, 0);
  lifetime.close();
});

test('공유 64x64 캔버스 텍스처(lampGlowTextures·trafficGlowTextures)는 첫 GPU 업로드 후에도 재사용되고 타일 회수 시 유지된다', t => {
  const prevDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      width: 0, height: 0,
      getContext: () => ({
        fillStyle: '',
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {}, beginPath() {}, roundRect() {}, fill() {},
      }),
    }),
  };
  t.after(() => { globalThis.document = prevDocument; });

  const scene = new Scene(), resources = sceneResources(scene);
  const { sharedTextures, release } = tileResources(resources, { pictures: {}, twigs: {}, barks: [], leaves: [] });
  const lampA = lampGlowTextures(), trafficA = trafficGlowTextures();
  const disposed = new Map([...lampA, ...trafficA].map(tex => {
    const entry = { count: 0 };
    tex.addEventListener('dispose', () => entry.count++);
    return [tex, entry];
  }));
  for (const tex of [...lampA, ...trafficA]) { sharedTextures.add(tex); resources.useTextures([tex]); }

  const tile1 = new Group();
  makeLampGlow(tile1, [{ point: [0, 0], toRoad: [1, 0] }], () => 0);
  const [soft, beam] = trafficA;
  tile1.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: soft })), new Mesh(new BoxGeometry(), new MeshBasicMaterial({ map: beam })));
  scene.add(tile1);
  keepOnGpuOnly(tile1);

  for (const tex of [...lampA, ...trafficA]) tex.onUpdate?.(tex);
  assert.ok([...lampA, ...trafficA].every(tex => tex.image.width === 64 && tex.image.height === 64));

  const lampB = lampGlowTextures(), trafficB = trafficGlowTextures();
  assert.deepEqual(lampB, lampA);
  assert.deepEqual(trafficB, trafficA);

  tile1.removeFromParent();
  release(tile1);
  assert.ok([...lampA, ...trafficA].every(tex => disposed.get(tex).count === 0 && tex.image.width === 64));

  resources.release();
  assert.ok([...lampA, ...trafficA].every(tex => disposed.get(tex).count === 1));
  const lampNext = lampGlowTextures(), trafficNext = trafficGlowTextures();
  assert.notEqual(lampNext[0], lampA[0]);
  assert.notEqual(trafficNext[0], trafficA[0]);
  for (const tex of [...lampNext, ...trafficNext]) tex.dispose();
});
