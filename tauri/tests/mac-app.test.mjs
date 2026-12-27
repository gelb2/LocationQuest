import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { heard, helpersOf, pageScript } from '../scripts/mac-app.mjs';

test('시험판의 대본이 앱에 하는 말을 차례대로 맥 앱의 주소로 돌리고, 게임의 요청은 건드리지 않는다', async () => {
  const sent = [], kept = {}, window = { fetch: (path, options) => { sent.push([path, options?.body]); return Promise.resolve(); } };
  const start = `window.seen = window.lqRun; const send = window.fetch.bind(window); for (const n of [1, 2]) send('/__app/tell', { method: 'POST', body: JSON.stringify(['구간', String(n)]) });`, real = window.fetch;
  vm.runInNewContext(pageScript({ scene: 'parts' }, start), { window, localStorage: { setItem: (key, text) => { kept[key] = text; } }, JSON, Promise });
  assert.equal(window.fetch, real); assert.equal(window.seen.scene, 'parts'); assert.deepEqual(kept, { 'lq-battle-fps': '1' });
  await new Promise(done => setTimeout(done, 5));
  assert.deepEqual(sent.map(([path, body]) => [path, ...JSON.parse(body).told]), [['/__probe', '구간', '1'], ['/__probe', '구간', '2']]);
});
test('앱의 줄을 시험판의 말로 바꾸고, 다 잰 보고에서 끝낸다', () => {
  const tell = (...told) => heard(JSON.stringify({ event: 'tell', told }));
  assert.deepEqual(tell('구간', '바퀴'), { line: '[구간] 바퀴' });
  assert.equal(tell('report', '{"complete":false}').end, false); assert.equal(tell('report', '{"complete":true}').end, true);
  assert.equal(heard('{"event":"failed","message":"없음"}').end, true); assert.deepEqual(heard('반만 적힌 줄'), {}); assert.deepEqual(heard('{"event":"started","pid":3}'), {});
});
test('주인이 이 앱인 WebKit 프로세스만 고른다', () => {
  const web = '/System/x/com.apple.WebKit.WebContent', gpu = '/System/x/com.apple.WebKit.GPU';
  assert.deepEqual(helpersOf(7, [[1, web], [2, gpu], [3, web], [4, gpu]], { 1: 99, 2: 99, 3: 7, 4: 7 }), { app: 7, web: 3, gpu: 4 });
  assert.deepEqual(helpersOf(7, [[1, web]], { 1: 99 }), { app: 7, web: undefined, gpu: undefined });
});
