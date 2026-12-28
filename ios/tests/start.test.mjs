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

test('홈 화면에서 눌러 켜면 재지 않고 소리와 FPS 표시를 켠다', () => {
  const saved = new Map(), waited = [];
  // 소리를 끄려면 BaseAudioContext 를, 재려면 DOMContentLoaded 를 만진다. 둘 다 없어야 끝까지 돈다.
  const { window } = opened(undefined, undefined, saved, name => waited.push(name));
  assert.deepEqual([...saved], [['lq-battle-fps', '1']]);
  assert.deepEqual([window.lqStress, window.lqParts, waited.includes('DOMContentLoaded')], [undefined, undefined, false]);
  const measured = [];
  opened({ build: 'a' }, undefined, new Map(), name => measured.push(name));
  assert.ok(measured.includes('DOMContentLoaded'), '조건을 주면 전처럼 잰다');
});
test('기여도 분해는 준 조건만 숫자와 목록으로 바꿔 넘기고 결과를 앱에 말한다', () => {
  const { window, told } = opened({ scene: 'parts', items: '1,6.flak', view: '탑뷰', each: '1.5', escort: '0', pour: 'dust,flak', shuffle: '9', seed: '2', name: 'a' });
  assert.deepEqual(plain(window.lqParts), { items: ['1', '6.flak'], view: '탑뷰', seed: 9, each: 1.5, escort: false, pour: ['dust', 'flak'] });
  window.lqPartsTell('{"complete":true}');
  assert.deepEqual(plain(told.at(-1)), ['report', '{"complete":true}']);
  assert.deepEqual(plain(opened({ scene: 'parts' }).window.lqParts), {}, '주지 않은 것은 재는 쪽의 기본값을 쓴다');
});
test('시뮬레이터 회차는 바퀴의 수를 넘기고, 첫 바퀴를 떠날 때 한 번만 알린다', () => {
  const { window, told } = opened({ scene: 'parts', rounds: '5', mix: '0' });
  assert.deepEqual(plain(window.lqParts), { mix: false, rounds: 5 });
  for (const now of ['장면 준비', '모두 켬', '모두 켬']) window.lqPartsTell(JSON.stringify({ now }));
  assert.deepEqual(plain(told).filter(([kind]) => kind === '구간'), [['구간', '바퀴']]);
});
test('다른 장면에서는 기여도 분해를 켜지 않는다', () => {
  for (const scene of ['pair', 'stress', 'open']) assert.equal(opened({ scene }).window.lqParts, undefined, scene);
  assert.ok(opened({ scene: 'stress' }).window.lqStress);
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
