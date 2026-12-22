// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import test from 'node:test';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

const right = { x: 3, y: 0, z: 0 }, left = { ...right, x: -3 };

function device() {
  const counts = { source: 0, gain: 0, pan: 0, filter: 0 };
  const param = () => ({
    targets: [], value: 0,
    setTargetAtTime(value, time) { this.targets.push({ value, time }); },
    cancelScheduledValues(time) { this.targets = this.targets.filter(event => event.time < time); },
    setValueAtTime(value) { this.value = value; },
  });
  function node(kind) {
    counts[kind]++;
    return {
      context: ctx, outputs: [],
      connect(to) { this.outputs.push(to); return to; },
      disconnect() { this.outputs.length = 0; },
    };
  }
  const ctx = {
    currentTime: 2, state: 'running', counts,
    createBufferSource: () => Object.assign(node('source'), {
      playbackRate: param(), stops: [],
      start() { if (ctx.failure) throw ctx.failure; },
      stop(time) { this.stops.push(time); },
    }),
    createGain: () => Object.assign(node('gain'), { gain: param() }),
    createStereoPanner: () => Object.assign(node('pan'), { pan: param() }),
    createBiquadFilter: () => Object.assign(node('filter'), { frequency: param(), Q: param() }),
  };
  return ctx;
}

function fixture(t, maxVoices = 12) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  globalThis.location = { origin: 'https://example.invalid' };
  t.after(() => previous ? Object.defineProperty(globalThis, 'location', previous) : delete globalThis.location);
  const ctx = device(), master = {}, blast = {};
  const lib = new SoundLibrary({ ctx, master });
  lib.listener = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  lib.defs.set('sound', { gain: .5, refDistance: 18, rolloff: 1.2, lowpass: 1300, maxVoices, priority: 5 });
  lib.buffers.set('sound', [{ duration: 2 }]);
  function play(opts = {}) {
    assert.ok(lib.play('sound', { at: right, ...opts }));
    const { src, gain } = lib.voices.get('sound').at(-1);
    const pan = gain.outputs[0];
    return { src, gain, pan, end: src.onended };
  }
  return { lib, ctx, master, blast, play };
}

test('네 소리씩 세 번 재생할 때 해독한 파일과 음량·좌우 조절만 재사용한다', t => {
  const { ctx, lib, play } = fixture(t);
  const buffer = lib.buffers.get('sound')[0];
  for (let round = 0; round < 3; round++) {
    const batch = [play(), play(), play(), play()];
    assert.equal(new Set(batch.map(v => v.gain)).size, 4);
    assert.equal(new Set(batch.map(v => v.pan)).size, 4);
    for (const { src, gain, pan, end } of batch) {
      assert.equal(src.buffer, buffer);
      end();
      assert.equal(gain.outputs.length + pan.outputs.length + src.outputs.length, 0);
    }
  }
  assert.deepEqual(ctx.counts, { source: 12, gain: 4, pan: 4, filter: 48 });
});

test('교체한 소리의 종료를 확인한 뒤 이전 감쇠와 방향·출력 경로를 지운다', t => {
  const { play, ctx, master, blast, lib } = fixture(t, 1);
  const a = play({ bus: blast, gain: .2 });
  const b = play();
  assert.notEqual(a.gain, b.gain);
  assert.notEqual(a.pan, b.pan);
  assert.deepEqual(a.pan.outputs, [blast]);
  assert.deepEqual(a.src.stops, [2.12]);
  assert.equal(a.gain.gain.targets.length, 1);
  ctx.currentTime = 3;
  a.end();
  const c = play({ at: left, gain: .9 });
  assert.equal(c.gain, a.gain);
  assert.equal(c.pan, a.pan);
  assert.equal(c.gain.gain.value, .45);
  assert.deepEqual(c.gain.gain.targets, []);
  assert.equal(c.pan.pan.value, -.85);
  a.end();
  b.end();
  assert.deepEqual(c.gain.outputs, [c.pan]);
  assert.equal(c.pan.outputs.length, 1);
  assert.equal(c.pan.outputs[0], master);
  assert.equal(lib.voices.get('sound')[0].src, c.src);
  c.end();
});

test('종료 알림이 늦어도 교체한 짧은 효과음은 28개까지만 남기고 반복음과 음악을 보존한다', t => {
  const { lib, play } = fixture(t, 1);
  const music = lib.owner.musicBus = {};
  const song = lib.loop('sound', { bus: music }), loop = lib.loop('sound');
  const first = play(), second = play();
  for (let i = 0; i < 28; i++) play();
  assert.equal(lib._effects.size, 29);
  assert.equal(lib.voices.get('sound').length, 1);
  assert.deepEqual(first.src.stops, [2.12, 2]);
  assert.equal(first.pan.outputs.length, 0);
  assert.deepEqual(second.src.stops, [2.12]);
  assert.equal(second.pan.outputs.length, 1);
  lib.stopEffects();
  assert.equal(lib._effects.size, 0);
  assert.equal(lib.voices.size, 0);
  assert.deepEqual(song.src.stops, []);
  assert.deepEqual(loop.src.stops, []);
  song.stop(0);
  loop.stop(0);
});

test('화면을 숨겨 취소한 소리와 시작에 실패한 소리는 복귀 뒤 새 연결을 소유하지 않는다', t => {
  const { lib, ctx, play } = fixture(t);
  const old = play({ delay: 5 });
  ctx.state = 'suspended';
  lib.stopEffects();
  ctx.state = 'running';
  ctx.failure = Error('start');
  assert.throws(() => play(), ctx.failure);
  ctx.failure = null;
  const next = play();
  old.end();
  assert.notEqual(next.gain, old.gain);
  assert.notEqual(next.pan, old.pan);
  assert.equal(next.pan.outputs.length, 1);
  assert.equal(lib._effects.size, 1);
  assert.equal(ctx.counts.gain, 3);
  next.end();
});

test('장치가 바뀌면 보관한 노드와 늦게 끝난 이전 장치의 노드를 모두 제외한다', t => {
  const { lib, play } = fixture(t);
  const a = play(), b = play();
  a.end();
  lib.owner.ctx = device();
  const c = play();
  b.end();
  const d = play();
  for (const voice of [c, d]) {
    assert.equal(voice.gain.context, lib.owner.ctx);
    assert.equal(voice.pan.context, lib.owner.ctx);
    voice.end();
  }
});

test('동시에 열두 소리가 끝나도 음량·좌우 조절은 각각 여덟 개까지만 보관한다', t => {
  const { play, ctx } = fixture(t);
  for (let i = 0; i < 2; i++) {
    const batch = Array.from({ length: 12 }, () => play());
    for (const voice of batch) voice.end();
  }
  assert.equal(ctx.counts.gain, 16);
  assert.equal(ctx.counts.pan, 16);
});

test('이전 연결이 남았거나 감쇠 예약을 지우지 못한 노드는 재사용하지 않는다', t => {
  const { play } = fixture(t);
  const first = play();
  first.src.disconnect = () => { throw Error('disconnect'); };
  first.end();
  const second = play();
  assert.notEqual(second.gain, first.gain);
  assert.notEqual(second.pan, first.pan);
  second.gain.gain.cancelScheduledValues = () => { throw Error('reset'); };
  second.end();
  const third = play();
  assert.notEqual(third.gain, second.gain);
  assert.equal(third.pan, second.pan);
  third.end();
});

test('좌우 조절을 쓰지 않는 새 소리와 반복음은 예전 좌우 연결을 거치지 않는다', t => {
  const { play, master, lib } = fixture(t);
  const first = play();
  first.end();
  const loop = lib.loop('sound');
  const center = play({ at: null });
  assert.equal(center.gain, first.gain);
  assert.equal(center.gain.outputs.length, 1);
  assert.equal(center.gain.outputs[0], master);
  assert.equal(first.pan.outputs.length, 0);
  loop.stop(0);
  assert.equal(center.gain.outputs[0], master);
  center.end();
});
