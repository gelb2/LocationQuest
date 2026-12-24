// 정본: 아르고스 문구(game-mode/README.md#아르고스-문구, OPERATOR-SECURITY-CANON.md#아르고스-문구). 저장·API 검사는 verification/check_argos_copy.py.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { readArgos } from './battle/argos/saved.js';
import { createArgos } from './battle/argos/state.js';
import { loadTickerCopy, readTickerCopy, tickerAddress, tickerPlan, wordsFor } from './battle/copy/ticker.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import more from './battle/copy/more/list.json' with { type: 'json' };
import {
  applyRow, csvColumns, fits, fullItem, limits, parseUpload, publishedEntry, situationOf, situations, storedContent, switchedVersions, toCsv, uploadRow,
} from '../../src/shared/argos-copy/contract.mjs';
import defaults from '../../src/shared/argos-copy/defaults.mjs';
import { defaultsFile, defaultsText } from '../../scripts/argos-copy-defaults.mjs';

const packs = { ko, en, ja, de };
const fallback = id => defaults.find(item => item.id === id);
const answer = items => async () => ({ ok: true, json: async () => ({ v: 1, revision: 1, items }) });
const sendCopy = items => loadTickerCopy(undefined, { fetch: answer(items) });
/** 저장소에 더한 문구를 끄고 시험하는 상황만 본다. */
const noMore = more.map(({ id, situation }) => ({ id, situation, off: true }));
const sendOnly = items => sendCopy([...noMore, ...items]);
const named = /아르고스|アルゴス|\bargos\b/i;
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
// 원문이 규칙의 상황 이름으로 따로 있는 뉴스. 나머지 시각은 더한 문구만 있다.
// 시각에 나오는 원문 뉴스 셋이다. 진행률 뉴스는 battle-argos-progress.test.js 가 본다.
const originalNews = rules.news.filter(item => ko.radio[item.id] && item.atProgress === undefined);

test('저장소 문구 목록은 네 언어 판과 같고 상황 이름과 순위는 규칙과 같다', async () => {
  assert.equal(await readFile(defaultsFile, 'utf8'), defaultsText(), 'node scripts/argos-copy-defaults.mjs 를 다시 실행한다');
  for (const item of defaults) assert.deepEqual(Object.keys(item.text), ['ko', 'en', 'ja', 'de'], item.id);
  const keys = [...rules.news.map(item => item.id), ...rules.linked.map(item => item.id), ...rules.stages.map(item => item.id),
    'atSec', 'river', 'bridge', ...rules.combat.map(item => item.trigger)];
  assert.deepEqual(situations.map(item => item.key).sort(), keys.sort());
  for (const { id, priority } of rules.linked) assert.equal(situationOf(id).priority, priority, id);
  for (const { trigger, override } of rules.combat) assert.equal(situationOf(trigger).gap, 20, trigger + String(override));
});

test('나라를 가리는 네 상황의 새 문구는 나라를 적어야 저장한다', () => {
  // 게임은 이 상황에서 그 일이 난 나라의 문구만 고른다. 나라가 빈 문구는 저장해도 나오지 않는다.
  const exact = rules.combat.filter(item => item.exactCountry).map(item => item.trigger).sort();
  assert.deepEqual(situations.filter(item => item.needsCountry).map(item => item.key).sort(), exact);
  for (const situation of exact) {
    const row = { situation, channel: { ko: '채널' }, text: { ko: '본문' } };
    assert.match(errorsOf(row), /나라를 하나 이상 고른다/, situation);
    assert.match(errorsOf({ ...row, countries: [] }), /나라를 하나 이상 고른다/, situation);
    assert.equal(errorsOf({ ...row, countries: ['KOR'] }), '', situation);
    // 끄거나 지우는 저장은 막지 않고, 저장소 문구는 비우면 저장소의 나라로 돌아간다.
    assert.equal(errorsOf({ ...row, enabled: false }), '', situation);
    assert.equal(errorsOf({ ...row, deleted: true }), '', situation);
    assert.equal(errorsOf({ countries: [] }, defaults.find(item => item.situation === situation)), '', situation);
  }
  assert.equal(errorsOf({ situation: 'SQUAD_WIPE', channel: { ko: '채널' }, text: { ko: '본문' } }), '');
});

test('안내서의 CSV 첫 줄은 내려받는 파일의 칸 이름과 같다', async () => {
  const guide = await readFile(new URL('../../OPERATOR-GUIDE.md', import.meta.url), 'utf8');
  assert.ok(guide.includes('`' + csvColumns.join(',') + '`'), csvColumns.join(','));
});

test('틀린 상황, 종류, 길이, 숫자, 언어 빠짐은 거부한다', () => {
  const row = { situation: 'SQUAD_WIPE', channel: { ko: '채널' }, text: { ko: '본문' } };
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

test('저장소 티커 문구는 네 언어 모두 화면에 들어가는 길이다', () => {
  for (const base of defaults) {
    for (const [lang, said] of Object.entries(base.text)) for (const name of ['text', 'glitch']) {
      assert.ok((said[name]?.length ?? 0) <= fits.ticker[lang], `${lang} ${base.id} ${name} ${said[name]?.length}자`);
    }
  }
});

test('넘치는 글은 지금 길이와 줄일 길이를 알리고, 이미 저장한 긴 글은 고치지 않는 한 막지 않는다', () => {
  const row = { situation: 'SQUAD_WIPE', channel: { ko: '채널' }, text: { ko: '본문' } };
  for (const lang of ['ko', 'en', 'ja', 'de']) {
    const most = fits.ticker[lang], said = length => ({ ...row, channel: { [lang]: 'a' }, text: { [lang]: 'a'.repeat(length) } });
    assert.equal(errorsOf(said(most)), '', lang);
    assert.match(errorsOf(said(most + 7)), new RegExp(`지금 ${most + 7}자다. ${most}자까지 들어가니 7자를 줄인다`), lang);
  }
  // 이 길이가 생기기 전에 저장한 글: 읽고, 끄고, 다른 칸을 고쳐 다시 저장한다.
  const long = '가'.repeat(400), old = fullItem(undefined, { situation: 'SQUAD_WIPE', source: 'generated', text: { ko: { channel: '채널', text: long } } });
  assert.equal(old.text.ko.text, long);
  for (const change of [{ enabled: false }, { weight: 2 }, { deleted: true }, { text: { ko: long } }]) assert.deepEqual(applyRow(old, change, undefined).errors, [], JSON.stringify(change).slice(0, 40));
  assert.match(applyRow(old, { text: { ko: long + '가' } }, undefined).errors.join(), /166자를 줄인다/);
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
  const list = tickerPlan(readTickerCopy({ items: [change, extra] })).queued.get('STAGE_1');
  const first = list[0], second = list.find(entry => entry.id === 'c-two');
  for (const [lang, pack] of Object.entries(packs)) {
    const said = wordsFor(first, pack, lang);
    assert.equal(said.channel, pack.radio.STAGE_1.channel, lang);
    assert.equal(said.text, lang === 'ja' ? '直した本文' : pack.radio.STAGE_1.text, lang);
    assert.equal(wordsFor(second, pack, lang)?.text ?? null, { ko: '본문', en: 'Body' }[lang] ?? null, lang);
  }
  for (const { trigger } of rules.combat) {
    const list = tickerPlan([]).pools.get(trigger).list;
    for (const [lang, pack] of Object.entries(packs)) {
      const repo = more.filter(item => item.situation === trigger).map(item => pack.radio[item.id].text);
      assert.deepEqual(list.map(entry => wordsFor(entry, pack, lang).text), [...(pack.combat[trigger] ?? []).map(line => line[1]), ...repo], `${lang} ${trigger}`);
    }
  }
});

test('더한 문구가 없으면 방송 차례와 시간이 그대로다', async () => {
  await sendCopy([]);
  const f = fixture();
  f.argos.start([]);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.channel), originalNews.map(item => ko.radio[item.id].channel));
  assert.deepEqual(f.shown.map(item => item.at), [8000, 45000, 95000]);
});

test('저장소에 더한 문구는 네 언어로 있고 운영 화면 목록에 출처대로 나온다', () => {
  assert.equal(more.length, 205);
  assert.equal(more.filter(item => item.source === 'original').length, 121);
  const ids = new Set(more.map(item => item.id));
  for (const id of ['c-stage-2-001', 'c-stage-3-003', 'c-radio-sillim-early-001', 'c-radio-sillim-early-002']) assert.ok(!ids.has(id), id);
  for (const id of ['c-bridge-001', 'c-bridge-002', 'c-bridge-003']) assert.ok(ids.has(id), id);
  for (const { id, situation, genre, source = 'generated' } of more) {
    assert.ok(situationOf(situation), id);
    const item = fullItem(fallback(id));
    assert.deepEqual([item.source, item.genre, item.situation, item.atSec], [source, genre, situation, null], id);
    // 이름을 부르는지는 네 언어가 같다.
    assert.equal(new Set(Object.values(packs).map(pack => named.test(pack.radio[id].text))).size, 1, id);
    // 다시 올려도 그대로고, 운영 화면에서 고치면 고친 칸만 남는다.
    assert.equal(publishedEntry(id, storedContent(applyRow(item, uploadRow(id, item, 'approved'), fallback(id)).item, fallback(id)), fallback(id)), null, id);
  }
  assert.deepEqual(edited('c-stage-1-001', { text: { de: 'Neu' } }), { id: 'c-stage-1-001', situation: 'STAGE_1', text: { de: { text: 'Neu' } } });
});

/** 저장소를 이어 받아 한 전투씩 새로 연다. */
function battles(storage) {
  return () => {
    const f = fixture({ storage });
    f.argos.deploy([], true);
    return f;
  };
}
const memory = () => { const data = new Map(); return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }; };
const times = originalNews.map(item => item.atSec * 1000);

test('한 번 나오는 상황은 전투마다 하나다. 처음에는 원문이고 다음 전투부터 최근에 나온 것을 뺀다', async () => {
  await sendCopy([]);
  const open = battles(memory()), bundle = [ko.radio.RADIO_EULJIRO_STOP.text, ...more.filter(item => item.situation === 'RADIO_EULJIRO_STOP').map(item => ko.radio[item.id].text)];
  assert.equal(bundle.length, 5);
  const heard = [];
  for (let i = 0; i < 10; i++) {
    const f = open();
    f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
    f.until(60_000);
    const said = f.texts().filter(text => bundle.includes(text));
    assert.equal(said.length, 1, `${i}번째 전투`);
    heard.push(said[0]);
  }
  assert.equal(heard[0], bundle[0]);
  for (let i = 1; i < heard.length; i++) assert.ok(!heard.slice(Math.max(0, i - 4), i).includes(heard[i]), `${i}번째가 최근 것과 겹친다`);
  assert.deepEqual(heard.slice(5), heard.slice(0, 5), '다섯 개가 오래된 순서로 돈다');
});

test('시작 뉴스는 순서와 시각이 그대로고 다음 전투에는 같은 시각에 다른 문구가 나온다', async () => {
  await sendCopy([]);
  const open = battles(memory());
  const run = () => { const f = open(); f.argos.start([]); f.until(150_000); return f; };
  const first = run(), second = run();
  assert.deepEqual(first.shown.map(item => item.at), times);
  assert.deepEqual(first.texts(), originalNews.map(item => ko.radio[item.id].text));
  assert.deepEqual(second.shown.map(item => item.at), times);
  for (const [i, { id }] of originalNews.entries()) {
    const others = more.filter(item => item.situation === id).map(item => ko.radio[item.id].text);
    assert.ok(others.includes(second.texts()[i]), id);
  }
});

test('새 작전이 아닌 다음 전투에도 시작 뉴스와 장소 방송은 다른 문구로 나온다', async () => {
  for (const only of [false, true]) {
    await (only ? sendOnly : sendCopy)([]);
    const storage = memory();
    const run = () => {
      const f = fixture({ storage });
      f.argos.start([]);
      f.argos.deploy([], false);
      f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
      f.until(150_000);
      return f;
    };
    const first = run(), second = run();
    const place = more.filter(item => item.situation === 'RADIO_EULJIRO_STOP').map(item => ko.radio[item.id].text);
    assert.ok(first.texts().includes(ko.radio.RADIO_EULJIRO_STOP.text));
    if (only) {
      // 원문만 있으면 들은 뉴스는 새 작전 전에 다시 나오지 않는다. 장소 방송은 말풍선의 짝이라 원문이 다시 나온다.
      for (const { id } of originalNews) assert.ok(!second.texts().includes(ko.radio[id].text), id);
      assert.equal(second.texts().filter(text => text === ko.radio.RADIO_EULJIRO_STOP.text).length, 1);
    } else {
      assert.equal(second.texts().filter(text => place.includes(text)).length, 1);
      for (const { id } of originalNews) {
        const others = more.filter(item => item.situation === id).map(item => ko.radio[item.id].text);
        assert.equal(second.texts().filter(text => others.includes(text)).length, 1, id);
        assert.ok(!second.texts().includes(ko.radio[id].text), id);
      }
    }
  }
});

test('워싱턴을 화면이 깨진 뒤 닫으면 다음에도 원문을 다시 들려준다', async () => {
  await sendCopy([]);
  const storage = memory(), f = fixture({ storage });
  f.argos.start([]);
  f.until(11_000);
  assert.equal(f.argos.state.washingtonPending, true);
  const again = fixture({ storage });
  again.argos.start([]);
  again.until(30_000);
  assert.equal(again.texts()[0], ko.radio.NEWS_INTRO_WASHINGTON.text);
});

test('들은 기록만 있던 저장은 원문을 들은 것으로 보고 다음에는 다른 문구를 고른다', async () => {
  await sendCopy([]);
  const storage = memory();
  storage.setItem('lq:argos', JSON.stringify({ version: 1, heard: ['RADIO_EULJIRO_STOP'] }));
  assert.deepEqual(readArgos(storage).said.RADIO_EULJIRO_STOP, ['RADIO_EULJIRO_STOP', null, null, null]);
  const f = battles(storage)();
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.until(60_000);
  const added_ = more.filter(item => item.situation === 'RADIO_EULJIRO_STOP').map(item => ko.radio[item.id].text);
  assert.ok(!f.texts().includes(ko.radio.RADIO_EULJIRO_STOP.text));
  assert.equal(f.texts().filter(text => added_.includes(text)).length, 1);
});

test('다음 회차에도 장소 방송은 말풍선과 함께 나오고, 다른 문구가 있으면 그것을 고른다', async () => {
  await sendOnly([added('c-again', 'NEWS_EAST_SEA_GANGWON'), edited('NEWS_EUROPE_HAMBURG', {})].filter(Boolean));
  const f = fixture({ heard: newsHeard });
  const pass = () => {
    for (const id of ['itaewon', 'sinchon_yonsei_univ']) f.argos.place({ id, phase: 'enter' });
    f.until(f.now() + 80_000);
  };
  pass();
  assert.deepEqual(f.texts().sort(), [ko.radio.NEWS_EAST_SEA_GANGWON.text, ko.radio.NEWS_EUROPE_HAMBURG.text].sort());
  f.argos.loop(1);
  pass();
  // 함부르크는 원문 하나라 같은 문구가 다시 나온다.
  assert.deepEqual(f.texts().slice(2).sort(), ['c-again 본문', ko.radio.NEWS_EUROPE_HAMBURG.text].sort());
});

test('원래 뉴스를 끄면 묶음의 다른 문구가 그 시각에 나온다', async () => {
  await sendOnly([edited('NEWS_CBC_NORTH_AMERICA', { enabled: false }), added('c-instead', 'NEWS_CBC_NORTH_AMERICA')]);
  const f = fixture();
  f.argos.start([]);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.at), times);
  assert.equal(f.shown[1].text, 'c-instead 본문');
});

test('시각을 정해 더한 뉴스는 그 시각에 한 번 나온다', async () => {
  await sendOnly([added('c-at', 'atSec', { atSec: 60 })]);
  const f = fixture();
  f.argos.start([]);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.at), [8000, 45000, 60000, 95000]);
});

test('더한 문구가 아르고스를 부르면 원문처럼 이름에 답하고, 부르지 않으면 답하지 않는다', async () => {
  for (const [text, calls] of [['아르고스, 멈춰라.', 1], ['목표가 지나간다.', 0]]) {
    await sendOnly([edited('RADIO_EULJIRO_STOP', { enabled: false }), added('c-name', 'RADIO_EULJIRO_STOP', { text: { ko: text } })]);
    const f = fixture({ heard: newsHeard });
    f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
    f.until(60_000);
    assert.deepEqual(f.texts(), [text]);
    assert.equal(f.argos.state.nameCalls, calls, text);
  }
  for (const word of ['아르고스', 'ARGOS', 'Argos-Panzer', 'アルゴス']) assert.match(word, named);
  // 원문에서 이름을 부르는 방송은 규칙에 적은 것과 같다.
  for (const { id, callsArgos } of [...originalNews, ...rules.linked, ...rules.stages.filter(item => ko.radio[item.id])]) {
    for (const pack of Object.values(packs)) assert.equal(named.test(pack.radio[id].text), Boolean(callsArgos), id);
  }
});

test('전투 무전은 저장소와 더한 문구를 합친 수에서 뽑고 최근 네 개를 빼며 모자라면 오래된 것부터 쓴다', async () => {
  const more_ = count => Array.from({ length: count }, (_, i) => added('c-m' + i, 'MAIN_GUN_ELEVATE'));
  for (const count of [0, 1, 3, 10]) {
    await sendOnly(more_(count));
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
    const plan = tickerPlan(readTickerCopy({ items: [...noMore, edited('BUILDING_COLLAPSE.1', { enabled: false }), edited('BUILDING_COLLAPSE.2', { enabled: false }), ...items] })), heard = new Set(), found = {};
    let seed = 11;
    for (let i = 0; i < 6000; i++) {
      const { id } = plan.pick('BUILDING_COLLAPSE', (seed = seed * 48271 % 2147483647) / 2147483647, heard);
      found[id] = (found[id] ?? 0) + 1;
    }
    return found;
  };
  const eight = Array.from({ length: 8 }, (_, i) => added('c-w' + i, 'BUILDING_COLLAPSE'));
  const even = count(eight);
  assert.ok(Math.max(...Object.values(even)) - Math.min(...Object.values(even)) < 150, JSON.stringify(even));
  const heavy = count([...eight, added('c-heavy', 'BUILDING_COLLAPSE', { weight: 20 })]);
  // 최근 네 개를 빼므로 한 문구는 다섯 번에 한 번이 가장 잦다.
  const others = Object.entries(heavy).filter(([id]) => id !== 'c-heavy').map(([, n]) => n);
  assert.ok(heavy['c-heavy'] > 1.7 * Math.max(...others) && heavy['c-heavy'] <= 1200, JSON.stringify(heavy));
});

test('한 번만으로 정한 전투 무전은 들은 뒤 다시 나오지 않는다', async () => {
  await sendOnly([edited('TANK_CRUSH.1', { once: true }), edited('TANK_CRUSH.2', { once: true })]);
  const f = fixture({ heard: newsHeard });
  for (const land of ['GBR', 'RUS', 'FRA', 'RUS']) { f.argos.combat('TANK_CRUSH', land); f.until(f.now() + 30_000); }
  assert.deepEqual(f.texts().sort(), ko.combat.TANK_CRUSH.map(line => line[1]).sort());
});

test('재생 시간, 우선순위, 간격은 적은 문구에만 먹는다', async () => {
  const long = '긴'.repeat(100);
  const off = id => edited(id, { enabled: false });
  await sendOnly([
    off('RADIO_EULJIRO_STOP'), added('c-short', 'RADIO_EULJIRO_STOP', { text: { ko: long }, seconds: 1 }),
    off('NEWS_HONGDAE_WIRYE'), added('c-long', 'NEWS_HONGDAE_WIRYE', { seconds: 30, gap: 0, priority: 3 }),
    off('STAGE_1'), added('c-first', 'STAGE_1', { priority: 1, gap: 90 }),
  ]);
  const f = fixture({ heard: [...newsHeard, 'STAGE_1'] });
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.argos.place({ id: 'hongdae_daeheung', phase: 'enter' });
  f.until(200_000);
  const by = text => f.shown.find(item => item.text === text);
  // 다 찍는 시간(100자 × 19ms)과 가장 짧은 머묾 1.6초보다 먼저 닫지 않는다.
  assert.ok(Math.abs(by(long).end - by(long).at - 3500) <= 20);
  assert.equal(Math.round((by('c-long 본문').end - by('c-long 본문').at) / 1000), 30);
  // 말풍선 없는 방송의 간격 0은 앞 무전이 닫히자마자 나온다.
  await sendOnly([off('RADIO_EULJIRO_STOP'), added('c-short', 'RADIO_EULJIRO_STOP'), off('STAGE_1'), added('c-next', 'STAGE_1', { gap: 0 })]);
  const next = fixture({ heard: newsHeard });
  next.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  next.until(0);
  next.argos.district('도봉구');
  next.until(60_000);
  assert.deepEqual(next.texts(), ['c-short 본문', 'c-next 본문']);
  assert.ok(next.shown[1].at - next.shown[0].end <= 40);
  await sendOnly([off('STAGE_1'), added('c-first', 'STAGE_1', { priority: 1, gap: 90 })]);
  // c-first 는 1순위라 먼저 올라온 문구보다 앞선다.
  const second = fixture({ heard: newsHeard });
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
  await sendOnly([added('c-html', 'RADIO_EULJIRO_STOP', { channel: { ko: '<b>x</b>' }, text: { ko: markup } }),
    edited('RADIO_EULJIRO_STOP', { enabled: false })]);
  const f = fixture({ heard: newsHeard });
  f.argos.place({ id: 'euljiro_3ga', phase: 'enter' });
  f.until(30_000);
  assert.deepEqual([f.shown[0].channel, f.shown[0].text], ['<b>x</b>', markup]);
  const hud = await readFile(new URL('./battle/argos/hud.js', import.meta.url), 'utf8');
  assert.match(hud, /channel\.textContent = bindWords\(text\)/);
  assert.match(hud, /said\.textContent = bindWords\(aired = text\); rest\.textContent = bindRest\(text, after\)/);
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

test('나라는 전투 무전에만 적고, 비우면 저장소 값이나 나라 없음이며, 게임의 고르기에 들어간다', () => {
  const entry = added('c-land', 'AIR_KILL', { countries: 'KOR, USA' });
  assert.deepEqual(entry.countries, ['KOR', 'USA']);
  assert.equal(added('c-none', 'SQUAD_WIPE', { countries: [] }).countries, undefined);
  assert.equal(edited('TANK_CRUSH.1', { countries: null }), null);
  assert.deepEqual(edited('TANK_CRUSH.1', { countries: ['RUS'] }).countries, ['RUS']);
  const row = { situation: 'AIR_KILL', channel: { ko: '채널' }, text: { ko: '본문' } };
  assert.match(errorsOf({ ...row, countries: ['XXX'] }), /나라는 KOR/);
  assert.match(errorsOf({ ...row, situation: 'river', countries: ['KOR'] }), /전투 무전에만/);
  const csv = toCsv([uploadRow('c-land', applyRow(fullItem(undefined), { ...row, countries: ['KOR', 'USA'] }, undefined).item, 'approved')]);
  assert.equal(parseUpload(csv, 'csv')[0].countries, 'KOR USA');
  const plan = tickerPlan(readTickerCopy({ items: [...noMore, entry] }));
  assert.equal(plan.pick('AIR_KILL', 0, new Set(), 'USA').id, 'c-land');
  assert.equal(plan.pick('AIR_KILL', 0, new Set(), 'RUS'), undefined);
});

test('전투에서 나왔다가 같은 페이지에서 다시 투입해도 시작 뉴스 세 편이 제 시각에 다시 나온다', async () => {
  await sendCopy([]);
  const f = fixture();
  f.argos.start([]);
  f.argos.deploy([], true);
  f.until(150_000);
  assert.deepEqual(f.shown.map(item => item.at), times);
  for (const resortie of [false, true]) {
    // 앞 투입의 마지막 방송이 끝난 뒤 다시 투입한다.
    f.until(f.now() + 100_000);
    const from = f.shown.length, start = f.now();
    f.argos.deploy([], false, undefined, resortie);
    f.until(start + 150_000);
    assert.deepEqual(f.shown.slice(from).map(item => item.at - start), times, String(resortie));
  }
});

test('대기 문구를 껐다 켜도 승인하지 않은 본문은 게임에 나가지 않는다', () => {
  const content = (text, more = {}) => ({ situation: 'river', genre: 'place', enabled: true, source: 'generated', text: { ko: { channel: '채널', text } }, ...more });
  /** 판본을 차례로 남기며 끄고 켠다. 게임에는 마지막 승인 판본이 나간다. */
  const run = (versions, base) => {
    const list = [...versions], last = status => list.findLast(row => !status || row.status === status);
    const published = () => last('approved') && publishedEntry('c-1', last('approved').content, base);
    return { list, last, published, turn: on => { const made = switchedVersions(last(), last('approved')?.content, on, base); list.push(...made); return made.length; } };
  };
  const both = run([{ status: 'approved', content: content('승인') }, { status: 'pending', content: content('대기') }]);
  assert.equal(both.turn(false), 2);
  assert.equal(both.published(), null);
  assert.deepEqual([both.last().status, both.last().content.text.ko.text, both.last().content.enabled], ['pending', '대기', false]);
  assert.equal(both.turn(true), 2);
  assert.equal(both.published().text.ko.text, '승인');
  assert.deepEqual([both.last().status, both.last().content.text.ko.text, both.last().content.enabled], ['pending', '대기', true]);
  assert.equal(both.turn(true), 0);

  // 승인한 적이 없는 새 문구는 대기로만 남는다.
  const fresh = run([{ status: 'pending', content: content('대기') }]);
  fresh.turn(false); fresh.turn(true);
  assert.equal(fresh.published(), undefined);
  assert.ok(fresh.list.every(row => row.status === 'pending'));

  // 대기 본문만 꺼 둔 문구를 끄면 승인 판본을 끄고 대기 본문이 마지막에 남는다.
  const half = run([{ status: 'approved', content: content('승인') }, { status: 'pending', content: content('대기', { enabled: false }) }]);
  assert.equal(half.turn(false), 2);
  assert.deepEqual([half.last('approved').content.enabled, half.last().status, half.last().content.text.ko.text], [false, 'pending', '대기']);

  // 저장소 문구를 고쳐 대기로 둔 것은 저장소 본문이 꺼졌다 켜진다.
  const stock = run([{ status: 'pending', content: { situation: 'river', text: { ko: { text: '대기' } } } }], fallback('river'));
  stock.turn(false);
  assert.deepEqual(stock.published(), { id: 'c-1', situation: 'river', off: true });
  stock.turn(true);
  assert.equal(stock.published(), null);
  assert.equal(stock.last().content.text.ko.text, '대기');

  // 승인한 문구는 한 판본만 남긴다.
  const live = run([{ status: 'approved', content: content('승인') }]);
  assert.equal(live.turn(false), 1);
  assert.equal(live.last().status, 'approved');
});
