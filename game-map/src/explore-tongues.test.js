// 정본: [네 언어](../../design/BATTLE-CANON.md#네-언어)
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as en from './shared/copy/common/en.js';
import * as ja from './shared/copy/common/ja.js';
import * as de from './shared/copy/common/de.js';
import * as moreEn from './shared/copy/explore/en.js';
import * as moreJa from './shared/copy/explore/ja.js';
import * as moreDe from './shared/copy/explore/de.js';
import { fill, placeName, speak } from './shared/copy/index.js';
import { dayTimes } from './mapped/day-time.js';
import cities from '../geodata/cities.json' with { type: 'json' };
import courses from './explore/courses/courses.json' with { type: 'json' };
import gwangju from './explore/courses/courses-gwangju.json' with { type: 'json' };

const more = { en: moreEn, ja: moreJa, de: moreDe }, base = { en, ja, de };
globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const hangul = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const scripts = folder => readdirSync(new URL(folder, import.meta.url), { recursive: true }).filter(name => name.endsWith('.js') && !name.endsWith('.test.js')).map(name => folder + name);
const known = (tongue, text) => Object.hasOwn(more[tongue].ui, text) || Object.hasOwn(base[tongue].ui, text) || Object.hasOwn(more[tongue].names, text) || Object.hasOwn(base[tongue].names, text);
const missing = texts => Object.keys(more).flatMap(tongue => [...new Set(texts)].filter(text => hangul.test(text) && !known(tongue, text)).map(text => tongue + ': ' + text));
/** 글을 `say` 로 적는 탐색 화면의 파일. */
const files = [...scripts('./explore/'), ...scripts('./mapped/'), './boot.js', './main.js', './city-switch.js', './render-measure.js', './shared/sound-settings.js', './shared/license-panel.js', './sound/ambience.js', './pixel-real/map.js', './world-real/map.js'];

test('탐색 판 세 언어는 열쇠가 같고 한글이 없으며 자리표시가 한국어 원문과 같다', () => {
  for (const [tongue, pack] of Object.entries(more)) {
    for (const part of ['ui', 'names']) assert.deepEqual(Object.keys(pack[part]).sort(), Object.keys(moreEn[part]).sort(), tongue + ' ' + part);
    for (const [key, text] of [...Object.entries(pack.ui), ...Object.entries(pack.names)]) {
      assert.ok(text && !hangul.test(text), tongue + ' ' + key);
      assert.deepEqual((text.match(/\{\w+\}/g) ?? []).sort(), (key.match(/\{\w+\}/g) ?? []).sort(), tongue + ' ' + key);
      // 자리표마다 값을 넣으면 남는 자리표가 없다. 숫자가 든 {P95} 가 그대로 화면에 남았다(2026-12-26).
      assert.doesNotMatch(fill(text, new Proxy({}, { get: () => '1' })), /\{\w+\}/, tongue + ' ' + key);
    }
  }
});

test('탐색 화면 코드와 HTML 이 적는 문구는 세 언어에 모두 있다', () => {
  const texts = [];
  for (const file of files) for (const [, text] of source(file).matchAll(/(?:\bsay\(|\bsaid\(|\bword\(|\bworded\((?:[^,()'"]+(?:\([^()]*\))?, )?|data-say(?:-label)?=|\.say(?:Label)? = )['"]([^'"$]+)['"]/g)) texts.push(text);
  for (const file of ['../explore.html', './boot.inc', './shared/loading.inc']) for (const [, text] of source(file).matchAll(/data-say(?:-label)?="([^"]+)"/g)) texts.push(text);
  assert.ok(texts.length > 70, String(texts.length));
  // 상수와 표에 적어 두고 그릴 때 `say` 로 옮기는 글.
  for (const file of ['./mapped/open-failure.js', './shared/opening-words.js']) for (const [, text] of source(file).matchAll(/(?:title|action): '([^']+)'/g)) texts.push(text);
  for (const [, text] of source('./mapped/my-location.js').matchAll(/'([^'\n]*[가-힣][^'\n]*)'/g)) texts.push(text);
  texts.push('설정', '뒤로', '오픈소스라이선스', '지도 자료', '서울 지도와 코스', '행사와 명소', '오픈소스', ...Object.values(dayTimes), '코스 보기', '미션 열기', '다음 미션 보기', '주요 관광지', '구 단위', '2D 지도 여는 중', '3D 지도 여는 중');
  assert.deepEqual(missing(texts), []);
});

test('코스와 구역과 장소 이름은 세 언어에서 한글 없이 읽고, 뜻이 있는 낱말은 뜻으로 옮긴다', async () => {
  const tours = [...courses, ...gwangju];
  assert.ok(tours.length >= 11);
  assert.deepEqual(missing(tours.flatMap(course => [course.title, course.intro ?? ''])), []);
  const read = path => JSON.parse(path.endsWith('.gz') ? gunzipSync(readFileSync(new URL('../public/' + path, import.meta.url))) : readFileSync(new URL('../public/' + path, import.meta.url)));
  const titles = [...tours.flatMap(course => [course.by, ...course.stops.map(stop => stop.name)])];
  for (const [city, folder] of [['seoul', 'cities/seoul/'], ['gwangju', '']]) {
    const data = new URL('../public/' + folder + 'data/', import.meta.url);
    for (const region of readdirSync(data, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
      for (const name of readdirSync(new URL(region.name + '/', data)).filter(name => /^places.*\.json(\.gz)?$/.test(name))) {
        titles.push(...(read(folder + 'data/' + region.name + '/' + name).data?.landmarks ?? []).map(place => place.title));
      }
    }
    assert.ok(titles.length > 100, city);
  }
  // 소리대로 옮기면 뜻이 사라지는 낱말로 끝나는 이름.
  const meaning = /(광장|사거리|교차로|자락|입구|시장|타워|박물관|기념관|미술관|도서관|성당|교회|문화원|회관|유적|생가|터|길|숲|호수|정상|전망대)$/;
  try {
    for (const tongue of Object.keys(more)) {
      await speak(tongue);
      assert.deepEqual(titles.filter(title => hangul.test(placeName(title))), [], tongue);
      assert.deepEqual([...new Set(titles)].filter(title => meaning.test(title) && !known(tongue, title)), [], tongue);
    }
  } finally { await speak('ko'); }
});

test('도시를 벗어났다는 글은 옛 이름까지 세 언어에 있고 소리로 옮겨 적지 않는다', async () => {
  const outside = [...Object.values(cities.cities).map(city => city.title + ' 밖'), '서울 밖'];
  assert.ok(outside.includes('서울시 밖'));
  assert.deepEqual(missing([...outside, '남산 지도 조각 목록을 열지 못했습니다.']), []);
  try {
    for (const tongue of Object.keys(more)) {
      await speak(tongue);
      for (const text of outside) {
        const said = placeName(text);
        assert.doesNotMatch(said, hangul, tongue + ' ' + text);
        assert.doesNotMatch(said, /Seoul Bak|ソウル ?パク/u, tongue + ' ' + text);
      }
      assert.equal(placeName('서울 밖'), placeName('서울시 밖'), tongue);
    }
  } finally { await speak('ko'); }
});
