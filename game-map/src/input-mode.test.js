// 정본: [전투 단추](../../design/BATTLE-CANON.md#전투-단추)
import assert from 'node:assert/strict';
import test from 'node:test';

let made = 0;
async function mode(t, { width, height, coarse, agent = '', points = 0, platform = '' }) {
  const page = new EventTarget(), dataset = {}, media = { matches: coarse };
  const watch = new EventTarget();
  Object.defineProperty(watch, 'matches', { get: () => media.matches });
  const size = { width, height };
  const values = {
    window: page, document: Object.assign(new EventTarget(), { body: { dataset }, documentElement: { dataset: {} }, activeElement: null }), screen: { width, height },
    navigator: { userAgent: agent, maxTouchPoints: points, platform }, innerWidth: width, innerHeight: height,
    matchMedia: query => query === '(pointer: coarse)' ? watch : { matches: query.includes('coarse') ? media.matches : !media.matches, addEventListener() {} },
  };
  const kept = Object.keys(values).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const key in values) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: values[key] });
  t.after(() => { for (const [key, was] of kept) if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key]; });
  await import('../../game-mode/src/input/mode.js?' + ++made);
  const press = pointerType => page.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType }));
  const key = (more = {}) => page.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyW', ...more }));
  return { dataset, press, key, size, detach(on) { media.matches = on; watch.dispatchEvent(new Event('change')); } };
}
const pad = { width: 1194, height: 834, coarse: true, agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', points: 5, platform: 'MacIntel' };

test('아이패드는 키보드·펜슬·트랙패드를 써도 조작 단추가 남는다', async t => {
  const { dataset, press, key } = await mode(t, pad);
  assert.deepEqual([dataset.device, dataset.input], ['tablet', 'touch']);
  key(); assert.equal(dataset.input, 'touch');
  press('mouse'); assert.equal(dataset.input, 'touch');
  press('pen'); assert.equal(dataset.input, 'touch');
});

test('트랙패드를 붙여 켠 아이패드도 태블릿이다', async t => {
  const { dataset } = await mode(t, { ...pad, coarse: false });
  assert.deepEqual([dataset.device, dataset.input], ['tablet', 'touch']);
});

test('아이폰은 휴대전화 배치이고 입력이 바뀌지 않는다', async t => {
  const { dataset, key } = await mode(t, { width: 912, height: 420, coarse: true, agent: 'iPhone', points: 5 });
  key();
  assert.deepEqual([dataset.device, dataset.input, dataset.orient], ['phone', 'touch', 'landscape']);
});

test('데스크톱은 마지막으로 쓴 입력을 따른다', async t => {
  const { dataset, press, key } = await mode(t, { width: 1440, height: 900, coarse: false });
  assert.deepEqual([dataset.device, dataset.input], ['desktop', 'pointer']);
  press('touch'); assert.equal(dataset.input, 'touch');
  key({ metaKey: true }); assert.equal(dataset.input, 'touch');
  key(); assert.equal(dataset.input, 'keyboard');
  press('mouse'); assert.equal(dataset.input, 'pointer');
});

test('탐색에서는 누른 단추의 초점을 그대로 두고, 전투와 시안 페이지에서만 푼다', async t => {
  const { dataset } = await mode(t, { width: 1440, height: 900, coarse: false }), root = document.documentElement.dataset;
  let left = 0;
  const button = { closest: () => button, blur: () => left++ };
  const click = () => document.dispatchEvent(Object.defineProperty(Object.assign(new Event('click'), { detail: 1 }), 'target', { get: () => button, set() {} }));
  click(); assert.equal(left, 0, '탐색');
  dataset.battle = 'seoul'; click(); assert.equal(left, 1, '전투');
  delete dataset.battle; root.original = ''; click(); assert.equal(left, 2, '시안 페이지');
});
