// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { readyOperation } from './battle/operation-ready.js';

const page = Object.assign(new EventTarget(), { hidden: false });

test('준비한 작전 지도는 지도를 닫을 때까지 살아 있다', async () => {
  const map = new AbortController(), ready = await readyOperation(async signal => ({ signal }), map.signal, { page });
  assert.equal(ready.signal.aborted, false);
  map.abort();
  assert.equal(ready.signal.aborted, true);
});

test('준비에 실패하거나 멈춰도 탐색 지도를 막지 않고, 하던 준비를 끊는다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const map = new AbortController(), reports = [], options = { page, report: error => reports.push(error.message) };
  assert.equal(await readyOperation(async () => { throw new Error('도로'); }, map.signal, options), undefined);
  let inner;
  const stuck = readyOperation(signal => { inner = signal; return new Promise(() => {}); }, map.signal, options);
  t.mock.timers.tick(30000);
  assert.equal(await stuck, undefined);
  assert.equal(inner.aborted, true);
  assert.deepEqual(reports, ['도로', '자료 준비가 멈췄습니다.']);
});

test('탐색 주소는 전투와 함께 작전 지도를 로딩에서 준비한다', () => {
  const source = name => readFileSync(new URL(name, import.meta.url), 'utf8'), explorer = source('./mapped/explorer.js');
  assert.match(explorer, /if \(first && next === '3d' && !modes\.battle\) return prepareBattle\(candidate, signal, left\);/);
  const [direct] = explorer.match(/async function prepareBattle\([\s\S]*?\n  \}/);
  assert.match(explorer, /operation: tiled && seoul \? plan\.ready\(index, signal\)/, '작전 지도는 지도를 짓는 동안 준비한다');
  assert.match(direct, /together\.operation, together\.files/);
  assert.match(direct, /scene\.mode\?\.prepareBattle\(\(\) => standing\.chosen\)/);
  assert.match(source('./battle/on-page/plan.js'), /async ready\(index, signal\) \{\s+const made = await readyOperation\(/);
});
