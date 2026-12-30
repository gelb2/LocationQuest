// 정본: [설정과 라이선스](../../design/UI-CANON.md#설정과-라이선스)
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Event, openDocument } from '../../verification/explore-page/dom.mjs';
import { mountLicenses } from './shared/license-panel.js';
import { relabel, speak } from './shared/copy/index.js';
import catalog from '../../src/shared/licenses/map.json' with { type: 'json' };
import seoul from '../../src/shared/licenses/seoul-sources.json' with { type: 'json' };
import notices from '../../src/shared/licenses/notices.json' with { type: 'json' };

test('공용 행사 출처에는 미래한강본부의 행사 목록이 한 번 나온다', () => {
  const addresses = catalog.events.filter(({ from }) => from === '서울특별시 미래한강본부').map(({ url }) => url);
  assert.deepEqual(addresses, ['https://hangang.seoul.go.kr/www/eventMng/list.do?mid=538']);
});

test('지도와 코스의 출처는 설정에서만 열고 뒤로 가거나 닫아도 선택은 남는다', async t => {
  const doc = openDocument(`<html><head></head><body data-battle>
    <button id="place">광화문</button>
    <dialog open><button data-settings hidden></button><h2 id="map-sound-title" data-say="설정"></h2>
      <div class="settings-body"><button data-licenses data-say="오픈소스라이선스"></button></div>
      <section class="license-page" hidden></section>
    </dialog></body></html>`);
  const previous = new Map();
  for (const [key, value] of Object.entries({ document: doc, dispatchEvent: () => true })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  t.after(async () => {
    await speak('ko');
    for (const [key, old] of previous) {
      if (old) Object.defineProperty(globalThis, key, old);
      else delete globalThis[key];
    }
  });
  const find = selector => doc.querySelector(selector);
  const panel = find('dialog'), page = find('.license-page'), options = find('.settings-body');
  const open = find('[data-licenses]'), back = find('[data-settings]'), title = find('h2');
  relabel(panel);
  mountLicenses(panel);
  assert.equal(open.textContent, '오픈소스라이선스');
  assert.ok(page.hidden && !page.firstElementChild);
  for (const lang of ['ko', 'en', 'ja', 'de']) {
    await speak(lang);
    const label = open.textContent;
    open.click();
    assert.equal(title.textContent, label);
    assert.ok(options.hidden && !page.hidden && !back.hidden && doc.activeElement === page);
    const text = page.textContent;
    for (const { name, url } of [...catalog.data, ...seoul, ...catalog.events]) {
      assert.ok(text.includes(name) && text.includes(url), name);
    }
    assert.ok(text.includes(catalog.copernicus));
    for (const notice of Object.values(notices)) assert.ok(text.includes(notice));
    assert.equal(page.querySelectorAll('h3').length, 4);
    page.scrollTop = 500;
    if (lang === 'ko') back.click();
    else {
      const cancel = new Event('cancel');
      panel.dispatchEvent(cancel);
      assert.ok(cancel.defaultPrevented);
    }
    assert.ok(page.hidden && !options.hidden && back.hidden && panel.open);
    assert.equal(doc.activeElement, open);
  }
  open.click();
  assert.equal(page.scrollTop, 0);
  panel.close();
  assert.ok(page.hidden && !options.hidden && !panel.open);
  assert.ok(doc.body.hasAttribute('data-battle'));
  assert.equal(find('#place').textContent, '광화문');
});

test('묶음에 넣은 저작자와 조건은 배포하는 원본과 같다', () => {
  const source = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8').trim();
  for (const pkg of ['three', '@noble/hashes']) assert.equal(notices[pkg], source('node_modules/' + pkg + '/LICENSE'));
  assert.equal(notices['Barlow Condensed'], source('src/app/fonts/OFL.txt'));
});
