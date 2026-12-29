// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { battleStage } from './battle/on-map/stage.js';

globalThis.document ??= Object.assign(new EventTarget(), { hidden: false });
const turn = () => new Promise(resolve => setImmediate(resolve));

/** 전투를 이미 만들어 둔 탐색 지도. `stand` 는 출발지 조각을 여는 일이다. */
function mode(stand, log = []) {
  const prepared = { position: () => log.push('자리'), deploy: () => log.push('작전'), view: {} };
  const stage = battleStage({ world: { prepareBattle: stand, async settleBattle() { log.push('비움'); } }, tiles: {}, cameras: { state: {} }, flight: {}, hold: work => work(), models: () => undefined,
    session: { prepared, recall() { log.push('복구'); return false; } }, spots: { planned: () => ({ at: [1, 2] }) }, warmth: { behind: work => work(), covered() {}, async staged() { log.push('첫 그림'); } }, starts: { async take() { log.push('이어받음'); } } });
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
  assert.deepEqual(log, ['이어받음', '복구']);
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
  assert.deepEqual(log, ['이어받음', '복구', '자리', '작전', '첫 그림', '비움']);

  const stuck = mode((at, progress) => { tell = progress; return new Promise(() => {}); }), missed = assert.rejects(stuck.stage.to(undefined, () => {}, {}), /멈췄습니다/);
  await turn();
  for (let i = 0; i < 4; i++) { tell(.3); t.mock.timers.tick(10000); }
  await missed;
});

test('투입하면 첫 화면의 비행까지 전투로 바뀔 때까지 지도를 그리지 않고 로딩의 몫으로 짓는다. 움직이는 로딩 화면 뒤에서는 쉬어 가며 짓고, 준비하지 못하면 바로 다시 그린다', async () => {
  const { battleWarmth } = await import('./battle/on-map/warm.js');
  for (const [now, easy] of [[undefined, false], [{}, false], [undefined, true], [{}, true]]) {
    const covers = new Set(), warmth = battleWarmth({ tiles: {}, session: {}, flight: { now }, veil: (on, by) => covers[on ? 'add' : 'delete'](by) }), seen = [];
    await warmth.behind(async () => { seen.push(warmth.starting, warmth.covered(), covers.size); }, easy);
    assert.deepEqual([seen, warmth.starting, warmth.covered(), covers.size], [easy ? [false, 'panel', 1] : [true, 'veil', 1], false, undefined, 1]);
    warmth.hide(false);
    assert.equal(covers.size, 0, '전투로 바뀌거나 투입을 그만두면 다시 그린다');
    await assert.rejects(warmth.behind(async () => { throw new Error('멈춤'); }, easy), /멈춤/);
    assert.deepEqual([warmth.starting, warmth.covered(), covers.size], [false, undefined, 0], '실패하면 로딩의 몫과 지도를 되돌린다');
  }
});

test('작전 화면이 덮은 동안에는 지도를 그리지 않고 짓는 틈을 줄인다. 첫 화면의 비행은 뒤에서 이어진다', async () => {
  const { battleWarmth } = await import('./battle/on-map/warm.js');
  for (const [now, expected] of [[undefined, ['panel', undefined]], [{}, [undefined, undefined]]]) {
    const covers = new Set(), warmth = battleWarmth({ tiles: {}, session: {}, flight: { now }, veil: (on, by) => covers[on ? 'add' : 'delete'](by) }), seen = [], sizes = [];
    for (const on of [true, false]) { warmth.hide(on); seen.push(warmth.covered()); sizes.push(covers.size); }
    assert.deepEqual([seen, sizes], [expected, [now ? 0 : 1, 0]]);
  }
});

test('투입은 미리 짓던 출발지를 이어받을 때부터 막 뒤의 몫으로 짓는다', async () => {
  const log = [];
  const stage = battleStage({ world: { prepareBattle: async (at, progress, until, covered) => { log.push(['조각', covered()]); }, async settleBattle() { log.push(['비움', covering]); } }, tiles: {}, cameras: { state: {} }, flight: {}, hold: work => work(), models: () => undefined,
    session: { prepared: { position() {}, deploy() {}, view: {} }, recall(fresh) { log.push(['복구', fresh, covering]); return false; } }, spots: { planned: () => ({ at: [1, 2] }) }, starts: { async take() { log.push(['이어받음', covering]); } },
    warmth: { async behind(work) { covering = true; try { return await work(); } finally { covering = false; } }, covered: () => covering, async staged() { log.push(['첫 그림', covering]); } } });
  let covering = false;
  await stage.to(undefined, () => {}, { fresh: true });
  assert.deepEqual(log, [['이어받음', true], ['복구', true, true], ['조각', true], ['첫 그림', true], ['비움', true]]);
});

test('지도를 여는 중에 고른 출발지가 있으면 처음부터 그 자리에서 전투를 만들고, 첫 그림은 투입에 맡긴다', async () => {
  const site = { at: [0, 0] }, wish = { at: [1, 2] }, ends = [];
  // 처음부터 고름, 전투를 만드는 동안 고름, 고르지 않음.
  for (const [before, during, expected] of [
    [true, true, [['조각', wish], ['전투', wish]]],
    [false, true, [['조각', site], ['전투', site]]],
    [false, false, [['조각', site], ['전투', site], '첫 그림', '놓음']],
  ]) {
    const log = [], operation = {};
    let chosen = before ? operation : undefined;
    const covers = new Set(), stage = battleStage({ world: { async prepareBattle(at) { log.push(['조각', at === wish.at ? wish : site]); }, async growBattle() {}, releaseBattleView: () => log.push('놓음') }, tiles: { battleReady: true }, cameras: {}, flight: {}, veil: (on, by = '막') => covers[on ? 'add' : 'delete'](by),
      session: {}, spots: { site: () => site, planned: () => wish }, starts: {}, warmth: { covered() {}, async load(start) { log.push(['전투', start]); if (during) chosen = operation; }, async staged() { log.push('첫 그림'); } } });
    await stage.prepare(() => chosen);
    assert.deepEqual([...covers], during ? ['sortie'] : [], '이어서 투입하면 그 사이에도 탐색을 그리지 않는다');
    ends.push([log, expected]);
  }
  for (const [log, expected] of ends) assert.deepEqual(log, expected);
});
