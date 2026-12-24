// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { whileLoading } from './battle/loading.js';
import { preparationNews } from './world-real/preparation-news.js';

const page = () => Object.assign(new EventTarget(), { hidden: false });
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

/** map.js의 warmBattle을 그대로 꺼내 쓴다. 물체 하나를 준비하는 데 `each`초가 걸린다. */
function battle(t, each, pieces) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const map = read('./world-real/map.js'), from = map.indexOf('    function warmBattle('), to = map.indexOf('    /** 지금 자리의 전투를 보이지 않는 곳에', from);
  assert.ok(from > 0 && to > from);
  const queue = work => new Promise(resolve => setTimeout(() => resolve(work()), each * 1000));
  const news = preparationNews(), prepare = queue, done = [];
  const world = { film: { warmTarget: () => ({ dispose() {} }) }, async warmBattleScene(camera, output, schedule) { for (let i = 0; i < pieces; i++) await schedule(() => done.push(i)); } };
  const session = { resize() {}, async prepareGpu() {}, opened() {}, destroy() {}, camera: {} };
  const scope = {
    news, prepare, step: news.telling(prepare), world, stage: {}, flyover: {}, flightWarming: undefined, flightTime: 1, primingBattle: false, startingBattle: false, battleLoading: undefined, prepared: undefined,
    makeBattle: async () => session, lifetime: { defer() {} }, whileLoading, firstFrame: async () => {}, renderer: {}, signal: undefined, waitForUploads: async () => {},
  };
  const warmBattle = new Function('scope', `with (scope) { ${map.slice(from, to)}; return warmBattle; }`)(scope);
  return { warmBattle, done, scope, async pass(seconds) { for (let i = 0; i < seconds; i++) { t.mock.timers.tick(1000); await settle(); } } };
}

test('전투 준비가 40초 걸려도 그 안에서 물체가 하나씩 끝나면 끊지 않는다', async t => {
  const { warmBattle, done, pass } = battle(t, 4, 10);
  const opened = whileLoading(progress => warmBattle({}, undefined, progress), undefined, page()).then(() => '열림', error => error.message);
  await pass(41);
  assert.equal(done.length, 10);
  assert.equal(await opened, '열림');
});

test('끝난 일이 하나도 없으면 30초에 끊는다', async t => {
  const { warmBattle, done, pass } = battle(t, 1000, 10);
  let ended;
  whileLoading(progress => warmBattle({}, undefined, progress), undefined, page()).catch(error => { ended = error.message; });
  // 전투를 만든 소식까지는 온다. 그 뒤로 끝나는 일이 없다.
  await settle();
  await pass(29);
  assert.equal(ended, undefined);
  await pass(1);
  assert.match(ended, /자료 준비가 멈췄습니다/);
  assert.deepEqual(done, []);
});

test('먼저 시작한 준비를 나중에 기다리는 쪽도 소식을 듣고, 그만 기다리면 듣지 않는다', async t => {
  const { warmBattle, pass, scope } = battle(t, 4, 15);
  const first = warmBattle({});
  await pass(8);
  let heard = 0;
  const opened = whileLoading(progress => warmBattle({}, undefined, () => { heard++; progress(); }), undefined, page()).then(() => '열림', error => error.message);
  await pass(53);
  assert.equal(await opened, '열림');
  assert.ok(heard >= 13, String(heard));
  await first;
  const before = heard;
  scope.news.tell();
  assert.equal(heard, before);
});

test('첫 화면과 주소로 연 탐색은 전투 준비의 소식을 듣고, 모형이 도착하는 것도 소식이다', () => {
  const map = read('./world-real/map.js');
  assert.match(map, /together && warmBattle\(start, undefined, progress\)/);
  assert.match(map, /await warmBattle\(start, \{ count: progress, until \}, progress\)/);
  assert.match(map, /prepareUnits\(tiles\.recovery\?\.start, renderer, news\.tell\)/);
  assert.match(map, /openBattle\(\{[^}]*prepare: step/);
});
