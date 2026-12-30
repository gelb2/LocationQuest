import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { daeheung } from '../../src/shared/argos-course/order.mjs';
import { argosCopy, argosLine } from './battle/copy/argos.js';
import { argos as ko } from './shared/copy/ko.js';
import * as en from './shared/copy/en.js';
import * as ja from './shared/copy/ja.js';
import * as de from './shared/copy/de.js';
import { ui as commonEn } from './shared/copy/common/en.js';
import { ui as commonJa } from './shared/copy/common/ja.js';
import { ui as commonDe } from './shared/copy/common/de.js';
import { ui as exploreEn } from './shared/copy/explore/en.js';
import { ui as exploreJa } from './shared/copy/explore/ja.js';
import { ui as exploreDe } from './shared/copy/explore/de.js';
import { browserTongue, fill, placeName, say, speak } from './shared/copy/index.js';
import { romanize, spellName, toKana } from './shared/copy/names.js';
import { layTalk } from './battle/argos/talk.js';
import { exits } from './battle/exits.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import more from './battle/copy/more/list.json' with { type: 'json' };
import log from './battle/argos/original/argos-log.json' with { type: 'json' };
import radio from './battle/argos/original/argos-radio.json' with { type: 'json' };
import extra from './battle/argos/original/argos-extra.json' with { type: 'json' };

const others = { en, ja, de };
globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const hangul = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
const read = path => JSON.parse(gunzipSync(readFileSync(new URL('../public/' + path, import.meta.url))));
const common = { en: commonEn, ja: commonJa, de: commonDe };

/** 뜻이 아니라 짜임을 견준다: 줄 수, 머리줄, 화자 차례, 자리표시. */
function shape(value) {
  if (typeof value === 'string') return [value[0] === '[' ? '[' : value[0] === '>' ? '>' : '', value.split('\n').length, ...(value.match(/\{[A-Z]+\}/g) ?? []).sort()].join(' ');
  if (!Array.isArray(value)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]));
  return value.length === 2 && ['user', 'sys', 'self'].includes(value[0]) ? value[0] : value.map(shape);
}

test('네 언어 판은 줄 수·머리줄·화자 차례·자리표시가 같다', () => {
  const plain = ({ countries, units, ...rest }) => shape(rest);
  for (const [name, pack] of Object.entries(others)) {
    assert.deepEqual(plain(pack.argos), plain(ko), name);
    assert.deepEqual(Object.keys(pack.ui).sort(), Object.keys(en.ui).sort(), name);
  }
});

test('외국어 판에는 한글이 없고 한국어 판에는 옛 영문 열쇠말이 없다', () => {
  for (const [name, { ui, names, argos }] of Object.entries(others)) {
    assert.ok(![...Object.values(ui), ...Object.values(names)].some(text => hangul.test(text)), name);
    assert.ok(!hangul.test(JSON.stringify(argos)), name);
  }
  const words = [];
  const walk = value => { if (typeof value === 'string') words.push(value); else for (const item of Object.values(value)) walk(item); };
  walk(ko);
  assert.deepEqual(words.filter(text => /[A-Z]{2,}_[A-Z]|\b(?:USER|SYS|ERR|SECTOR|ACTION|VERDICT|HULL|ROUTE|ARCHIVE|TARGET|CACHE|ARGOS)\b/.test(text)), []);
});

test('화면 코드가 부르는 문구는 세 언어에 모두 있다', () => {
  const folder = new URL('./battle/', import.meta.url), missing = [];
  const files = [...readdirSync(folder, { recursive: true }).filter(name => name.endsWith('.js')).map(name => 'battle/' + name), 'shared/sound-settings.js', 'mapped/timeline.js', '../../game-mode/src/input/touch.js', ...readdirSync(new URL('../../game-mode/src/ui/music-player/', import.meta.url)).map(name => '../../game-mode/src/ui/music-player/' + name)];
  for (const file of files) {
    const source = readFileSync(new URL('./' + file, import.meta.url), 'utf8');
    for (const [, text] of source.matchAll(/(?:\bsay\(|\bword\(|\bdescribe\(\w+, |\blabel\('\w+', |data-say(?:-label)?=|\.say(?:Label)? = )['"]([^'"$]+)['"]/g)) {
      if (hangul.test(text) && !Object.hasOwn(en.ui, text) && !Object.hasOwn(commonEn, text)) missing.push(file + ': ' + text);
    }
  }
  for (const text of ['짧은 길', '중간 길', '긴 길', '직접 짜기', '경유지', '출발점', '지금 자리', '목적지', '사격', '조종', '시점', '전부', '지상', '공중', '양용', '포탑별', '직접', '자동', '초고도', '전면', '포수', ...Object.values(exits).flatMap(({ name, tells }) => [name, tells]), '새벽', '아침', '낮', '오후', '저녁', '밤', '1분/초', '10분/초', '1시간/초', '4시간/초', ...rules.places.map(place => place.name)]) {
    if (!Object.hasOwn(en.ui, text) && !Object.hasOwn(commonEn, text)) missing.push(text);
  }
  assert.deepEqual(missing, []);
});

test('설정과 오픈소스라이선스 단추는 탐색과 전투에서 같은 번역을 쓴다', () => {
  const explore = { en: exploreEn, ja: exploreJa, de: exploreDe };
  for (const [language, { ui }] of Object.entries(others)) {
    for (const key of ['설정', '오픈소스라이선스', '뒤로']) {
      assert.ok(common[language][key], language + ': ' + key);
      assert.equal(ui[key] ?? common[language][key], explore[language][key] ?? common[language][key], language + ': ' + key);
    }
  }
});

test('음악 플레이어가 화면에 적는 한국어 문구는 세 언어에 모두 있다', () => {
  const source = ['music-player.js', 'youtube-link.mjs', 'user-files.mjs', ...readdirSync(new URL('../../game-mode/src/ui/music-player/', import.meta.url)).map(name => 'music-player/' + name)].map(name => readFileSync(new URL('../../game-mode/src/ui/' + name, import.meta.url), 'utf8')).join('\n')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '').replace(/new Error\('[^']*'\)/g, '');
  const texts = [...source.matchAll(/'([^'\n]*)'|="([^"$\n]*)"/g)].map(([, quoted, attribute]) => quoted ?? attribute).filter(text => hangul.test(text));
  assert.ok(texts.length > 25);
  // 상태 안내는 한국어 원문으로 적어야 세 언어로 옮겨진다. 다른 말로 적으면 네 언어에 그대로 나온다.
  const words = [.../const words = \{([\s\S]*?)\};/.exec(source)[1].matchAll(/(\w+): '([^']*)'/g)];
  assert.ok(words.length > 8);
  assert.deepEqual(words.filter(([, , text]) => !hangul.test(text)).map(([, name]) => name), []);
  for (const [name, { ui }] of Object.entries(others)) assert.deepEqual([...new Set(texts)].filter(text => !Object.hasOwn(ui, text)), [], name);
});

test('규칙 자료는 사용자 원문의 장소·시간·차례와 같다', () => {
  // 대흥동은 보관본 뒤인 2026-12-27에 받은 원문이다. battle-daeheung.test.js 가 본다.
  assert.deepEqual(rules.places.filter(({ id }) => id !== daeheung).map(({ id, tier, coords }) => ({ id, tier, coords })), log.nodes.map(({ id, tier, coords }) => ({ id, tier, coords })));
  assert.deepEqual(Object.keys(ko.places).filter(id => id !== daeheung), log.nodes.map(node => node.id));
  // 처음 다섯은 작전 로그 원문, 그 뒤는 더한 원문(argos-memories-11.txt)이다. 차례는 규칙의 차례와 같다.
  assert.deepEqual(Object.keys(ko.memories), rules.memories.map(node => node.id));
  assert.deepEqual(Object.keys(ko.memories).slice(0, log.randomCachePool.length), log.randomCachePool.map(node => node.id));
  assert.deepEqual(rules.empty.districts, log.emptyDistrictFallback.unmappedDistricts);
  // 진행률 뉴스의 값은 battle-argos-progress.test.js 가 원문과 맞춘다.
  for (const item of rules.news.filter(({ id, atProgress }) => ko.radio[id] && atProgress === undefined)) {
    const source = radio.timedGlobalNews.find(({ id }) => id === item.id);
    assert.equal(item.atSec, source.triggerTimeSec);
    assert.equal(Boolean(item.callsArgos), source.ticker.includes('아르고스'));
  }
  // 통과 장소 여섯의 순위는 2026-12-24 사용자 원문이다.
  const passed = { RADIO_GANGNAM_TEHERAN: 3, RADIO_ANAM_UNIV: 3, RADIO_SAMCHEONG_CHEONGWADAE: 2, RADIO_SEONGSU_SNS_BREACH: 2, RADIO_MAGOK_RD: 3, RADIO_HOEGI_STALL: 3, RADIO_DAEHEUNG_ARSENAL: 1 };
  for (const item of rules.linked) assert.equal(item.priority, passed[item.id] ?? [...radio.nodeLinkedCrises, extra.earlyRadio].find(({ id }) => id === item.id).priority);
  // 원문이 따로 없는 상황은 더한 문구가 있다.
  for (const { id } of [...rules.news, ...rules.linked, ...rules.stages]) assert.ok(ko.radio[id]?.text || more.some(item => item.situation === id), id);
  for (const { trigger, signalLost } of rules.combat) assert.ok((ko.combat[trigger]?.length === signalLost.length) || more.some(item => item.situation === trigger), trigger);
  // 사용자·시스템이 주고받은 말의 수도 원문과 같다.
  const spoken = /^>\s*(?:(?:USER|SYS)|\[(?:USER|면접관|화자 [A-Z])\])\s*:/;
  for (const node of [...log.nodes, ...log.randomCachePool]) {
    const lines = layTalk((ko.places[node.id] ?? ko.memories[node.id]), ko.who).talks.flatMap(talk => talk.lines).filter(line => line.who);
    assert.equal(lines.length, node.argosLog.filter(line => spoken.test(line)).length, node.id);
  }
});

test('저장한 언어를 먼저 쓰고, 없으면 브라우저 언어 가운데 처음 맞는 것, 그것도 없으면 영어로 연다', () => {
  assert.equal(browserTongue('ja', ['ko-KR']), 'ja');
  assert.equal(browserTongue('fr', ['ko-KR']), 'ko');
  assert.equal(browserTongue(null, ['fr-FR', 'de-AT', 'ko']), 'de');
  assert.equal(browserTongue(null, ['fr-FR']), 'en');
});

test('동과 다리 이름은 소리대로 옮기고 받침이 이어지는 소리를 지킨다', () => {
  const roman = { '신림': 'Sillim', '종로': 'Jongno', '왕십리': 'Wangsimni', '청량리': 'Cheongnyangni', '압구정': 'Apgujeong', '북아현': 'Bugahyeon', '정릉': 'Jeongneung', '독립': 'Dongnip' };
  for (const [name, text] of Object.entries(roman)) assert.equal(romanize(name), text);
  assert.equal(toKana('삼청'), 'サムチョン');
  const rows = [['신문로1가', 'Sinmunno 1-ga', 'シンムン路1街'], ['용산동2가', 'Yongsan-dong 2-ga', 'ヨンサン洞2街'], ['상도1동', 'Sangdo 1-dong', 'サンド1洞'], ['제2마장교', 'Majang 2 Bridge', 'マジャン2橋'], ['홍제교', 'Hongje Bridge', 'ホンジェ橋'], ['광교', 'Gwanggyo Bridge', 'クァン橋'], ['마포대교', 'Mapo Bridge', 'マポ大橋']];
  for (const [name, latin, kana] of rows) { assert.equal(spellName(name, 'en'), latin); assert.equal(spellName(name, 'ja'), kana); }
  assert.equal(spellName('영동3교', 'de'), 'Yeongdong-Brücke 3');
});

test('지도의 모든 동·다리 이름이 세 언어에서 한글 없이 나온다', async () => {
  const names = ['cities/seoul/', ''].flatMap(city => [...Object.values(read(city + 'navigation/dongs.json.gz').names), ...read(city + 'navigation/map-roads.json.gz').bridges.map(([name]) => name)]);
  assert.ok(names.length > 800);
  try {
    for (const tongue of ['en', 'ja', 'de']) {
      await speak(tongue);
      assert.deepEqual(names.filter(name => hangul.test(placeName(name))), [], tongue);
      assert.notEqual(say('멈춤'), '멈춤');
    }
    assert.equal(argosLine('impact', { HITS: argosLine('shells', { MM: 120, N: 2 }) }), fill(de.argos.lines.impact, { HITS: '2x 120-mm-Panzergranate' }));
    assert.equal(argosCopy(), de.argos);
  } finally { await speak('ko'); }
  assert.equal(placeName('신림동'), '신림동');
  assert.equal(say('{N}회차 진행 중', { N: 2 }), '2회차 진행 중');
});
