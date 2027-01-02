// 샌드박스 대본과 공통 대본의 입장을 `__battle` 이 없는 가짜 화면에서 돌린다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const code = name => readFileSync(new URL(`../probe/${name}.js`, import.meta.url), 'utf8');

/** `fault` 하나만 어긋난 전투 화면에서 샌드박스 대본을 끝까지 돌린다. */
async function play(fault) {
  const order = [], events = {};
  let now = 0, paused = false, reads = 0, finished;
  const done = new Promise(ready => { finished = ready; });
  const row = { hidden: false, querySelector: selector => selector === '.battle-scan' ? { hidden: true }
    : { textContent: { '.battle-here': '시청', '.battle-goal': '을지로3가', '.battle-range': fault === 'still' || now < 1000 ? '1.2km' : '1.1km' }[selector] } };
  const canvas = { width: 96, height: 54, getContext: () => ({ isContextLost: () => fault === 'context' }), toDataURL: () => 'data:image/png;base64,' + 'A'.repeat(60000) };
  const found = { '#battle-destination': row, '#battle-pause:enabled': { click: () => { paused = true; } } };
  const probe = {
    errors: fault === 'errors' ? ['전투 오류'] : [], lost: 0, draws: 0, drawn: undefined,
    canvas: () => canvas,
    enter: async () => 'short',
    tell: async (event, facts) => { order.push(event); events[event] = facts; },
    ask: async command => { order.push('ask ' + command); },
    async until(name, check, seconds = 90) {
      for (const end = now + seconds * 1000; now < end; now += 50) {
        const value = await check();
        if (value) return value;
        if (fault !== 'blank') probe.draws++;
        probe.drawn?.();
      }
      throw new Error('기다리다 멈춤: ' + name);
    },
    run: async work => {
      try { await work(probe); } catch (error) { events.failed = error.message; }
      finished();
    },
  };
  // 그림은 다음에 그린 장에서 읽는다. 대본이 걸어 두는 즉시 부른다.
  Object.defineProperty(probe, 'drawn', { set(work) { if (work) queueMicrotask(work); } });
  const fetch = async path => {
    const name = path.replace('/__desktop/progress/', '');
    const records = { operation: { version: 1, plan: fault === 'plan' ? 'long' : 'short' }, argos: { version: 1 }, story: { driven: paused && fault !== 'parked' ? 40 : 0 } };
    reads++;
    const status = fault === 'broken' ? 500 : fault === 'no-' + name || !paused && name === 'story' ? 204 : 200;
    return { status, json: async () => records[name] };
  };
  runInNewContext(code('sandbox'), { __probe: probe, fetch, performance: { now: () => now },
    document: { querySelector: selector => selector === '#battle-command[data-paused]:not([hidden])' ? paused && {} : found[selector] } });
  await done;
  return { order, events, reads };
}

test('화면과 저장한 기록만으로 전투를 확인하고 그림을 보낸 뒤 검사 폴더를 치운다', async () => {
  const { order, events } = await play();
  assert.equal(events.failed, undefined);
  assert.deepEqual(order, ['ask frame', 'sandbox', 'saved', 'pixels', 'pixels', 'picture', 'ask finish']);
  assert.notEqual(events.sandbox.first, events.sandbox.place);
  assert.ok(events.sandbox.draws > 0);
  assert.deepEqual({ ...events.saved }, { version: 1, plan: 'short', chosen: 'short', argos: true, from: 0, driven: 40 });
});

test('전투가 가지 않거나 그리지 못하거나 기록이 빠지면 실패하고, 그래도 검사 폴더를 치운다', async () => {
  const faults = { still: /전투 8초/, blank: /그리지 못했습니다/, errors: /그리지 못했습니다/, context: /그리지 못했습니다/,
    'no-operation': /저장하지 못했습니다/, 'no-argos': /저장하지 못했습니다/, plan: /저장하지 못했습니다/, parked: /저장하지 못했습니다/, broken: /기록 응답 500/ };
  for (const [fault, message] of Object.entries(faults)) {
    const { order, events } = await play(fault);
    assert.match(events.failed ?? '', message, fault);
    assert.equal(order.at(-1), 'ask finish', fault);
    assert.ok(!order.includes('picture'), fault);
  }
});

/** 공통 대본의 `enter` 를 `page` 화면에서 돌린다. 가짜 시계라 기다림은 곧바로 끝난다. */
async function enter(page, { marked = false, broken = false } = {}) {
  const clicks = [], told = [], kept = new Map(marked ? [['probe-entered', '1']] : []);
  let now = 0;
  const window = { fetch: async () => {}, requestAnimationFrame() {} };
  const button = name => ({ click: () => clicks.push(name) });
  const gl = { drawingBufferWidth: 96, drawingBufferHeight: 54, SAMPLES: 0x80A9, getParameter: () => 4 };
  const plan = { dataset: { plan: 'short' } };
  const found = {
    '#boot:not([hidden]):not([data-loading]) [data-entry=battle]': page === 'home' && button('투입'),
    '.argos-operation[open] [data-go]:enabled': page === 'battle' && !clicks.includes('출발') && button('출발'),
    '.argos-operation[open] [data-plan][aria-pressed=true]': plan,
    '#overlay[data-error]': broken && {}, '#overlay': { hidden: !broken, textContent: '열지 못함' },
    '#boot': null, '#battle-hud': { hidden: false }, '#battle-pause:enabled': {},
  };
  const document = {
    body: { dataset: { page }, hasAttribute: () => true }, addEventListener() {},
    querySelector: selector => selector === '.argos-operation[open]' ? !clicks.includes('출발') && {} : found[selector],
    getElementById: () => ({ width: 96, height: 54, getContext: () => gl }),
  };
  class Audio { connect() {} disconnect() {} }
  runInNewContext(code('common'), {
    window, document, location: { protocol: 'tauri:', hostname: 'localhost', pathname: '/' },
    sessionStorage: { getItem: name => kept.get(name) ?? null, setItem: (name, value) => kept.set(name, value) },
    fetch: async (_, { body }) => { told.push(body); return { ok: true }; },
    Date: { now: () => now }, setTimeout: (done, ms) => { now += ms; queueMicrotask(done); },
    performance: { now: () => now, mark() {}, getEntriesByType: () => [] }, console: { error() {} }, addEventListener() {},
    AudioNode: Audio, AudioDestinationNode: class {}, HTMLMediaElement: class { play() {} }, WebGL2RenderingContext: class {},
  });
  const result = await window.__probe.enter().then(value => ({ value }), error => ({ error: error.message }));
  return { ...result, clicks, kept, events: told.filter(body => body.startsWith('{')).map(body => JSON.parse(body).event) };
}

test('첫 화면에서는 투입만 한 번 누르고 새 창을 기다린다', async () => {
  const home = await enter('home');
  assert.deepEqual(home.clicks, ['투입']);
  assert.equal(home.kept.get('probe-entered'), '1');
  assert.deepEqual(home.events, ['ready']);
  assert.match(home.error, /전투 창/);
  const again = await enter('home', { marked: true });
  assert.match(again.error, /첫 화면으로 돌아왔습니다/);
  assert.deepEqual(again.clicks, []);
});

test('전투 페이지에서는 출발만 누르고 고른 길을 돌려주며, 열지 못한 전투는 실패한다', async () => {
  const battle = await enter('battle', { marked: true });
  assert.equal(battle.error, undefined);
  assert.equal(battle.value, 'short');
  assert.deepEqual(battle.clicks, ['출발']);
  assert.deepEqual(battle.events, ['plan', 'battle']);
  assert.match((await enter('battle', { broken: true })).error, /전투가 열리지 않았습니다: 열지 못함/);
});
