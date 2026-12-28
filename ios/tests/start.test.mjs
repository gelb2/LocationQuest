import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const text = readFileSync(new URL('../host/start.js', import.meta.url), 'utf8');
/** 앱이 넣는 조건 `run` 으로 시작 글을 돌리고, 페이지에 남은 것과 앱에 말한 것을 돌려준다. `answer` 는 앱의 답이다. */
function opened(run, answer = async () => ({ ok: true }), saved = new Map(), listen = () => {}) {
  const told = [], hidden = [], window = { lqRun: run && { mute: '0', ...run }, localStorage: { setItem: (name, value) => saved.set(name, value) }, fetch(path, { method, body }) {
    assert.equal(method, 'POST');
    if (path === '/__app/tell') told.push(JSON.parse(body)); else hidden.push([path, body]);
    return answer();
  } };
  runInNewContext(text, {
    window, addEventListener: listen, console: { log() {}, warn() {}, error() {} },
    performance: { now: () => 0 }, isSecureContext: true, crypto: {}, location: { origin: 'app' }, navigator: { userAgent: '' }, screen: { width: 1, height: 1 }, devicePixelRatio: 3,
  });
  return { window, told, hidden };
}
const plain = value => JSON.parse(JSON.stringify(value));
/** 페이지가 열린 뒤까지 돌린다. `fails` 면 전투에 들어가지 못한다. `calls` 는 불린 차례다. */
async function played(run, fails) {
  const calls = [], waits = [], made = opened(run, undefined, new Map(), (name, work) => { if (name === 'DOMContentLoaded') waits.push(work); }), measure = name => (...given) => { calls.push([name, given[0]]); };
  Object.assign(made.window, { lqEntry: { async run(given) { calls.push(['입장', given]); if (fails) throw new Error(fails); return { spot: [1, 2] }; } }, lqPair: { run: measure('pair') }, __lqCheat: { runStress: measure('stress'), runParts: measure('parts') } });
  const early = [...calls];
  for (const work of waits) await work();
  return { ...made, early, calls: plain(calls), names: calls.map(([name]) => name) };
}

test('홈 화면에서 눌러 켜면 재지 않고 소리와 FPS 표시를 켠다', () => {
  const saved = new Map(), waited = [];
  // 소리를 끄려면 BaseAudioContext 를, 재려면 DOMContentLoaded 를 만진다. 둘 다 없어야 끝까지 돈다.
  opened(undefined, undefined, saved, name => waited.push(name));
  assert.deepEqual([[...saved], waited.includes('DOMContentLoaded')], [[['lq-battle-fps', '1']], false]);
});
test('눌러 켜거나 열기만 하면 전투에 들어가지 않고, 재는 셋은 들어간 뒤에 잰다', async () => {
  for (const run of [undefined, { scene: 'open' }]) assert.deepEqual((await played(run)).names, []);
  for (const scene of ['pair', 'stress', 'parts']) {
    const { early, names, window } = await played({ scene });
    assert.deepEqual([early, names], [[], ['입장', scene]]);
    assert.deepEqual([window.lqStress, window.lqParts], [undefined, undefined], '게임이 첫 화면 뒤에서 저절로 재기 시작하지 않는다');
  }
  assert.deepEqual((await played({ build: 'a' })).names, ['입장', 'pair'], '장면을 주지 않으면 두 판 비교다');
});
test('자리, 시각, 씨앗, 옛 판의 입장 방법은 준 것만 넘긴다', async () => {
  assert.deepEqual((await played({ at: '37.5,127', clock: '14:00', seed: '7', entry: 'address', build: 'a' })).calls[0], ['입장', { at: '37.5,127', clock: '14:00', seed: '7', entry: 'address' }]);
  assert.deepEqual((await played({ build: 'a' })).calls[0], ['입장', {}]);
});
test('전투에 들어가지 못하면 재지 않고 까닭을 적어 끝낸다', async () => {
  for (const scene of ['pair', 'stress', 'parts']) {
    const { names, told } = await played({ scene }, '씨앗이 다릅니다'), [kind, text] = told.at(-1), { complete, problem } = JSON.parse(text);
    assert.deepEqual([names, kind, complete], [['입장'], 'report', true]);
    assert.match(problem, /재지 못함: 씨앗이 다릅니다/);
  }
});
test('기여도 분해는 준 조건만 숫자와 목록으로 바꿔 넘기고 결과를 앱에 말한다', async () => {
  const { window, told, calls } = await played({ scene: 'parts', items: '1,6.flak', view: '탑뷰', each: '1.5', escort: '0', pour: 'dust,flak', shuffle: '9', seed: '2', name: 'a' });
  assert.deepEqual(calls[1][1], { items: ['1', '6.flak'], view: '탑뷰', seed: 9, each: 1.5, escort: false, pour: ['dust', 'flak'] });
  window.lqPartsTell('{"complete":true}');
  assert.deepEqual(plain(told.at(-1)), ['report', '{"complete":true}']);
  assert.deepEqual((await played({ scene: 'parts' })).calls[1][1], {}, '주지 않은 것은 재는 쪽의 기본값을 쓴다');
});
test('시뮬레이터 회차는 바퀴의 수를 넘기고, 첫 바퀴를 떠날 때 한 번만 알린다', async () => {
  const { window, told, calls } = await played({ scene: 'parts', rounds: '5', mix: '0' });
  assert.deepEqual(calls[1][1], { mix: false, rounds: 5 });
  for (const now of ['장면 준비', '모두 켬', '모두 켬']) window.lqPartsTell(JSON.stringify({ now }));
  assert.deepEqual(plain(told).filter(([kind]) => kind === '구간'), [['구간', '바퀴']]);
});
test('화면을 떼는 일이 끝나기를 기다리고, 앱이 못 했으면 알린다', async () => {
  const { window, hidden } = opened({ scene: 'stress' });
  await window.lqStressHide(3);
  assert.deepEqual(hidden, [['/__app/hide', '3']]);
  await assert.rejects(opened({ scene: 'stress' }, async () => ({ ok: false })).window.lqStressHide(3), /화면을 떼지 못했습니다/);
});
test('앱이 말을 받지 못해도 처리되지 않은 거절을 남기지 않는다', async () => {
  const left = [], note = reason => left.push(reason);
  process.on('unhandledRejection', note);
  try {
    opened({ scene: 'open' }, () => Promise.reject(new Error('끊김')));
    await new Promise(done => setTimeout(done, 20));
    assert.deepEqual(left, []);
  } finally { process.off('unhandledRejection', note); }
});

test('속도 측정은 실행 조건을 준 회차에만 남긴다', () => {
  assert.deepEqual(opened(undefined).told, []);
  for (const scene of ['open', 'pair', 'stress', 'parts']) {
    assert.deepEqual(opened({ scene }).told.map(([kind]) => kind), ['speed']);
  }
});

const first = readFileSync(new URL('../host/first.js', import.meta.url), 'utf8');
function firstPage(pathname = '/game-map/home.html', width = 912) {
  const lines = [], phase = { textContent: '지도' }, events = {}, frames = [], attributes = new Set(['data-loading']);
  const window = { fetch: async (url, { body }) => {
    lines.push([url, ...JSON.parse(body)]);
  } };
  window.top = window;
  const label = {
    visibility: 'visible', left: 0,
    getBoundingClientRect: () => ({ width, height: 420, left: label.left, top: 0, right: label.left + width, bottom: 420 }),
  };
  const boot = {
    querySelector: selector => selector === '.boot-phase' ? phase : ['.boot-loading strong', '[data-entry]'].includes(selector) ? label : null,
    hasAttribute: key => attributes.has(key),
  };
  let change;
  class MutationObserver {
    constructor(callback) { change = callback; }
    observe() {}
    disconnect() { change = undefined; }
  }
  runInNewContext(first, {
    window, MutationObserver, getComputedStyle: node => node, location: { pathname }, innerWidth: 912, innerHeight: 420,
    document: { visibilityState: 'visible', getElementById: () => boot },
    addEventListener: (key, callback) => { events[key] = callback; },
    requestAnimationFrame: callback => frames.push(callback),
  });
  events.DOMContentLoaded?.();
  frames.shift()?.();
  return { attributes, phase, label, change: () => change?.(), lines, resize(value) { width = value; frames.shift()?.(); } };
}

test('첫 문서에서만 단계가 바뀔 때와 메뉴가 열릴 때를 적고 멈춘다', () => {
  assert.deepEqual(firstPage('/game-map/index.html').lines, []);
  const page = firstPage();
  page.phase.textContent = '모형';
  page.change();
  page.change();
  page.attributes.delete('data-loading');
  page.change();
  page.change();
  assert.deepEqual(page.lines, ['스크립트 visible 912 420', '준비 지도', '그리기 요청 visible 912 420', '준비 모형', '첫 메뉴']
    .map(text => ['/__app/tell', '시작', text]));
});

test('준비가 실패하면 메뉴가 열린 것으로 기록하지 않는다', () => {
  const page = firstPage();
  page.attributes.add('data-error');
  page.change();
  page.attributes.clear();
  page.change();
  assert.equal(page.lines.at(-1)[2], '준비 실패');
});

test('크기가 없는 웹 화면은 그리기 요청을 보류하고 크기를 되찾으면 한 번만 보낸다', () => {
  const page = firstPage('/game-map/home.html', 0);
  const frames = () => page.lines.filter(([, , text]) => text.startsWith('그리기 요청 '));
  assert.equal(frames().length, 0);
  page.resize(912);
  page.resize(912);
  assert.equal(frames().length, 1);
});

test('로딩 문구가 숨었거나 화면 밖이면 기다리고, 메뉴가 먼저 열리면 메뉴를 그릴 때 알린다', () => {
  const page = firstPage('/game-map/home.html', 0);
  page.label.visibility = 'hidden';
  page.resize(912);
  page.label.visibility = 'visible';
  page.label.left = 920;
  page.resize(912);
  page.attributes.delete('data-loading');
  page.change();
  assert.deepEqual(page.lines.map(line => line[2]), ['스크립트 visible 912 420', '준비 지도']);
  page.label.left = 20;
  page.resize(912);
  assert.deepEqual(page.lines.slice(-2).map(line => line[2]), ['그리기 요청 visible 912 420', '첫 메뉴']);
});

test('문서를 다 읽었고 본문과 스크립트가 모두 없을 때만 빈 문서로 보고한다', () => {
  for (const [childElementCount, textContent, scripts, empty] of [
    [0, '  ', [], true], [1, '', [], false], [0, '준비', [], false], [0, '', [{}], false],
  ]) {
    const events = {}, lines = [], window = { fetch: async (url, { body }) => { lines.push(JSON.parse(body)[1]); } };
    window.top = window;
    runInNewContext(first, {
      window, location: { pathname: '/game-map/home.html' }, innerWidth: 912, innerHeight: 420,
      document: { visibilityState: 'visible', getElementById: () => null, body: { childElementCount, textContent }, scripts },
      addEventListener: (name, callback) => { events[name] = callback; }, requestAnimationFrame() {},
    });
    events.DOMContentLoaded();
    assert.equal(lines.at(-1), '로딩 화면 없음');
    assert.ok(!lines.includes('빈 문서'));
    events.load();
    assert.equal(lines.includes('빈 문서'), empty);
  }
});
