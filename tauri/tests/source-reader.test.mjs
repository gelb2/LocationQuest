import assert from 'node:assert/strict';
import test from 'node:test';
import { sourceHistory } from '../../public/source-reader/history.mjs';
import { detailLabel, inApp, itemURL, originalURL } from '../../public/source-reader/reader.mjs';

test('공유 주소는 공개 페이지의 항목 식별자를 사용한다', () => {
  const origin = 'https://example.test', item = { lang: 'de', district: 'dobong', id: '시장 & 12' };
  const publicItem = itemURL(origin, item);
  assert.equal(publicItem.pathname, '/de/seoul/dobong');
  assert.equal(decodeURIComponent(publicItem.hash.slice(1)), item.id);
  assert.equal(itemURL(origin, { ...item, district: undefined }), null);
  assert.equal(itemURL(origin, { ...item, district: '../admin' }), null);
  assert.equal(itemURL('tauri://localhost/', item), null);
  assert.equal(inApp(new URL('tauri://localhost/ko/seoul')), true);
  assert.equal(inApp(new URL('https://example.test/ko/seoul')), false);
  assert.equal(detailLabel('ko'), '원문 안내');
});

test('원문은 자격 정보가 없는 공개 웹 주소만 받는다', () => {
  assert.equal(originalURL('https://example.org/?a=1&b=2').search, '?a=1&b=2');
  assert.equal(originalURL('http://example.org/').protocol, 'http:');
  for (const bad of [undefined, '//example.org', 'javascript:alert(1)', 'tauri://localhost/', 'https://example.org:8800/', 'https://name@example.org/', 'https://127.0.0.1/', 'https://local.home/']) {
    assert.equal(originalURL(bad), null, String(bad));
  }
});

function browserHistory() {
  const page = new EventTarget(), calls = [];
  page.location = new URL('https://example.test/game-map/index.html?view=3d');
  page.history = {
    state: { homeBehind: true },
    pushState(state) { this.state = state; calls.push('push'); },
    back() { calls.push('back'); },
  };
  let timer;
  page.setTimeout = next => { timer = next; return 1; };
  page.clearTimeout = () => { timer = undefined; };
  const enter = sourceHistory(page);
  page.addEventListener('popstate', () => calls.push('course'));
  page.addEventListener('popstate', () => calls.push('map'));
  return {
    page, calls, enter, timeOut: () => timer?.(),
    move(state, search = '?view=3d') {
      page.location.search = search;
      page.history.state = state;
      page.dispatchEvent(Object.assign(new Event('popstate'), { state }));
    },
  };
}

test('원문을 닫거나 뒤로 가면 지도와 코스에 같은 주소의 원문 이력을 전달하지 않는다', () => {
  const { page, calls, enter, move } = browserHistory();
  assert.equal(sourceHistory(page), enter);
  const base = page.history.state;
  const dismiss = enter('bakery', () => calls.push('closed bakery'));
  assert.deepEqual(page.history.state, { ...base, lqSourceReader: 'bakery' });
  dismiss();
  dismiss();
  assert.deepEqual(calls, ['push', 'back']);
  move(base);
  enter('market', () => calls.push('closed market'));
  move(base);
  assert.deepEqual(calls, ['push', 'back', 'closed bakery', 'push', 'closed market']);
});

test('원문이 열린 동안에도 다른 지도 주소와 이후의 앞뒤 이동을 전달한다', () => {
  const { calls, enter, move } = browserHistory();
  enter('market', () => calls.push('closed'));
  move(null, '?view=2d');
  move(null, '?view=3d');
  assert.deepEqual(calls, ['push', 'closed', 'course', 'map', 'course', 'map']);
});

test('이력 이동이 실패하거나 늦어져도 원문을 닫고 다시 열 수 있다', () => {
  const { page, calls, enter, move, timeOut } = browserHistory();
  const base = page.history.state;
  enter('bakery', () => calls.push('closed bakery'))();
  timeOut();
  move(base);
  page.history.back = () => { throw new Error('이력을 이동할 수 없음'); };
  enter('market', () => calls.push('closed market'))();
  const dismiss = enter('park', () => calls.push('closed park'));
  dismiss();
  assert.deepEqual(calls, ['push', 'back', 'closed bakery', 'push', 'closed market', 'closed park']);
});
