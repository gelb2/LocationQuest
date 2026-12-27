import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const text = readFileSync(new URL('../WebHost/start.js', import.meta.url), 'utf8');
/** 앱이 넣는 조건 `run` 으로 시작 글을 돌리고, 페이지에 남은 것과 앱에 말한 것을 돌려준다. */
function opened(run) {
  const told = [], window = { lqRun: { mute: '0', ...run } };
  runInNewContext(text, {
    window, webkit: { messageHandlers: { tell: { postMessage: pair => told.push(pair) }, hide: { postMessage() {} } } }, addEventListener() {}, console: { log() {}, warn() {}, error() {} },
    performance: { now: () => 0 }, isSecureContext: true, crypto: {}, location: { origin: 'app' }, navigator: { userAgent: '' }, screen: { width: 1, height: 1 }, devicePixelRatio: 3,
  });
  return { window, told };
}
const plain = value => JSON.parse(JSON.stringify(value));

test('기여도 분해는 준 조건만 숫자와 목록으로 바꿔 넘기고 결과를 앱에 말한다', () => {
  const { window, told } = opened({ scene: 'parts', items: '1,6.flak', view: '탑뷰', each: '1.5', escort: '0', pour: 'dust,flak', shuffle: '9', seed: '2', name: 'a' });
  assert.deepEqual(plain(window.lqParts), { items: ['1', '6.flak'], view: '탑뷰', seed: 9, each: 1.5, escort: false, pour: ['dust', 'flak'] });
  window.lqPartsTell('{"complete":true}');
  assert.deepEqual(plain(told.at(-1)), ['report', '{"complete":true}']);
  assert.deepEqual(plain(opened({ scene: 'parts' }).window.lqParts), {}, '주지 않은 것은 재는 쪽의 기본값을 쓴다');
});
test('다른 장면에서는 기여도 분해를 켜지 않는다', () => {
  for (const scene of ['pair', 'stress', 'open']) assert.equal(opened({ scene }).window.lqParts, undefined, scene);
  assert.ok(opened({ scene: 'stress' }).window.lqStress);
});
