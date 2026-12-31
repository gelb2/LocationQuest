import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { withFrames } from '../../verification/music-player/page.mjs';
import { musicErrorRecovery, saveMapMusic, takeMapMusic } from '../../game-mode/src/ui/music-recovery.mjs';
import { musicClockStep, musicRequestFailure } from '../../verification/check-music-recovery.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

const tracks = JSON.parse(read('../../game-mode/src/ui/music-tracks.json')), filed = { title: '시험 곡', file: 'Sample', seconds: 291.2, parts: 28, gain: 1.08 };

test('음악 플레이어의 곡은 제목과 함께 사운드트랙 파일, 유튜브 영상 ID, 조각 파일 이름 중 하나를 갖는다', () => {
  for (const { title, videoId, file, audio } of tracks) {
    assert.ok(title.trim());
    assert.equal([videoId, file, audio].filter(Boolean).length, 1, title);
    if (videoId) assert.match(videoId, /^[\w-]{11}$/);
  }
  assert.equal(new Set(tracks.map(track => track.videoId ?? track.audio ?? track.file)).size, tracks.length);
  // 기본 곡은 정식 사운드트랙뿐이다. 유튜브 곡은 사용자가 주소로 더한다(사용자 지시 2026-12-27).
  assert.ok(tracks.length && tracks.every(track => track.audio));
  assert.equal(tracks[0].title, 'Concrete and Caliber');
});

test('파일 곡은 조각마다 두 형식이 있고 원본 WAV는 두지 않는다', () => {
  for (const song of tracks.filter(track => track.file)) {
    const folder = new URL(`../../game-mode/public/audio/music/${song.file}/`, import.meta.url), files = readdirSync(folder).sort();
    assert.deepEqual(files, Array.from({ length: song.parts }, (_, i) => ['m4a', 'ogg'].map(kind => String(i).padStart(2, '0') + '.' + kind)).flat());
    for (const file of files) assert.ok(statSync(new URL(file, folder)).size < 400_000, file);
  }
});

test('유튜브는 액자로만 연다: 지도와 게임 모드의 보안 정책이 스크립트를 열지 않는다', () => {
  const config = read('../../next.config.mjs'), folder = '../../game-mode/src/ui/music-player/';
  const player = [read('../../game-mode/src/ui/music-player.js'), ...readdirSync(new URL(folder, import.meta.url)).map(file => read(folder + file))].join('\n');
  assert.equal(config.match(/musicFrame,/g).length, 2);
  assert.ok(!/script-src[^"]*youtube/.test(config));
  assert.ok(!/createElement\('script'\)/.test(player));
  assert.match(player, /origin !== HOST/);
});

test('곡이 끝나면 고른 방식대로 이어 듣는다', () => {
  const source = read('../../game-mode/src/ui/music-player/values.js').match(/export const musicNext = (.*);/)[1], next = new Function('return ' + source)();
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

// 실제 플레이어의 타이머와 메시지 처리를 실행한다. 화면 요소와 유튜브 응답만 대신하고, 지금 목록에 없는 유튜브 곡을 더해 액자의 재생을 본다.
withFrames(tracks);
async function manualPlayer(t) {
  const hook = registerHooks({ resolve(id, context, next) {
    if (id === './music-player.css') return { shortCircuit: true, url: 'data:text/javascript,export {}' };
    return next(id, context);
  } });
  const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js').finally(() => hook.deregister());
  const window = new EventTarget(), frames = [];
  class Element extends EventTarget {
    children = [];
    dataset = {};
    style = { setProperty() {} };
    nodes = new Map();
    get firstElementChild() { return this.children[0]; }
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    remove() { this.removed = true; }
    setAttribute(name, value) { this[name] = value; }
    querySelector(selector) {
      if (!this.nodes.has(selector)) {
        const node = new Element();
        if (selector === '.music-times') node.append(new Element(), new Element());
        this.nodes.set(selector, node);
      }
      return this.nodes.get(selector);
    }
  }
  const document = Object.assign(new EventTarget(), { hidden: false, createElement(name) {
    const node = new Element();
    if (name === 'iframe') {
      node.commands = [];
      node.contentWindow = { postMessage: data => node.commands.push(JSON.parse(data)) };
      frames.push(node);
    }
    return node;
  } });
  const globals = { window, document, addEventListener: window.addEventListener.bind(window),
    location: { origin: 'https://example.invalid' }, localStorage: { getItem: () => null, setItem() {} } };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved = { ...song, seconds: 59.9945, playing: false };
  const { key, dock, snapshot } = mountMusicPlayer(new Element(), { collapsed: true, recoverErrors: true, recovery: saved });
  const message = (event, info) => window.dispatchEvent(Object.assign(new Event('message'), {
    source: frames.at(-1).contentWindow, origin: 'https://www.youtube.com', data: JSON.stringify({ event, info })
  }));
  key.dispatchEvent(new Event('click'));
  message('onReady');
  dock.closest = () => ({ dataset: { do: 'play' } });
  const press = () => dock.dispatchEvent(new Event('click'));
  press();
  return { saved, snapshot, frames, document, message, press, note: dock.querySelector('.music-status') };
}

test('수동 재생 19초 뒤에 온 오류 5는 재시도 안내와 위치를 남기고 다음 재생 단추를 기다린다', async t => {
  const { saved, snapshot, frames, message, press, note } = await manualPlayer(t);
  t.mock.timers.tick(6000);
  assert.equal(note.textContent, '재생을 다시 눌러 주세요');
  t.mock.timers.tick(13286);
  message('onError', 5);
  assert.equal(note.hidden, false);
  assert.equal(note.textContent, '재생을 다시 눌러 주세요');
  assert.deepEqual(snapshot(), saved);
  assert.equal(frames.length, 1);
  assert.ok(frames[0].removed);
  press();
  message('onReady');
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[1].commands.filter(c => c.func === 'seekTo').map(c => c.args), [[saved.seconds, true]]);
  assert.equal(frames[1].commands.filter(c => c.func === 'playVideo').length, 1);
});

test('일시정지와 탭 숨김은 뒤늦은 오류 5의 재생 요청과 안내를 취소한다', async t => {
  const { saved, snapshot, frames, document, message, press, note } = await manualPlayer(t);
  press();
  t.mock.timers.tick(19286);
  message('onError', 5);
  assert.equal(note.hidden, true);
  assert.deepEqual(snapshot(), saved);
  press();
  message('onReady');
  t.mock.timers.tick(6000);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  document.hidden = false;
  t.mock.timers.tick(13286);
  message('onError', 5);
  assert.equal(note.hidden, true);
  assert.deepEqual(snapshot(), saved);
  assert.equal(frames.length, 2);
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

/** 장치의 시계를 손으로 돌려 파일 곡의 예약을 본다. 음악 장치는 한 문서에 하나라 시험들도 하나를 이어 쓴다. */
const context = { sampleRate: 48000, destination: {}, devices: 0 }, heard = {};
async function fileDevice(t) {
  const sources = [], made = [], asked = [], told = [], param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  Object.assign(context, { state: 'running', currentTime: 0, addEventListener(name, run) { heard[name] = run; }, async resume() { if (!context.stuck) context.state = 'running'; }, async suspend() { context.state = 'suspended'; }, stuck: false,
    createGain: () => ({ gain: param(), connect: to => to, disconnect() {} }),
    createBufferSource() { const source = { connect: to => to, disconnect() {}, start(when, offset, length) { Object.assign(source, { when, offset, length }); }, stop(at) { source.stopped = at; } }; sources.push(source); return source; },
    createBuffer: (numberOfChannels, length, sampleRate) => { made.push(length); return { numberOfChannels, length, sampleRate, copyToChannel() {} }; },
    decodeAudioData: async () => ({ numberOfChannels: 2, length: 508800, sampleRate: 48000, getChannelData: () => new Float32Array(1) }) });
  const globals = { window: { AudioContext: function () { context.devices++; return context; }, addEventListener(name, run) { heard[name] = run; } }, document: { addEventListener(name, run) { heard[name] = run; }, createElement: () => ({ canPlayType: () => '' }) },
    fetch: async url => { asked.push(url.split('/').at(-1)); return new Response(new Uint8Array(8)); } };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => original ? Object.defineProperty(globalThis, name, original) : delete globalThis[name]);
  }
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { songFile: open } = await import('../../game-mode/src/ui/song-file.js');
  const looping = { on: true }, tell = name => () => told.push(name);
  const song = open({ again: () => looping.on, playing: tell('playing'), waiting: tell('waiting'), time: seconds => { song.at = seconds; },
    ended: tell('ended'), failed: tell('failed'), blocked: tell('blocked'), interrupted: tell('interrupted') });
  const settle = () => new Promise(done => setImmediate(done));
  /** 0.25초씩 시계와 타이머를 함께 돌린다. */
  const run = async seconds => { for (let i = 0; i < seconds * 4; i++) { if (context.state === 'running') context.currentTime += .25;
    for (const source of sources) if (!source.over && Math.min(source.when + source.length, source.stopped ?? Infinity) <= context.currentTime) { source.over = true; source.onended(); }
    t.mock.timers.tick(250); await settle(); } };
  return { song, sources, made, asked, told, looping, run, settle };
}

test('파일 곡은 두 조각까지만 걸고, 끝 조각 바로 뒤에 처음 조각을 건다', async t => {
  const { song, sources, made, asked, told, run, settle } = await fileDevice(t), part = filed.seconds / filed.parts;
  song.play(filed, filed.seconds - 5);
  await settle();
  assert.deepEqual(asked, ['27.m4a']);
  await run(1);
  assert.deepEqual(asked, ['27.m4a', '00.m4a']);
  assert.ok(Math.abs(sources[1].when - (sources[0].when + 5)) < 1e-6);
  assert.equal(sources[1].offset, .1);
  assert.equal(sources.length, 2);
  await run(5);
  assert.ok(song.at < 2, '처음으로 돌아간 위치 ' + song.at);
  assert.equal(sources.length, 3);
  assert.ok(Math.abs(sources[2].when - (sources[1].when + part)) < 1e-6);
  assert.deepEqual(told, ['playing']);
  // 조각을 푼 자리는 돌려 쓴다.
  await run(100);
  assert.ok(sources.length > 10);
  assert.ok(made.length <= 3, '만든 자리 ' + made.length);
  asked.length = 0;
  // 이미 받은 조각은 되풀이할 때 다시 받지 않는다.
  song.play(filed, filed.seconds - 5);
  await run(1);
  assert.deepEqual(asked, []);
});

test('파일 곡은 반복을 끄면 걸어 둔 처음 조각을 걷고 끝에서 한 번 알린다', async t => {
  const { song, sources, told, looping, run } = await fileDevice(t);
  song.play(filed, filed.seconds - 5);
  await run(1);
  looping.on = false;
  await run(.25);
  assert.ok(sources[1].stopped < sources[1].when);
  await run(6);
  assert.deepEqual(told, ['playing', 'ended']);
  assert.equal(sources.length, 2);
});

test('파일 곡을 멈추면 그 자리를 돌려주고 더 받지 않으며, 막힌 장치는 1초 뒤에 알린다', async t => {
  const { song, sources, asked, told, run } = await fileDevice(t);
  song.play(filed, 100);
  await run(2);
  assert.ok(Math.abs(song.halt() - 102) < .5);
  assert.ok(sources.every(source => source.stopped !== undefined));
  const count = asked.length;
  await run(20);
  assert.equal(asked.length, count);
  context.stuck = true;
  song.play(filed, 100);
  await run(1.25);
  assert.deepEqual(told, ['playing', 'blocked']);
});

test('음악 장치는 한 번만 만들고, 멈추면 쉬고 다시 틀면 깨어나며, 앱을 내리면 바로 쉰다', async t => {
  const { song, told, run, settle } = await fileDevice(t);
  song.play(filed, 100);
  await run(1);
  song.halt();
  assert.equal(context.state, 'running', '줄어드는 소리가 끝난 뒤에 쉰다');
  await run(.25);
  assert.equal(context.state, 'suspended');
  song.play(filed, 100);
  await settle();
  assert.equal(context.state, 'running');
  // 멈추자마자 다시 틀면 쉬지 않는다.
  song.halt();
  song.play(filed, 50);
  await run(1);
  assert.equal(context.state, 'running');
  song.drop();
  await run(.25);
  assert.equal(context.state, 'suspended');
  song.play({ ...filed }, 0);
  await run(1);
  assert.equal(context.state, 'running');
  heard.pagehide?.();
  assert.equal(context.state, 'suspended');
  assert.equal(context.devices, 1);
  assert.ok(!told.includes('failed'));
});
