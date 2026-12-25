// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

function parameter() {
  return {
    value: 1,
    cancelScheduledValues() {},
    setValueAtTime(value) { this.value = value; },
    setTargetAtTime(value) { this.value = value; },
    exponentialRampToValueAtTime(value) { this.value = value; },
    linearRampToValueAtTime(value, at) { this.value = value; this.until = at; },
  };
}

function node() {
  return {
    gain: parameter(), frequency: parameter(), Q: parameter(), playbackRate: parameter(),
    stopped: 0, disconnected: 0,
    connect(to) { return to; }, disconnect() { this.disconnected++; }, start() {}, stop() { this.stopped++; },
  };
}

// 실제 합성 주행음과 전환 코드를 쓴다. 소리 출력과 타이머는 가상 시간으로 관찰한다.
let serial = 0;
async function setup(t) {
  const window = new EventTarget(), document = Object.assign(new EventTarget(), { hidden: false });
  for (const [key, value] of Object.entries({ window, document, location: { origin: 'https://example.invalid' } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  t.mock.method(SoundLibrary.prototype, 'loadManifest', async () => {});
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === '../compat/three.js' && context.parentURL?.endsWith('/audio/synth.js'))
        return { shortCircuit: true, url: 'data:text/javascript,export {}' };
      return next(id, context);
    },
  });
  const { audio } = await import('../../game-mode/src/audio/index.js?run=' + ++serial).finally(() => hook.deregister());
  const timers = new Map(), loops = [], played = [], plays = [];
  let ms = 0, nextId = 0, releases = 0;
  const ctx = Object.assign(new EventTarget(), {
    currentTime: 0, state: 'running', createBufferSource: node, createGain: node, createBiquadFilter: node,
    createWaveShaper: node, destination: node(),
    createDynamicsCompressor: () => Object.assign(node(), Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map(key => [key, {}]))),
    suspend() { this.state = 'suspended'; }, resume() { this.state = 'running'; },
  });
  Object.assign(audio, {
    ctx, master: node(), outlet: node(), blast: { outlet: node(), input: node() }, mainGunOutlet: node(),
    blastToEffects: node(), musicBus: node(),
  });
  Object.assign(audio.lib, {
    has: () => true,
    // 소리가 시작되면 재생원을 `hold`에 적는 것까지 소리 모음과 같다.
    play(name, options) { played.push(name); plays.push({ name, ...options }); if (options?.hold) options.hold.src = {}; return true; },
    stopEffects() { releases++; },
    loop(name, options) {
      const handle = {
        name, as: options?.as, stops: [], set(level) { this.level = level; }, place(at) { this.at = { ...at }; }, stop(seconds) { this.stops.push(seconds); },
      };
      loops.push(handle);
      return handle;
    },
  });
  t.mock.method(globalThis, 'setTimeout', (fn, delay) => {
    timers.set(++nextId, { fn, at: ms + delay });
    return nextId;
  });
  t.mock.method(globalThis, 'clearTimeout', id => timers.delete(id));
  t.mock.method(performance, 'now', () => ms);
  function advance(until) {
    if (ctx.state === 'running') ctx.currentTime += (until - ms) / 1000;
    ms = until;
  }
  function tick(elapsed) {
    const until = ms + elapsed;
    while (timers.size) {
      const [id, timer] = [...timers].sort(([, a], [, b]) => a.at - b.at)[0];
      if (timer.at > until) break;
      advance(timer.at);
      timers.delete(id);
      timer.fn();
    }
    advance(until);
  }
  function hidden(value) {
    document.hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  }
  const active = () => loops.filter(loop => !loop.stops.length);
  return { audio, window, ctx, tick, timers, loops, played, plays, hidden, active, releases: () => releases, scheduled: () => nextId };
}

test('복귀 뒤 늦게 준비된 주행음만 채우고 이미 재생 중인 층은 유지한다', async t => {
  const { audio, loops, active, hidden } = await setup(t);
  audio.ensureDriveAudio();
  hidden(true);
  const ready = new Set(['Drive_slow']);
  const loop = audio.lib.loop;
  audio.lib.has = name => ready.has(name);
  audio.lib.loop = name => ready.has(name) ? loop(name) : null;
  hidden(false);
  audio.updateDriveAudio(2, 2, false);
  const slow = audio.fileDrive.slow;
  assert.deepEqual(active().map(handle => handle.name), ['Drive_slow']);
  ready.add('Drive_fast');
  audio.updateDriveAudio(7, 7, false);
  assert.equal(audio.fileDrive.fast?.level, 1);
  ready.add('Drive_pivot');
  audio.ensureDriveAudio();
  audio.updateDriveAudio(4, -4, true);
  assert.equal(audio.fileDrive.slow, slow);
  assert.equal(audio.fileDrive.pivot?.level, 1);
  assert.equal(loops.length, 6);
});

test('장치 중단 시 연사와 이동 예약을 버리고 다음 입력에서 음악을 유지한 채 주행을 잇는다', async t => {
  const { audio, ctx, window, timers, tick, active, played } = await setup(t);
  audio.musicBus = null;
  window.dispatchEvent(new Event('pointerdown'));
  const music = audio.fileBgm = node();
  audio.ensureDriveAudio();
  audio.playBurst('CramFire');
  tick(139);
  ctx.state = 'interrupted';
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(timers.size, 0);
  assert.deepEqual(active(), []);
  tick(500);
  assert.deepEqual(played, ['CramFire_start']);
  window.dispatchEvent(new Event('keydown'));
  assert.equal(ctx.state, 'running');
  audio.updateDriveAudio(5, 5, false);
  assert.equal(active().length, 3);
  assert.equal(audio.fileBgm, music);
  assert.equal(music.stopped, 0);
});

test('첫 재개 요청 뒤에도 중단 상태면 다음 입력에서 재시도하고 늦은 상태 알림은 새 소리를 끊지 않는다', async t => {
  const { audio, ctx, window, active, releases } = await setup(t);
  audio.musicBus = null;
  window.dispatchEvent(new Event('pointerdown'));
  let attempts = 0;
  ctx.resume = () => { if (++attempts === 2) ctx.state = 'running'; };
  ctx.state = 'interrupted';
  ctx.dispatchEvent(new Event('statechange'));
  window.dispatchEvent(new Event('keydown'));
  assert.equal(ctx.state, 'interrupted');
  window.dispatchEvent(new Event('pointerdown'));
  assert.equal(ctx.state, 'running');
  audio.ensureDriveAudio();
  ctx.dispatchEvent(new Event('statechange'));
  assert.equal(attempts, 2);
  assert.equal(releases(), 1);
  assert.equal(active().length, 3);
});

test('멈춘 장치에서 합성·반복·충돌음을 예약하지 않고 첫 정상 재생을 막지 않는다', async t => {
  const { audio, ctx, active, timers, played } = await setup(t);
  const synth = t.mock.method(Object.getPrototypeOf(Object.getPrototypeOf(audio)), 'playGatlingShot', () => {});
  const play = audio.lib.play;
  audio.lib.play = name => name !== 'GatlingShot' && play(name);
  const pass = {};
  for (const state of ['suspended', 'interrupted']) {
    ctx.state = state;
    audio.playGatlingShot();
    audio.playBurst('CramFire');
    audio.playJetPass(pass, 1.3);
    audio.playBulletHit('metal');
    audio.playCasingDrop(false);
  }
  assert.equal(synth.mock.callCount(), 0);
  assert.equal(pass.over, undefined);
  assert.deepEqual(active(), []);
  assert.equal(timers.size, 0);
  assert.deepEqual(played, []);
  ctx.state = 'running';
  audio.playGatlingShot();
  audio.playJetPass(pass, 1.3);
  audio.playBulletHit('metal');
  audio.playCasingDrop(false);
  assert.equal(synth.mock.callCount(), 1);
  assert.deepEqual(played, ['JetFlyby', 'BulletHit_metal', 'CasingDrop_small']);
});

test('같은 접근음과 연사음은 매번 예약하지 않고 마지막 요청부터 250ms와 350ms 뒤에 끝낸다', async t => {
  const { audio, tick, active, timers, scheduled, played } = await setup(t);
  const pass = {};
  for (let i = 0; i < 6; i++) {
    if (i) tick(20);
    audio.playJetPass(pass, 3);
    audio.playBurst('CramFire');
  }
  assert.equal(scheduled(), 3);
  tick(249);
  assert.equal(active().length, 2);
  tick(1);
  assert.equal(pass.loop, null);
  tick(99);
  assert.equal(active().length, 1);
  tick(1);
  assert.deepEqual(active(), []);
  assert.equal(timers.size, 0);
  assert.deepEqual(played, ['CramFire_start', 'CramFire_end']);
});

test('숨기기 전 예약의 늦은 알림이 복귀 후 새 연사와 접근음을 끊지 않는다', async t => {
  const { audio, tick, timers, hidden, active, played } = await setup(t);
  const pass = {};
  audio.playJetPass(pass, 3);
  audio.playBurst('CramFire');
  const late = [...timers.values()];
  hidden(true);
  tick(500);
  hidden(false);
  audio.playJetPass(pass, 3);
  audio.playBurst('CramFire');
  for (const { fn } of late) fn();
  tick(140);
  assert.deepEqual(played, ['CramFire_start', 'CramFire_start']);
  assert.deepEqual(active().map(handle => handle.name), ['JetApproach_loop', 'CramFire_loop']);
});

test('탄피 시각을 재사용해도 400ms에 네 번째부터만 무더기 소리를 내고 900ms 뒤에 다시 허용한다', async t => {
  const { audio, tick, played } = await setup(t);
  const history = audio._casings;
  audio.playCasingDrop(false);
  for (let i = 0; i < 5; i++) { tick(100); audio.playCasingDrop(false); }
  assert.equal(audio._casings, history);
  assert.equal(history.length, 4);
  assert.deepEqual(played, ['CasingDrop_small', 'CasingDrop_small', 'CasingPile']);
  tick(300);
  for (let i = 0; i < 4; i++) { tick(100); audio.playCasingDrop(false); }
  assert.deepEqual(played, ['CasingDrop_small', 'CasingDrop_small', 'CasingPile', 'CasingPile']);
});

test('전투를 나가면 시작 전인 반복음과 끝소리를 취소하고 다시 들어와도 이전 예약이 울리지 않는다', async t => {
  const { audio, tick, timers, played, active, releases } = await setup(t);
  audio.playBurst('CramFire');
  tick(139);
  audio.fadeMode(false, 0);
  assert.equal(timers.size, 0);
  assert.equal(releases(), 1);
  audio.fadeMode(true, 0);
  tick(2000);
  assert.deepEqual(played, ['CramFire_start']);
  assert.deepEqual(active(), []);
  audio.playBurst('CramFire');
  tick(140);
  assert.deepEqual(active().map(loop => loop.name), ['CramFire_loop']);
  tick(210);
  assert.deepEqual(active(), []);
  assert.deepEqual(played, ['CramFire_start', 'CramFire_start', 'CramFire_end']);
});

test('탐색과 전투를 열 번 오가도 재생하던 음악과 음량은 유지하고 반복음과 예약은 쌓이지 않는다', async t => {
  const { audio, ctx, tick, timers, active, releases, played } = await setup(t);
  audio.lib.defs.set('LoFiBGM', {});
  assert.equal(audio.toggleLoFiBGM('new'), true);
  const bgm = audio.fileBgm, volume = audio.musicBus.gain.value;
  audio.ensureDriveAudio();
  for (let i = 0; i < 10; ++i) {
    audio.fadeMode(true, .3);
    audio.updateDriveAudio(7, 7, false);
    audio.playBurst('KashtanFire');
    const pass = {};
    audio.playJetPass(pass, 3, null);
    tick(145);
    assert.equal(active().length, 6);
    assert.equal(audio.outlet.gain.value, .18);
    assert.equal(audio.mainGunOutlet.gain.value, .94);
    const before = ctx.currentTime;
    audio.fadeMode(false, 1.05);
    assert.equal(audio.outlet.gain.until, ctx.currentTime + 1.05);
    assert.equal(audio.mainGunOutlet.gain.until, ctx.currentTime + 1.05);
    tick(1049);
    assert.equal(releases(), i);
    tick(1);
    assert.equal(releases(), i + 1);
    assert.equal(timers.size, 0);
    assert.deepEqual(active(), [bgm]);
    assert.ok(!pass.loop);
    assert.equal(audio.musicBus.gain.value, volume);
    assert.equal(audio.ctx, ctx);
    assert.ok(Math.abs(ctx.currentTime - before - 1.05) < 1e-9);
    audio.updateDriveAudio(7, 7, false);
    audio.playJetPass({}, 3, null);
    audio.playBurst('CramFire');
    assert.equal(timers.size, 0);
    assert.deepEqual(active(), [bgm]);
  }
  assert.deepEqual(played, Array(10).fill('KashtanFire_start'));
});

test('화면을 열 번 숨겼다 돌아와도 이전 접근음이나 끝소리를 내지 않고 같은 장치에서 주행을 잇는다', async t => {
  const { audio, ctx, tick, timers, loops, active, played, hidden } = await setup(t);
  audio.ensureDriveAudio();
  for (let i = 0; i < 10; i++) {
    audio.updateDriveAudio(4, 4, false);
    assert.equal(active().length, 3);
    audio.playJetPass({}, 2.5, null);
    audio.playBurst('CramFire');
    tick(150);
    assert.equal(active().length, 5);
    hidden(true);
    assert.equal(ctx.state, 'suspended');
    assert.equal(timers.size, 0);
    assert.deepEqual(active(), []);
    audio.updateDriveAudio(4, 4, false);
    audio.playBurst('KashtanFire');
    audio.playJetPass({}, 2.5, null);
    tick(3000);
    assert.equal(ctx.state, 'suspended');
    assert.deepEqual(active(), []);
    hidden(false);
    assert.equal(ctx.state, 'running');
    assert.equal(audio.ctx, ctx);
  }
  assert.equal(loops.every(loop => loop.stops.length <= 1 && (!loop.stops.length || loop.stops[0] === 0)), true);
  assert.deepEqual(played, Array(10).fill('CramFire_start'));
});

test('합성 주행음을 파일로 바꾸거나 전투를 닫으면 재생원과 연결을 한 번씩 정리한다', async t => {
  const { audio, active } = await setup(t);
  audio.lib.has = () => false;
  audio.ensureDriveAudio();
  const first = audio.driveNodes;
  assert.ok(first);
  audio.fadeMode(false, 0);
  audio.fadeMode(false, 0);
  function detached(nodes) {
    assert.equal(nodes.engSrc.stopped, 1);
    assert.equal(nodes.trkSrc.stopped, 1);
    for (const node of Object.values(nodes)) assert.equal(node.disconnected, 1);
    assert.equal(audio.driveNodes, null);
  }
  detached(first);
  audio.fadeMode(true, 0);
  audio.updateDriveAudio(5, 5, false);
  const second = audio.driveNodes;
  assert.ok(second && second !== first);
  audio.lib.has = () => true;
  audio.updateDriveAudio(5, 5, false);
  detached(second);
  assert.equal(active().length, 3);
});

test('시연 중 페이지를 떠나면 예약을 비우고 뒤로 돌아와도 시연을 다시 시작하지 않는다', async t => {
  const { audio, window, tick, timers, active, played } = await setup(t);
  audio.burstDemo('KashtanFire');
  audio.driveDemo('Drive_fast');
  audio.jetDemo();
  tick(200);
  const before = [...played];
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(timers.size, 0);
  assert.deepEqual(active(), []);
  tick(6000);
  window.dispatchEvent(new Event('pageshow'));
  audio.updateDriveAudio(0, 0, false);
  assert.deepEqual(played, before);
  assert.deepEqual(active(), []);
});

test('음량이 줄어드는 중에 전투로 바로 돌아와도 이전 종료 예약이 새 주행음을 끊지 않는다', async t => {
  const { audio, tick, active, timers } = await setup(t);
  audio.ensureDriveAudio();
  audio.fadeMode(false, 1.05);
  tick(200);
  audio.fadeMode(true, .3);
  audio.updateDriveAudio(4, 4, false);
  tick(2000);
  assert.equal(active().length, 3);
  assert.equal(timers.size, 0);
  assert.equal(audio.outlet.gain.value, .18);
  assert.equal(audio.mainGunOutlet.gain.value, .94);
});

test('전환 도중 화면을 숨기면 남은 예약과 효과음만 즉시 정리한다', async t => {
  const { audio, hidden, ctx, tick, timers, active, played, releases } = await setup(t);
  audio.lib.defs.set('LoFiBGM', {});
  audio.toggleLoFiBGM('new');
  const music = audio.fileBgm;
  audio.playBurst('CramFire');
  audio.ensureDriveAudio();
  audio.fadeMode(false, .3);
  tick(70);
  hidden(true);
  assert.equal(releases(), 1);
  assert.equal(timers.size, 0);
  assert.deepEqual(active(), [music]);
  tick(3000);
  hidden(false);
  assert.equal(ctx.state, 'running');
  assert.deepEqual(played, ['CramFire_start']);
  assert.deepEqual(active(), [music]);
});

test('일반 재생 때는 기체가 사라진 뒤 250ms에 접근음을 멈추고 350ms에 연사 끝소리를 낸다', async t => {
  const { audio, tick, active, timers, played } = await setup(t);
  const pass = {};
  audio.playJetPass(pass, 2.9);
  audio.playBurst('CramFire');
  tick(140);
  assert.equal(active().length, 2);
  tick(109);
  assert.ok(pass.loop);
  tick(1);
  assert.ok(!pass.loop);
  assert.equal(active().length, 1);
  tick(99);
  assert.deepEqual(played, ['CramFire_start']);
  tick(1);
  assert.deepEqual(played, ['CramFire_start', 'CramFire_end']);
  assert.equal(timers.size, 0);
  assert.deepEqual(active(), []);
});

test('아직 주행음을 요청하지 않은 자동 조종은 모드를 바꾸거나 복귀해도 새 반복음을 만들지 않는다', async t => {
  const { audio, tick, loops, hidden } = await setup(t);
  for (let i = 0; i < 10; i++) {
    audio.updateDriveAudio(5, 5, false);
    hidden(true); hidden(false);
    audio.fadeMode(false, .3);
    tick(300);
    audio.fadeMode(true, .3);
  }
  assert.equal(loops.length, 0);
});

test('화면을 숨길 때 이미 페이드 중인 접근음과 연사음, 시작 예정인 짧은 소리까지 끊는다', async t => {
  const { audio, ctx, tick, hidden } = await setup(t);
  const sources = [];
  ctx.createBufferSource = () => {
    const source = Object.assign(new EventTarget(), node());
    sources.push(source);
    return source;
  };
  audio.lib = new SoundLibrary(audio);
  for (const name of ['CramFire_start', 'CramFire_loop', 'CramFire_end', 'JetApproach_loop', 'ShellWhoosh', 'LoFiBGM']) {
    audio.lib.defs.set(name, { gain: 1, maxVoices: 6 });
    audio.lib.buffers.set(name, [{ duration: 3 }]);
  }
  audio.lib.buffers.set('JetAway', [{ duration: 2 }]);
  audio.toggleLoFiBGM('new');
  audio.playBurst('CramFire');
  audio.playJetPass({}, 3);
  tick(350);
  audio.playShellWhoosh(.08);
  const [music, ...effects] = sources;
  assert.equal(effects.length, 5);
  assert.equal(effects.filter(source => source.loop && source.stopped).length, 2);
  hidden(true);
  assert.equal(music.disconnected, 0);
  assert.equal(audio.lib.voices.size, 0);
  assert.deepEqual(effects.map(source => source.disconnected), [1, 1, 1, 1, 1]);
  const before = ctx.currentTime;
  tick(3000);
  assert.equal(ctx.currentTime, before);
  hidden(false);
  tick(1000);
  assert.equal(ctx.currentTime, before + 1);
  assert.equal(audio.fileBgm.src, music);
  assert.equal(music.stopped, 0);
});

test('음악을 틀거나 멈춰도 전투 효과음의 크기가 그대로다', async t => {
  const { audio, window, tick, hidden } = await setup(t);
  const playing = detail => window.dispatchEvent(new CustomEvent('lq:music-playing', { detail }));
  const levels = () => [audio.outlet.gain.value, audio.mainGunOutlet.gain.value];
  audio._applyMix();
  for (const on of [true, false, true]) { playing(on); assert.deepEqual(levels(), [.18, .94]); }
  audio.fadeMode(false, .3);
  tick(300);
  assert.deepEqual(levels(), [0, 0]);
  hidden(true); hidden(false);
  audio.fadeMode(true, .3);
  assert.deepEqual(levels(), [.18, .94]);
  assert.equal(audio.mix.music, .8);
  assert.equal(audio.mix.sfx, 1);
});

test('합성 음악은 화면이 숨거나 오디오 장치가 중단되면 다음 음을 기다리고 복귀한 시각부터 잇는다', async t => {
  const { audio, ctx, hidden, tick } = await setup(t);
  const notes = [];
  let beat;
  t.mock.method(globalThis, 'setInterval', (fn, delay) => {
    assert.equal(delay, 197);
    assert.equal(beat, undefined);
    beat = fn;
    return 1;
  });
  t.mock.method(globalThis, 'clearInterval', () => { beat = undefined; });
  t.mock.method(Math, 'random', () => .8);
  ctx.createBufferSource = ctx.createOscillator = () => ({
    ...node(), detune: parameter(), start(at) { notes.push(at); },
  });
  assert.equal(audio.toggleLoFiBGM('orig'), true);
  const volume = audio.musicBus.gain.value;
  beat(); beat(); beat();
  assert.equal(audio.bgmStep, 4);
  const first = notes.length;
  hidden(true);
  for (let i = 0; i < 10; i++) beat();
  assert.equal(audio.bgmStep, 4);
  assert.equal(notes.length, first);
  hidden(false);
  tick(197);
  beat();
  assert.equal(audio.bgmStep, 5);
  assert.deepEqual(notes.slice(first), [.197]);
  beat(); beat();
  ctx.state = 'interrupted';
  for (let i = 0; i < 10; i++) beat();
  assert.equal(audio.bgmStep, 7);
  assert.equal(notes.length, first + 1);
  ctx.state = 'running';
  tick(197);
  beat();
  assert.equal(audio.bgmStep, 8);
  assert.deepEqual(notes.slice(first), [.197, .394]);
  assert.equal(audio.bgmOn, true);
  assert.equal(audio.musicBus.gain.value, volume);
  assert.equal(audio.toggleLoFiBGM('orig'), false);
  assert.equal(beat, undefined);
});

test('연사 반복음의 자리가 없으면 다음 발에서 다시 걸고, 걸린 뒤에는 더 걸지 않는다', async t => {
  const { audio, tick, active, loops } = await setup(t);
  const { loop } = audio.lib;
  let full = true, asked = 0;
  audio.lib.loop = (...args) => { asked++; return full ? null : loop(...args); };
  for (let ms = 0; ms < 600; ms += 60) { audio.playCramFire(); tick(60); }
  assert.deepEqual(active(), []);
  full = false;
  for (let ms = 0; ms < 600; ms += 60) { audio.playCramFire(); tick(60); }
  assert.deepEqual(active().map(each => each.name), ['CramFire_loop']);
  assert.equal(loops.length, 1);
  assert.ok(asked < 12, '0.14초 전과 걸린 뒤에는 묻지 않는다: ' + asked);
  tick(400);
  assert.deepEqual(active(), []);
});

test('자리가 없어 시작음을 내지 못한 연사는 반복음만 갑자기 내지 않고, 시작음이 난 뒤에 반복음을 잇는다', async t => {
  const { audio, tick, active, loops, played } = await setup(t), at = { x: 3, y: 0, z: 1 }, { play, loop } = audio.lib;
  let full = true;
  const after = [];
  audio.lib.play = (name, options) => { if (full) return true; after.push([name, options.after]); return play(name, options); };
  audio.lib.loop = (name, options) => { after.push([name, options.after]); return Object.assign(loop(name, options), { src: 'loop' }); };
  for (let ms = 0; ms < 600; ms += 60) { audio.playCramFire(at); tick(60); }
  assert.deepEqual([played, active()], [[], []]);
  tick(400);
  assert.deepEqual(played, [], '한 번도 나지 않은 연사는 꼬리음도 내지 않는다');
  audio.playCramFire(at); tick(60);
  full = false;
  for (let ms = 0; ms < 300; ms += 60) { audio.playCramFire(at); tick(60); }
  assert.deepEqual([played, loops.length], [['CramFire_start'], 1]);
  tick(400);
  assert.deepEqual(played, ['CramFire_start', 'CramFire_end']);
  // 반복음은 시작음의 자리를, 꼬리음은 반복음의 자리를 이어받는다.
  assert.deepEqual(after.map(([name, source]) => [name, typeof source]), [['CramFire_start', 'undefined'], ['CramFire_loop', 'object'], ['CramFire_end', 'string']]);
});

test('호위전차의 연사음은 우리 전차와 따로 이어지고 포구를 따라가며, 한쪽이 멈추면 그쪽만 끝난다', async t => {
  const { audio, tick, active, plays } = await setup(t);
  const at = { x: 40, y: 3, z: 0 };
  for (let ms = 0; ms < 300; ms += 60) { audio.playCramFire(); audio.playCramFire(at); at.x++; tick(60); }
  assert.deepEqual(active().map(each => each.as), ['CramFire_loop', 'EscortCramFire_loop']);
  const [own, ally] = active();
  assert.equal(own.at, undefined);
  assert.equal(ally.at.x, 44);
  at.x = 0; // 부르는 쪽이 자리를 다시 써도 반복음의 자리는 그대로다.
  for (let ms = 0; ms < 420; ms += 60) { audio.playCramFire(); tick(60); }
  assert.deepEqual(active(), [own]);
  assert.deepEqual(plays.filter(each => each.name === 'CramFire_end').map(each => each.at.x), [44]);
  assert.deepEqual(plays.filter(each => each.name === 'CramFire_start').map(each => Boolean(each.at)), [false, true]);
});

test('호위전차의 연사 시작음과 꼬리음은 우리 것과 이름을 따로 세고, 자리가 모자라면 우리 총보다 먼저 줄어든다', async t => {
  const { audio, plays, tick } = await setup(t), at = { x: 3, y: 0, z: 1 };
  for (const name of ['CramFire', 'KashtanFire']) {
    plays.length = 0;
    audio.playBurst(name); audio.playBurst(name, at);
    tick(500);
    const [ours, theirs] = [plays.filter(play => !play.at), plays.filter(play => play.at)];
    assert.deepEqual(ours.map(play => [play.name, play.as]), [[name + '_start', undefined], [name + '_end', undefined]]);
    assert.deepEqual(theirs.map(play => [play.name, play.as, play.priority]), [[name + '_start', 'Escort' + name + '_start', 5], [name + '_end', 'Escort' + name + '_end', 5]]);
  }
});

test('호위전차의 포성과 착탄음은 주포와 같은 길에서 크기만 줄여 내고, 우리 주포의 크기는 그대로다', async t => {
  const { audio, plays } = await setup(t);
  audio.mainGun = node();
  const at = { x: 1, y: 2, z: 3 };
  audio.playEscortCannon(at); audio.playEscortImpact(at); audio.playEscortCannon();
  audio.playCannonBlast(0, at); audio.playImpactExplosion(1, at);
  assert.ok(plays.every(each => each.bus === audio.mainGun), '압축기가 있는 길로 내지 않는다');
  assert.deepEqual(plays.map(each => [each.name, each.as, each.gain]), [
    ['CannonBlast', 'EscortCannon', .29], ['ImpactExplosion_strong', 'EscortImpact', .43], ['CannonBlast', 'EscortCannon', .29],
    ['CannonBlast', undefined, undefined], ['ImpactExplosion_strong', undefined, 1],
  ]);
  assert.deepEqual(plays.map(each => each.voices), [3, undefined, 3, undefined, undefined], '호위전차의 포성은 세 개까지다');
});

test('호위전차의 기관총과 유탄은 우리 소리와 이름을 따로 세고, 우리 소리의 크기와 길은 그대로다', async t => {
  const { audio, plays } = await setup(t);
  const at = { x: 1, y: 2, z: 3 };
  for (const name of ['HmgShot', 'AGLShot']) {
    plays.length = 0;
    audio['play' + name](at); audio['play' + name](undefined);
    assert.deepEqual(plays.map(each => [each.name, each.as, each.at, each.gain, each.bus]), [
      [name, 'Escort' + name, at, undefined, undefined], [name, undefined, undefined, undefined, undefined],
    ]);
  }
});
