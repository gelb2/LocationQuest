// 정본: [수동 전술 지정 타격](../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 타격의 연출 차례. 말풍선이 뜨고 0.25초 뒤에 무전이, 다시 0.25초 뒤에 강하가 시작된다. 지면을 고르는 동안에는 안내가 서 있다.
import './shared/copy/language.fixture.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { beat } from './battle/breach.js';
import { createArgos } from './battle/argos/state.js';
import { argosCopy } from './battle/copy/argos.js';
import { strikeCopy } from './battle/copy/strike.js';
import { loadTickerCopy } from './battle/copy/ticker.js';
import { speak } from './shared/copy/index.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';

globalThis.document ??= { querySelectorAll: () => [] };
globalThis.dispatchEvent ??= () => true;
const frame = 16, step = beat * 1000;

/** 뜬 말풍선과 무전을 시각과 함께 모은다. */
function battle(heard = []) {
  const shown = [], recorded = [], data = new Map([['lq:argos', JSON.stringify({ version: 1, heard })]]);
  const say = kind => (...text) => shown.push({ kind, at: time, text: text.join(' ') });
  const view = {
    still: () => true, record(shelf, text, kept) { if (kept) recorded.pop(); recorded.push([shelf, text]); }, logOpen() {}, logLine() {}, logClose() {}, logText() {}, talkText() {}, talkSignal() {}, radioText() {},
    talkOpen: (title, line, index, total) => shown.push({ kind: 'talk', at: time, text: line.text, large: line.large, total }), talkClose: say('talk-close'), radioOpen: say('radio'), radioClose: say('radio-close'),
  };
  let time = 0;
  const argos = createArgos({ storage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem() {} }, random: () => 0, view });
  argos.step(0);
  const go = (ms, reading = false, each) => { for (const end = time + ms; time < end;) { time += frame; each?.(); argos.step(time, reading); } };
  const strike = (name, picked) => { argos.pairRadio(() => argosCopy().breach.radio[name], {}); argos.launched(() => argosCopy().breach.notes[name], picked); };
  const first = (kind, text) => shown.find(item => item.kind === kind && item.text.includes(text));
  return { argos, shown, recorded, go, strike, first, get time() { return time; } };
}
const opening = ['NEWS_INTRO_WASHINGTON', 'NEWS_INTRO_TAIPEI', 'NEWS_INTRO_MOSCOW'];
const near = (from, to) => assert.ok(to - from >= step && to - from <= step + 2 * frame, `${to - from}ms`);

test('호위전차의 무전은 말풍선이 뜬 0.25초 뒤에 나온다', () => {
  const run = battle(opening), { radio, notes } = argosCopy().breach;
  run.go(500);
  run.strike('escortDeploy');
  run.go(3000);
  near(run.first('talk', notes.escortDeploy.slice(0, 24)).at, run.first('radio', radio.escortDeploy[0][1].slice(0, 12)).at);
});

test('뉴스가 떠 있어도 0.25초를 지키고, 끊긴 뉴스는 무전이 끝난 뒤 처음부터 다시 나온다', () => {
  const run = battle(), { radio, notes } = argosCopy().breach;
  run.go(9000);
  const news = run.shown.findLast(item => item.kind === 'radio');
  assert.ok(news, '뉴스가 뜨지 않았다');
  run.strike('escortDeploy');
  run.go(60000);
  const talk = run.first('talk', notes.escortDeploy.slice(0, 24)), said = radio.escortDeploy.map(([, text]) => run.first('radio', text.slice(0, 12)));
  near(talk.at, said[0].at);
  const radios = run.shown.filter(item => item.kind === 'radio' && item.at >= said[0].at);
  assert.deepEqual(radios.slice(0, said.length + 1).map(item => item.text), [...said.map(item => item.text), news.text]);
});

test('앞 타격의 말풍선과 무전이 떠 있어도 새 타격이 바로 끼어든다', () => {
  const run = battle(opening), { turned, notes } = argosCopy().breach;
  run.strike('escortDeploy');
  run.go(1500);
  const at = run.time;
  run.argos.pairRadio(() => [turned[0]], {}, 'USA', 'KOR');
  run.argos.launched(() => notes.iffSpoof);
  run.go(1500);
  const talk = run.first('talk', notes.iffSpoof.slice(0, 24));
  assert.ok(talk.at - at <= 2 * frame);
  near(talk.at, run.shown.find(item => item.kind === 'radio' && item.at > at).at);
});

test('말풍선보다 늦게 온 반전의 첫 무전도 멈추지 않고 나온다', () => {
  for (const late of [0, 1, 400]) {
    const run = battle(opening), { turned, notes } = argosCopy().breach;
    run.argos.launched(() => notes.iffSpoof);
    if (late) run.go(late * frame);
    run.argos.pairRadio(() => [turned[0]], {}, 'USA', 'KOR');
    const asked = run.time;
    run.go(1000);
    const talk = run.first('talk', notes.iffSpoof.slice(0, 24)), heard = run.shown.find(item => item.kind === 'radio' && item.at >= asked);
    if (late < 2) near(talk.at, heard.at); else assert.ok(heard.at - asked <= 2 * frame);
  }
});

test('말풍선 문구를 지웠거나 전투를 나가도 방송이 막히지 않는다', () => {
  const run = battle(opening), { radio } = argosCopy().breach;
  run.argos.pairRadio(() => radio.escortDeploy, {});
  run.argos.launched(() => undefined);
  run.go(1000);
  assert.ok(run.first('radio', radio.escortDeploy[0][1].slice(0, 12)));
  const left = battle(opening);
  left.strike('escortDeploy');
  left.argos.hush();
  left.go(1000);
  assert.ok(left.first('radio', radio.escortDeploy[0][1].slice(0, 12)));
});

test('기록 화면을 읽는 동안에는 무전도 말풍선을 기다린다', () => {
  const run = battle(opening), { radio, notes } = argosCopy().breach;
  run.strike('escortDeploy');
  run.go(2000, true);
  assert.equal(run.first('radio', radio.escortDeploy[0][1].slice(0, 12)), undefined);
  run.go(1000);
  near(run.first('talk', notes.escortDeploy.slice(0, 24)).at, run.first('radio', radio.escortDeploy[0][1].slice(0, 12)).at);
});

test('지면을 고르는 동안 큰 글씨의 안내가 서 있고, 고르면 사라진 뒤 발동 알림과 무전이 이어진다', () => {
  const run = battle(opening), { aim, radio, notes } = argosCopy().breach;
  assert.equal(aim, '낙하지점 지정대기 - 선택 좌표 반경 소거');
  run.go(500);
  run.go(20000, false, () => run.argos.aim(true));
  const guides = run.shown.filter(item => item.text === aim);
  assert.deepEqual([guides.length, guides[0].large, guides[0].total], [1, true, 0]);
  assert.equal(run.shown.findLast(item => item.kind.startsWith('talk')), guides[0], '고르기 전에 안내가 사라졌다');
  assert.deepEqual(run.recorded.filter(([, text]) => text.includes(aim)).length, 1);
  const at = run.time;
  run.strike('rodsFromGod', true);
  run.go(3000, false, () => run.argos.aim(false));
  const closed = run.shown.find(item => item.kind === 'talk-close' && item.at >= at), talk = run.first('talk', notes.rodsFromGod.slice(0, 24));
  assert.ok(closed.at - at <= frame);
  assert.ok(talk.at - closed.at >= step - frame && talk.at - closed.at <= step + 2 * frame, String(talk.at - closed.at));
  near(talk.at, run.first('radio', radio.rodsFromGod[0][1].slice(0, 12)).at);
});

test('고르기를 취소하면 안내가 사라지고 읽던 말풍선이 이어진다', () => {
  const run = battle(opening), { aim } = argosCopy().breach;
  run.argos.notice(() => '읽던 알림');
  run.go(200);
  run.go(2000, false, () => run.argos.aim(true));
  run.go(200, false, () => run.argos.aim(false));
  const talks = run.shown.filter(item => item.kind === 'talk').map(item => item.text);
  assert.deepEqual(talks.map(text => text === aim), [false, true, false]);
  assert.equal(talks[0], talks[2]);
});

test('정밀공습의 문구는 사용자 원문 그대로이고 네 언어가 같은 칸을 채운다', () => {
  const own = strikeCopy('precisionStrike');
  assert.equal(own.aim, '소사축선 지정대기 - 선택 직선 경로 기총·로켓 소거');
  assert.equal(own.note, 'Breach — 러시아 항공우주군 성층권 무인타격단 위성관제 돌파. 대형 무인근접지원기(AS-03) 저공 소사 시퀀스 강제 승인');
  assert.deepEqual(own.radio.map(([channel, text]) => `[${channel}] ${text}`), [
    '[러시아 무인관제본부] 성층권 체공 중이던 AS-03 통제 링크가 통째로 뜯겼다! 서울 도심으로 급강하 중—회수 명령도 자폭 코드도 안 먹힌다!',
    '[현장무전] 저고도 미확인기 접근—조종석 유리도 없이 시커먼 놈에 빨간 눈알 하나만 박혀 있어! 기관포랑 로켓으로 대로 일직선을 통째로 긁고 지나간다, 전원 엄폐!',
  ]);
  assert.equal(strikeCopy('rodsFromGod').aim, ko.breach.aim, '신의 지팡이의 안내는 그대로다');
  for (const [tongue, { breach }] of Object.entries({ ko, en, ja, de })) {
    const aim = breach.aims.precisionStrike, note = breach.notes.precisionStrike, radio = breach.radio.precisionStrike;
    assert.ok(aim && aim !== breach.aim && note.startsWith('Breach — ') && note.includes('AS-03'), tongue);
    assert.equal(radio.length, 2);
    if (tongue !== 'ko') assert.doesNotMatch(aim + note + radio.flat().join(''), /[가-힣]/, tongue);
  }
});

test('정밀공습의 안내, 알림, 무전은 운영 화면에서 고치고 지울 수 있다', async t => {
  const send = talks => loadTickerCopy(undefined, { fetch: async () => ({ ok: true, json: async () => ({ v: 1, revision: 1, items: [], talks }) }) });
  t.after(() => send([]));
  const row = (slot, blocks) => ({ id: 'talk.' + slot, slot, blocks }), line = text => [{ kind: 'line', text: { ko: text } }];
  await send([row('aim_precisionStrike', line('고친 안내')), row('note_precisionStrike', line('고친 알림')), row('strike_precisionStrike', [{ kind: 'radio', text: { ko: '고친 무전' }, label: { ko: '채널' } }])]);
  assert.deepEqual(strikeCopy('precisionStrike'), { aim: '고친 안내', note: '고친 알림', radio: [['채널', '고친 무전']] });
  assert.equal(strikeCopy('rodsFromGod').aim, ko.breach.aim);
  await send(['aim_precisionStrike', 'note_precisionStrike', 'strike_precisionStrike'].map(slot => ({ id: 'talk.' + slot, slot, off: true })));
  assert.deepEqual(strikeCopy('precisionStrike'), { aim: '', note: '', radio: [] });
});

test('정밀공습은 안내를 거두고 알림을 띄운 0.25초 뒤에 두 무전을 차례로 한 번씩 낸다', () => {
  const run = battle(opening), { aim, note, radio } = strikeCopy('precisionStrike');
  run.go(500);
  run.go(4000, false, () => run.argos.aim(true, 'precisionStrike'));
  assert.equal(run.shown.filter(item => item.text === aim).length, 1);
  run.argos.pairRadio(() => strikeCopy('precisionStrike').radio, {});
  run.argos.launched(() => strikeCopy('precisionStrike').note, true);
  run.go(60000, false, () => run.argos.aim(false));
  const talk = run.first('talk', note.slice(0, 20)), said = radio.map(([, text]) => run.shown.filter(item => item.kind === 'radio' && item.text.includes(text.slice(0, 12))));
  assert.deepEqual(said.map(list => list.length), [1, 1]);
  near(talk.at, said[0][0].at);
  assert.ok(said[1][0].at > said[0][0].at);
});

test('조준하던 타격을 바꾸면 안내도 그 타격의 것으로 바뀐다', () => {
  const run = battle(opening), rods = argosCopy().breach.aim, { aim } = strikeCopy('precisionStrike');
  run.go(500);
  run.go(1000, false, () => run.argos.aim(true, 'rodsFromGod'));
  run.go(1000, false, () => run.argos.aim(true, 'precisionStrike'));
  const at = run.time;
  run.go(1000, false, () => run.argos.aim(false));
  assert.deepEqual(run.shown.filter(item => item.kind === 'talk' && [rods, aim].includes(item.text)).map(item => item.text), [rods, aim]);
  assert.ok(run.shown.some(item => item.kind === 'talk-close' && item.at >= at));
});

test('안내가 떠 있는 채로 언어를 바꾸면 새 언어로 이어지고 여전히 서 있다', async t => {
  t.after(() => speak('ko'));
  const run = battle(opening), on = () => run.argos.aim(true);
  run.go(200, false, on);
  await speak('en'); run.argos.retell();
  run.go(8000, false, on);
  const last = run.shown.findLast(item => item.kind.startsWith('talk'));
  assert.deepEqual([last.text, last.large], [argosCopy().breach.aim, true]);
  assert.match(last.text, /impact point/);
});
