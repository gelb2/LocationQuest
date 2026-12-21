import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { saveMapMusic, takeMapMusic } from '../../game-mode/src/ui/music-recovery.mjs';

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
  for (const invalid of [{ seconds: -1 }, { seconds: Infinity }, { playing: 'false' }, { duration: null }]) {
    saveMapMusic(state, { ...song, ...invalid });
    assert.equal(takeMapMusic(state), undefined);
  }
  storage.getItem = () => '{';
  assert.equal(takeMapMusic(state), undefined);
  storage.getItem = storage.setItem = () => { throw new Error('SecurityError'); };
  assert.doesNotThrow(() => saveMapMusic(state, song));
  assert.equal(takeMapMusic(state), undefined);
});
