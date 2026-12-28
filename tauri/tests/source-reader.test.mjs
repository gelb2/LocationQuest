import assert from 'node:assert/strict';
import test from 'node:test';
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
