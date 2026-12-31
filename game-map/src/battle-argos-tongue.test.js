// 정본: [네 언어](../../design/BATTLE-CANON.md#네-언어)
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createArgos } from './battle/argos/story.js';
import { argosCopy, argosLine } from './battle/copy/argos.js';
import { fill, language, speak } from './shared/copy/index.js';
import { talkTrack } from './battle/argos/talk.js';
import { impactFeedback } from './battle/argos/impact.js';
import { argos as en } from './shared/copy/en.js';
import { ui as de } from './shared/copy/de.js';
import { ui as ja } from './shared/copy/ja.js';
import { ui } from './shared/copy/en.js';
import { ui as commonEn } from './shared/copy/common/en.js';
import { ui as commonJa } from './shared/copy/common/ja.js';
import { ui as commonDe } from './shared/copy/common/de.js';

const hangul = /[가-힣]/, euljiro = 'euljiro_3ga', hongdae = 'hongdae_daeheung';
globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;

/** 첫 뉴스를 들은 작전을 열고, 뜬 글을 언어와 함께 모은다. */
function battle(t) {
  t.after(() => speak('ko'));
  const seen = [], add = kind => text => { if (text) seen.push({ kind, text, tongue: language() }); };
  const data = new Map([['lq:argos', JSON.stringify({ version: 1, heard: ['NEWS_INTRO_WASHINGTON', 'NEWS_INTRO_TAIPEI', 'NEWS_INTRO_MOSCOW'] })]]);
  const view = {
    still: () => true, record() {}, logOpen() {}, logLine() {}, logClose() {}, logText: add('log'), talkText() {}, talkClose() {}, talkSignal() {},
    talkOpen(title, line) { add('title')(title); add('talk')(line.text); }, radioOpen(channel, text) { add('radio')(channel + ' ' + text); }, radioText() {}, radioClose() {},
  };
  let time = 0;
  const argos = createArgos({ storage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem() {} }, random: () => 0, view });
  argos.step(0);
  return { argos, seen, run(ms) { for (const end = time + ms; time < end;) argos.step(time += 20); } };
}

test('언어를 바꾸면 차례를 기다리던 장소 기록, 짝 무전, 로그가 새 언어로 나온다', async t => {
  const { argos, seen, run } = battle(t);
  argos.start(() => [argosLine('automatic')]);
  argos.place({ id: euljiro, phase: 'enter' });
  argos.place({ id: hongdae, phase: 'enter' });
  argos.district('도봉구');
  argos.water({ kind: 'bridge', name: '성산대교' });
  argos.routeSelected({ stops: ['을지로3가', '신림동'], km: 12.34 });
  argos.hostileUnit('USA', 'M1A2');
  argos.fieldLog(() => argosLine('deviation', { M: '12.0' }), true);
  await speak('en');
  run(400_000);
  assert.ok(seen.length > 20);
  assert.deepEqual(seen.filter(({ text }) => hangul.test(text)), []);
  const all = seen.map(item => item.text).join('\n');
  for (const text of [fill(en.lines.deviation, { M: '12.0' }), en.lines.automatic.replace(/^>\s*/, '')]) assert.ok(all.includes(text), text);
});

test('언어를 바꾸면 이미 찍힌 로그 줄, 떠 있는 무전과 말풍선을 그 자리에서 새 언어로 다시 적는다', async t => {
  t.after(() => speak('ko'));
  const rows = [], bubbles = [], radios = [];
  let bubble, radio;
  const view = {
    still: () => true, record() {}, logOpen() {}, logClose() {}, logLine(combat, write) { rows.push({ write }); }, logText(text) { rows.at(-1).text = text; },
    talkOpen(title, line) { bubbles.push(bubble = title + ' ' + line.text); }, talkText() {}, talkClose() { bubble = undefined; }, talkSignal() {},
    radioOpen(channel, text) { radios.push(radio = channel + ' ' + text); }, radioText() {}, radioClose() { radio = undefined; },
  };
  const heard = JSON.stringify({ version: 1, heard: ['NEWS_INTRO_WASHINGTON'] });
  const argos = createArgos({ storage: { getItem: key => key === 'lq:argos' ? heard : null, setItem() {}, removeItem() {} }, random: () => 0, view });
  let time = 0;
  const run = (ms, stop) => { for (const end = time + ms; time < end && !stop?.();) argos.step(time += 20); };
  argos.step(0);
  argos.routeSelected({ stops: ['을지로3가', '신촌', '신림동'], km: 23.5 });
  argos.fieldLog(() => argosLine('deviation', { M: '12.0' }), true);
  argos.place({ id: euljiro, phase: 'enter' });
  argos.place({ id: hongdae, phase: 'enter' });
  run(200_000, () => bubble && radio && rows.length === 2);
  assert.ok(rows.some(row => row.text.includes('신촌')), rows.map(row => row.text).join('\n'));
  assert.ok(hangul.test(bubble) && hangul.test(radio));
  const [shown, aired] = [bubbles.length, radios.length];
  await speak('en');
  argos.retell();
  // 왼쪽 로그의 화면은 줄마다 받은 write 로 다시 적는다(hud.js retell).
  for (const row of rows) assert.ok(row.write() && !hangul.test(row.write()), row.text);
  assert.ok(rows.some(row => row.write().includes('Sinchon')), rows.map(row => row.write()).join('\n'));
  assert.deepEqual([bubbles.length, radios.length], [shown + 1, aired + 1]);
  assert.ok(!hangul.test(bubble) && !hangul.test(radio), bubble + '\n' + radio);
});

test('타격의 알림과 무전도 뜨는 순간의 언어로 적는다', async t => {
  const { argos, seen, run } = battle(t);
  argos.notice(() => argosCopy().breach.notes.rodsFromGod);
  argos.strikeRadio(() => argosCopy().breach.radio.rodsFromGod, {});
  argos.strikeRadio(() => [argosCopy().breach.turned[0]], () => ({ JET: argosCopy().breach.countries.USA, WING: argosCopy().breach.jets.USA, ARMY: argosCopy().breach.armies.KOR }), 'USA', 'KOR');
  await speak('en');
  run(60_000);
  assert.ok(seen.some(({ kind, text }) => kind === 'radio' && text.includes(en.breach.jets.USA)));
  assert.ok(seen.some(({ kind, text }) => kind === 'talk' && en.breach.notes.rodsFromGod.includes(text.split('\n')[0])));
  assert.deepEqual(seen.filter(({ text }) => hangul.test(text)), []);
});

test('읽던 말풍선은 다음 장부터 새 언어로 잇고 장을 건너뛰지 않는다', async t => {
  t.after(() => speak('ko'));
  const opened = [], view = { still: () => true, talkOpen: (title, line, index, count) => opened.push([line.text, index, count]) };
  const talk = talkTrack(view, () => '', () => 0), page = text => ({ title: '', line: { who: '', text } });
  talk.push(() => language() === 'ko' ? [page('하나'), page('둘')] : [page('one'), page('one more'), page('two'), page('two more')]);
  talk.step(0);
  await speak('en');
  for (let i = 0; i < 1000; i++) talk.step(20);
  assert.deepEqual(opened, [['하나', 0, 2], ['two', 2, 4], ['two more', 3, 4]]);
});

test('차체 피격의 로그는 적는 순간에 말을 고른다', async t => {
  t.after(() => speak('ko'));
  const lines = [], impact = impactFeedback(line => lines.push(line), () => {}, { matches: true });
  impact.hit(1, 'enemyShell', '', .12); impact.hit(2, 'enemyRocket');
  impact.finish(6);
  await speak('en');
  const [line] = lines;
  assert.ok(line().includes('120') && !hangul.test(line()), line());
});

test('화면 낭독기가 읽는 이름이 언어를 따른다', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.match(read('../../game-mode/src/input/touch.js'), /id="stick-zone" data-say-label="주행 조작" aria-label="주행 조작"/);
  assert.match(read('./battle/argos/hud.js'), /for \(const part of picker\.children\) describe\(part, '장'\);/);
  for (const doc of ['../battle.html', '../explore.html']) assert.match(read(doc), /class="stage" aria-label="게임 지도"/);
  assert.match(read('./explore/navigation.js'), /listen\(window, 'lq:language', rename\)/);
  assert.match(read('./battle/on-page/page.js'), /addEventListener\('lq:language', rename,/);
  for (const file of ['./explore/page.js', './battle/on-page/page.js']) {
    const body = read(file).match(/function rename\(\) \{([\s\S]*?)\n  \}/)[1], region = { title: '종로·광화문' };
    let label;
    new Function('explore', 'region', 'say', 'placeName', 'stage', body)({ titles: { region } }, region, (text, { NAME }) => commonEn[text].replace('{NAME}', NAME), () => 'Jongno', { setAttribute: (_, value) => { label = value; } });
    assert.equal(label, 'Jongno game map', file);
  }
  for (const pack of [ui, ja, de]) assert.ok(pack['주행 조작']);
  for (const pack of [commonEn, commonJa, commonDe]) assert.ok(pack['{NAME} 게임 지도'].includes('{NAME}'));
});
