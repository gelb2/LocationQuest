// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

const parameter = () => ({
  value: 1,
  cancelScheduledValues() {},
  setValueAtTime(value) { this.value = value; },
  setTargetAtTime(value) { this.value = value; },
  exponentialRampToValueAtTime(value) { this.value = value; },
  linearRampToValueAtTime(value) { this.value = value; },
});

// 출력 장치를 흉내 낸다. `frozen` 이면 running 이어도 시계가 서고, `refuses` 면 resume 이 거절된다.
class Device extends EventTarget {
  state = 'running'; currentTime = 0; sampleRate = 100; destination = {};
  frozen = false; refuses = false; calls = []; sources = [];
  resume() {
    this.calls.push('resume');
    if (this.refuses) return Promise.reject(new Error('InvalidStateError'));
    this.to('running');
    return Promise.resolve();
  }
  suspend() { this.calls.push('suspend'); this.to('suspended'); }
  close() { this.to('closed'); return Promise.resolve(); }
  to(state) { if (this.state === state) return; this.state = state; this.dispatchEvent(new Event('statechange')); }
  node(extra) {
    return { context: this, connect: to => to, disconnect() {}, gain: parameter(), frequency: parameter(), Q: parameter(), pan: parameter(), playbackRate: parameter(), detune: parameter(), ...extra };
  }
  createGain() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createStereoPanner() { return this.node(); }
  createWaveShaper() { return this.node(); }
  createConvolver() { return this.node(); }
  createOscillator() { return this.node({ start() {}, stop() {} }); }
  createDynamicsCompressor() { return this.node(Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map(key => [key, {}]))); }
  createBuffer(_, length) { const data = new Float32Array(length); return { duration: length / 100, getChannelData: () => data }; }
  createBufferSource() {
    const source = this.node({ stopped: false, started: false, start() { this.started = true; }, stop() { this.stopped = true; } });
    this.sources.push(source);
    return source;
  }
}

const NAMES = ['CannonBlast', 'EnemyCannon', 'Drive_slow', 'Drive_fast', 'Drive_pivot', 'WaterWade', 'LoFiBGM'];
let serial = 0;
async function setup(t) {
  const devices = [], window = new EventTarget(), media = new EventTarget();
  const document = Object.assign(new EventTarget(), { hidden: false, createElement: () => ({ canPlayType: () => '' }) });
  window.AudioContext = class extends Device { constructor() { super(); devices.push(this); } };
  for (const [key, value] of Object.entries({ window, document, location: { origin: 'https://example.invalid' }, navigator: { mediaDevices: media } })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  }
  t.mock.method(SoundLibrary.prototype, 'loadManifest', async () => {});
  const fetched = t.mock.method(globalThis, 'fetch', async () => { throw new Error('받지 않는다'); });
  let ms = 0;
  t.mock.method(performance, 'now', () => ms);
  const run = ++serial;
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id === '../compat/three.js' && context.parentURL?.includes('/audio/synth.js'))
        return { shortCircuit: true, url: 'data:text/javascript,export {}' };
      const found = next(id, context);
      // 시험마다 장치를 처음부터 만든다.
      return /\/audio\/(context|synth)\.js$/.test(found.url) ? { ...found, url: found.url + '?revive=' + run } : found;
    },
  });
  const { audio } = await import('../../game-mode/src/audio/index.js?revive=' + run).finally(() => hook.deregister());
  for (const name of NAMES) {
    audio.lib.defs.set(name, { urls: ['unused'], gain: 1, maxVoices: 6, priority: name === 'CannonBlast' ? 1 : 3, refDistance: 18, rolloff: 1.2 });
    audio.lib.buffers.set(name, [{ name, duration: 2 }]);
  }
  /** 시간이 지난다. 멀쩡한 장치의 시계만 나아간다. */
  function tick(elapsed = 600) {
    ms += elapsed;
    for (const device of devices) if (device.state === 'running' && !device.frozen) device.currentTime += elapsed / 1000;
  }
  const settle = () => new Promise(done => setImmediate(done));
  async function touch() { window.dispatchEvent(new Event('pointerdown')); await settle(); }
  function hide(value) { document.hidden = value; document.dispatchEvent(new Event('visibilitychange')); }
  /** 전투가 도는 동안 화면 갱신마다 부르는 것. */
  function frames(count = 3) { for (let i = 0; i < count; i++) { tick(); audio.updateDriveAudio(4, 4, false); } }
  /** 주포를 쏘고 새 장치에서 실제로 시작한 재생원을 돌려준다. */
  function fire() {
    tick(60);
    const device = devices.at(-1), before = device.sources.length;
    audio.playCannonBlast(0);
    return device.sources.slice(before).filter(source => source.started);
  }
  const levels = () => [audio.master, audio.mainGun, audio.mainGunOutlet, audio.outlet, audio.musicBus].map(bus => bus.gain.value);
  await touch();
  tick();
  audio.ensureDriveAudio();
  return { audio, devices, media, tick, touch, hide, frames, fire, levels, fetched, device: () => devices.at(-1) };
}

test('interrupted 에서 resume 이 거절되면 다음 동작에서 다시 부르고, 그래도 멈춰 있으면 장치를 새로 만든다', async t => {
  const { audio, devices, tick, touch, fire, levels, fetched } = await setup(t);
  const [old] = devices, before = levels(), buffers = audio.lib.buffers.get('CannonBlast')[0];
  old.refuses = true;
  old.to('interrupted');
  await touch();
  assert.equal(devices.length, 1);
  assert.equal(old.calls.at(-1), 'resume');
  tick(1100);
  await touch();
  assert.equal(devices.length, 2);
  assert.equal(old.state, 'closed');
  assert.equal(audio.ctx, devices[1]);
  assert.deepEqual(levels(), before);
  const [shot] = fire();
  assert.equal(shot.buffer, buffers);
  assert.equal(fetched.mock.callCount(), 0);
});

test('running 인데 시계가 서면 suspend 뒤 resume 하고, 다시 흐르면 장치를 그대로 쓴다', async t => {
  const { devices, tick, touch, frames } = await setup(t);
  const [device] = devices;
  device.frozen = true;
  frames();
  device.calls.length = 0;
  device.resume = function () { this.calls.push('resume'); this.frozen = false; this.to('running'); };
  await touch();
  assert.deepEqual(device.calls, ['suspend', 'resume']);
  frames();
  tick();
  await touch();
  assert.equal(devices.length, 1);
  assert.deepEqual(device.calls, ['suspend', 'resume']);
});

test('suspend 와 resume 뒤에도 시계가 서면 장치를 새로 만들고, 여러 번 되풀이해도 재생원이 쌓이지 않는다', async t => {
  const { audio, devices, touch, frames, fire, levels, fetched } = await setup(t);
  const before = levels();
  for (let round = 1; round <= 5; round++) {
    const old = devices.at(-1);
    frames();
    old.frozen = true;
    frames();
    await touch();
    frames();
    await touch();
    assert.equal(devices.length, round + 1);
    assert.equal(old.state, 'closed');
    frames();
    assert.equal(audio.lib.owner.polyphony.active, 3, '주행음 세 층만 걸려 있다');
    assert.ok(old.sources.every(source => !source.started || source.stopped || !source.loop));
    assert.deepEqual(levels(), before);
    assert.equal(fire().length, 1);
  }
  assert.equal(fetched.mock.callCount(), 0);
});

test('화면을 내렸다 돌아와 시계가 서 있으면 다음 동작에서 되살린다', async t => {
  const { devices, hide, tick, touch, frames, fire } = await setup(t);
  const [old] = devices;
  hide(true);
  assert.equal(old.state, 'suspended');
  await touch();
  assert.equal(old.state, 'suspended', '숨은 화면에서는 켜지 않는다');
  old.frozen = true;
  tick(5000);
  hide(false);
  frames();
  await touch();
  frames();
  await touch();
  assert.equal(devices.length, 2);
  tick();
  assert.equal(fire().length, 1);
});

test('음소거하고 멈춘 화면에서 새로 만들면 닫힌 출력과 음량 설정이 그대로다', async t => {
  const { audio, devices, tick, touch, levels, fire } = await setup(t);
  const mix = await import('../../game-mode/src/audio/mix.js');
  t.after(() => { mix.setMute('sfx', false); mix.setVolume('music', .8); });
  mix.setMute('sfx', true);
  mix.setVolume('music', .3);
  audio.fadeMode(false, 0);
  const closed = levels();
  assert.deepEqual(closed, [0, .87, 0, 0, .3]);
  devices[0].refuses = true;
  devices[0].to('interrupted');
  await touch();
  tick(1100);
  await touch();
  assert.equal(devices.length, 2);
  assert.deepEqual(levels(), closed);
  audio.fadeMode(true, 0);
  mix.setMute('sfx', false);
  assert.deepEqual(levels().slice(0, 4), [.94, .87, .94, .18]);
  assert.equal(fire().length, 1);
});

test('패널에서 켠 곡은 새 장치에서 이어진다', async t => {
  const { audio, devices, tick, touch } = await setup(t);
  audio.toggleLoFiBGM('new');
  const song = audio.fileBgm;
  devices[0].refuses = true;
  devices[0].to('interrupted');
  await touch();
  tick(1100);
  await touch();
  assert.equal(devices.length, 2);
  assert.ok(audio.fileBgm && audio.fileBgm !== song);
  assert.equal(audio.fileBgm.src.context, devices[1]);
});

test('스스로 running 으로 돌아온 중단과 출력 장치 변경 뒤에는 다음 동작에서 한 번 멈췄다 켠다', async t => {
  const { devices, media, tick, touch } = await setup(t);
  const [device] = devices;
  for (const change of [() => { device.to('interrupted'); device.to('running'); }, () => media.dispatchEvent(new Event('devicechange'))]) {
    change();
    device.calls.length = 0;
    tick();
    await touch();
    tick();
    await touch();
    assert.deepEqual(device.calls, ['suspend', 'resume']);
  }
  assert.equal(devices.length, 1);
});

test('멀쩡한 장치는 동작마다 건드리지 않고, 시계가 흐른 적 없는 장치는 새로 만들지 않는다', async t => {
  const { devices, tick, touch } = await setup(t);
  const [device] = devices;
  device.calls.length = 0;
  for (let i = 0; i < 20; i++) { tick(i % 2 ? 16 : 3000); await touch(); }
  assert.deepEqual(device.calls, []);
  device.currentTime = 0;
  device.refuses = true;
  device.to('suspended');
  for (let i = 0; i < 4; i++) { tick(2000); await touch(); }
  assert.equal(devices.length, 1);
});
