import assert from 'node:assert/strict';
import test from 'node:test';
import { onMac, over } from '../scripts/local.mjs';
import { receiver } from '../scripts/mac.mjs';
import { watchMemory } from '../scripts/memory.mjs';
import { script } from '../scripts/xcode.mjs';

test('맥에서 도는 것과 기기를 가르고, 앱의 말이 끝났음을 안다', () => {
  assert.deepEqual(['mac', 'sim:iPad (A16)', 'iphone', 'ipad'].map(onMac), [true, true, false, false]);
  assert.deepEqual(['[끝] 180.2', '[열기 실패] 1.0 없는 판', '[보고] 12.0 300자'].map(over), [true, true, false]);
});

test('메모리는 구간마다 그때의 값과 앞 구간부터의 최고를 적고, 나중에 생긴 그리기 프로세스도 잰다', () => {
  const MB = 1048576, sizes = [{ 22: 100 * MB }, { 22: 900 * MB, 33: 500 * MB }, { 22: 700 * MB, 33: 400 * MB }, { 22: 800 * MB }];
  const memory = watchMemory(() => sizes.shift(), 1e6);
  for (const line of ['[프로세스] 1.0 app=11 web=22', '[프로세스] 9.0 app=11 gpu=33 web=22', '[구간] 20.1 열림', '[log] 21.0 [구간] 21 아님', '[구간] 95.0 그대로']) memory.hear(line);
  memory.stop();
  assert.deepEqual(memory.marks, [{ mark: '열림', now: { gpu: 400, web: 700 }, peak: { gpu: 500, web: 900 } }, { mark: '그대로', now: { web: 800 }, peak: { web: 800 } }]);
});

test('앱이 보낸 말과 두 결과만 받고 다른 주소는 거절한다', async () => {
  const got = [], server = receiver({ line: text => got.push(text), file: (kind, text) => got.push(kind + ' ' + text) });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const send = (kind, body) => fetch(`http://127.0.0.1:${server.address().port}/${kind}`, { method: 'POST', body }).then(answer => answer.status);
  try {
    assert.deepEqual([await send('line', '[구간] 3.0 열림'), await send('told', '{"complete":true}'), await send('app', '{}'), await send('other', 'x')], [200, 200, 200, 404]);
    assert.deepEqual(got, ['[구간] 3.0 열림', 'told {"complete":true}', 'app {}']);
  } finally { server.close(); server.closeAllConnections(); }
});

test('Xcode 에서 맥과 이어 둔 기기를 섞어 고르지 않는다', () => {
  assert.match(script('mac', ''), /if n contains "My Mac" then/);
  assert.match(script('device', ''), /if p is "iphoneos" and n does not contain "My Mac" and n does not contain "Any iOS" then/);
});
