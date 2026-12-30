// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 전투를 닫을 때 잔해가 든 지도도 함께 해제하는지 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Vector3 } from 'three';
import { sceneLifetime } from './webgl-resources.js';

let make;
globalThis.ruinExitBattle = () => make();
globalThis.location ??= { search: '' };
globalThis.requestAnimationFrame ??= run => setTimeout(run, 0);
const stub = 'data:text/javascript,' + encodeURIComponent('export const openBattle = async () => globalThis.ruinExitBattle(); export const prepareUnits = () => ({ dispose() {} });');
const hook = registerHooks({ resolve: (id, context, next) => context.parentURL?.includes('/battle/on-map/') && ['../index.js', '../unit-preparation.js'].includes(id) ? { shortCircuit: true, url: stub } : next(id, context) });
const { battleOnMap } = await import('./battle/on-map/index.js');
test.after(() => hook.deregister());

const none = () => {};

/** 전투를 켠 지도. `broken` 에 넣은 이름의 일은 한 번 실패한다. */
async function fighting() {
  const log = [], broken = new Set(), map = { ruins: ['가', '나'] }, life = sceneLifetime();
  life.defer(() => { map.ruins = []; log.push('지도 닫음'); });
  const trip = name => { if (broken.delete(name)) throw new Error(name + ' 고장'); };
  make = () => ({
    camera: { position: new Vector3(0, 40, 60), aspect: 2 }, target: new Vector3(), point: [0, 0], view: {},
    advertise: none, enter: none, activate: none, previewLights: none,
    destroy() { log.push('전투 닫음'); trip('전투 닫음'); },
    dispose() { log.push('내려놓음'); trip('내려놓기'); },
    mend() { trip('거두기'); const { ruins } = map; map.ruins = []; log.push('거둠'); return { ruins, rebuilt: ruins.length > 0 }; },
    recall(ruins) { map.ruins = ruins; log.push('되살림'); },
  });
  const world = {
    scene: {}, sun: {}, frame: {}, approach: none, releaseLaunch: none, releaseBattleView: none, stands: () => true,
    film: { warmTarget: () => ({ dispose: none }), render: none }, prepareExploreView: async () => { log.push('다시 지은 조각'); }, prepareExploreDetails: async () => [], warmExplore: async () => {},
  };
  const cameras = { release: none, camera: { layers: { enable: none } }, adopt() { log.push('카메라'); } };
  const renderer = { compile: none, getContext: () => ({ fenceSync: () => ({}), clientWaitSync: () => 'ALREADY_SIGNALED', ALREADY_SIGNALED: 'ALREADY_SIGNALED', CONDITION_SATISFIED: 'CONDITION_SATISFIED', isContextLost: () => false, flush: none, deleteSync: none }) };
  const mode = battleOnMap({ renderer, tiles: {}, lifetime: life, signal: undefined, stage: {}, reduced: false }).join({
    world, cameras, prepare: async work => work(), ground: () => 0, places: { space: { topAt: () => 0 }, leave: none }, explored: () => true,
    gate: { mark: none }, flight: { end: none, now: undefined }, hover: { stop: none, start: async () => true }, boards: { changeMode() { log.push('광고 전환'); }, field: undefined },
    light: { relight: none, above: () => ({}) }, veil: none, warm: {}, modeChanged: on => log.push(on ? '전투' : '탐색'), hold: work => work(),
  });
  await mode.open({ at: [0, 0] });
  return { broken, log, map, mode, page: mode.page, close: life.close };
}


test('전투와 잔해가 있는 지도는 함께 한 번만 닫는다', async () => {
  const { log, map, close } = await fighting();
  close();
  close();
  assert.deepEqual(map.ruins, []);
  assert.deepEqual(log, ['전투 닫음', '지도 닫음']);
});

test('전투 해제가 실패해도 잔해가 있는 지도를 닫는다', async () => {
  const { broken, log, map, close } = await fighting();
  broken.add('전투 닫음');
  assert.throws(close, error => error instanceof AggregateError && error.errors[0].message === '전투 닫음 고장');
  assert.deepEqual(map.ruins, []);
  assert.deepEqual(log, ['전투 닫음', '지도 닫음']);
});

test('전투를 잠시 내릴 때 실패해도 현재 전투 참조를 지우고 재출격시키지 않는다', async () => {
  const { broken, log, mode, page, close } = await fighting();
  broken.add('내려놓기');
  assert.throws(() => page.setBattle(false), /내려놓기 고장/);
  assert.equal(mode.now, undefined);
  await page.resortie({}, undefined);
  assert.equal(mode.now, undefined);
  close();
  assert.deepEqual(log, ['내려놓음', '전투 닫음', '지도 닫음']);
});
