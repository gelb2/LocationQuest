// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleStage } from './battle/on-map/stage.js';

globalThis.document ??= Object.assign(new EventTarget(), { hidden: false });
const turn = () => new Promise(resolve => setImmediate(resolve));

/** 전투를 이미 만들어 둔 탐색 지도. `stand` 는 출발지 조각을 여는 일이다. */
function mode(stand, log = []) {
  const prepared = { position: () => log.push('자리'), deploy: () => log.push('작전'), view: {} };
  const stage = battleStage({ world: { prepareBattle: stand }, tiles: {}, cameras: { state: {} }, flight: {}, hold: work => work(), models: () => undefined,
    session: { prepared }, spots: { planned: () => ({ at: [1, 2] }) }, warmth: { behind: (cover, work) => work(), covered() {}, async staged() { log.push('첫 그림'); } }, starts: { async take() { log.push('이어받음'); } } });
  return { stage, log };
}

test('투입이 나아가지 않으면 30초 뒤에 실패로 끝내고 하던 일도 멈춘다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let until;
  const { stage, log } = mode((at, progress, signal) => { until = signal; progress(.3); return new Promise(() => {}); });
  const missed = assert.rejects(stage.to(undefined, () => {}, {}), /멈췄습니다/);
  await turn();
  t.mock.timers.tick(29000);
  await turn();
  assert.equal(until.aborted, false);
  t.mock.timers.tick(2000);
  await missed;
  assert.equal(until.aborted, true);
  assert.deepEqual(log, ['이어받음']);
});

test('같은 값만 되풀이해 알리면 나아간 것으로 치지 않고, 값이 바뀌면 더 기다린다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let tell, end;
  const { stage, log } = mode((at, progress) => { tell = progress; return new Promise(resolve => { end = resolve; }); });
  const done = stage.to(undefined, () => {}, {});
  await turn();
  tell(.3);
  t.mock.timers.tick(20000);
  tell(.55);
  t.mock.timers.tick(20000);
  end();
  await done;
  assert.deepEqual(log, ['이어받음', '자리', '작전', '첫 그림']);

  const stuck = mode((at, progress) => { tell = progress; return new Promise(() => {}); }), missed = assert.rejects(stuck.stage.to(undefined, () => {}, {}), /멈췄습니다/);
  await turn();
  for (let i = 0; i < 4; i++) { tell(.3); t.mock.timers.tick(10000); }
  await missed;
});

test('막을 덮고 투입하면 지도를 그리지 않고 로딩의 몫으로 짓고, 막이 없거나 비행 중이면 그대로 둔다', async () => {
  const { battleWarmth } = await import('./battle/on-map/warm.js');
  for (const [cover, now, expected] of [[{}, undefined, 'veil'], [undefined, undefined, undefined], [{}, {}, undefined]]) {
    const veils = [], flight = { now };
    const warmth = battleWarmth({ tiles: {}, session: {}, flight, veil: on => veils.push(on) }), seen = [];
    await warmth.behind(cover, async () => { seen.push(warmth.starting, warmth.covered()); });
    assert.deepEqual([seen, veils, warmth.starting], [[Boolean(expected), expected], expected ? [true, false] : [], false]);
    await assert.rejects(warmth.behind(cover, async () => { throw new Error('멈춤'); }), /멈춤/);
    assert.equal(warmth.starting, false, '실패해도 로딩의 몫을 되돌린다');
  }
});

test('작전 화면이 덮은 동안에는 지도를 그리지 않고 짓는 틈을 줄인다. 첫 화면의 비행은 뒤에서 이어진다', async () => {
  const { battleWarmth } = await import('./battle/on-map/warm.js');
  for (const [now, expected] of [[undefined, ['panel', undefined]], [{}, [undefined, undefined]]]) {
    const veils = [], warmth = battleWarmth({ tiles: {}, session: {}, flight: { now }, veil: (...on) => veils.push(on) }), seen = [];
    for (const on of [true, false]) { warmth.hide(on); seen.push(warmth.covered()); }
    assert.deepEqual([seen, veils], [expected, [[!now, 'panel'], [false, 'panel']]]);
  }
});

test('투입은 미리 짓던 출발지를 이어받을 때부터 막 뒤의 몫으로 짓는다', async () => {
  const log = [], over = {};
  const stage = battleStage({ world: { prepareBattle: async (at, progress, until, covered) => { log.push(['조각', covered()]); } }, tiles: {}, cameras: { state: {} }, flight: {}, hold: work => work(), models: () => undefined,
    session: { prepared: { position() {}, deploy() {}, view: {} } }, spots: { planned: () => ({ at: [1, 2] }) }, starts: { async take() { log.push(['이어받음', covering]); } },
    warmth: { async behind(cover, work) { covering = cover === over; try { return await work(); } finally { covering = false; } }, covered: () => covering, async staged() { log.push(['첫 그림', covering]); } } });
  let covering = false;
  await stage.to(undefined, () => {}, {}, over);
  assert.deepEqual(log, [['이어받음', true], ['조각', true], ['첫 그림', true]]);
});
