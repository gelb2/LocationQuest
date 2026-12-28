// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 부서진 것을 언제 거두고 언제 되살리는지, 거둔 뒤 둘러보기가 다시 지은 조각을 기다리는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { returnToExplore } from './battle/on-map/leave.js';
import { battleSession } from './battle/on-map/session.js';

/** 만들어 둔 전투. `map.ruins` 는 지금 공용 지도에 무너져 있는 건물이다. */
function made() {
  const map = { ruins: [] }, log = [];
  const session = battleSession({ lifetime: { defer() {} } });
  session.keep({
    dispose() { log.push('내려놓음'); },
    mend() { const { ruins } = map; map.ruins = []; log.push('거둠'); return { ruins, rebuilt: ruins.length > 0 }; },
    recall(ruins) { map.ruins = ruins; log.push('되살림'); },
  });
  return { map, log, session };
}

test('첫 화면으로 나가면 지도에서 거두고, 이어서 투입할 때만 되살린다', () => {
  const { map, session } = made();
  session.enter();
  map.ruins = ['가'];
  session.leave();
  assert.equal(session.mend(), true);
  assert.deepEqual(map.ruins, []);
  session.recall(false);
  assert.deepEqual(map.ruins, ['가']);
  session.enter();
  assert.equal(session.giveUp(), false, '켠 전투의 잔해는 거두지 않는다');
  assert.deepEqual(map.ruins, ['가']);
});

test('재출격은 부서진 채로 잇는다', () => {
  const { map, log, session } = made();
  session.enter();
  map.ruins = ['가'];
  session.leave();
  session.recall(false);
  assert.equal(session.giveUp(), false);
  session.enter();
  assert.deepEqual([map.ruins, log], [['가'], ['내려놓음']]);
});

test('처음부터 투입하면 온전한 지도에서 시작하고 옛 목록을 버린다', () => {
  const { map, session } = made();
  session.enter();
  map.ruins = ['가'];
  session.leave();
  session.mend();
  session.recall(true);
  session.enter();
  assert.deepEqual(map.ruins, []);
  session.leave();
  session.mend();
  session.recall(false);
  assert.deepEqual(map.ruins, []);
});

test('투입을 그만두면 되살린 것을 다시 거두고, 목록은 다음 투입까지 남는다', () => {
  const { map, session } = made();
  session.enter();
  map.ruins = ['가'];
  session.leave();
  session.mend();
  assert.equal(session.giveUp(), false, '되살리지 않았으면 할 일이 없다');
  session.recall(false);
  assert.equal(session.giveUp(), true);
  assert.deepEqual(map.ruins, []);
  session.recall(false);
  assert.deepEqual(map.ruins, ['가']);
});

test('부서진 지도로 준비한 첫 그림은 버리고, 다시 지은 조각이 선 뒤에 한 번 더 준비한다', async () => {
  const log = [], camera = { position: new Vector3(0, 40, 60), aspect: 2 };
  const session = { now: { point: [0, 0], camera, target: new Vector3(), previewLights() {} } };
  const world = {
    film: { warmTarget: () => ({ dispose() {} }), render: () => log.push('그림') }, scene: {},
    async prepareExploreView(eye, target, whole) { log.push(whole ? '조각' : '보이는 조각'); return true; },
    async prepareExploreDetails() { return []; },
    async warmExplore(eye, output, step, only) { log.push(only ? '소품 셰이더' : '모든 셰이더'); },
  };
  const back = returnToExplore({ world, prepare: async work => work(), ground: () => 0, places: { space: { topAt: () => 0 } }, explored: () => true }, session, async () => {});
  await back.stage(() => {});
  assert.deepEqual(log, ['소품 셰이더', '그림']);
  back.left();
  session.now = undefined;
  back.rebuilt();
  log.length = 0;
  await back.stage(() => {});
  assert.deepEqual(log, ['조각', '모든 셰이더', '그림']);
  await back.stage(() => {});
  assert.equal(log.length, 3, '이미 준비한 그림을 다시 만들지 않는다');
});
