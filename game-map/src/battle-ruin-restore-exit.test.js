// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 전투를 끝내라는 부름이 겹치거나 치우는 도중에 실패해도, 지도의 카메라가 돌아오고 부순 것이 둘러보기에 남지 않는지 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Vector3 } from 'three';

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
  const log = [], broken = new Set(), map = { ruins: ['가', '나'] };
  const trip = name => { if (broken.delete(name)) throw new Error(name + ' 고장'); };
  make = () => ({
    camera: { position: new Vector3(0, 40, 60), aspect: 2 }, target: new Vector3(), point: [0, 0], view: {},
    advertise: none, enter: none, activate: none, previewLights: none, destroy: none,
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
  const mode = battleOnMap({ renderer, tiles: {}, lifetime: { defer: none }, signal: undefined, stage: {}, reduced: false }).join({
    world, cameras, prepare: async work => work(), ground: () => 0, places: { space: { topAt: () => 0 }, leave: none }, explored: () => true,
    gate: { mark: none }, flight: { end: none, now: undefined }, hover: { stop: none, start: async () => true }, boards: { changeMode() { log.push('광고 전환'); }, field: undefined },
    light: { relight: none, above: () => ({}) }, veil: none, warm: {}, modeChanged: on => log.push(on ? '전투' : '탐색'), hold: work => work(),
  });
  await mode.open({ at: [0, 0] });
  return { broken, log, map, mode, page: mode.page };
}

test('전투를 두 번 끝내도 두 번째는 아무 일도 하지 않는다', async () => {
  const { log, map, mode, page } = await fighting();
  page.setBattle(false);
  assert.deepEqual([map.ruins, mode.now], [[], undefined]);
  assert.deepEqual(log, ['탐색', '광고 전환', '내려놓음', '거둠', '카메라']);
  page.setBattle(false);
  assert.equal(log.length, 5);
  await page.resortie({}, undefined);
  assert.equal(mode.now, undefined, '끝난 전투는 재출격으로 되살아나지 않는다');
});

test('부순 것을 거두다 실패해도 카메라를 넘기고, 둘러보기 앞에서 다시 거둔다', async () => {
  const { broken, log, map, mode, page } = await fighting();
  broken.add('거두기');
  assert.throws(() => page.setBattle(false), /거두기 고장/);
  assert.deepEqual([log.at(-1), mode.now, map.ruins.length], ['카메라', undefined, 2]);
  await page.stageExplore(none);
  assert.deepEqual(map.ruins, []);
  assert.ok(log.indexOf('거둠') < log.indexOf('다시 지은 조각'), '거둔 뒤에 새 조각을 기다린다');
});

test('전투를 내려놓다 실패해도 부순 것은 거두고 카메라를 넘긴다', async () => {
  const { broken, log, map, mode, page } = await fighting();
  broken.add('내려놓기');
  assert.throws(() => page.setBattle(false), /내려놓기 고장/);
  assert.deepEqual([map.ruins, mode.now, log.at(-1)], [[], undefined, '카메라']);
});
