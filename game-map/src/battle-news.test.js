// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { battleWarmth } from './battle/on-map/warm.js';
import { whileLoading } from './shared/while-loading.js';
import { preparationNews } from './world-real/preparation-news.js';

const page = () => Object.assign(new EventTarget(), { hidden: false });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

/** 첫 화면의 비행 뒤에서 전투를 준비한다. 물체 하나를 준비하는 데 `each`초가 걸린다. */
function battle(t, each, pieces) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const queue = work => new Promise(resolve => setTimeout(() => resolve(work()), each * 1000));
  const news = preparationNews(), done = [], none = () => {};
  const world = { film: { warmTarget: () => ({ dispose: none }) }, async warmExplore() {}, async warmBattleScene(camera, output, schedule) { for (let i = 0; i < pieces; i++) await schedule(() => done.push(i)); } };
  const made = { resize: none, async prepareGpu() {}, unseen: work => work(), opened: none, destroy: none, camera: {} };
  const { load } = battleWarmth({ renderer: {}, world, tiles: {}, stage: {}, prepare: queue, step: news.telling(queue), news, session: { make: async () => made, keep: none },
    flight: { now: {}, waiting: false }, warm: { idle: async () => {} }, veil: none });
  return { load, done, news, async pass(seconds) { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await settle(); } } };
}

test('전투 준비가 40초 걸려도 그 안에서 물체가 하나씩 끝나면 끊지 않는다', async t => {
  const { load, done, pass } = battle(t, 4, 10);
  const opened = whileLoading(progress => load({}, undefined, progress), undefined, page()).then(() => '열림', error => error.message);
  await pass(41);
  assert.equal(done.length, 10);
  assert.equal(await opened, '열림');
});

test('끝난 일이 하나도 없으면 30초에 끊는다', async t => {
  const { load, done, pass } = battle(t, 1000, 10);
  let ended;
  whileLoading(progress => load({}, undefined, progress), undefined, page()).catch(error => { ended = error.message; });
  // 전투를 만든 소식까지는 온다. 그 뒤로 끝나는 일이 없다.
  await settle();
  await pass(29);
  assert.equal(ended, undefined);
  await pass(1);
  assert.match(ended, /자료 준비가 멈췄습니다/);
  assert.deepEqual(done, []);
});

test('먼저 시작한 준비를 나중에 기다리는 쪽도 소식을 듣고, 그만 기다리면 듣지 않는다', async t => {
  const { load, pass, news } = battle(t, 4, 15);
  const first = load({});
  await pass(8);
  let heard = 0;
  const opened = whileLoading(progress => load({}, undefined, () => { heard++; progress(); }), undefined, page()).then(() => '열림', error => error.message);
  await pass(53);
  assert.equal(await opened, '열림');
  assert.ok(heard >= 13, String(heard));
  await first;
  const before = heard;
  news.tell();
  assert.equal(heard, before);
});

test('첫 화면과 주소로 연 탐색은 전투 준비의 소식을 듣고, 모형이 도착하는 것도 소식이다', () => {
  assert.match(read('./battle/on-map/entry.js'), /together && warmth\.load\(start, undefined, progress\)/);
  assert.match(read('./world-real/map/flight-entry.js'), /await rider\?\.load\(progress\)/);
  assert.match(read('./battle/on-map/stage.js'), /await warmth\.load\(start, \{ count: progress, until \}, progress\)/);
  assert.match(read('./battle/on-map/models.js'), /prepareUnits\(tiles\.recovery\?\.start, renderer, news\.tell\)/);
  // 전투를 만드는 일과 물체를 그려 보는 일이 모두 소식을 내는 차례표를 쓴다.
  const index = read('./battle/on-map/index.js');
  assert.match(index, /step = news\.telling\(prepare\), session = battleSession\(\{[^}]*prepare: step/);
  assert.match(index, /battleWarmth\(\{[^}]*\bstep, news\b/);
  assert.match(read('./battle/on-map/session.js'), /openBattle\(\{[^}]*\bprepare\b/);
});
