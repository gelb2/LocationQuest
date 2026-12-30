// 정본: 아르고스 문구(game-mode/README.md#아르고스-문구). 네 줄을 넘는 티커를 여러 장으로 나누는 자리와 장마다 떠 있는 시간.
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createArgos } from './battle/argos/story.js';
import { tickerPages, tickerRows } from './battle/argos/talk.js';
import { tickerPages as adminPages } from '../../src/shared/argos-copy/talk.mjs';
import { loadTickerCopy } from './battle/copy/ticker.js';
import { speak } from './shared/copy/index.js';
import defaults from '../../src/shared/argos-copy/defaults.json' with { type: 'json' };

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;

/** 한 줄에 `room` 자가 들고 낱말이나 줄바꿈에서 줄을 바꾸는 화면. */
function wrap(text, room) {
  const lines = [];
  let line = 0, used = 0;
  for (const word of text.match(/\n|[^\S\n]+|\S+/g) ?? []) {
    if (word === '\n') { lines.push(line++); used = 0; continue; }
    if (/\S/.test(word) && used && used + word.length > room) { line++; used = 0; }
    for (let i = 0; i < word.length; i++) { if (/\S/.test(word) && used === room) { line++; used = 0; } lines.push(line); used++; }
  }
  return i => lines[i];
}
const rows = (text, room) => wrap(text, room)(text.length - 1) + 1;
const rooms = { ko: 27, en: 48, ja: 23, de: 46 };

test('저장소 문구 972개를 나눠도 글자와 차례가 그대로고, 장마다 네 줄 안에 든다', () => {
  let split = 0;
  for (const { id, text } of defaults) for (const [lang, room] of Object.entries(rooms)) {
    const whole = text[lang].text, pages = tickerPages(whole, wrap(whole, room));
    assert.equal(pages.join('').replace(/\s/g, ''), whole.replace(/\s/g, ''), `${lang} ${id}`);
    for (const page of pages) assert.ok(page && rows(page, room) <= tickerRows, `${lang} ${id} ${page}`);
    if (rows(whole, room) <= tickerRows) assert.deepEqual(pages, [whole.trim()], `${lang} ${id}`);
    if (pages.length > 1) split++;
    assert.deepEqual(adminPages(whole, wrap(whole, room)), pages, `${lang} ${id} 운영 화면`);
  }
  assert.ok(split > 100, String(split));
});

test('문장 끝, 쉼표나 줄바꿈, 낱말 사이의 차례로 끊고 숫자 뒤의 점에서는 끊지 않는다', () => {
  const lay = (text, room = 10) => tickerPages(text, wrap(text, room));
  assert.deepEqual(lay('첫 문장이다. 둘째 문장이다. 셋째 문장이고, 쉼표가 있다. 넷째 문장이다.'), ['첫 문장이다. 둘째 문장이다. 셋째 문장이고, 쉼표가 있다.', '넷째 문장이다.']);
  assert.deepEqual(lay('가나다라 마바사아 자차카타, 파하가나 다라마바 사아자차 카타파하 가나다라 마바사아'), ['가나다라 마바사아 자차카타,', '파하가나 다라마바 사아자차 카타파하 가나다라 마바사아']);
  assert.deepEqual(lay('가나다라 마바사아\n자차카타 파하가나 다라마바 사아자차 카타파하 가나다라 마바사아'), ['가나다라 마바사아', '자차카타 파하가나 다라마바 사아자차 카타파하 가나다라 마바사아']);
  assert.deepEqual(lay('Wir sind am 3. Dezember da und bleiben dort', 11), ['Wir sind am 3. Dezember da und bleiben', 'dort']);
  assert.deepEqual(lay('가'.repeat(95)), ['가'.repeat(40), '가'.repeat(40), '가'.repeat(15)]);
});

/** 전투 하나에 시각 뉴스 두 편을 넣고, 첫 글을 `pages` 로 나눠 띄운다. 장이 바뀐 시각과 티커가 열리고 닫힌 시각을 적는다. */
async function broadcast(t, item, split, turn) {
  const send = items => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ items }) }) });
  t.after(() => send([]));
  await send([{ situation: 'atSec', id: 'c-long', atSec: 30, ...item }, { situation: 'atSec', id: 'c-next', atSec: 31, text: { ko: { channel: '다음', text: '다음 뉴스다.' } } }]);
  const shown = [], opened = [], closed = [], kept = [];
  let time = 0, lay, open;
  const view = {
    record: (kind, text) => kept.push(text), logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {}, talkSignal() {}, talkOpen() {}, talkClose() {},
    radioOpen(channel, text, cut) { open = channel; opened.push([channel, time]); if (split && channel === '긴 뉴스') lay = () => cut(split(text)); },
    radioText(text, effect, after = '') { if (open === '긴 뉴스' && !effect && shown.at(-1)?.page !== text + after) shown.push({ page: text + after, at: time }); },
    radioClose() { closed.push([open, time]); },
  };
  const argos = createArgos({ storage: undefined, random: () => 0, view });
  argos.start([]);
  argos.deploy([], true);
  for (; time <= 200_000; time += 10) {
    if (turn && shown.length === turn.page && time - shown.at(-1).at === turn.after) { await speak(turn.to); argos.prime(); argos.retell(); }
    argos.step(time); lay?.(); lay = undefined;
  }
  const at = (list, name) => list.find(([channel]) => channel === name)?.[1];
  // 나누기 전 같은 프레임에 온전한 글이 한 번 적힌다. 그리기 전이라 화면에는 나오지 않는다.
  return { shown: split ? shown.filter(({ page }) => split().includes(page)) : shown, start: at(opened, '긴 뉴스'), end: at(closed, '긴 뉴스'), next: at(opened, '다음'), opened, kept };
}
const parts = ['첫 장의 글은 이만큼 길고 여기서 끝난다.', '둘째 장은 짧다.', '셋째 장은 첫 장과 비슷하게 길고 마지막에 끝난다.'];
const long = { text: { ko: { channel: '긴 뉴스', text: parts.join(' ') } } };
// 끝에서 가장 짧게 머무는 시간(1.6초)에 걸리지 않을 만큼 긴 장이다.
const korean = ['첫', '둘째', '셋째'].map(n => `${n} 장의 글은 티커 네 줄을 거의 다 채울 만큼 길게 이어지고 여기서 문장이 끝난다.`);
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) <= 20, `${label}: ${actual} != ${expected}`);
// 뉴스는 다 친 뒤 글자마다 60ms 를 더 떠 있다.
const stay = text => text.length * 19 + Math.max(1600, text.length * 60);

test('장마다 그 장의 글자 수로 지금 티커의 시간을 지키고, 끝 장이 닫힌 뒤에 다음 티커가 나온다', async t => {
  const f = await broadcast(t, long, () => parts);
  assert.deepEqual(f.shown.map(({ page }) => page), parts);
  let at = f.start;
  for (const [i, page] of parts.entries()) { near(f.shown[i].at, at, page); at += stay(page); }
  near(f.end, at, '끝');
  assert.ok(f.next >= f.end);
  assert.equal(f.opened.filter(([channel]) => channel === '긴 뉴스').length, 1);
  assert.equal(f.kept.filter(text => text === '긴 뉴스\n' + parts.join(' ')).length, 1);
});

test('적은 재생 시간은 장의 글자 수대로 나누고, 한 장이면 지금과 같다', async t => {
  const f = await broadcast(t, { ...long, seconds: 40 }, () => parts), letters = parts.join('').length;
  near(f.end - f.start, 40_000, '전체');
  near(f.shown[1].at - f.start, 40_000 * parts[0].length / letters, '첫 장');
  const one = await broadcast(t, long), whole = parts.join(' ');
  assert.deepEqual(one.shown.map(({ page }) => page), [whole]);
  near(one.end - one.start, stay(whole), '한 장');
});

test('나뉜 티커가 떠 있는 동안 언어를 바꾸면 친 만큼의 자리에서 새 언어의 장으로 잇고, 닫히는 시각은 그대로다', async t => {
  t.after(() => speak('ko'));
  const words = ['first', 'second', 'third'].map(n => `The ${n} page runs on for long enough to fill almost four ticker lines and then ends here.`);
  const both = { text: { ko: { channel: '긴 뉴스', text: korean.join(' ') }, en: { channel: '긴 뉴스', text: words.join(' ') } } };
  const plain = await broadcast(t, both, () => korean), pages = text => text === words.join(' ') ? words : korean;
  // 둘째 장을 0.4초 친 때에 바꾼다.
  const f = await broadcast(t, both, text => text === undefined ? [...korean, ...words] : pages(text), { page: 2 + 1, after: 400, to: 'en' });
  assert.deepEqual(f.shown.map(({ page }) => page), [korean[0], korean[1], words[1], words[2]]);
  near(f.end - f.start, plain.end - plain.start, '닫히는 시각');
  assert.equal(f.opened.filter(([channel]) => channel === '긴 뉴스').length, 2);
});
