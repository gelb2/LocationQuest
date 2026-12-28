// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험의 차례를 가짜 전투로 끝까지 돌린다. 시간은 시험이 넘긴다. 단추를 누르는 코드는 가짜 화면에서 본다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { floorOf } from '../../verification/test-gate/rules.mjs';
import { SECONDARY_IDS, SLOT_IDS } from '../../game-mode/src/weapons/catalog.js';
import { stressRows } from './cheat/stress-judge.js';

const world = globalThis.stressWorld = { field: {}, late: {}, tankRoot: { position: { x: 0, z: 0 } } };
const stub = lines => ({ shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(lines) });
const hook = registerHooks({
  resolve(id, context, next) {
    if (!context.parentURL?.includes('/src/cheat/')) return next(id, context);
    if (id === './gate.js') return stub(`export const lastLevel = 6, SECONDARY_IDS = ${JSON.stringify(SECONDARY_IDS)}, SLOT_IDS = ${JSON.stringify(SLOT_IDS)};`);
    const name = { 'field/hook.js': 'field', 'src/late.js': 'late', 'tank/hull.js': 'tankRoot' }[id.split('/').slice(-2).join('/')];
    return name ? stub(`export const ${name} = globalThis.stressWorld.${name};`) : next(id, context);
  },
});
const [{ stress }, { blocked, openButtons, press }, { openStrikes }] = await Promise.all([import('./cheat/stress.js'), import('./cheat/gate/buttons.js'), import('./cheat/gate/strikes.js')]).finally(() => hook.deregister());

let time = 0;
const clock = { now: () => time };
/** 전역을 바꿔 끼우고 시험이 끝나면 되돌린다. */
function lend(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name]; });
  }
}

/** 전투를 흉내 낸다. `pace(열린 화면)` 은 한 장의 시간이고, `broken` 은 듣지 않는 단추, `meter` 는 게임의 FPS 표시의 상태다. */
function battle({ pace = () => 16, broken = {}, meter = '켬' } = {}) {
  const gaps = new Float64Array(32768), open = { tools: false, music: true, map: false, pause: false, archive: false }, log = [], tally = { shots: {}, guns: {}, ally: 0, collapses: 0 };
  let size = 0, running = false, goal = { dist: 34, pitch: .36, yaw: 0 }, target = 1, turns = 0;
  const frame = () => { const ms = pace(open); time += ms; if (running) gaps[size++] = ms; };
  const buttons = {
    doorOpen: id => open[id],
    turnDoor(id, wanted) {
      log.push(`${id} ${wanted ? '열기' : '닫기'}`);
      const why = broken[id + (wanted ? '-open' : '-shut')];
      if (!why) open[id] = wanted;
      return why ?? '';
    },
    shutDoors() { for (const id of ['archive', 'map', 'pause']) open[id] = false; },
    lostKeys: () => [], otherTarget: true, gunCamera: true,
    get target() { return target; }, nextTarget() { target++; return ''; },
  };
  const gate = {
    ...Object.fromEntries(['begin', 'cheats', 'hold', 'drive', 'mainAuto', 'waves', 'unlock', 'hide', 'shadows', 'words', 'sound', 'watchGun', 'watchGuns', 'mount', 'only', 'restore', 'stopFrames', 'skipFrame', 'hideMore', 'dismiss'].map(name => [name, () => {}])),
    fps: {
      async ready() { log.push('FPS 표시 확인'); if (meter === '꺼져 있음') throw new Error('FPS 표시가 꺼져 있음'); },
      told: () => ({ 'FPS 표시': meter, fps: { screen: 62, ours: 62.5, pairs: 9, apart: false }, ...meter !== '켬' && { problem: 'FPS 표시가 ' + meter } }),
      label(now) { log.push(`줄 ${now.lap} ${now.view} ${now.dist}`); }, done() { return this.told(); },
    },
    on: {}, held: false, canvas: { width: 1, height: 1 }, errors: [], spot: [0, 0], speed: 1, clockNow: 0,
    stats: { escort: { sent: 0, lost: 0 }, errors: [], buildings: 0 }, escorts: [{ live: true, state: 'live' }],
    eye: { letGo() {}, tap() {}, aim(dist, pitch, yaw) { goal = { dist, pitch, yaw }; }, get goal() { return goal; } },
    alive: () => 24, close: () => 5, spawn: () => true, wrecks: () => 3, jets: () => 1, vanished: () => [], spoofLeft: () => 0, breakDeck: () => ({ down: true, kind: '다리', name: '가' }),
    programs: () => [], memory: () => ({ geometries: 1, textures: 1 }), audible: () => 'running',
    push(name) { log.push(name); if (open.map || open.pause) log.push('가린 채 누름'); if (name === 'escortDeploy') gate.stats.escort.sent++; return { done: !broken[name], why: broken[name] ?? '' }; },
    get tally() { turns++; for (const id of SECONDARY_IDS) tally.guns[id] = turns; Object.assign(tally, { ally: turns, collapses: turns, shots: { main: turns, podMissile: turns } }); gate.spot = [turns % 7, 0]; return tally; },
    startFrames() { size = 0; running = true; },
    get frames() { return size; }, get taken() { const zero = new Float64Array(size); return { gaps, works: zero, draws: zero, calls: zero, triangles: zero }; },
    async until(done, seconds) {
      assert.ok(!open.pause, '멈춘 전투의 걸음을 기다리면 끝나지 않는다');
      for (const end = time + seconds * 1000; time < end;) { frame(); if (done()) return true; }
      return false;
    },
    async rest(seconds) { assert.ok(open.pause); for (const end = time + seconds * 1000; time < end;) frame(); },
  };
  return { gate: Object.defineProperties(gate, Object.getOwnPropertyDescriptors(buttons)), log, open };
}
function page(t) {
  time = 0;
  const document = Object.assign(new EventTarget(), { hidden: false });
  lend(t, {
    performance: clock, document, screen: { width: 1, height: 1 }, location: { pathname: '/', search: '' }, innerWidth: 1, innerHeight: 1, devicePixelRatio: 1,
    PerformanceObserver: class { observe() {} disconnect() {} },
    lqStressHide: async () => { for (const hidden of [true, false]) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); } },
  });
}

test('한 전투에서 시점과 단추를 모두 돌고, 구간마다 세 번 넘게 모아 통과를 낸다', async t => {
  page(t);
  const { gate, log, open } = battle(), told = [], report = await stress(gate, { seconds: 30, told: next => told.push(next.complete) });
  assert.equal(report.stopped, undefined);
  assert.deepEqual(report.missing, []);
  assert.equal(report.rows.length, stressRows.length);
  assert.equal(report.floor, floorOf('tauri'));
  const names = report.sections.map(each => each.name);
  for (const name of ['탑뷰', '낮고 가까이', '낮고 멀리', '바로 위 가까이', '한 바퀴', '도구 여는 순간', '도구 연 동안', '도구 닫는 순간', '재생기 연 동안', '큰 지도 여는 순간', '큰 지도 연 동안', '표적 바꾸는 순간', '건카메라가 비춘 동안', '멈춤 화면', '열람 기록 여는 순간', '열람 기록 닫는 순간']) assert.ok(names.includes(name), name);
  assert.ok(report.sections.every(({ times, frames, verdict }) => times >= 3 && frames >= 60 && verdict === '통과'), JSON.stringify(report.sections.map(({ name, times, frames }) => [name, times, frames])));
  assert.ok(report.lasted > 30, '모자란 구간이 있으면 더 돈다');
  assert.ok(report.passed);
  assert.deepEqual(told.filter(Boolean), [true]);
  assert.ok(!log.includes('가린 채 누름'), '다른 화면이 덮은 동안에는 스킬을 누르지 않는다');
  // 기록은 멈춤 화면 안에서 열고 닫는다. 처음에 펴 있던 재생기는 펴진 채로 남는다.
  const doors = log.filter(line => / /.test(line)), at = doors.indexOf('pause 열기');
  assert.deepEqual(doors.slice(at, at + 4), ['pause 열기', 'archive 열기', 'archive 닫기', 'pause 닫기']);
  assert.deepEqual(doors.filter(line => line.startsWith('music')).slice(0, 2), ['music 닫기', 'music 열기']);
  assert.deepEqual(open, { tools: false, music: true, map: false, pause: false, archive: false });
});
test('FPS 표시를 확인하기 전에는 아무것도 하지 않고, 도는 동안 꺼졌으면 모두 빨라도 불합격이다', async t => {
  page(t);
  const { gate, log } = battle(), report = await stress(gate, { seconds: 30 });
  assert.deepEqual([report['FPS 표시'], report.fps.screen, report.passed], ['켬', 62, true]);
  assert.ok(log.indexOf('FPS 표시 확인') < log.findIndex(line => /열기|escortDeploy/.test(line)));
  const lines = log.filter(line => line.startsWith('줄 '));
  assert.deepEqual(lines.slice(0, 4), ['줄 1 탑뷰 185', '줄 1 단추 누르기 185', '줄 1 낮고 가까이 9', '줄 1 낮고 멀리 185']);
  assert.ok(lines.includes('줄 2 탑뷰 185'), '바퀴 번호가 오른다');
  const off = battle({ meter: '꺼져 있음' }), none = await stress(off.gate, { seconds: 30 });
  assert.deepEqual([none['FPS 표시'], none.problem, none.passed, none.sections, none.complete], ['꺼져 있음', 'FPS 표시가 꺼져 있음', false, undefined, true]);
  assert.match(none.stopped, /FPS 표시가 꺼져 있음/);
  assert.deepEqual(off.log, ['FPS 표시 확인']);
  const lost = await stress(battle({ meter: '도는 동안 꺼짐' }).gate, { seconds: 30 });
  assert.ok(lost.sections.every(each => each.verdict === '통과'));
  assert.deepEqual([lost.passed, lost.problem], [false, 'FPS 표시가 도는 동안 꺼짐']);
});
test('한 구간만 느려도 불합격이고 그 구간이 맨 위에 온다', async t => {
  page(t);
  const { gate } = battle({ pace: open => open.map ? 30 : 16 }), report = await stress(gate, { seconds: 30 });
  assert.ok(report.total.fps > 55, '전체 평균은 높다');
  assert.equal(report.passed, false);
  assert.match(report.slowest.name, /^큰 지도/);
  assert.equal(report.slowest.verdict, '방어선 밑');
  assert.deepEqual(Object.keys(report).slice(0, 4), ['FPS 표시', 'fps', 'name', 'slowest']);
  assert.ok(report.sections.some(each => each.name === '멈춤 화면' && each.verdict === '통과'));
});
test('멈춘 동안의 가벼운 장은 전투의 값에 섞지 않고, 멈추고 잇는 순간의 가장 긴 장만 전투 쪽에 적는다', async t => {
  page(t);
  // 전투는 20ms, 멈춘 동안은 8ms 이고 멈춘 첫 장만 70ms 다.
  let stood = false;
  const { gate } = battle({ pace(open) { const first = open.pause && !stood; stood = open.pause; return first ? 70 : open.pause ? 8 : 20; } }), report = await stress(gate, { seconds: 30 });
  assert.deepEqual([report.total.fps, report.total.p95, report.total.max], [50, 20, 70]);
  assert.ok(report.windows.every(each => each.fps === 50), '10초마다의 값에도 섞이지 않는다');
  const pause = report.sections.find(each => each.name === '멈춤 화면');
  assert.deepEqual([pause.kind, pause.max, pause.fps], ['멈춤', 8, 125]);
  assert.deepEqual(report.edges.map(({ name, max }) => [name, max]), [['멈춤 화면 여는 순간', 70], ['멈춤 화면 닫는 순간', 20]]);
  assert.ok(!report.sections.some(each => /멈춤 화면 .+ 순간/.test(each.name)));
});
test('누르지 못한 단추는 그 행이 실패하고, 열리지 않은 화면은 안 잼으로 맨 앞에 온다', async t => {
  page(t);
  const { gate } = battle({ broken: { 'music-shut': '가려진 단추(div)', 'archive-open': '단추 없음', iffSpoof: '눌러도 그대로' } }), report = await stress(gate, { seconds: 30 });
  const row = id => report.rows.find(each => each.id === id);
  assert.deepEqual([row('music-shut').verdict, row('music-shut').why, row('archive-open').why], ['실패', '가려진 단추(div)', '단추 없음']);
  assert.match(row('iffSpoof').why, /^눌러도 그대로 \d+번$/);
  assert.equal(row('iffSpoof').verdict, '실패');
  assert.equal(row('pause-shut').verdict, '통과');
  const blank = ['재생기', '열람 기록'].flatMap(name => [' 여는 순간', ' 연 동안', ' 닫는 순간'].map(end => name + end));
  assert.deepEqual(report.sections.filter(each => each.verdict === '안 잼').map(each => each.name), blank);
  assert.deepEqual(report.sections.slice(0, blank.length).map(({ times, frames, fps }) => [times, frames, fps]), blank.map(() => [0, 0, null]));
  assert.equal(report.slowest.verdict, '통과', '재지 못한 구간을 가장 느린 구간으로 적지 않는다');
  assert.equal(report.passed, false);
});
test('건카메라가 한 번도 비추지 않으면 나머지가 모두 빨라도 불합격이다', async t => {
  page(t);
  const { gate } = battle();
  Object.defineProperty(gate, 'gunCamera', { value: false });
  const report = await stress(gate, { seconds: 30 }), [first, ...rest] = report.sections;
  assert.deepEqual([first.name, first.verdict, first.times], ['건카메라가 비춘 동안', '안 잼', 0]);
  assert.ok(rest.every(each => each.verdict === '통과'));
  assert.deepEqual([report.passed, report.stopped, report.missing], [false, undefined, ['건카메라가 비춘 때']]);
});

/** 단추 하나와 그 자리에서 맨 위에 보이는 것. */
function screenOf(t, { button, over = button, idle = false, hud = '' }) {
  const body = { hasAttribute: () => idle };
  lend(t, {
    PointerEvent: class extends Event { constructor(type, init) { super(type, init); Object.assign(this, { pointerId: init.pointerId, pointerType: init.pointerType, x: init.clientX, y: init.clientY, clicks: init.detail }); } },
    document: { body, querySelector: name => name === '#battle-hud' ? { style: { visibility: hud } } : button, elementFromPoint: () => over },
  });
  return { wake() { idle = false; } };
}
function keyOf(box = { left: 10, top: 20, width: 40, height: 20 }) {
  const button = new EventTarget(), heard = [];
  Object.assign(button, { localName: 'button', heard, getBoundingClientRect: () => box, contains: node => node === button, click() { button.dispatchEvent(new Event('click')); } });
  for (const type of ['pointerdown', 'pointerup', 'click']) button.addEventListener(type, event => heard.push([type, event.x, event.y, event.clicks]));
  return button;
}
test('단추의 가운데를 짚고 떼고 누른다', t => {
  const button = keyOf();
  screenOf(t, { button });
  button.addEventListener('pointerdown', event => button.setPointerCapture(event.pointerId));
  assert.equal(press(button, () => button.heard.length === 3), '');
  assert.deepEqual(button.heard.map(([type, x, y]) => [type, x, y]), [['pointerdown', 30, 30], ['pointerup', 30, 30], ['click', 30, 30]]);
  assert.equal(button.heard[2][3], 1, '손으로 누른 click 이다');
  assert.ok(!Object.hasOwn(button, 'setPointerCapture'), '붙잡기를 되돌린다');
  assert.equal(press(button, () => false), '눌러도 그대로');
});
test('없는 단추, 크기가 없는 단추, 다른 것에 덮인 단추는 누르지 않는다', t => {
  const button = keyOf(), flat = keyOf({ left: 0, top: 0, width: 0, height: 0 });
  screenOf(t, { button, over: { localName: 'div', id: 'battle-debrief' } });
  assert.equal(blocked(undefined), '단추 없음');
  assert.equal(press(flat, () => true), '보이지 않는 단추');
  assert.equal(press(button, () => true), '가려진 단추(div#battle-debrief)');
  assert.deepEqual(button.heard, []);
});
test('쉬느라 숨은 단추는 한 번 더 누르고, HUD 를 뺀 구간에서는 바로 부른다', t => {
  const button = keyOf(), screen = screenOf(t, { button, idle: true });
  let taps = 0;
  button.addEventListener('click', () => { if (!taps++) screen.wake(); });
  assert.equal(press(button, () => taps === 2), '');
  assert.equal(taps, 2);
  screenOf(t, { button, over: null, hud: 'hidden' });
  assert.equal(press(button, () => taps === 3), '');
});
test('멈추거나 덮은 화면은 눌러서 닫히지 않으면 바로 닫고, 그래도 남으면 오류를 낸다', t => {
  let paused = true;
  const halt = Object.assign(keyOf(), { click() { paused = false; } });
  lend(t, { document: { body: { hasAttribute: () => false }, elementFromPoint: () => null, querySelector: name => name === '#battle-command' ? { hasAttribute: () => paused } : name === '#battle-pause' ? halt : name === '#argos-archive' ? { hidden: true } : null } });
  const buttons = openButtons();
  assert.equal(buttons.doorOpen('pause'), true);
  buttons.shutDoors();
  assert.equal(paused, false);
  paused = true; halt.click = () => {};
  assert.throws(() => buttons.shutDoors(), /닫히지 않은 화면 pause/);
});
test('표적 단추는 게임이 누름을 들었을 때만 누른 것으로 친다', t => {
  const button = keyOf(), screen = screenOf(t, { button, idle: true }), page = new EventTarget();
  lend(t, { addEventListener: page.addEventListener.bind(page), removeEventListener: page.removeEventListener.bind(page) });
  const { nextTarget } = openButtons();
  assert.equal(nextTarget(), '눌러도 그대로');
  let taps = 0;
  button.addEventListener('pointerdown', () => { if (taps++) page.dispatchEvent(new Event('lq:next-target')); else screen.wake(); });
  assert.equal(nextTarget(), '');
  assert.equal(taps, 2, '숨어 있던 단추는 첫 누름에 나타나기만 한다');
});
test('타격은 도구를 펴고 제 단추를 눌러 부른다', t => {
  const used = { escortDeploy: 0, iffSpoof: 0, cruiseSalvo: 0, rodsFromGod: 0, precisionStrike: 0 }, names = Object.keys(used), tool = keyOf(), keys = names.map(() => keyOf()), box = { hidden: true };
  Object.assign(world.field, { stats: { breachUsed: used }, breach: { aiming: -1, built: () => true, ready: () => true, cancel() { this.aiming = -1; } } });
  tool.addEventListener('click', () => { box.hidden = false; });
  keys.slice(0, 3).forEach((key, i) => key.addEventListener('click', () => { used[names[i]]++; }));
  for (const i of [3, 4]) keys[i].addEventListener('click', () => { world.field.breach.aiming = i; });
  let over = tool;
  lend(t, {
    PointerEvent: class extends Event { constructor(type, init) { super(type, init); this.pointerId = init.pointerId; } },
    document: { body: { hasAttribute: () => false }, getElementById: () => box, querySelector: name => name.includes('breach-tool') ? tool : null, querySelectorAll: () => keys, elementFromPoint: () => over },
  });
  for (const key of [tool, ...keys]) { const plain = key.getBoundingClientRect; key.getBoundingClientRect = () => { over = key; return plain(); }; }
  const { push, lostKeys } = openStrikes(() => false);
  assert.deepEqual(push('iffSpoof'), { done: true, why: '' });
  assert.equal(tool.heard.length, 3);
  assert.deepEqual(push('rodsFromGod', n => { if (n === 1) { used.rodsFromGod++; world.field.breach.aiming = -1; } }), { done: true, why: '' });
  assert.deepEqual(push('precisionStrike', () => { used.precisionStrike++; world.field.breach.aiming = -1; }), { done: true, why: '' });
  assert.deepEqual(lostKeys(), []);
  world.field.breach.ready = () => false;
  assert.deepEqual(push('cruiseSalvo'), { done: false, why: '' });
  assert.equal(used.cruiseSalvo, 0);
});
