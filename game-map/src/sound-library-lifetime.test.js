// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { SoundLibrary } from '../../game-mode/src/audio/library.js';

const { sounds } = JSON.parse(readFileSync(new URL('../../game-mode/public/audio/sounds.json', import.meta.url)));
const side = { x: 4, y: 0, z: 0 };

// stop(미래 시각)은 종료 예약이다. 테스트가 실제 종료를 알릴 때까지 연결은 살아 있다.
function fixture(t) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'location');
  globalThis.location = { origin: 'https://example.invalid' };
  t.after(() => previous ? Object.defineProperty(globalThis, 'location', previous) : delete globalThis.location);
  const nodes = [], sources = [];
  const param = () => ({ calls: [], setTargetAtTime(...args) { this.calls.push(args); } });
  function node(kind) {
    const item = {
      kind, disconnected: 0,
      connect(to) { this.to = to; return to; },
      disconnect() { this.disconnected++; this.to = null; },
    };
    nodes.push(item);
    return item;
  }
  const ctx = {
    state: 'running', currentTime: 10,
    createBufferSource() {
      const src = Object.assign(node('source'), {
        playbackRate: param(), stops: [],
        start(...args) { if (ctx.failure) throw ctx.failure; this.startArgs = args; },
        stop(time) { this.stops.push(time); },
        end() { this.onended?.(); },
      });
      sources.push(src);
      return src;
    },
    createGain: () => Object.assign(node('gain'), { gain: param() }),
    createStereoPanner: () => Object.assign(node('pan'), { pan: param() }),
    createBiquadFilter: () => Object.assign(node('cut'), { frequency: param(), Q: param() }),
  };
  const master = { disconnect() { throw Error('공용 출력 해제'); } };
  const lib = new SoundLibrary({ ctx, master });
  lib.listener = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
  const define = (name, def) => {
    lib.defs.set(name, { refDistance: 18, rolloff: 1.2, gain: 1, ...def });
    lib.buffers.set(name, [{ duration: 6 }]);
  };
  for (const name of ['WaterEnter', 'WaterExit', 'Drive_slow', 'LoFiBGM']) define(name, sounds[name]);
  const active = () => [...lib.voices.values()].flat().map(voice => voice.src);
  const clean = () => {
    assert.equal(lib.voices.size, 0);
    assert.equal(lib._effects.size, 0);
    assert.ok(nodes.every(n => n.disconnected === 1 && !n.to), '각 노드 연결을 한 번씩 해제');
    assert.ok(sources.every(src => src.onended === null), '종료 콜백 해제');
  };
  return { lib, ctx, nodes, sources, master, define, active, clean };
}

test('재생이 끝날 때 위치·필터·음량 연결을 한 번만 끊고 해독한 원본은 보존한다', t => {
  const { lib, ctx, nodes, sources, clean } = fixture(t);
  const buffer = lib.buffers.get('Drive_slow')[0];
  assert.equal(lib.play('Drive_slow', { at: side, rate: .85, gain: .9, delay: .25 }), true);
  const [src] = sources;
  assert.equal(src.buffer, buffer);
  assert.deepEqual(src.startArgs, [ctx.currentTime + .25]);
  assert.equal(src.playbackRate.value, .85);
  assert.equal(nodes.find(n => n.kind === 'gain').gain.value, sounds.Drive_slow.gain * .9);
  assert.equal(nodes.find(n => n.kind === 'pan').pan.value, .85);
  assert.equal(nodes.filter(n => n.kind === 'cut' && n.frequency.value === 1300).length, 4);
  assert.ok(nodes.every(n => n.to && !n.disconnected));
  const delayedCallback = src.onended;
  src.end();
  delayedCallback();
  clean();
  assert.equal(lib.buffers.get('Drive_slow')[0], buffer);
});

test('한 이름의 오래된 소리를 순서대로 한 번씩 교체하고 잔향이 끝나기 전에 끊지 않는다', t => {
  const { lib, sources, nodes, active, clean } = fixture(t);
  for (let i = 0; i < 5; i++) assert.equal(lib.play('WaterEnter'), true);
  assert.equal(sources.length, 5);
  assert.deepEqual(sources.map(src => src.stops), [[10.12], [10.12], [10.12], [], []]);
  assert.deepEqual(active(), sources.slice(3));
  assert.ok(nodes.every(n => n.to && !n.disconnected));
  for (const i of [1, 2, 0]) sources[i].end();
  assert.deepEqual(active(), sources.slice(3));
  assert.ok(active().every(src => src.to.to && !src.disconnected));
  for (const src of active()) src.end();
  clean();
});

test('총 35개에서 더 낮은 우선순위만 차례로 교체한다', t => {
  const { lib, define, sources, active, clean } = fixture(t);
  define('ambient', { maxVoices: 35, priority: 6 });
  define('peer', { maxVoices: 2, priority: 6 });
  for (let i = 0; i < 35; i++) lib.play('ambient');
  assert.equal(lib.play('peer'), true);
  assert.equal(sources.length, 35);
  lib.play('WaterEnter');
  lib.play('WaterExit');
  assert.equal(sources.length, 37);
  assert.equal(active().length, 35);
  assert.deepEqual(sources.slice(0, 2).map(s => s.stops), [[10.12], [10.12]]);
  assert.ok(sources.slice(2).every(s => !s.stops.length));
  for (const source of sources) source.end();
  clean();
});

test('반복음은 기본 페이드를 마친 뒤 연결을 끊고 중복 정지로 늘어나지 않는다', t => {
  const { lib, ctx, nodes, clean } = fixture(t);
  const loop = lib.loop('Drive_slow');
  assert.deepEqual(loop.src.startArgs, [0, 0]);
  assert.equal(loop.src.loopEnd, 4);
  const gain = nodes.find(n => n.kind === 'gain').gain;
  loop.set(.8, 1.1);
  assert.deepEqual(gain.calls.at(-1), [.8 * sounds.Drive_slow.gain, 10, .08]);
  loop.stop();
  ctx.currentTime += .1;
  loop.stop();
  loop.set(1, 1);
  assert.deepEqual(gain.calls.at(-1), [.0001, 10, .12]);
  assert.deepEqual(loop.src.stops, [10.6]);
  assert.ok(nodes.every(n => !n.disconnected));
  loop.src.end();
  loop.stop(0);
  clean();
});

test('숨김은 반복음의 예정된 정지만 앞당긴다. 뒤늦은 종료는 중복 처리하지 않는다', t => {
  const { lib, ctx, clean } = fixture(t);
  const loop = lib.loop('Drive_slow');
  const end = loop.src.onended;
  loop.stop();
  ctx.currentTime += .1;
  loop.stop(0);
  loop.stop(0);
  assert.deepEqual(loop.src.stops, [10.6, 10.1]);
  clean();
  end();
  clean();
});

test('효과음 정리는 예약·재생·페이드 중 소리를 정리하고 음악과 반복음은 유지한다', t => {
  const { lib, ctx, sources, active, clean } = fixture(t);
  const music = lib.loop('LoFiBGM'), drive = lib.loop('Drive_slow');
  for (let i = 0; i < 3; i++) lib.play('WaterEnter');
  lib.play('WaterExit', { delay: 4 });
  const effects = sources.slice(2);
  const late = effects.map(src => src.onended);
  ctx.state = 'suspended';
  lib.stopEffects();
  lib.stopEffects();
  assert.deepEqual(active(), []);
  assert.deepEqual(effects.map(src => src.stops), [[10.12, 10], [10], [10], [10]]);
  assert.ok(effects.every(src => src.onended === null && src.disconnected === 1));
  for (const { src } of [music, drive]) assert.ok(src.to && !src.disconnected && !src.stops.length);
  ctx.state = 'running';
  lib.play('WaterEnter');
  for (const end of late) end();
  assert.equal(active().length, 1);
  lib.stopEffects();
  drive.stop(0);
  music.stop(0);
  clean();
});

test('짧은 반복음은 원래 지정한 페이드 길이와 독립 출력 경로를 유지한다', t => {
  const { lib, ctx, nodes, clean } = fixture(t);
  const bus = {};
  const loop = lib.loop('WaterExit', { gain: .3, fadeIn: .008, fadeOut: .013, bus });
  const gain = nodes.find(n => n.kind === 'gain').gain;
  assert.deepEqual(gain.calls[0], [.3 * sounds.WaterExit.gain, 10, .008]);
  assert.equal(nodes.find(n => n.kind === 'pan').to, bus);
  loop.stop();
  assert.deepEqual(gain.calls.at(-1), [.0001, 10, .013]);
  assert.deepEqual(loop.src.stops, [ctx.currentTime + .013 * 5]);
  loop.src.end();
  clean();
});

test('더는 손잡이가 없는 반복음의 종료 예약도 거둔다. 음악의 잔향은 유지한다', t => {
  const { lib, ctx, clean } = fixture(t);
  const drive = lib.loop('Drive_slow'), music = lib.loop('LoFiBGM');
  music.stop();
  drive.stop();
  ctx.state = 'suspended';
  lib.stopEffects();
  assert.deepEqual(drive.src.stops, [10.6, 10]);
  assert.equal(drive.src.disconnected, 1);
  assert.deepEqual(music.src.stops, [10.6]);
  assert.equal(music.src.disconnected, 0);
  music.src.end();
  clean();
});

test('새 소리를 시작하지 못하면 그 연결만 정리하고 재생 중이던 소리는 유지한다', t => {
  const { lib, ctx, sources, active, clean } = fixture(t);
  lib.play('WaterEnter');
  lib.play('WaterEnter');
  ctx.failure = Error('start');
  assert.throws(() => lib.play('WaterEnter'), error => error === ctx.failure);
  assert.throws(() => lib.loop('Drive_slow'), error => error === ctx.failure);
  assert.deepEqual(active(), sources.slice(0, 2));
  assert.ok(active().every(src => src.to && !src.stops.length));
  assert.ok(sources.slice(2).every(src => !src.to && src.onended === null));
  for (const src of active()) src.end();
  clean();
});

test('반복 재생과 전환 250회 뒤 연결·종료 예약이 남지 않는다', t => {
  const { lib, ctx, sources, active, clean } = fixture(t);
  for (let i = 0; i < 250; i++) {
    const loop = lib.loop('Drive_slow');
    for (let k = 0; k < 3; k++) lib.play('WaterEnter', { at: side });
    assert.equal(active().length, 2);
    loop.stop();
    ctx.currentTime += 1;
    if (i % 2) {
      loop.stop(0);
      lib.stopEffects();
    } else {
      for (const src of sources.slice(-4)) src.end();
    }
    assert.equal(lib.voices.size, 0);
    assert.equal(lib._effects.size, 0);
  }
  assert.equal(sources.length, 1000);
  const stops = sources.reduce((n, src) => n + src.stops.length, 0);
  lib.stopEffects();
  assert.equal(sources.reduce((n, src) => n + src.stops.length, 0), stops);
  clean();
});

test('정지·미해독·거리 감쇠 처리와 좌우 출력 없는 장치도 유지한다', t => {
  const { lib, ctx, sources, clean } = fixture(t);
  ctx.state = 'suspended';
  assert.equal(lib.play('WaterEnter'), false);
  ctx.state = 'running';
  assert.equal(lib.play('missing'), false);
  assert.equal(lib.play('WaterEnter', { at: { x: 10000, y: 0, z: 0 } }), true);
  assert.equal(sources.length, 0);
  delete ctx.createStereoPanner;
  lib.play('WaterEnter', { at: side });
  sources[0].end();
  lib.loop('Drive_slow').stop(0);
  clean();
});

/** 받는 망과 소리를 푸는 장치만 대신한다. `down(주소)` 가 참이면 끊긴다. */
function network(t, down) {
  const asked = [];
  const values = { location: { origin: 'https://example.invalid' }, document: { createElement: () => ({ canPlayType: () => '' }) },
    fetch: async url => {
      asked.push(String(url));
      if (down(String(url))) throw new TypeError('끊김');
      return new Response(String(url).endsWith('.json') ? JSON.stringify({ sounds: { A: { files: ['a.m4a'] }, B: { files: ['b.m4a'] } } }) : new ArrayBuffer(8));
    } };
  for (const [name, value] of Object.entries(values)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  const later = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', run => later(run, 0));
  return { asked, lib: new SoundLibrary({ ctx: { decodeAudioData: async () => ({ duration: 1 }) }, master: {} }) };
}

test('받지 못한 소리 파일은 다음 준비에서 다시 받고, 받은 파일은 다시 받지 않는다', async t => {
  let off = true;
  const { lib, asked } = network(t, url => off && url.endsWith('b.m4a'));
  await assert.rejects(lib.prepareEffects(), /효과음을 준비하지 못했습니다. B/);
  off = false;
  const before = asked.length, steps = [];
  await lib.prepareEffects(step => steps.push(step.done));
  assert.deepEqual(asked.slice(before).map(url => url.split('/').at(-1)), ['b.m4a']);
  assert.deepEqual(steps, [1, 2]);
  assert.ok(lib.has('A') && lib.has('B'));
});

test('소리 목록을 받지 못했으면 다음 준비에서 다시 받는다', async t => {
  let off = true;
  const { lib } = network(t, () => off);
  await assert.rejects(lib.prepareEffects(), /효과음 목록을 열 수 없습니다/);
  off = false;
  await lib.prepareEffects();
  assert.ok(lib.has('A') && lib.has('B'));
});
