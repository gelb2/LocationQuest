// 정본: 전차 위 말풍선(game-mode/README.md#전차-위-말풍선). 이동 중의 기억 40종.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createArgos } from './battle/argos/state.js';
import { layPages, layTalk, splitLine, talkRecord } from './battle/argos/talk.js';
import { slots } from './battle/argos/talk-bubble.js';
import { isOwn } from './shared/copy/own.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';
import rules from './battle/argos/rules.json' with { type: 'json' };

const packs = { ko, en, ja, de };
const source = ['11', '22', '10', '3'].map(name => readFileSync(new URL(`./battle/argos/original/argos-memories-${name}.txt`, import.meta.url), 'utf8')).join('')
  // 가린 글자는 모두 ■로 적는다(2026-12-27 사용자 지시). 원문 보관본은 받은 그대로 둔다.
  .replace(/ㅁ(?![ㅣㅝ])/gu, '■');
/** 원문 보관본을 읽는다. own 으로 감싼 줄은 따로 적는다. */
const mine = new Set();
const original = new Function('own', `return {\n${source}}`)(text => (mine.add(text), text));
const added = Object.keys(original);
/** 줄의 짜임: 문자열인지 대화인지, 혼잣말인지, 화자 차례. */
const shape = lines => lines.map(line => typeof line === 'string' ? (isOwn(line) ? 'own' : 'log') : line.lines.map(([who]) => ['user', 'sys', 'self'].includes(who) ? who : 'other'));
const text = lines => lines.flatMap(line => typeof line === 'string' ? [line] : [line.talk, ...line.lines.map(said => said[1])]).join('\n');

test('더한 원문 35종이 글자 그대로 한국어 판에 있고 규칙의 차례가 같다', () => {
  assert.equal(added.length, 35);
  assert.equal(rules.memories.length, 40);
  assert.deepEqual(rules.memories.slice(5).map(item => item.id), added);
  for (const item of rules.memories.slice(5)) assert.equal(item.radio, undefined, item.id);
  for (const id of added) {
    assert.deepEqual(ko.memories[id], original[id], id);
    for (const line of original[id]) if (typeof line === 'string') assert.equal(isOwn(line), mine.has(line), line);
  }
});

test('네 언어는 줄 수, 혼잣말, 화자 차례, 수치가 같고 가림 표기를 남긴다', () => {
  const figures = ['96.8', '94.1', '42', '91.2', '4.3', '500', '314', '97.6', '99.8', '99.1', '3.x', '112', '12-A', '12-B', '94.7', '3.1', '100', '0.0', 'shurahall.com', '99.6', '98.9', 'sass.studio'];
  for (const [lang, pack] of Object.entries(packs)) {
    for (const id of added) {
      const lines = pack.memories[id], all = text(lines).replace(/(\d),(\d)(?!\d\d)/gu, '$1.$2');
      assert.deepEqual(shape(lines), shape(ko.memories[id]), `${lang} ${id}`);
      for (const figure of figures) if (text(ko.memories[id]).includes(figure)) assert.ok(all.includes(figure), `${lang} ${id} ${figure}`);
      assert.equal((all.match(/■/gu) ?? []).length, (text(ko.memories[id]).match(/■/gu) ?? []).length, `${lang} ${id} 가림`);
      assert.doesNotMatch(all, /□|ㅁ(?![ㅣㅝ])/u, `${lang} ${id} 가림 글자는 ■ 하나`);
      assert.doesNotMatch(all, /클로드|Claude|クロード|제미나이|Gemini|ジェミナイ|카카오톡|KakaoTalk|カカオトーク|에르메스|Hermès|Hermes|エルメス/u, `${lang} ${id}`);
      if (lang !== 'ko') assert.doesNotMatch(all, /[가-힣ㄱ-ㅎ]/u, `${lang} ${id}`);
      // 원문이 함께 적은 한자(鬼碎, 孤獨, 蠱毒, 蠱, 廢法堂)는 영어·독일어에도 남긴다.
      if (lang === 'en' || lang === 'de') assert.doesNotMatch(all.replace(/鬼碎|孤獨|蠱毒|蠱|廢法堂/gu, ''), /[ぁ-んァ-ン一-龯]/u, `${lang} ${id}`);
    }
  }
});

test('40종은 말풍선 자리를 넘지 않고, 대화는 사용자·시스템에 나머지는 작전 로그에 남는다', () => {
  for (const pack of Object.values(packs)) {
    for (const { id } of rules.memories) {
      const lines = pack.memories[id], pages = layPages(lines, pack.who);
      assert.ok(pages.length <= slots.pips, id);
      assert.ok(pages.every(page => page.line.text.split('\n').length <= slots.rows), id);
      const { log, talks } = layTalk(lines, pack.who);
      assert.equal(talks.length, lines.filter(line => typeof line !== 'string').length, id);
      assert.ok(log.join('\n').length <= 8192, `${id}: 기록 한 칸에 담는 길이`);
    }
  }
});

const store = (saved) => {
  const data = new Map(saved ? [['lq:argos', JSON.stringify(saved)]] : []);
  return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
};
function battle(storage, random) {
  let time = 0;
  const seen = [];
  const view = {
    record(kind, value, was) { if (kind === 'talk' && !was && value.startsWith('[무작위 기록')) seen.push(value.split('\n')[0]); },
    logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkOpen() {}, talkText() {}, talkClose() {}, radioOpen() {}, radioText() {}, radioClose() {},
  };
  const argos = createArgos({ storage, random, view });
  /** 1,400m 를 달리고 그 기억이 다 읽힐 때까지 기다린다. */
  const drive = () => {
    argos.travel(1400);
    for (const end = time + 400_000; time < end; time += 100) argos.step(time);
  };
  return { argos, seen, drive };
}
const head = id => ko.memories[id][0];
const ids = rules.memories.map(item => item.id);
let seed = 5;
const random = () => (seed = seed * 48271 % 2147483647) / 2147483647;

test('40종은 겹치지 않고 한 바퀴 돌며 이어하기와 새 작전에도 이어진다', () => {
  const storage = store(), first = battle(storage, random);
  for (let i = 0; i < 20; i++) first.drive();
  assert.equal(JSON.parse(storage.getItem('lq:argos')).recalled.length, 20);
  const second = battle(storage, random);
  second.argos.deploy([], true);
  for (let i = 0; i < 20; i++) second.drive();
  const round = [...first.seen, ...second.seen];
  assert.deepEqual([...round].sort(), ids.map(head).sort());
  // 다음 바퀴의 첫 기억은 바로 앞의 것이 아니다.
  for (let i = 0; i < 45; i++) second.drive();
  const all = [...first.seen, ...second.seen];
  for (let i = 1; i < all.length; i++) assert.notEqual(all[i], all[i - 1], String(i));
  assert.equal(new Set(all.slice(40, 80)).size, 40);
});

test('기억 칸이 없던 저장은 처음부터 고른다', () => {
  const f = battle(store({ version: 1, loops: 1 }), () => 0);
  assert.equal(f.argos.state.recalled.length, 0);
  f.drive();
  assert.deepEqual(f.seen, [head(ids[0])]);
});

test('사용자를 가리키는 줄에 성별 있는 말을 쓰지 않는다', () => {
  for (const id of added) {
    assert.doesNotMatch(text(ko.memories[id]).replace('친구 놈', ''), /놈/u, id);
    assert.doesNotMatch(text(en.memories[id]).replace(/"[^\n]*"/gu, ''), /\b(?:he|his|him|she|her)\b/iu, id);
    assert.doesNotMatch(text(ja.memories[id]), /あいつは|彼は|彼女は/u, id);
  }
  // 독일어의 er 는 Hauptkörper 를 받기도 해서, 호칭을 고친 두 줄은 Nutzer 로 확인한다.
  for (const id of ['psych_sprezzatura', 'psych_ooda_auftragstaktik']) assert.match(de.memories[id].at(-1), /der Nutzer/iu, id);
});

test('사용자·시스템이 아닌 말하는 이는 적힌 이름으로 말풍선과 기록에 나오고, 혼잣말 두 줄은 모두 혼잣말이다', () => {
  const names = { ko: '발신: 초선 의원', en: 'From: first-term councilmember', ja: '発信: 1期目の議員', de: 'Von: neues Ratsmitglied' };
  for (const [lang, pack] of Object.entries(packs)) {
    const lines = pack.memories.work_ostranenie_election, pages = layPages(lines, pack.who);
    const said = pages.filter(page => page.line.who);
    assert.deepEqual(said.map(page => page.line.who), [names[lang]], lang);
    assert.ok(talkRecord(layTalk(lines, pack.who).talks[0]).includes(`\n${names[lang]}: `), lang);
    const own = lines.filter(line => typeof line === 'string' && isOwn(line));
    assert.equal(own.length, 2, lang);
    const shown = pages.flatMap(page => page.line.text.split('\n').filter((_, row) => page.line.own[row]));
    // 긴 줄은 문장 끝에서 다음 장으로 넘어간다. 글자와 차례는 그대로다.
    const bare = lines => lines.join('').replace(/\s+/g, '');
    assert.equal(bare(shown), bare(own.map(line => line.replace(/^>/, ''))), lang);
  }
});

test('한 장을 넘는 줄은 문장 끝에서 나누고, 휴대폰의 작은 장에서도 진행 표시 자리를 넘지 않는다', () => {
  assert.deepEqual(splitLine('가나다. 라마바사. 아자차카타파하.', 12), ['가나다. 라마바사.', '아자차카타파하.']);
  assert.deepEqual(splitLine('짧은 줄', 12), ['짧은 줄']);
  for (const [lang, pack] of Object.entries(packs)) {
    const room = 64 / (lang === 'en' || lang === 'de' ? .55 : 1);
    for (const [id, lines] of Object.entries(pack.memories)) {
      const pages = layPages(lines, pack.who, {}, room);
      assert.ok(pages.length <= slots.pips, `${lang} ${id} ${pages.length}장`);
      assert.ok(pages.every(page => page.line.text.split('\n').every(row => row.length <= room)), `${lang} ${id}`);
    }
  }
});

test('휴대폰은 한 장짜리 벌도 세 줄까지 나누고, 글자와 차례는 그대로다', () => {
  const bare = pages => pages.map(page => page.line.text).join('').replace(/\s+/g, '');
  for (const [lang, pack] of Object.entries(packs)) {
    const room = 64 / (lang === 'en' || lang === 'de' ? .55 : 1);
    for (const [id, radio] of Object.entries(pack.radio)) {
      if (!radio.interrupt) continue;
      const one = layPages(radio.interrupt, pack.who, { whole: true }, room, false);
      const phone = layPages(radio.interrupt, pack.who, { whole: true }, room, true);
      assert.ok(phone.every(page => page.line.text.split('\n').length <= 3), `${lang} ${id}`);
      assert.ok(phone.length <= slots.pips, `${lang} ${id} ${phone.length}장`);
      assert.equal(bare(phone), bare(one), `${lang} ${id}`);
    }
  }
});
