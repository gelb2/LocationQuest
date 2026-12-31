import { readFileSync } from 'node:fs';
// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 부서진 것을 언제 거두고 언제 되살리는지, 거둔 뒤 둘러보기가 다시 지은 조각을 기다리는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { battleSession } from './battle/on-map/session.js';
import { battleStarts } from './battle/on-map/starts.js';
import { battleStage } from './battle/on-map/stage.js';

globalThis.document ??= Object.assign(new EventTarget(), { hidden: false });

/** 만들어 둔 전투. `map.ruins` 는 지금 공용 지도에 무너져 있는 건물이다. */
function made() {
  const map = { ruins: [] }, log = [];
  const session = battleSession({ lifetime: { defer() {} } });
  session.keep({
    dispose() { log.push('내려놓음'); },
    position() {}, deploy() {},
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

test('작전 화면에서 잔해를 되살리다 실패하면 부분 적용을 거둔 뒤 원래 목록으로 다시 시도한다', () => {
  const { map, session, log } = made(), prepared = session.enter(), recall = prepared.recall;
  session.leave();
  map.ruins = ['가', '나'];
  session.mend();
  prepared.recall = ruins => {
    map.ruins = ruins.slice(0, 1);
    throw new Error('되살리기 중단');
  };
  assert.throws(() => session.recall(false), /되살리기 중단/);
  assert.deepEqual(map.ruins, ['가']);
  prepared.recall = recall;
  session.recall(false);
  assert.deepEqual(map.ruins, ['가', '나']);
  assert.deepEqual(log, ['내려놓음', '거둠', '거둠', '되살림']);
});

test('작전 화면에서 선택한 파괴 상태로 출발지를 짓고, 투입할 때 같은 파괴 목록을 다시 적용하지 않는다', async () => {
  const { map, session, log } = made();
  session.enter();
  map.ruins = ['가'];
  session.leave();
  session.mend();

  const stand = [], staged = [], rebuilt = [], settled = [], plans = [];
  const world = {
    prepareBattle(at) { stand.push([at, [...map.ruins]]); },
    prepareBattlePlans() { plans.push([...map.ruins]); },
    settleBattle() { settled.push(staged.length); },
    releaseBattleView() {},
  };
  const flight = { aim: () => [], dropAim() {} };
  const rebuiltTile = () => rebuilt.push([...map.ruins]);
  const spots = {
    point([x, z], into) { return into.set(x, 0, z); },
    planned: () => ({ at: [1, 2] }),
  };
  const warmth = {
    covered: () => 'panel', behind: work => work(),
    staged() { staged.push([...map.ruins]); },
  };
  const shared = { world, flight, spots, warmth, session, cameras: { state: {} }, tiles: { battleReady: true },
    hold: work => work(), lifetime: { defer() {} }, gate: {}, rebuilt: rebuiltTile };
  const starts = battleStarts(shared), stage = battleStage({ ...shared, starts });

  await starts.preview([1, 2]);
  await stage.to(undefined, () => {}, { fresh: false });
  assert.deepEqual(log, ['내려놓음', '거둠', '되살림']);
  assert.deepEqual(stand, [[[1, 2], ['가']]]);
  assert.deepEqual(staged, [['가']]);
  assert.deepEqual(plans, [['가']]);
  assert.deepEqual(settled, [1], '미리보기에서는 비우지 않고 복구한 첫 그림 뒤에 한 번 비운다');

  await starts.preview([1, 2], undefined, true);
  assert.deepEqual(stand.at(-1), [[1, 2], []], '같은 자리에서 처음부터를 골라도 온전한 조각을 먼저 짓는다');
  assert.deepEqual(rebuilt, [[]], '첫 화면용 그림은 복구 전에 준비한 것을 버린다');
  await starts.preview([1, 2]);
  starts.clear();
  assert.equal(session.giveUp(), true, '작전 화면을 닫으면 지도에서 잔해를 다시 거둔다');
  assert.deepEqual(map.ruins, []);
});

test('전투와 새 탐색 문서는 파괴 목록을 공유하지 않는다', () => {
  const source = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  assert.doesNotMatch(source('./explore/page.js'), /ruins|battleOnMap|argosCheckpoint/);
  assert.doesNotMatch(source('./battle/on-page/navigation.js'), /stageExplore|prepareExploreDetails/);
});
