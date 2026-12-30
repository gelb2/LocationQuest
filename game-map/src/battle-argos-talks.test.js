// 정본: 말풍선·로그 문구(game-mode/README.md#말풍선로그-문구, OPERATOR-SECURITY-CANON.md#아르고스-문구). 저장·API 검사는 verification/check_argos_copy.py.
import './battle/copy/player.js';
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createArgos } from './battle/argos/story.js';
import { layPages, talkTrack } from './battle/argos/talk.js';
import { slots as bubble } from './battle/argos/talk-bubble.js';
import { iffSpoof } from './battle/iff-spoof.js';
import { argosCopy, argosLine, argosMemories } from './battle/copy/argos.js';
import { speak } from './shared/copy/index.js';
import { isOwn } from './shared/copy/own.js';
import { loadTickerCopy, openTickerCopy, tickerLetters } from './battle/copy/ticker.js';
import { chooser, isMemoryId, readTalks } from './battle/copy/talks.js';
import { shapes as gameShapes, slots as gameSlots } from './battle/copy/slots.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';
import rules from './battle/argos/rules.json' with { type: 'json' };
import { fits, languages, parseUpload, situationOf, switchedVersions } from '../../src/shared/argos-copy/contract.mjs';
import {
  applyTalk, fullTalk, lineRoom, pairs, publishedTalk, shapes, slotOf, slots, storedTalk, talkCsv, talkLimits, talkPages, talkRow, talksFromCsv,
} from '../../src/shared/argos-copy/talk.mjs';
import defaults from '../../src/shared/argos-copy/talk-defaults.mjs';
import { written } from '../../scripts/argos-copy-defaults.mjs';

const packs = { ko, en, ja, de };
const fallback = id => defaults.find(item => item.id === id);
const send = (talks, more) => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ v: 1, revision: 1, items: [], talks, ...more }) }) });
const line = (ko, kind = 'line') => ({ kind, text: { ko } });
const four = (text, kind = 'line', label) => ({ kind, text: { ko: text, en: text + ' en', ja: text + ' ja', de: text + ' de' },
  ...(label ? { label: { ko: label, en: label, ja: label, de: label } } : {}) });
/** 서버와 같은 순서로 검사해 게임에 내보내는 줄로 바꾼다. */
function edited(id, row, base = fallback(id)) {
  const { item, errors } = applyTalk(fullTalk(base), row, base);
  assert.deepEqual(errors, [], id);
  return publishedTalk(id, JSON.parse(JSON.stringify(storedTalk(item, base))), base);
}
const added = (id, slot, blocks, more) => edited(id, { slot, blocks, ...more }, undefined);
const errorsOf = (id, row) => applyTalk(fullTalk(fallback(id)), row, fallback(id)).errors;
// 언어를 바꾸면 화면의 표지를 다시 적는다. 시험에는 화면이 없다.
globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => {};
test.afterEach(async () => { await send([]); await speak('ko'); });

function battle(saved, random = () => 0) {
  const data = new Map(saved ? [['lq:argos', JSON.stringify(saved)]] : []);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  const kept = [], bubbles = [], left = [], aired = [];
  let time = 0;
  const view = {
    record(kind, text) { kept.push([kind, text]); },
    logOpen() {}, logLine() { left.push(''); }, logText(text) { left[left.length - 1] = text; }, logClose() {},
    talkOpen(title, { text }) { bubbles.push(text); }, talkText() {}, talkClose() {},
    radioOpen(channel, text) { aired.push(text); }, radioText() {}, radioClose() {},
  };
  const reboots = [];
  const argos = createArgos({ storage, random, view, reboot: count => reboots.push(count) });
  return { argos, kept, bubbles, left, aired, reboots, saved: () => JSON.parse(data.get('lq:argos')),
    until(end) { for (; time <= end; time += 100) argos.step(time); }, later(ms) { this.until(time + ms); } };
}

test('저장소 말풍선·로그 문구와 자리표는 네 언어 판과 같고, 고치지 않은 문구는 그대로 저장소 것이다', async () => {
  for (const [file, body] of written()) assert.equal(await readFile(file, 'utf8'), body, 'node scripts/argos-copy-defaults.mjs 를 다시 실행한다');
  assert.deepEqual(shapes, gameShapes);
  assert.deepEqual(slots.map(slot => slot.key), gameSlots.map(slot => slot.key));
  assert.equal(new Set(defaults.map(item => item.id)).size, defaults.length);
  for (const slot of slots) if (slot.situation) assert.ok(situationOf(slot.situation), slot.key);
  for (const [id, situation] of Object.entries(pairs)) assert.ok(fallback(id) && situationOf(situation), id);
  for (const item of defaults) {
    assert.ok(item.blocks.length && slotOf(item.slot).group, item.id);
    for (const block of item.blocks) assert.deepEqual(Object.keys(block.text), languages, item.id);
    assert.deepEqual(errorsOf(item.id, { blocks: item.blocks }), [], item.id);
    assert.equal(edited(item.id, { blocks: item.blocks }), null, item.id);
  }
});

test('저장소 문구를 모두 통째로 보내도 네 언어 자료가 글자 하나까지 같고 혼잣말도 같다', async () => {
  await send(defaults.map(({ id, slot, blocks }) => ({ id, slot, blocks })));
  for (const [lang, pack] of Object.entries(packs)) {
    await speak(lang);
    const flat = value => JSON.parse(JSON.stringify(value));
    const { radio, ...rest } = flat(argosCopy()), { radio: base, ...same } = flat(pack);
    // 영어·독일어 판이 적지 않은 나라와 기종은 게임이 자료의 이름을 쓴다.
    for (const group of ['countries', 'units']) same[group] = Object.fromEntries(Object.keys(ko[group]).map(name => [name, same[group][name] ?? name]));
    assert.deepEqual(rest, same, lang);
    assert.deepEqual(radio.STAGE_2, base.STAGE_2);
    assert.deepEqual(radio.NEWS_CBC_NORTH_AMERICA, base.NEWS_CBC_NORTH_AMERICA);
    assert.equal(argosCopy(), argosCopy(), '합치는 일은 한 번이다');
  }
  const own = Object.values(ko.memories).flat().filter(item => typeof item === 'string');
  const before = own.map(isOwn);
  await send([]);
  assert.deepEqual(own.map(isOwn), before);
  for (const [lang, pack] of Object.entries(packs)) { await speak(lang); assert.equal(argosCopy(), pack, '받은 것이 없으면 저장소 자료다'); }
});

test('장소의 줄을 고치고 더하고 옮기면 그 말풍선에, 로그 문구를 고치면 왼쪽 로그에 나온다', async () => {
  const base = fallback('talk.place_euljiro_3ga') ?? defaults.find(item => item.slot.startsWith('place_'));
  const blocks = [four('[시험 머리]'), four('> 읽는 줄'), four('> 혼잣말', 'own'), four('시험 대화', 'talk'), four('묻는 말', 'user'), four('답', 'sys'), four('곁의 말', 'other', '발신: 시험')];
  await send([edited(base.id, { blocks }), edited('talk.log_hostile', { blocks: [four('> 부쉈다{COUNT}: {NAMES}')] })]);
  const id = base.slot.slice(6), lines = argosCopy().places[id];
  assert.deepEqual(lines, ['[시험 머리]', '> 읽는 줄', '> 혼잣말', { talk: '시험 대화', lines: [['user', '묻는 말'], ['sys', '답'], ['발신: 시험', '곁의 말']] }]);
  assert.deepEqual([isOwn('> 읽는 줄'), isOwn('> 혼잣말')], [false, true]);
  assert.equal(ko.places[id] === lines, false);
  const f = battle();
  f.argos.place({ id, phase: 'enter' });
  f.argos.hostileUnit('RU', 'T-90');
  f.later(90_000);
  assert.ok(f.bubbles.some(text => text === '읽는 줄\n혼잣말'), f.bubbles.join('/'));
  assert.ok(f.bubbles.includes('곁의 말'));
  assert.ok(f.left.some(text => text.startsWith('> 부쉈다: ')), f.left.join('/'));
  await speak('en');
  assert.equal(argosCopy().places[id][1], '> 읽는 줄 en');
});

test('장소의 줄을 모두 지우면 말풍선 없이 짝인 방송만 나오고 다음 회차로 넘어간다', async () => {
  const off = edited('talk.place_sillim_dong', { blocks: [] });
  assert.deepEqual(off, { id: 'talk.place_sillim_dong', slot: 'place_sillim_dong', off: true });
  const f = async talks => {
    await send(talks);
    const run = battle({ version: 1, scanned: ['euljiro_3ga', 'hongdae'].map((_, i) => rules.places[i].id), visited: rules.places.slice(0, 2).map(node => node.id), heard: rules.news.map(item => item.id) });
    run.argos.place({ id: 'sillim_dong', phase: 'scanned' });
    run.later(300_000);
    return run;
  };
  const whole = await f([]), empty = await f([off]);
  assert.deepEqual([whole.reboots, empty.reboots], [[1], [1]]);
  const first = layPages(ko.places.sillim_dong, ko.who)[0].line.text;
  assert.ok(whole.bubbles.includes(first) && !empty.bubbles.includes(first));
  const said = ko.radio[rules.places.find(node => node.id === 'sillim_dong').radio].text;
  assert.ok(whole.aired.includes(said) && empty.aired.includes(said));
});

test('기억을 더하면 고르는 묶음에 들어가고, 지운 기억은 나오지 않으며, 저장된 번호는 깨지지 않는다', async () => {
  const [first, ...others] = rules.memories, mine = added('t-mine', 'memory', [line('[새 기억]'), line('> 하나')]);
  await send([mine, ...others.map(({ id }) => ({ id: 'talk.memory.' + id, slot: 'memory', off: true }))]);
  assert.deepEqual(argosMemories().map(item => item.id), [first.id, 't-mine']);
  const f = battle({ version: 1, recalled: [others[0].id, first.id, 't-gone', '없는 번호', 7] });
  assert.deepEqual(f.argos.state.recalled, [others[0].id, first.id, 't-gone']);
  f.argos.travel(1400);
  f.later(60_000);
  assert.deepEqual(f.saved().recalled, [others[0].id, first.id, 't-gone', 't-mine']);
  assert.ok(f.bubbles.includes('하나'));
  // 새 기억이 없는 언어에서는 고르지 않고, 문구를 받지 못한 다음 접속에도 저장을 읽는다.
  await speak('de');
  assert.deepEqual(argosMemories().map(item => item.id), [first.id]);
  assert.deepEqual(argosCopy().memories['t-mine'], []);
  await loadTickerCopy(undefined, { fetch: async () => { throw new Error('끊김'); } });
  assert.equal(argosMemories(), rules.memories);
  assert.deepEqual(battle(f.saved()).argos.state.recalled, f.saved().recalled);
  assert.equal(isMemoryId('c-1'), false);
  await send(rules.memories.map(({ id }) => ({ id: 'talk.memory.' + id, slot: 'memory', off: true })));
  const none = battle({ version: 1, heard: rules.news.map(item => item.id) });
  none.argos.travel(1400);
  none.later(30_000);
  assert.deepEqual(none.bubbles, []);
});

test('이름에 대한 답은 순서대로 이어지고, 모두 지우면 답 없이 지나간다', async () => {
  await send([edited('talk.reply.1', { order: 3 }), { id: 'talk.reply.2', slot: 'reply', off: true }, added('t-first', 'reply', [line('> 새 첫 답')], { order: 1 }), added('t-last', 'reply', [line('> 새 끝 답')])]);
  const { replies } = argosCopy();
  assert.deepEqual([replies[0], replies[1], replies[2], replies.at(-1)], ['> 새 첫 답', ko.replies[0], ko.replies[2], '> 새 끝 답']);
  assert.equal(replies.length, ko.replies.length + 1);
  await send(ko.replies.map((_, i) => ({ id: `talk.reply.${i + 1}`, slot: 'reply', off: true })));
  assert.deepEqual(argosCopy().replies, ['']);
  const f = battle();
  f.later(60_000);
  assert.ok(f.argos.state.nameCalls >= 0 && f.argos.state.repliesDue === 0);
});

test('여럿인 로그는 하나씩 고르고 잇따라 같은 것을 내지 않으며 다섯 초 안에는 바꾸지 않는다', async () => {
  let now = 0;
  const next = chooser(['가', '나', '다'], () => 0, () => now);
  assert.deepEqual([next(), next()], ['가', '가']);
  now = 5000; assert.equal(next(), '나');
  now = 10000; assert.equal(next(), '가');
  await send([added('t-ram', 'log_obstruction', [line('> 밀었다')]), { id: 'talk.log_obstruction', slot: 'log_obstruction', off: true }]);
  assert.equal(argosLine('obstruction'), '> 밀었다');
  await send([added('t-back', 'visit_2', [line('> 다시')]), { id: 'talk.visit_4', slot: 'visit_4', off: true }]);
  assert.ok([ko.visits[0], '> 다시'].flat().includes(argosCopy().visits[0][0]));
  assert.deepEqual(argosCopy().visits[2], []);
  assert.deepEqual(argosCopy().visits[1], ko.visits[1]);
});

test('반전 무전을 더하고 지워도 번호가 언어마다 같고, 지운 번호는 부르지 않는다', async () => {
  await send([{ id: 'talk.turned.2', slot: 'turned', off: true }, { id: 'talk.turned.3', slot: 'turned', off: true }, { id: 'talk.turned.4', slot: 'turned', off: true },
    added('t-call', 'turned', [{ ...line('{JET} {WING} {ARMY} 새 무전', 'radio'), label: { ko: '새 채널' } }])]);
  const { turned } = argosCopy().breach;
  assert.deepEqual(turned.map(Boolean), [true, false, false, false, true]);
  assert.deepEqual(turned[4], ['새 채널', '{JET} {WING} {ARMY} 새 무전']);
  const called = [], field = { clock: 0 };
  const spoof = iffSpoof({ field, enemies: [], tank: {}, fleet: [], random: () => .5, radio: index => called.push(index) });
  spoof.run();
  for (; field.clock < 45; field.clock++) spoof.step();
  assert.deepEqual(called.sort(), [0, 4]);
  await speak('en');
  assert.deepEqual(argosCopy().breach.turned.map(Boolean), [true, false, false, false, false]);
});

test('지난 대화 알림과 로그 줄, 결산 문장을 지우면 그 글만 빠진다', async () => {
  const off = key => ({ id: 'talk.' + key, slot: key, off: true });
  await send(['signal', 'log_hostile', 'unlocked', 'start', 'debrief_arrived', 'note_iffSpoof', 'strike_escortDeploy', 'interrupt'].map(off));
  const copy = argosCopy();
  assert.deepEqual([copy.signal, copy.debrief.arrived, copy.breach.notes.iffSpoof, copy.breach.radio.escortDeploy, copy.lines.start], ['', '', '', [], []]);
  assert.deepEqual(copy.radio.NEWS_CBC_NORTH_AMERICA.interrupt, []);
  assert.equal(copy.radio.NEWS_CBC_NORTH_AMERICA.text, ko.radio.NEWS_CBC_NORTH_AMERICA.text);
  const f = battle();
  f.argos.hostileUnit('RU', 'T-90');
  f.later(20_000);
  assert.deepEqual(f.left, []);
  const opened = [], track = talkTrack({ talkOpen: (title, { text }) => opened.push(text) }, () => argosCopy().signal);
  track.push(layPages(['> 첫 장'], ko.who), { recall: true });
  for (let i = 0; i < 60; i++) track.step(100);
  assert.deepEqual(opened, ['첫 장']);
});

test('이름과 조각은 고치기만 하고 끄거나 지운 자료는 지나친다', async () => {
  assert.match(errorsOf('talk.who_user', { deleted: true })[0], /고치기만/);
  assert.match(errorsOf('talk.who_user', { enabled: false })[0], /고치기만/);
  await send([edited('talk.who_user', { blocks: [four('이용자')] }), { id: 'talk.who_sys', slot: 'who_sys', off: true }]);
  assert.deepEqual(argosCopy().who, { user: '이용자', sys: ko.who.sys });
  await send([edited('talk.country_KOR', { blocks: [line('대한민국')] })]);
  assert.equal(argosCopy().countries.KOR, '대한민국');
  await speak('en');
  assert.equal(argosCopy().countries.KOR, undefined);
});

test('모르는 자리, 줄, 칸과 모양이 틀린 자료는 지나치고, 받지 못하면 저장소 문구다', async () => {
  const good = added('t-ok', 'memory', [line('> 남는 줄')]);
  assert.deepEqual(readTalks({ talks: [{ ...good, 모르는칸: 1 }, good, null, 7, { id: 't-x', slot: 'nope', blocks: [line('a')] }, { id: 'c-1', slot: 'memory', blocks: [line('a')] },
    { id: 't-one', slot: 'signal', blocks: [line('a')] }, { id: 'talk.start', slot: 'signal', off: true }] }).map(item => item.id), ['t-ok']);
  for (const talks of [undefined, null, {}, 'x']) assert.deepEqual(readTalks({ talks }), []);
  await send([{ id: 't-bad', slot: 'memory', blocks: [{ kind: 'video', text: { ko: 'a' } }, { kind: 'line' }, { kind: 'line', text: { ko: 5 } }] }, { id: 'talk.signal', slot: 'signal', blocks: 'x', order: '1' }]);
  assert.equal(argosMemories().length, rules.memories.length);
  assert.equal(argosCopy().signal, ko.signal);
  await send([good]);
  assert.ok(JSON.stringify(tickerLetters()).includes('남는 줄'));
  for (const fetch of [async () => { throw new Error('끊김'); }, async () => ({ ok: false }), async () => ({ ok: true, json: async () => { throw new Error('깨짐'); } })]) {
    await loadTickerCopy(undefined, { fetch });
    assert.equal(argosCopy(), ko);
  }
});

test('문구는 한 번만 받고, 받는 도중에 멈춘 때만 다시 받는다', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async (_, { signal }) => { calls++; await new Promise((done, stop) => { setTimeout(done, 5); signal.addEventListener('abort', () => stop(signal.reason)); }); return { ok: true, json: async () => ({ items: [], talks: [] }) }; };
  try {
    const stopped = new AbortController(), first = openTickerCopy(stopped.signal);
    stopped.abort();
    await first;
    await openTickerCopy();
    await openTickerCopy(new AbortController().signal);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = real; }
});

test('채워 넣는 자리가 빠지거나 틀리면 어느 언어의 무엇인지 알려 준다', () => {
  const bridge = fallback('talk.water_bridge'), at = bridge.blocks.findIndex(block => block.text.ko.includes('{BRIDGE}'));
  const change = (lang, text) => bridge.blocks.map((block, i) => i === at ? { ...block, text: { ...block.text, [lang]: text } } : block);
  assert.deepEqual(errorsOf(bridge.id, { blocks: change('de', 'Brücke') }), ['독일어: 채워 넣는 자리 {BRIDGE} 빠짐']);
  assert.match(errorsOf(bridge.id, { blocks: change('en', 'x {BRIGDE}') }).join('/'), new RegExp(`영어 ${at + 1}번째 줄: \\{BRIGDE\\}에는 채울 값이 없다.*\\{BRIDGE\\}`));
  assert.match(errorsOf(bridge.id, { blocks: change('ja', 'x {BRIDGE') }).join('/'), /일본어 \d+번째 줄: 중괄호의 짝이 맞지 않는다/);
  assert.match(errorsOf('talk.signal', { blocks: [line('a {X}')] })[0], /한국어 1번째 줄: \{X\}/);
  assert.match(applyTalk(fullTalk(undefined), { slot: 'turned', blocks: [{ kind: 'radio', text: { ko: '무전' }, label: { ko: '채널' } }] }, undefined).errors.join(), slotOf('turned').required.length ? /빠짐/ : /^$/);
});

test('틀린 줄은 거부하고, 언어 하나를 비우면 저장소 문구가 나온다', async () => {
  const wrong = (row, pattern) => assert.match(applyTalk(fullTalk(undefined), { slot: 'memory', ...row }, undefined).errors.join(' / '), pattern);
  wrong({ blocks: [] }, /한 언어라도/);
  wrong({ blocks: [line('a'), four('b')] }, /영어 1번째 줄: 글이 비어 있다/);
  wrong({ blocks: [line('a', 'user')] }, /대화 제목/);
  wrong({ blocks: [line('a', 'talk')] }, /말을 적는다/);
  wrong({ blocks: [line('제목', 'talk'), line('a', 'other')] }, /말하는 이 칸/);
  wrong({ blocks: [line('a\nb')] }, /줄바꿈/);
  wrong({ blocks: [line('가'.repeat(501))] }, /500자/);
  wrong({ blocks: [{ kind: 'x' }] }, /갈래/);
  wrong({ blocks: Array.from({ length: 61 }, () => line('a')) }, /60줄/);
  wrong({ blocks: Array.from({ length: 33 }, () => line('가'.repeat(64))) }, /32장/);
  wrong({ blocks: Array.from({ length: 50 }, () => four('가'.repeat(100))) }, /너무 길다|32장/);
  wrong({ blocks: [line('a')], order: 1 }, /순서/);
  wrong({ slot: 'signal', blocks: [line('a')] }, /더하는 자리가 아니다/);
  wrong({ slot: '__proto__', blocks: [line('a')] }, /더하는 자리가 아니다/);
  assert.match(errorsOf('talk.signal', { slot: 'memory' })[0], /바꾸지 않는다/);
  await send([edited('talk.signal', { blocks: [line('한국어만')] })]);
  assert.equal(argosCopy().signal, '한국어만');
  await speak('ja');
  assert.equal(argosCopy().signal, ja.signal);
});

test('지우고 끄고 되살리는 판본과 내보내는 줄', () => {
  const base = fallback('talk.signal'), form = { full: fullTalk, stored: storedTalk };
  const gone = storedTalk({ ...fullTalk(base), deleted: true }, base);
  assert.deepEqual(gone, { situation: 'signal', deleted: true });
  assert.deepEqual(publishedTalk(base.id, gone, base), { id: base.id, slot: 'signal', off: true });
  assert.equal(publishedTalk(base.id, storedTalk(fullTalk(base), base), base), null);
  const mine = { situation: 'memory', blocks: [line('a')], deleted: true };
  assert.equal(publishedTalk('t-a', mine, undefined), null);
  const back = applyTalk(fullTalk(undefined, mine), { deleted: false }, undefined);
  assert.deepEqual([back.errors, back.item.deleted, back.item.blocks], [[], false, [line('a')]]);
  assert.deepEqual(switchedVersions(undefined, undefined, false, base, form), [{ status: 'approved', content: { situation: 'signal', enabled: false } }]);
});

test('JSON과 CSV로 내려받은 모든 문구를 다시 올리면 바뀐 것이 없다', () => {
  const mine = fullTalk(undefined, { situation: 'memory', blocks: [four('=1+1'), four('둘, "셋"', 'own')] });
  const rows = [...defaults.map(base => talkRow(base.id, fullTalk(base), 'approved')), talkRow('t-mine', mine, 'pending')];
  for (const [format, text] of [['json', JSON.stringify({ items: rows })], ['csv', talkCsv(rows)]]) {
    const read = parseUpload(text, format, talksFromCsv);
    assert.equal(read.length, rows.length, format);
    for (const [i, row] of read.entries()) {
      const base = fallback(row.id), before = base ? fullTalk(base) : mine;
      const { item, errors } = applyTalk(before, row, base);
      assert.deepEqual(errors, [], row.id);
      assert.deepEqual(storedTalk(item, base), storedTalk(before, base), `${format} ${rows[i].id}`);
    }
  }
  const fresh = talksFromCsv('slot,block,kind,text_ko\nmemory,1,line,가\n,2,own,나\nmemory,1,line,다\n');
  assert.deepEqual(fresh.map(({ id, slot, blocks }) => [id, slot, blocks.map(block => block.text.ko)]), [[undefined, 'memory', ['가', '나']], [undefined, 'memory', ['다']]]);
});

test('저장소 말풍선·로그 문구는 네 언어 모두 들어가고, 넘치는 줄만 줄일 길이를 알린다', () => {
  for (const item of defaults) for (const block of item.blocks) for (const lang of languages) {
    const most = lineRoom(slotOf(item.slot), block.kind, block.text[lang], lang);
    assert.ok(!most || block.text[lang].length <= most, `${lang} ${item.id} ${block.text[lang].length}자 / ${most}자`);
    assert.ok((block.label?.[lang].length ?? 0) <= fits.name, `${lang} ${item.id} 이름`);
  }
  const log = defaults.find(item => slotOf(item.slot).where === 'log' && slotOf(item.slot).mode === 'pool' && !slotOf(item.slot).required.length) ?? defaults.find(item => slotOf(item.slot).where === 'log');
  const say = (lang, length) => [{ ...log.blocks[0], text: { ...log.blocks[0].text, [lang]: (log.blocks[0].text[lang] + 'a'.repeat(200)).slice(0, length) } }];
  for (const lang of languages) {
    const most = fits.log[lang];
    assert.deepEqual(errorsOf(log.id, { blocks: say(lang, most) }), [], lang);
    assert.match(errorsOf(log.id, { blocks: say(lang, most + 5) }).join(), new RegExp(`지금 ${most + 5}자다. ${most}자까지 들어가니 5자를 줄인다`), lang);
  }
  // 이 길이가 생기기 전에 저장한 줄은 옆에 줄을 더해도 막지 않는다.
  const long = '[' + '가'.repeat(120) + ']', old = fullTalk(undefined, { situation: 'memory', blocks: [line(long)] });
  assert.deepEqual(applyTalk(old, { blocks: [line(long), line('나')] }, undefined).errors, []);
  assert.match(applyTalk(old, { blocks: [line('[가' + long.slice(1))] }, undefined).errors.join(), /75자를 줄인다/);
});

test('한 장에 담는 기록은 여덟 줄과 네 장 몫을 넘을 때만 나누고, 깜박이는 밑줄은 끝 장에 둔다', () => {
  const eight = Array.from({ length: 8 }, () => '가'.repeat(31));
  assert.equal(layPages(eight, ko.who, { whole: true }, 64, false).length, 1);
  assert.equal(layPages(eight, ko.who, { whole: true }, 64, true).length, 4, '휴대폰에서는 나눈다');
  for (const lines of [[...eight, '나'], ['가'.repeat(300)]]) {
    const pages = layPages(lines, ko.who, { whole: true, irregular: true, cursor: true }, 64, false);
    assert.ok(pages.length > 1 && pages.every(page => page.line.text.length <= 64 && page.line.own.length <= bubble.rows && page.line.irregular));
    assert.deepEqual(pages.map(page => Boolean(page.line.cursor)), pages.map((_, i) => i === pages.length - 1));
    const mine = talkPages(lines.map(text => line(text)), 'ko', { whole: true, phone: true });
    assert.deepEqual(mine.map(page => page.rows.map(row => row.text).join('\n')), pages.map(page => page.line.text));
  }
});

test('운영 화면의 미리 보기는 게임이 나누는 장과 같고 말풍선 자리를 넘지 않는다', async () => {
  assert.deepEqual([talkLimits.pages, talkLimits.rows], [bubble.pips, bubble.rows]);
  const read = (value, path) => path.reduce((found, name) => found[name], value);
  for (const [lang, pack] of Object.entries(packs)) for (const phone of [true, false]) {
    await speak(lang);
    const room = (phone ? 64 : 110) / (lang === 'en' || lang === 'de' ? .55 : 1);
    for (const item of defaults) {
      const slot = slotOf(item.slot), { path } = gameSlots.find(each => each.key === item.slot);
      if (slot.where !== 'bubble') continue;
      const found = slot.mode === 'pool' ? pack.memories[item.id.slice('talk.memory.'.length)] : slot.mode === 'order' ? pack.replies[item.order - 1] : read(pack, path);
      const whole = Boolean(slot.whole), game = layPages([found].flat(), pack.who, { whole }, room, phone);
      const mine = talkPages(item.blocks, lang, { whole, phone });
      assert.deepEqual(mine.map(page => page.rows.map(row => row.text).join('\n')), game.map(page => page.line.text), `${lang} ${item.id}`);
      assert.deepEqual(mine.map(page => [page.title, page.who, page.rows.map(row => row.own)]), game.map(page => [page.title, page.line.who, page.line.own]), `${lang} ${item.id}`);
    }
  }
});

test('고친 글을 띄운 뒤 언어를 바꿔도 뜬 글과 기록이 같고, 새 언어에서 지운 글은 지나간다', async t => {
  // 문구가 여럿인 자리는 부를 때마다 다른 글을 고른다.
  let turn = 0;
  t.mock.method(performance, 'now', () => turn += 6000);
  await send([added('t-bridge-2', 'log_bridge', [four('> 둘째 교량 {NAME}')])]);
  const f = battle();
  f.argos.start(() => []);
  f.until(2000);
  for (let i = 0; i < 4; i++) { f.argos.notice(() => argosLine('bridge', { NAME: '성산대교' })); f.later(20000); }
  const bridges = list => list.filter(text => text.includes('성산대교')).map(text => text.replace(/^> /, ''));
  assert.equal(bridges(f.bubbles).length, 4);
  assert.deepEqual(bridges(f.kept.map(([, text]) => text)), bridges(f.bubbles));

  // 새 언어에서 타격 무전과 기록이 지워져 있다.
  await send([]);
  const g = battle();
  g.argos.start(() => []);
  g.until(2000);
  let gone = false;
  const said = text => () => gone ? '' : text;
  g.argos.notice(said('> 지워질 알림'));
  g.argos.strikeRadio(() => [gone ? null : ['채널', '지워질 무전']], {});
  g.argos.fieldLog(said('> 지워질 기록'), true);
  gone = true;
  await speak('en');
  g.later(20000);
  assert.ok(![...g.left, ...g.bubbles, ...g.aired].some(text => /지워질 (무전|기록)/.test(text)));

  // 말풍선이 차례를 기다리는 동안 새 언어에서 장이 없어지면 열지 않고 짝인 일을 잇는다.
  const opened = [], talk = talkTrack({ still: () => true, talkOpen: (title, { text }) => opened.push(text) }, () => '', () => 0);
  let read = 0;
  await speak('ko');
  talk.push(() => argosCopy() === ko ? [{ title: '', line: { who: '', text: '지울 말' } }] : [], { read: () => { read++; } });
  await speak('en');
  talk.step(0);
  assert.deepEqual([opened, read, talk.busy], [[], 1, false]);
});
