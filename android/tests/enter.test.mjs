// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { enterBattle } from '../tools/enter.mjs';

const origin = 'http://localhost:4642', wait = async () => {};
/** 시험용 탭의 대역. `told` 는 페이지가 남긴 입장 결과다. */
function tabOf(told) {
  const log = [];
  let url = 'about:blank', script;
  return { log, script: () => script, tab: {
    async before(source) { script = source; log.push(source ? '글 넣기' : '글 거두기'); },
    async send(method, given) { assert.equal(method, 'Page.navigate'); url = given.url; log.push(url.slice(origin.length)); },
    async clear(at) { assert.equal(at, origin); log.push('저장 지우기'); },
    async read(text) { if (text === 'window.lqEntered') return told; if (text === 'sessionStorage.clear()') { log.push('탭 저장 지우기'); return undefined; } return url.endsWith('battle-prefetch.json'); },
  } };
}

test('앞 전투의 저장을 지운 뒤 첫 화면을 열고, 확인한 조건을 돌려준다', async () => {
  const { tab, log, script } = tabOf({ facts: { seed: 2 } });
  assert.deepEqual(await enterBattle(tab, origin, { before: 'window.mine = 1', wait }), { seed: 2 });
  assert.deepEqual(log, ['글 거두기', '/game-map/battle-prefetch.json', '탭 저장 지우기', '저장 지우기', '글 넣기', '/game-map/home.html?debug&seed=2']);
  new Script(script());
  assert.ok(script().startsWith('window.mine = 1;') && script().includes('lqEntry.run({})'));
});
test('옛 판만 전투 주소로 연다', async () => {
  const { tab, log, script } = tabOf({ facts: {} });
  await enterBattle(tab, origin, { old: true, wait });
  assert.match(log.at(-1), /battle=1.*clock=14:00&seed=2$/);
  assert.ok(script().includes('lqEntry.run({"entry":"address"})'));
});
test('조건을 확인하지 못했거나 답이 없으면 실패한다', async () => {
  await assert.rejects(enterBattle(tabOf({ problem: '씨앗이 다릅니다' }).tab, origin, { wait }), /재지 못함: 씨앗이 다릅니다/);
  await assert.rejects(enterBattle(tabOf(undefined).tab, origin, { wait, seconds: 3 }), /3초 안에/);
});
test('휴대폰 도구는 전투 주소를 직접 열지 않는다', () => {
  const folder = new URL('../tools/', import.meta.url);
  for (const name of readdirSync(folder).filter(name => name.endsWith('.mjs'))) assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /battle=1|battlePath/, name);
});
