import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { musicErrorRecovery, saveMapMusic, takeMapMusic } from '../../game-mode/src/ui/music-recovery.mjs';
import { musicClockStep, musicRequestFailure } from '../../verification/check-music-recovery.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('음악 플레이어의 곡은 제목과 유튜브 영상 ID를 갖는다', () => {
  const tracks = JSON.parse(read('../../game-mode/src/ui/music-tracks.json'));
  assert.ok(tracks.length >= 2);
  for (const { title, videoId } of tracks) { assert.ok(title.trim()); assert.match(videoId, /^[\w-]{11}$/); }
  assert.equal(new Set(tracks.map(track => track.videoId)).size, tracks.length);
});

test('유튜브는 액자로만 연다: 지도와 게임 모드의 보안 정책이 스크립트를 열지 않는다', () => {
  const config = read('../../next.config.mjs'), player = read('../../game-mode/src/ui/music-player.js');
  assert.equal(config.match(/musicFrame,/g).length, 2);
  assert.ok(!/script-src[^"]*youtube/.test(config));
  assert.ok(!/createElement\('script'\)/.test(player));
  assert.match(player, /origin !== HOST/);
});

test('곡이 끝나면 고른 방식대로 이어 듣는다', () => {
  const source = read('../../game-mode/src/ui/music-player.js').match(/export const musicNext = (.*);/)[1], next = new Function('return ' + source)();
  assert.deepEqual([next('all', 0, 2), next('all', 1, 2)], [1, 0]);
  assert.deepEqual([next('one', 0, 2), next('one', 1, 2)], [0, 1]);
  assert.deepEqual([next('once', 0, 2), next('once', 1, 2)], [1, -1]);
});

const state = { mapRecovery: { clock: 14 }, argosOperation: { fresh: false } };
const song = { videoId: 'tDetWO0yhhQ', seconds: 42.375, playing: true, live: false, duration: 292 };

function tab(t) {
  const items = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const storage = {
    setItem: (key, value) => items.set(key, value),
    getItem: key => items.get(key),
    removeItem: key => items.delete(key)
  };
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: storage });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
  });
  return storage;
}

test('지도 자동 복구는 재생하거나 멈췄던 곡과 위치를 한 번만 읽고 지도의 복구 자료는 보존한다', t => {
  tab(t);
  const before = structuredClone(state);
  for (const playing of [true, false]) {
    const music = { ...song, playing };
    saveMapMusic(state, music);
    assert.deepEqual(takeMapMusic(state), music);
    assert.equal(takeMapMusic(state), undefined);
  }
  assert.deepEqual(state, before);
});

test('보통 새로고침과 음악을 켜지 않은 지도에서는 이어 듣지 않는다', t => {
  tab(t);
  saveMapMusic(null, song);
  assert.equal(takeMapMusic(state), undefined);
  saveMapMusic(state, song);
  assert.equal(takeMapMusic({}), undefined);
  assert.equal(takeMapMusic(state), undefined);
  saveMapMusic(state, undefined);
  assert.equal(takeMapMusic(state), undefined);
});

test('저장값이 깨지거나 탭의 저장소를 열 수 없어도 지도를 시작한다', t => {
  const storage = tab(t);
  for (const invalid of [{ seconds: -1 }, { seconds: Infinity }, { playing: 'false' }, { duration: null }, { recovering: 'false' }]) {
    saveMapMusic(state, { ...song, ...invalid });
    assert.equal(takeMapMusic(state), undefined);
  }
  storage.getItem = () => '{';
  assert.equal(takeMapMusic(state), undefined);
  storage.getItem = storage.setItem = () => { throw new Error('SecurityError'); };
  assert.doesNotThrow(() => saveMapMusic(state, song));
  assert.equal(takeMapMusic(state), undefined);
});

test('같은 곡이 실제로 이어진 뒤에는 다음 오류 5도 복구한다', () => {
  const recovery = musicErrorRecovery();
  for (let episode = 0; episode < 5; episode++) {
    assert.equal(recovery.begin(episode % 2 ? '5' : 5), true);
    const start = 42 + episode * 40;
    for (let i = 0; i <= 40; i++) {
      recovery.progress(start + i, (start + i) * 1000);
      if (i < 5) assert.equal(recovery.begin(5), false);
    }
    assert.equal(recovery.pending, false);
  }
});

test('같은 위치, 위치 점프, 메시지 폭주와 오래된 시각만으로는 복구를 반복하지 않는다', () => {
  const recovery = musicErrorRecovery();
  for (const code of [undefined, null, 2, 100, 101, 150, '05', [5]]) assert.equal(recovery.begin(code), false);
  assert.equal(recovery.begin(5), true);
  for (let i = 0; i < 100; i++) {
    recovery.progress(42, i * 1000);
    assert.equal(recovery.begin(5), false);
  }
  for (const [position, ms] of [[0, 100000], [42, 101000], [80, 102000], [86, 108000], [85, 109000]]) {
    recovery.progress(position, ms);
    assert.equal(recovery.begin(5), false);
  }
  for (let i = 1; i <= 100; i++) recovery.progress(85 + i / 10, 109000 + i);
  assert.equal(recovery.begin(5), false);
});

test('위치 이동과 재생 제한 전후의 짧은 진행을 합산하지 않는다', () => {
  const recovery = musicErrorRecovery();
  recovery.begin(5);
  for (let i = 0; i <= 4; i++) recovery.progress(42 + i, i * 1000);
  recovery.interrupt();
  for (let i = 0; i <= 4; i++) recovery.progress(46 + i, 4000 + i * 1000);
  assert.equal(recovery.begin(5), false);
  recovery.reset();
  assert.equal(recovery.begin(5), true);
});

test('짧은 간격의 응답에서 오차가 쌓여도 정상 속도로 진행한 경우에만 복구를 허용한다', () => {
  for (const rate of [.25, 1, 4]) {
    const recovery = musicErrorRecovery(true);
    for (let i = 0; i <= 400; i++) recovery.progress(42 + i * .05 * rate, i * 50);
    assert.equal(recovery.begin(5), rate === 1);
  }
});

test('지도 재로드는 진행을 기다리던 상태를 보존하고 이전 버전의 저장값도 받는다', t => {
  tab(t);
  saveMapMusic(state, { ...song, recovering: true });
  const saved = takeMapMusic(state);
  const recovery = musicErrorRecovery(saved.recovering);
  assert.equal(recovery.begin(5), false);
  for (let i = 0; i <= 6; i++) recovery.progress(saved.seconds + i, 1000 * i);
  assert.equal(recovery.begin(5), true);
  saveMapMusic(state, song);
  assert.equal(musicErrorRecovery(takeMapMusic(state).recovering).begin(5), true);
});

function sample(ms, seconds, mediaTime = seconds) {
  return {
    t: ms, ms, document: 1, frames: 1, ends: 0,
    music: { playing: true, machinery: true, iframe: true, generation: 1,
      player: { seconds, duration: 292, measuredAt: ms, state: 1, muted: false } },
    media: { seconds: mediaTime, duration: 292, paused: false, muted: false, ready: 4, rate: 1 }
  };
}

test('실곡 검사는 곡과 미디어 시각이 모두 증가한 구간만 진행으로 센다', () => {
  const start = sample(0, 42);
  assert.equal(musicClockStep(start, sample(1000, 43)), 'advanced');
  assert.equal(musicClockStep(start, sample(1000, 42, 43)), 'still');
  assert.equal(musicClockStep(start, sample(1000, 43, 42)), 'still');
  assert.equal(musicClockStep(start, sample(1000, 43, 78)), 'jump');
  assert.equal(musicClockStep(start, sample(1000, 80)), 'jump');
  assert.equal(musicClockStep(start, sample(5000, 47)), 'unmeasured');
  assert.equal(musicClockStep(start, { ...sample(1000, 43), media: null }), 'unmeasured');
  assert.equal(musicClockStep(start, { ...sample(1000, 43), frames: 2 }), 'duplicate');
  assert.equal(musicClockStep(start, { ...sample(1000, 43), document: 2 }), 'transition');
  const fresh = sample(1000, 43);
  fresh.music.generation++;
  assert.equal(musicClockStep(start, fresh), 'transition');
});

test('실곡 검사에서 완료되지 않은 요청은 원문을 버리고 확인한 실패 유형만 기록한다', () => {
  assert.equal(musicRequestFailure('net::ERR_ABORTED'), 'cancelled-or-aborted');
  assert.equal(musicRequestFailure('Load cancelled'), 'cancelled-or-aborted');
  assert.equal(musicRequestFailure('net::ERR_TIMED_OUT'), 'timeout');
  assert.equal(musicRequestFailure('Load failed'), 'unknown');
  assert.equal(musicRequestFailure(), 'unknown');
});

test('실곡 검사는 곡 끝에서 종료 알림과 함께 돌아갈 때만 한 곡 반복으로 센다', () => {
  const after = { ...sample(1000, .5), ends: 1 };
  assert.equal(musicClockStep(sample(0, 291.5), after), 'repeat');
  assert.equal(musicClockStep(sample(0, 291.5), sample(1000, .5)), 'rewind');
  assert.equal(musicClockStep(sample(0, 42), after), 'rewind');
  assert.equal(musicClockStep(sample(0, 291.5, 42), after), 'rewind');
});
