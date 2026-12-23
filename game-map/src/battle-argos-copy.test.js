// 정본: 아르고스 문구(game-mode/README.md#아르고스-문구, OPERATOR-SECURITY-CANON.md#아르고스-문구). 저장·API 검사는 verification/check_argos_copy.py.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createArgos, readArgos } from './battle/argos/state.js';
import { loadTickerCopy, readTickerCopy, tickerAddress, tickerPlan, wordsFor } from './battle/copy/ticker.js';
import { argos as ko } from './battle/copy/ko.js';
import { argos as en } from './battle/copy/en.js';
import { argos as ja } from './battle/copy/ja.js';
import { argos as de } from './battle/copy/de.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import {
  applyRow, csvColumns, fullItem, limits, parseUpload, publishedEntry, situationOf, situations, storedContent, toCsv, uploadRow,
} from '../../src/shared/argos-copy/contract.mjs';
import defaults from '../../src/shared/argos-copy/defaults.mjs';
import { defaultsFile, defaultsText } from '../../scripts/argos-copy-defaults.mjs';

const packs = { ko, en, ja, de };
const fallback = id => defaults.find(item => item.id === id);
const answer = items => async () => ({ ok: true, json: async () => ({ v: 1, revision: 1, items }) });
const sendCopy = items => loadTickerCopy(undefined, { fetch: answer(items) });
/** 올리기 형식의 새 문구를 검사해 게임에 내보내는 줄로 바꾼다. 서버와 같은 순서다. */
function added(id, situation, more = {}) {
  const row = { id, situation, channel: { ko: '채널' }, text: { ko: id + ' 본문' }, ...more };
  const { item, errors } = applyRow(fullItem(undefined), row, undefined);
  assert.deepEqual(errors, []);
  return publishedEntry(id, storedContent(item, undefined), undefined);
}
function edited(id, row) {
  const base = fallback(id);
  const { item, errors } = applyRow(fullItem(base), row, base);
  assert.deepEqual(errors, []);
  return publishedEntry(id, storedContent(item, base), base);
}
const errorsOf = (row, base) => applyRow(fullItem(base), row, base).errors.join(' / ');

/** 위 티커에 뜬 무전을 모은다. 첫 뉴스 셋은 `heard` 에 넣어 조용히 시작할 수 있다. */
function fixture({ heard = [], random = () => 0, storage } = {}) {
  const shown = [], shelves = [], data = new Map();
  const store = storage ?? { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  if (!storage && heard.length) store.setItem('lq:argos', JSON.stringify({ version: 1, heard }));
  let time = -20;
  const view = {
    record(kind, text) { if (kind !== 'log' && kind !== 'talk') shelves.push([kind, text]); },
    logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkOpen() {}, talkText() {},
    radioOpen(channel) { shown.push({ at: time, channel, text: '' }); },
    radioText(text, effect) { if (effect !== 'glitch' && text.length > shown.at(-1).text.length) shown.at(-1).text = text; },
    radioClose() { shown.at(-1).end = time; },
  };
  const argos = createArgos({ storage: store, random, view });
  return {
    argos, shown, shelves, storage: store,
    texts: () => shown.map(item => item.text),
    until(end) { for (time += 20; time <= end; time += 20) argos.step(time); time -= 20; },
    now: () => time,
  };
}
const newsHeard = rules.news.map(item => item.id);

test('저장소 문구 목록은 네 언어 판과 같고 상황 이름과 순위는 규칙과 같다', async () => {
  assert.equal(await readFile(defaultsFile, 'utf8'), defaultsText(), 'node scripts/argos-copy-defaults.mjs 를 다시 실행한다');
  for (const item of defaults) assert.deepEqual(Object.keys(item.text), ['ko', 'en', 'ja', 'de'], item.id);
  const keys = [...rules.news.map(item => item.id), ...rules.linked.map(item => item.id), ...rules.stages.map(item => item.id),
    'atSec', 'river', 'bridge', ...rules.combat.map(item => item.trigger)];
  assert.deepEqual(situations.map(item => item.key).sort(), keys.sort());
  for (const { id, priority } of rules.linked) assert.equal(situationOf(id).priority, priority, id);
  for (const { trigger, override } of rules.combat) assert.equal(situationOf(trigger).gap, 10, trigger + String(override));
});

test('틀린 상황, 종류, 길이, 숫자, 언어 빠짐은 거부한다', () => {
  const row = { situation: 'TANK_CRUSH', channel: { ko: '채널' }, text: { ko: '본문' } };
  assert.equal(errorsOf(row), '');
  assert.match(errorsOf({ ...row, situation: 'NOPE' }), /상황 이름이 없다/);
  assert.match(errorsOf({ ...row, genre: 'ads' }), /종류/);
  assert.match(errorsOf({ ...row, channel: { ko: '가'.repeat(limits.channel + 1) } }), /80자까지/);
  assert.match(errorsOf({ ...row, text: { ko: '가'.repeat(limits.text + 1) } }), /1000자까지/);
  assert.match(errorsOf({ ...row, text: { ko: '가\u0000' } }), /제어 문자/);
  assert.match(errorsOf({ ...row, channel: { ko: '두\n줄' } }), /줄바꿈/);
  assert.match(errorsOf({ ...row, text: { ko: 5 } }), /글자를 적는다/);
  assert.match(errorsOf({ ...row, channel: '채널' }), /언어별/);
  assert.match(errorsOf({ ...row, text: { ko: '본문', en: 'only text' } }), /영어: 채널과 본문을 함께/);
  assert.match(errorsOf({ situation: 'TANK_CRUSH' }), /한 언어라도/);
  for (const [name, value] of [['seconds', 0], ['weight', 0], ['priority', 1.5], ['gap', -1], ['gap', '열']]) {
    assert.notEqual(errorsOf({ ...row, [name]: value }), '', `${name}=${value}`);
  }
  assert.match(errorsOf({ ...row, atSec: 30 }), /시각을 정하는 뉴스에만/);
  assert.match(errorsOf({ ...row, situation: 'atSec' }), /전투 시작 뒤 초를 적는다/);
  assert.match(errorsOf({ ...row, glitch: { ko: '깨짐' } }), /워싱턴 속보에만/);
  assert.match(errorsOf({ ...row, enabled: '글쎄' }), /true 나 false/);
  assert.match(errorsOf({ ...row, source: 'ai' }), /original/);
  assert.match(errorsOf({ situation: 'river' }, fallback('STAGE_1')), /저장소 문구의 상황은/);
});

test('저장소 문구는 고친 칸만 남기고 비우면 저장소 문구로 돌아간다', () => {
  const base = fallback('STAGE_1');
  assert.equal(publishedEntry('STAGE_1', storedContent(fullItem(base), base), base), null);
  assert.deepEqual(edited('STAGE_1', { text: { ko: '고친 본문', en: base.text.en.text } }),
    { id: 'STAGE_1', situation: 'STAGE_1', text: { ko: { text: '고친 본문' } } });
  const changed = applyRow(fullItem(base), { text: { ko: '고친 본문' } }, base).item;
  assert.equal(applyRow(changed, { text: { ko: '' } }, base).item.text.ko.text, base.text.ko.text);
  assert.deepEqual(edited('STAGE_1', { enabled: false }), { id: 'STAGE_1', situation: 'STAGE_1', off: true });
  // 더한 문구를 끄면 내보내지 않는다.
  const item = applyRow(fullItem(undefined), { situation: 'river', channel: { ko: 'a' }, text: { ko: 'b' }, enabled: false }, undefined).item;
  assert.equal(publishedEntry('c-off', storedContent(item, undefined), undefined), null);
});

test('내보낸 줄에는 출처, 승인 상태, 운영자 정보가 없다', () => {
  const entry = added('c-clean', 'river', { source: 'generated', weight: 3 });
  assert.deepEqual(Object.keys(entry).sort(), ['genre', 'id', 'situation', 'text', 'weight']);
});

test('JSON과 CSV로 올리고 내려받아도 내용이 같고 표 계산 수식은 글자로 남는다', () => {
  const tricky = { ko: '=1+1, "따옴표"\n둘째 줄', en: "'+already quoted", ja: '@first', de: '-dash' };
  const made = applyRow(fullItem(undefined), { situation: 'atSec', atSec: 30, channel: { ko: '=C', en: 'C', ja: 'C', de: 'C' }, text: tricky, weight: 2.5,
    once: false, priority: 1, gap: 40, seconds: 12 }, undefined);
  assert.deepEqual(made.errors, []);
  const rows = [uploadRow('c-tricky', made.item, 'pending'), ...defaults.slice(0, 3).map(item => uploadRow(item.id, fullItem(item), 'approved'))];
  const csv = toCsv(rows);
  assert.equal(csv.split('\r\n')[0], '\ufeff' + csvColumns.join(','));
  for (const line of csv.split(/\r\n|\n/)) assert.doesNotMatch(line, /(^|,)"?[=+@-]/, '수식으로 시작하는 칸이 없다');
  for (const [format, source] of [['csv', csv], ['json', JSON.stringify({ items: rows })], ['json', JSON.stringify(rows)]]) {
    const back = parseUpload(source, format);
    assert.equal(back.length, rows.length, format);
    for (const [i, row] of back.entries()) {
      const base = fallback(row.id);
      const again = applyRow(fullItem(base), row, base);
      assert.deepEqual(again.errors, [], `${format} ${row.id}`);
      assert.deepEqual(again.item, i ? fullItem(base) : made.item, `${format} ${row.id}`);
    }
  }
});

test('모양이 틀린 파일은 읽지 않고, 적지 않은 칸은 그대로 둔다', () => {
  for (const [source, format] of [['{', 'json'], ['{"items":{}}', 'json'], ['[1]', 'json'], ['a,"b', 'csv'], ['x,y\n1,2', 'csv'], ['[]', 'xml']]) {
    assert.throws(() => parseUpload(source, format), Error, source);
  }
  const [row] = parseUpload('id,text_en,weight\nSTAGE_1,New words,\n', 'csv');
  assert.deepEqual(row, { id: 'STAGE_1', text: { en: 'New words' }, weight: null });
  const base = fallback('STAGE_1'), before = applyRow(fullItem(base), { text: { ko: '고친 본문' }, weight: 3 }, base).item;
  const after = applyRow(before, row, base).item;
  assert.equal(after.text.ko.text, '고친 본문');
  assert.equal(after.text.en.text, 'New words');
  assert.equal(after.weight, null);
});

test('받지 못했거나 모양이 틀리면 저장소 문구로 열고, 모르는 칸과 틀린 칸은 지나친다', async () => {
  const size = plan => [plan.timeline.length, [...plan.queued.values()].flat().length, [...plan.pools.values()].reduce((sum, pool) => sum + pool.list.length, 0)];
  const plain = size(tickerPlan([]));
  const failures = [
    async () => { throw new TypeError('offline'); },
    async () => ({ ok: false, json: async () => ({ items: [added('c-x', 'river')] }) }),
    async () => ({ ok: true, json: async () => { throw new SyntaxError('html'); } }),
    async () => ({ ok: true, json: async () => ({ items: 'x' }) }),
    async () => ({ ok: true, json: async () => null }),
    (url, { signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => fail(new Error('aborted')))),
  ];
  for (const get of failures) {
    await sendCopy([added('c-before', 'river')]);
    await loadTickerCopy(undefined, { fetch: get, wait: 20 });
    assert.deepEqual(size(tickerPlan()), plain);
  }
  let asked;
  await loadTickerCopy(undefined, { fetch: async url => { asked = url; return answer([])(); } });
  assert.equal(asked, tickerAddress);
  assert.deepEqual(readTickerCopy({ v: 9, items: [null, 3, { id: 'c-a' }, { id: '<b>', situation: 'river' },
    { id: 'c-b', situation: 'river', future: 1, weight: 'x', priority: 99, once: 'yes', text: { ko: { channel: 'a', text: 'b', more: 1 }, fr: { text: 'c' } } },
    { id: 'c-b', situation: 'bridge' }] }), [{ id: 'c-b', situation: 'river', text: { ko: { channel: 'a', text: 'b' } } }]);
});

test('네 언어에서 고친 칸을 합치고, 더한 문구는 채널과 본문이 있는 언어에만 나온다', () => {
  const change = edited('STAGE_1', { text: { ja: '直した本文' } });
  const extra = added('c-two', 'STAGE_1', { channel: { ko: '한', en: 'EN' }, text: { ko: '본문', en: 'Body' } });
  const [first, second] = tickerPlan(readTickerCopy({ items: [change, extra] })).queued.get('STAGE_1');
  for (const [lang, pack] of Object.entries(packs)) {
    const said = wordsFor(first, pack, lang);
    assert.equal(said.channel, pack.radio.STAGE_1.channel, lang);
    assert.equal(said.text, lang === 'ja' ? '直した本文' : pack.radio.STAGE_1.text, lang);
    assert.equal(wordsFor(second, pack, lang)?.text ?? null, { ko: '본문', en: 'Body' }[lang] ?? null, lang);
  }
  for (const { trigger } of rules.combat) {
    const list = tickerPlan([]).pools.get(trigger).list;
    for (const [lang, pack] of Object.entries(packs)) {
      assert.deepEqual(list.map(entry => wordsFor(entry, pack, lang).text), pack.combat[trigger].map(line => line[1]), `${lang} ${trigger}`);
    }
  }
});

test('더한 문구가 없으면 방송 차례와 시간이 그대로다', async () => {
  await sendCopy([]);
  const f = fixture();
  f.argos.start([]);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.channel), rules.news.map(item => ko.radio[item.id].channel));
  assert.deepEqual(f.shown.map(item => item.at), [8000, 45000, 95000]);
});

test('한 상황의 묶음은 원래 문구부터 22초 간격으로 한 번씩 나오고 들은 기록에 남는다', async () => {
  await sendCopy([added('c-second', 'RADIO_EULJIRO_STOP'), added('c-third', 'RADIO_EULJIRO_STOP', { genre: 'news' })]);
  const f = fixture({ heard: newsHeard });
  f.argos.start([]);
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.until(120_000);
  assert.deepEqual(f.texts(), [ko.radio.RADIO_EULJIRO_STOP.text, 'c-second 본문', 'c-third 본문']);
  assert.ok(f.shown[1].at - f.shown[0].at >= 22000 && f.shown[2].at - f.shown[1].at >= 22000);
  assert.deepEqual(f.shelves.map(([kind]) => kind), ['radio', 'radio', 'news']);
  const heard = readArgos(f.storage).heard;
  for (const id of ['RADIO_EULJIRO_STOP', 'c-second', 'c-third']) assert.ok(heard.has(id), id);
});

test('뉴스 시각에 더한 문구는 원래 뉴스 뒤에 서고 원문 뉴스의 시각은 그대로다', async () => {
  await sendCopy([added('c-after', 'NEWS_INTRO_WASHINGTON'), added('c-at', 'atSec', { atSec: 60 })]);
  const f = fixture();
  f.argos.start([]);
  f.until(200_000);
  const [washington, cbc, un] = rules.news.map(item => ko.radio[item.id].text);
  const order = f.texts();
  assert.deepEqual(order.filter(text => [washington, cbc, un].includes(text)), [washington, cbc, un]);
  assert.ok(order.indexOf('c-after 본문') > order.indexOf(washington));
  assert.equal(order.filter(text => text === 'c-after 본문').length, 1);
  assert.equal(f.shown.find(item => item.text === cbc).at, 45000);
  assert.equal(f.shown.find(item => item.text === 'c-at 본문').at, 60000);
  // 다음 전투: 원래 뉴스를 이미 들었으면 남은 문구만 나온다.
  await sendCopy([added('c-late', 'NEWS_INTRO_WASHINGTON')]);
  const next = fixture({ storage: f.storage });
  next.argos.start([]);
  next.until(60_000);
  assert.deepEqual(next.texts(), ['c-late 본문']);
});

test('원래 뉴스를 끄면 더한 문구가 그 시각에 나온다', async () => {
  await sendCopy([edited('NEWS_CBC_NORTH_AMERICA', { enabled: false }), added('c-instead', 'NEWS_CBC_NORTH_AMERICA')]);
  const f = fixture();
  f.argos.start([]);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.at), [8000, 45000, 95000]);
  assert.equal(f.shown[1].text, 'c-instead 본문');
});

test('전투 무전은 저장소와 더한 문구를 합친 수에서 뽑고 최근 네 개를 빼며 모자라면 오래된 것부터 쓴다', async () => {
  const more = count => Array.from({ length: count }, (_, i) => added('c-m' + i, 'MAIN_GUN_ELEVATE'));
  for (const count of [0, 1, 3, 10]) {
    await sendCopy(more(count));
    let seed = 7;
    const plan = tickerPlan(), heard = new Set(), size = 2 + count;
    const picked = Array.from({ length: 200 }, () => plan.pick('MAIN_GUN_ELEVATE', (seed = seed * 48271 % 2147483647) / 2147483647, heard).id);
    assert.equal(new Set(picked).size, size, `${count}개를 더하면 ${size}개가 모두 나온다`);
    const window = Math.min(4, size - 1);
    for (let i = window; i < picked.length; i++) assert.ok(!picked.slice(i - window, i).includes(picked[i]), `${size}개: ${i}번째가 최근 ${window}개와 겹친다`);
    if (size <= 5) assert.deepEqual(picked.slice(size, size * 2), picked.slice(0, size), '모자라면 오래된 순서로 돈다');
  }
});

test('가중치를 비우면 고르게, 적으면 그 몫으로 뽑는다', () => {
  const count = items => {
    const plan = tickerPlan(readTickerCopy({ items })), heard = new Set(), found = {};
    let seed = 11;
    for (let i = 0; i < 6000; i++) {
      const { id } = plan.pick('TANK_CRUSH', (seed = seed * 48271 % 2147483647) / 2147483647, heard);
      found[id] = (found[id] ?? 0) + 1;
    }
    return found;
  };
  const eight = Array.from({ length: 6 }, (_, i) => added('c-w' + i, 'TANK_CRUSH'));
  const even = count(eight);
  assert.ok(Math.max(...Object.values(even)) - Math.min(...Object.values(even)) < 150, JSON.stringify(even));
  const heavy = count([...eight, added('c-heavy', 'TANK_CRUSH', { weight: 20 })]);
  // 최근 네 개를 빼므로 한 문구는 다섯 번에 한 번이 가장 잦다.
  const others = Object.entries(heavy).filter(([id]) => id !== 'c-heavy').map(([, n]) => n);
  assert.ok(heavy['c-heavy'] > 1.7 * Math.max(...others) && heavy['c-heavy'] <= 1200, JSON.stringify(heavy));
});

test('한 번만으로 정한 전투 무전은 들은 뒤 다시 나오지 않는다', async () => {
  await sendCopy([edited('TANK_CRUSH.1', { once: true }), edited('TANK_CRUSH.2', { once: true })]);
  const f = fixture({ heard: newsHeard });
  for (let i = 0; i < 4; i++) { f.argos.combat('TANK_CRUSH'); f.until(f.now() + 30_000); }
  assert.deepEqual(f.texts().sort(), ko.combat.TANK_CRUSH.map(line => line[1]).sort());
});

test('재생 시간, 우선순위, 간격은 적은 문구에만 먹는다', async () => {
  const long = '긴'.repeat(100);
  await sendCopy([
    added('c-short', 'RADIO_EULJIRO_STOP', { text: { ko: long }, seconds: 1 }),
    added('c-long', 'RADIO_EULJIRO_STOP', { seconds: 30, gap: 0 }),
    added('c-first', 'STAGE_1', { priority: 1, gap: 90 }),
  ]);
  const f = fixture({ heard: [...newsHeard, 'RADIO_EULJIRO_STOP', 'STAGE_1'] });
  f.argos.start([]);
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.until(200_000);
  const by = text => f.shown.find(item => item.text === text);
  // 다 찍는 시간(100자 × 19ms)과 가장 짧은 머묾 1.6초보다 먼저 닫지 않는다.
  assert.ok(Math.abs(by(long).end - by(long).at - 3500) <= 20);
  assert.equal(Math.round((by('c-long 본문').end - by('c-long 본문').at) / 1000), 30);
  // 간격 0은 앞 무전이 닫히자마자 나온다.
  assert.ok(by('c-long 본문').at - by(long).end <= 40);
  // c-first 는 1순위라 먼저 올라온 문구보다 앞서지만, 90초 간격이 지나야 한다.
  const second = fixture({ heard: [...newsHeard, 'STAGE_1'] });
  second.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  second.argos.district('도봉구');
  second.until(200_000);
  assert.equal(second.texts()[0], 'c-first 본문');
});

test('도하는 그 상황의 문구 하나를 고른다', async () => {
  await sendCopy([added('c-river', 'river')]);
  const f = fixture({ heard: newsHeard });
  f.argos.water({ kind: 'river' });
  f.until(60_000);
  assert.equal(f.shown.length, 1);
  assert.ok([ko.radio.river.text, 'c-river 본문'].includes(f.texts()[0]));
});

test('HTML을 담은 문구는 글자 그대로 게임에 가고, 게임과 운영 화면은 textContent로만 넣는다', async () => {
  const markup = '<img src=x onerror=alert(1)><script>alert(2)</script>';
  await sendCopy([added('c-html', 'RADIO_EULJIRO_STOP', { channel: { ko: '<b>x</b>' }, text: { ko: markup } }),
    edited('RADIO_EULJIRO_STOP', { enabled: false })]);
  const f = fixture({ heard: newsHeard });
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.until(30_000);
  assert.deepEqual([f.shown[0].channel, f.shown[0].text], ['<b>x</b>', markup]);
  const hud = await readFile(new URL('./battle/argos/hud.js', import.meta.url), 'utf8');
  assert.match(hud, /channel\.textContent = text/);
  assert.match(hud, /words\.textContent = text/);
  const screen = new URL('../../src/features/manage-argos-copy/ui/ArgosCopyHome.tsx', import.meta.url);
  for (const file of [new URL('./battle/argos/hud.js', import.meta.url), new URL('./battle/copy/ticker.js', import.meta.url), screen]) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML/, String(file));
  }
});

test('더한 문구의 들은 기록은 남기고 모르는 번호는 버린다', () => {
  const data = new Map([['lq:argos', JSON.stringify({ version: 1, heard: ['c-kept', 'TANK_CRUSH.1', 'river', 'STAGE_1', 'unknown', 3] })]]);
  const heard = readArgos({ getItem: key => data.get(key) }).heard;
  assert.deepEqual([...heard].sort(), ['STAGE_1', 'TANK_CRUSH.1', 'c-kept', 'river']);
});
