// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { loadGame } from './battle-game.fixture.mjs';
import { host } from './battle/host.js';

const { game, mode, done } = await loadGame();
const standalone = await mode('input/pointer.js');
done();

test('독립 게임 장면의 그리기 목록에 조준점과 탄착점 고리가 들어간다', async () => {
  const { flightDrawables } = await import('./world-real/tile-warm.js');
  const rings = [standalone.aimTargetRing, standalone.gunImpactRing];
  const drawables = flightDrawables([game.scene], game.camera, false);
  for (const ring of rings) {
    assert.equal(ring.parent, game.scene);
    assert.ok(drawables.includes(ring));
  }
});

test('지도 전투 예열은 조준점과 탄착점 고리를 제외한다', async () => {
  host.canvas = game.canvas;
  const mapScene = new URL('./battle/scene.js', import.meta.url).href;
  const { scene, camera } = await import(mapScene);
  const { flightDrawables } = await import('./world-real/tile-warm.js');
  const pointer = new URL('../../game-mode/src/input/pointer.js?map-preview-rings', import.meta.url).href;
  const mapThree = new URL('./battle/three.js', import.meta.url).href;
  // 독립 화면에서 읽은 조작 상태와 지도에서 읽을 조작 상태를 따로 둔다.
  const mapLate = new URL('../../game-mode/src/late.js?map-preview-rings', import.meta.url).href;
  const hook = registerHooks({ resolve(id, context, next) {
    if (context.parentURL === pointer) {
      if (id === '../scene.js') return next(mapScene, context);
      if (id === '../compat/three.js') return next(mapThree, context);
      if (id === '../late.js') return next(mapLate, context);
    }
    return next(id, context);
  } });
  let rings;
  try {
    const { aimTargetRing, gunImpactRing } = await import(pointer);
    rings = [aimTargetRing, gunImpactRing];
  } finally {
    hook.deregister();
  }

  const drawables = flightDrawables([scene], camera, false);
  for (const ring of rings) {
    assert.equal(ring.parent, null);
    assert.equal(scene.getObjectByName(ring.name), undefined);
    assert.equal(drawables.includes(ring), false);
  }
});
