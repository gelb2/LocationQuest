// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import test from 'node:test';
import { battleStorage } from '../../game-map/src/shared/storage.js';
import { journal } from '../../game-map/src/battle/argos/journal.js';
import { argosCopy } from '../../game-map/src/battle/copy/argos.js';
import { checkJournal } from './argos-journal.mjs';
import { checkLap, checkStory, pauseAndCheck, readProgress } from './argos-checkpoint.mjs';

function fixture() {
  const disk = new Map();
  const localStorage = { getItem: key => disk.get(key) ?? null, setItem: (key, value) => disk.set(key, value) };
  const records = battleStorage(localStorage);
  const window = { localStorage, __battle: { records } };
  const story = { loops: 1, early: false, pendingReturn: 0, chapters: [1, 2],
    heard: ['NEWS_INTRO_WASHINGTON'], visited: ['sillim_dong'], scanned: ['sillim_dong'] };
  const run = { count: 1, visits: { sillim_dong: 1 } };
  records.mark('lq:argos', () => JSON.stringify(story));
  records.mark('lq-battle-argos', () => JSON.stringify(run));
  records.setItem('lq:argos-operation', JSON.stringify({ plan: 'short', stops: ['sillim_dong'] }));
  let paused = false;
  const page = {
    evaluate(fn, arg) { return fn(arg, window); },
    keyboard: { press(key) { assert.equal(key, 'Escape'); paused = true; records.flush(); } },
    locator(selector) {
      assert.equal(selector, '#battle-command[data-paused]');
      return { waitFor(options) { assert.ok(paused && options.state === 'visible'); } };
    },
  };
  return { page, records, disk, story, run };
}

test('주행 도중 메모리에서 기록을 읽고 Escape로 실제 저장한 뒤 대조한다', async () => {
  const { page, disk, story } = fixture();
  assert.deepEqual(page.evaluate(readProgress).story, story);
  assert.equal(page.evaluate(readProgress, true).story, null);
  assert.equal(disk.size, 0);
  const saved = await pauseAndCheck(page);
  assert.deepEqual(saved.story, story);
  assert.equal(disk.size, 3);
});

test('메모리에만 남은 기록과 이전 장·방송·방문·스캔 누락을 거부한다', async () => {
  const { page, records, story } = fixture();
  records.flush = () => {};
  await assert.rejects(pauseAndCheck(page), /일시정지 때 저장 누락/);
  for (const key of ['chapters', 'heard', 'visited', 'scanned']) {
    assert.throws(() => checkStory(story, { ...story, [key]: [] }), /기록 소실/);
  }
});

test('복귀 전에 저장한 불완전한 회차와 재출발 후 방문 누락을 거부한다', () => {
  const { story, run } = fixture();
  const row = { loops: 1, count: 1, early: false, chapters: story.chapters, visits: run.visits, scans: story.scanned };
  checkLap(row, { story, run });
  for (const change of [{ loops: 0 }, { pendingReturn: 1 }, { early: true }, { chapters: [1] }, { scanned: [] }]) {
    assert.throws(() => checkLap(row, { story: { ...story, ...change }, run }));
  }
  for (const change of [{ count: 0 }, { visits: {} }]) {
    assert.throws(() => checkLap(row, { story, run: { ...run, ...change } }));
  }
});

test('정식 저장 후 방송 원문·채널·작전 로그를 모두 확인한다', () => {
  const { disk, records } = fixture();
  const history = journal(records);
  const first = argosCopy().radio.NEWS_INTRO_WASHINGTON;
  history.append('radio', first.channel + '\n' + first.text);
  history.append('log', '> 경로 선택: 홍대');
  history.append('talk', '[무작위 기록 // 심야]');
  history.flush();
  assert.equal(disk.size, 0);
  records.flush();
  const saved = JSON.parse(disk.get('lq:argos-journal'));
  checkJournal(saved);
  assert.throws(() => checkJournal({ ...saved, news: ['워싱턴'] }), /방송 저장 누락/);
  assert.throws(() => checkJournal({ ...saved, log: [] }), /작전 로그 저장 누락/);
});
