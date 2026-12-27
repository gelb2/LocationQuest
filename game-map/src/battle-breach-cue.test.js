// 정본: [수동 전술 지정 타격](../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 타격의 연출 차례. 말풍선이 뜨고 0.25초 뒤에 무전이, 다시 0.25초 뒤에 강하가 시작된다. 지면을 고르는 동안에는 안내가 서 있다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { beat } from './battle/breach.js';
import { createArgos } from './battle/argos/state.js';
import { argosCopy } from './battle/copy/argos.js';
import { speak } from './shared/copy/index.js';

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
