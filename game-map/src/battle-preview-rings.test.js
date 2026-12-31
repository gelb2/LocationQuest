// 정본: [표적과 건카메라](../../design/BATTLE-CANON.md#표적과-건카메라)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadGame } from './battle-game.fixture.mjs';
import { bindCanvas } from './battle/host.js';

const dataModule = 'data:text/javascript,';
const mapScene = new URL('./battle/scene.js', import.meta.url).href;
const mapThree = new URL('./render/three.js', import.meta.url).href;

function useMapScene() {
  bindCanvas({ width: 1280, height: 720, style: {}, addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }) });
  return registerHooks({
    resolve(id, context, next) {
      if (context.parentURL?.includes('/game-mode/src/') && id.endsWith('/compat/three.js')) return next(mapThree, context);
      return next(id, context);
    },
    load(url, context, next) {
      if (url.startsWith(dataModule) && decodeURIComponent(url.slice(dataModule.length)).includes('export const scene = new T.Scene()')) {
        // 지도 빌드와 같은 장면을 렌더러 대역 대신 연결한다.
        return { format: 'module', shortCircuit: true, source: 'export * from ' + JSON.stringify(mapScene) };
      }
      return next(url, context);
    },
  });
}

async function checkRings(kind) {
  const hook = kind === 'map' ? useMapScene() : undefined;
  try {
    const { game, mode, done, closeEnemySession } = await loadGame();
    try {
      const { aimTargetRing, gunImpactRing } = await mode('input/pointer.js');
      const { flightDrawables } = await import('./world-real/tile-warm.js');
      const { scene, camera } = game;
      const drawables = flightDrawables([scene], camera, false);
      const rings = [aimTargetRing, gunImpactRing];
      if (kind === 'map') {
        assert.equal(scene, (await import(mapScene)).scene);
        for (const ring of rings) {
          assert.equal(ring.parent, null);
          assert.equal(scene.getObjectByName(ring.name), undefined);
          assert.equal(drawables.includes(ring), false);
        }
      } else {
        assert.equal(scene.isScene, true);
        for (const ring of rings) {
          assert.equal(ring.parent, scene);
          assert.ok(drawables.includes(ring));
        }
      }
    } finally {
      closeEnemySession();
      done();
    }
  } finally {
    hook?.deregister();
  }
}

// 두 진입에서 색 관리와 ShaderChunk를 각각 초기화한다.
const kind = process.argv[2];
if (kind === 'standalone' || kind === 'map') {
  await checkRings(kind);
} else {
  const run = kind => execFileSync(process.execPath, [fileURLToPath(import.meta.url), kind]);
  test('독립 게임 장면의 그리기 목록에 조준점과 탄착점 고리가 들어간다', () => run('standalone'));
  test('지도 전투 예열은 조준점과 탄착점 고리를 제외한다', () => run('map'));
}
