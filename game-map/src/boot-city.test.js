// 정본: [첫 화면의 도시 고르기](../../design/UI-CANON.md#첫-화면의-도시-고르기)
import assert from 'node:assert/strict';
import test from 'node:test';
import { turnCity } from './boot-city.js';

/** 도시 이름 두 줄이 겹친 단추. 움직임은 `finish()` 를 부를 때 끝난다. */
function reelButton(t) {
  const ends = [];
  globalThis.document = { createElement: () => ({ animate() { const end = Promise.withResolvers(); ends.push(end); return { finished: end.promise, cancel() {} }; } }) };
  t.after(() => { delete globalThis.document; });
  const line = (name, text, off) => {
    const tags = new Set(off ? ['data-off'] : []);
    return { dataset: { name }, textContent: text, inert: off, children: [], replaceChildren(...nodes) { this.children = nodes; },
      hasAttribute: tag => tags.has(tag), toggleAttribute: (tag, on) => on ? tags.add(tag) : tags.delete(tag) };
  };
  const lines = [line('seoul', '서울', false), line('gwangju', '경기도 광주시', true)], reel = { children: lines, clientHeight: 20, dataset: {} };
  const button = Object.assign(new EventTarget(), { dataset: { city: 'seoul' }, querySelector: () => reel });
  return { button, reel, choices: { querySelector: () => button }, press: () => button.dispatchEvent(new Event('click')),
    shown: () => lines.filter(each => !each.hasAttribute('data-off')).map(each => each.dataset.name),
    async finish() { for (const end of ends) end.resolve(); await new Promise(setImmediate); } };
}

test('이름이 도는 동안에도 고른 도시는 누른 순간의 새 도시다', async t => {
  const f = reelButton(t);
  turnCity(f.choices, false);
  f.press();
  assert.equal(f.button.dataset.city, 'gwangju');
  assert.ok('turning' in f.reel.dataset);
  await f.finish();
  assert.deepEqual([f.shown(), 'turning' in f.reel.dataset], [['gwangju'], false]);
  f.press(); f.press(); f.press();
  assert.equal(f.button.dataset.city, 'seoul', '도는 중에 다시 눌러도 한 도시씩 넘어간다');
  await f.finish();
  assert.deepEqual(f.shown(), ['seoul']);
});

test('움직임 줄이기에서는 바로 바뀌고, 처음 고를 도시를 받으면 그 이름부터 보인다', t => {
  const f = reelButton(t);
  turnCity(f.choices, true, 'gwangju');
  assert.deepEqual([f.button.dataset.city, f.shown()], ['gwangju', ['gwangju']]);
  f.press();
  assert.deepEqual([f.button.dataset.city, f.shown()], ['seoul', ['seoul']]);
});
