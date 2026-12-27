// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { returnToExplore } from './battle/on-map/leave.js';
import { pictureGate } from './world-real/map/gate.js';

/** 달리는 전투 하나와, 탐색의 첫 그림을 준비하는 세계. */
function battle() {
  const log = [], camera = { position: new Vector3(0, 40, 60), aspect: 2 };
  const session = { now: { point: [0, 0], camera, target: new Vector3(), previewLights: on => log.push(on ? '전투 조명' : '탐색 조명') } };
  const world = {
    film: { warmTarget: () => ({ dispose() {} }), render: () => log.push('그림') }, scene: {},
    async prepareExploreDetails() { log.push('소품'); return []; },
    async warmExplore() { log.push('셰이더'); },
  };
  const back = returnToExplore({ world, prepare: async work => work(), ground: () => 0, places: { space: { topAt: () => 0 } }, explored: () => true }, session, async () => { log.push('보냄'); });
  return { back, log, session };
}
const made = ['소품', '셰이더', '그림', '보냄'];

test('준비 없이 전투를 끝낸 뒤에 둘러보기를 고르면 전투가 없어도 탐색의 첫 그림을 한 번 준비한다', async () => {
  const { back, log, session } = battle(), steps = [];
  const { eye, target } = back.left();
  session.now = undefined;
  await back.stage(part => steps.push(part));
  assert.deepEqual([log, steps, back.leaving], [made, [.66, 1], false]);
  assert.ok(eye.position.y > 200 && target.length() === 0, '전투를 끝낸 자리에서 본다');
  await back.stage(part => steps.push(part));
  assert.deepEqual([log.length, steps], [4, [.66, 1, 1]], '이미 준비한 그림을 다시 만들지 않는다');
});

test('나갈 준비를 마치고 끝낸 전투에서는 첫 화면의 둘러보기가 더 준비하지 않는다', async () => {
  const { back, log, session } = battle();
  await back.stage(() => {});
  assert.deepEqual(log.filter(each => !each.endsWith('조명')), made);
  back.left();
  session.now = undefined;
  log.length = 0;
  await back.stage(() => {});
  assert.deepEqual(log, []);
});

test('첫 화면의 메뉴가 덮은 지도는 작전 화면이나 로딩 막이 걷혀도 그리지 않는다', t => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const gate = pictureGate();
  gate.veil(true, 'home');
  now = 100;
  gate.veil(true);
  assert.equal(gate.veil(false), 0);
  assert.ok(gate.veiled);
  gate.drawn();
  now = 900;
  assert.equal(gate.veil(false, 'home'), 900, '덮여 있던 시간을 모두 돌려준다');
  assert.ok(!gate.veiled && gate.stale);
});
