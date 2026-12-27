// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
import assert from 'node:assert/strict';
import test from 'node:test';
import { phonePage, inTab } from './phone.mjs';

test('갤럭시의 시험 탭에서만 조작하고 원본의 오류도 받는다', async () => {
  const calls = [];
  const page = phonePage(async (method, params) => {
    calls.push([method, params]);
    if (method === 'Runtime.evaluate') {
      if (params.expression.includes('window.__battle')) return { result: { value: true } };
      if (params.expression.includes('fail')) return { exceptionDetails: { exception: { description: '고장' } } };
      return { result: { value: 42 } };
    }
    return {};
  });
  await page.addInitScript(() => {});
  await page.enter('http://localhost:37041/game-map/index.html', 50);
  assert.equal(await page.evaluate(x => x[0], [42]), 42);
  await assert.rejects(page.evaluate(() => 'fail'), /고장/);
  assert.equal(calls[0][0], 'Page.addScriptToEvaluateOnNewDocument');
  assert.equal(calls[1][0], 'Page.navigate');
  assert.ok(calls[2][1].userGesture);
  assert.equal(calls[3][1].returnByValue, true);
  assert.equal(calls[3][1].awaitPromise, true);
  assert.match(calls[3][1].expression, /\[42\]/);
});

for (const fail of [false, true]) test('시험 탭·통로 정리 ' + (fail ? '중단' : '정상'), async () => {
  const commands = [], closed = [], calls = [];
  let mark, wsClosed = false;
  const other = { id: 'older', type: 'page', url: 'http://localhost:4560/ready-1' };
  const device = {
    adb(...args) {
      commands.push(args);
      if (args[0] === 'forward') return '39991';
      if (args[0] === 'shell') mark = args.at(-1);
      return '';
    },
    async list() {
      return [other, ...(!mark || closed.length ? [] : [{ type: 'page', id: 'new', url: mark, webSocketDebuggerUrl: 'ws://127.0.0.1:39991/devtools/page/new' }])];
    },
    async remove(port, id) { closed.push([port, id]); },
    async open() {
      return { close() { wsClosed = true; }, async send(method) { calls.push(method); return {}; } };
    },
  };
  const task = inTab(device, 39800, async (page, origin) => {
    assert.equal(origin, 'http://localhost:39800');
    assert.equal(typeof page.evaluate, 'function');
    if (fail) throw Error('주행 중단');
    return '정상';
  });
  if (fail) await assert.rejects(task, /주행 중단/);
  else assert.equal(await task, '정상');
  assert.equal(wsClosed, true);
  assert.deepEqual(closed, [[39991, 'new']]);
  assert.ok(commands.some(row => row.join(' ') === 'forward --remove tcp:39991'));
  assert.ok(commands.some(row => row.join(' ') === 'reverse --remove tcp:39800'));
  assert.ok(!commands.flat().includes('--remove-all'));
  assert.ok(calls.includes('Page.addScriptToEvaluateOnNewDocument'));
});
