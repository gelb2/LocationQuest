import assert from 'node:assert/strict';
import test from 'node:test';
import { claimPage, leaveState, returnState } from './mapped/fresh-page.js';

function page(href, state, store = new Map()) {
  return { location: { href }, store, history: { state, replaceState(next) { this.state = next; } },
    sessionStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value), removeItem: key => store.delete(key) } };
}

test('같은 주소를 바로 다시 열면 전투 복구 자리를 되살리고 한 번만 쓴다', () => {
  const state = { argosOperation: { target: 'sillim' }, argosCheckpoint: { clock: 14 } }, left = page('/?battle=1', state);
  leaveState(left, 1000);
  const next = page('/?battle=1', null, left.store);
  returnState(next, 3000);
  assert.deepEqual(next.history.state, state);
  const third = page('/?battle=1', null, left.store);
  returnState(third, 4000);
  assert.equal(third.history.state, null);
});

test('다른 주소, 오래 지난 화면, 상태가 남은 화면에는 되살리지 않는다', () => {
  for (const [href, state, at] of [['/?battle=1&at=1', null, 2000], ['/?battle=1', null, 60000], ['/?battle=1', { own: 1 }, 2000]]) {
    const left = page('/?battle=1', { argosCheckpoint: 1 });
    leaveState(left, 1000);
    const next = page(href, state, left.store);
    returnState(next, at);
    assert.deepEqual(next.history.state, state);
  }
  const broken = page('/', null);
  broken.sessionStorage.getItem = () => { throw new Error('막힘'); };
  assert.doesNotThrow(() => returnState(broken, 1));
});

test('탭이 앞에 나오면 이 화면의 값을 쿠키에 다시 적는다', () => {
  let shown;
  const document = { cookie: 'a=1; lq_page=1', hidden: false, addEventListener: (kind, listener) => { shown = listener; } };
  claimPage(document);
  document.cookie = 'a=1; lq_page=0';
  document.hidden = true; shown();
  assert.equal(document.cookie, 'a=1; lq_page=0');
  document.hidden = false; shown();
  assert.match(document.cookie, /^lq_page=1;/);
});
