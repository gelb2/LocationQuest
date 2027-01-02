// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext, Script } from 'node:vm';
import { daylight, entered, enterFirst, firstPage, measured, pageText } from '../scripts/entry.mjs';

const folder = new URL('../probe/', import.meta.url), code = name => readFileSync(new URL(name + '.js', folder), 'utf8');

test('모든 대본이 첫 화면을 열고, 측정값은 전처럼 탐색과 자세 검사에만 붙는다', () => {
  for (const script of ['arsenal', 'moves', 'frames', 'home', 'sandbox']) assert.equal(firstPage(script), 'game-map/home.html?debug&seed=2', script);
  for (const address of [firstPage('explore'), firstPage('home', true)]) assert.equal(address, 'game-map/home.html?debug&seed=2&measure=1');
});
test('치트 전투를 받는 대본은 모두 입장을 앞에 붙이고, 스스로 누르는 대본에는 붙이지 않는다', () => {
  const scripts = readdirSync(folder).filter(name => name.endsWith('.js') && name !== 'common.js').map(name => name.slice(0, -3));
  for (const script of scripts) {
    const text = pageText(script, code);
    new Script(text);
    assert.equal(text.includes('window.lqEntry'), entered.includes(script), script);
    if (/__lqCheat/.test(code(script)) && !/\.enter\(/.test(code(script))) assert.ok(entered.includes(script), script + ' 는 전투에 들어갈 길이 없다');
  }
});

test('측정판에서 도는 대본은 공통 대본까지 __battle 을 읽지 않는다', () => {
  assert.ok(measured.includes('sandbox'));
  for (const script of measured) assert.doesNotMatch(pageText(script, code), /__battle/, script);
});

/** `path` 의 페이지에서 대본을 한 번 돌린다. */
async function play(path, { kept = new Map(), fails } = {}) {
  const order = [], window = { lqEntry: { async run(given) { order.push(['입장', { ...given }]); if (fails) throw new Error(fails); return {}; } } };
  const probe = { until: async (_, check) => { assert.ok(check()); }, tell: async () => {}, run: async work => { try { await work(probe); } catch (error) { order.push(['실패', error.message]); } } };
  window.__probe = probe;
  runInNewContext(`(${enterFirst})('${daylight}')`, { window, document: { body: { hasAttribute: name => name === 'data-entry-ready' } }, location: { pathname: path }, sessionStorage: { getItem: name => kept.get(name) ?? null, setItem: (name, value) => kept.set(name, value) } });
  await window.__probe.run(async () => { order.push(['대본']); });
  return order;
}
test('첫 화면에서는 입장한 뒤에 대본이 돌고, 입장하지 못하면 대본이 돌지 않는다', async () => {
  assert.deepEqual(await play('/game-map/home.html'), [['입장', { at: null, clock: '13:51' }], ['대본']]);
  assert.deepEqual((await play('/game-map/home.html', { fails: '막힘' })).map(([name]) => name), ['입장', '실패']);
});
test('회차를 바꾸며 다시 열린 전투는 그대로 이어 가고, 첫 화면으로 돌아왔으면 실패한다', async () => {
  const kept = new Map();
  await play('/game-map/home.html', { kept });
  assert.deepEqual(await play('/game-map/index.html', { kept }), [['대본']]);
  assert.match((await play('/game-map/home.html', { kept }))[0][1], /첫 화면으로 돌아왔습니다/);
});

test('데스크톱 시작 검사기는 첫 화면의 도시 선택 단추 활성과 서울·광주 전환을 확인한다', () => {
  const text = code('desktop');
  assert.match(text, /shown\(drawer \+ ' \.boot-turn'\)/);
  assert.ok(text.includes('[data-name=seoul]') && text.includes('[data-name=gwangju]'));
  assert.ok(text.includes("turn.dataset.city !== 'gwangju'") && text.includes("turn.dataset.city !== 'seoul'"));
  assert.doesNotMatch(text, /find\('#boot \.boot-turn/);
});
