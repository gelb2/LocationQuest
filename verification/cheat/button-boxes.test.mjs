// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 치트 단추가 게임의 단추를 덮으면 극단시험도 사람도 그 단추를 누르지 못한다. 화면 크기마다 사각형으로 셈한다.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { strikes } from '../../game-map/src/battle/breach.js';
import { covered, lockMark, lockScale } from '../../game-map/src/battle/lock-mark.js';
import { stencilWidth } from '../../game-map/src/battle/stencil.js';
import { buttonBoxes, cheatStyle, crossed, strikeCount } from './button-boxes.mjs';
import { node, openValues, rulesOf } from './css-values.mjs';

const states = ['', 'tools', 'clock', 'music', 'tools music', 'list', 'pause'];
const screens = [
  ...[[1280, 720], [1280, 800], [1600, 900], [1920, 1080]].flatMap(([width, height]) => [{ name: '맥, 손가락 단추', width, height }, { name: '맥, 마우스', width, height, touch: false }]),
  // 아이폰의 1440×663 은 그림의 크기다. 휴대폰으로 열 때와 태블릿으로 열 때를 모두 본다.
  { name: '아이폰', width: 1440, height: 663, phone: true }, { name: '아이폰 크기의 태블릿', width: 1440, height: 663 },
  ...[[912, 420, 68], [844, 390, 59], [740, 360, 59], [912, 310, 68]].flatMap(([width, height, side]) => [{ name: '아이폰', width, height, phone: true, safe: [side, side, 20] }, { name: '아이폰, 안전 영역 없음', width, height, phone: true }]),
  { name: '휴대폰', width: 667, height: 375, phone: true }, { name: '휴대폰', width: 755, height: 297, phone: true },
  ...[[1024, 768], [1080, 810], [1133, 744], [1180, 820], [1194, 834], [1366, 1024]].map(([width, height]) => ({ name: '아이패드', width, height, safe: [0, 0, 20] })),
  { name: '낮은 태블릿', width: 1138, height: 712 },
  // 세로로 들면 화면을 돌려 가로로 배치한다. 기기의 위아래 안전 영역이 왼쪽과 오른쪽으로 온다.
  ...[[1024, 768], [1180, 820], [1138, 712]].map(([width, height]) => ({ name: '세로로 든 태블릿', width, height, safe: [24, 20, 0] })),
];
/** 치트 단추와 겹친 게임 단추의 이름. 치워 둔 화면이면 undefined 다. */
function under(screen, gap = 0) {
  const { 치트: cheat, '시험 줄': line, ...game } = buttonBoxes(screen);
  return cheat && Object.keys(game).filter(name => crossed(cheat, game[name], gap));
}

for (const screen of screens) test(`치트 단추는 게임의 단추와 겹치지 않는다: ${screen.name} ${screen.width}×${screen.height}${screen.safe ? ' 안전 영역 ' + screen.safe[0] : ''}`, () => {
  // 치트빌드는 FPS 표시를 켜고 돈다. 그 표시는 작은 지도와 건카메라를 아래로 민다. 멈춤 화면에서 끈 때도 함께 본다.
  for (const state of states) for (const meter of [true, false]) {
    const found = under({ ...screen, state, meter }, 4), { 치트: cheat, '시험 줄': line, ...game } = buttonBoxes({ ...screen, state, meter });
    assert.deepEqual(found ?? [], [], state);
    if (meter) {
      assert.deepEqual(Object.keys(game).filter(name => crossed(line, game[name])), [], '표시 위의 한 줄 ' + state);
      assert.ok(line.top >= 0 && line.left >= 0 && line.right <= screen.width && line.bottom <= game['FPS 수치'].top, state);
      if (cheat) assert.ok(!crossed(line, cheat), state);
    }
    // 휴대폰의 곡 목록과 멈춤 화면에서만 치운다.
    assert.equal(cheat === undefined, Boolean(screen.phone) && ['list', 'pause'].includes(state), state);
    if (cheat) assert.ok(cheat.left >= 0 && cheat.top >= 0 && cheat.right <= screen.width && cheat.bottom <= screen.height && cheat.right - cheat.left >= 44 && cheat.bottom - cheat.top >= 44);
  }
});
test('앞의 자리였다면 1280×800 에서 멈춤 단추와 겹친다고 잡는다', () => {
  const style = cheatStyle + '#cheat-panel button.cheat-open { top: var(--battle-dock-top); left: var(--battle-left); right: auto; }';
  assert.deepEqual(under({ width: 1280, height: 800, style }), ['멈춤']);
  assert.deepEqual(buttonBoxes({ width: 1280, height: 800 })['멈춤'], { left: 24, top: 372, right: 84, bottom: 416 });
});
test('타격 단추와 편 재생기는 서로와 다른 단추를 덮지 않고 44px 이상이다', () => {
  for (const screen of screens) for (const state of ['tools', 'tools music']) for (const meter of [true, false]) {
    const { 치트: cheat, '시험 줄': line, ...game } = buttonBoxes({ ...screen, state, meter }), where = `${screen.name} ${screen.width}×${screen.height} ${state} ${meter}`;
    const mine = Object.keys(game).filter(name => name.startsWith('타격') || name === '재생기');
    assert.equal(mine.length, state === 'tools' ? 5 : 6, where);
    for (const name of mine) {
      const { left, top, right, bottom } = game[name];
      assert.ok(right - left >= 44 && bottom - top >= 44 && left >= 0 && top >= 0 && right <= screen.width && bottom <= screen.height, `${where}: ${name}`);
      // 조종 원판의 손가락 자리는 타격 단추보다 아래층이라 겹친 귀퉁이를 타격 단추가 듣는다. 보이는 원판과의 사이는 battle-talk-seat.test.js 가 본다.
      const under = Object.keys(game).filter(other => other !== name && !(other === '조종 스틱' && name !== '재생기') && crossed(game[name], game[other], -.5));
      assert.deepEqual(under, [], `${where}: ${name}`);
    }
  }
});
test('게임의 단추를 빠뜨리지 않고 셈한다', () => {
  assert.equal(strikeCount, strikes.length);
  const names = Object.keys(buttonBoxes({ width: 912, height: 420, phone: true, state: 'tools' }));
  assert.deepEqual(names, ['치트', '시험 줄', '멈춤', 'FPS 수치', '작은 지도', '건카메라', '도구', '타격 1', '타격 2', '타격 3', '타격 4', '타격 5', '음악', '시계', '주포', '미사일', '표적', '명령', '조종 스틱']);
});
test('FPS 표시를 켜면 작은 지도와 건카메라가 표시의 높이와 틈만큼 내려간다', () => {
  for (const [screen, down] of [[{ width: 1280, height: 800 }, 64], [{ width: 912, height: 420, phone: true }, 64], [{ width: 755, height: 297, phone: true }, 54]]) {
    const on = buttonBoxes(screen), off = buttonBoxes({ ...screen, meter: false });
    for (const name of ['작은 지도', '건카메라']) assert.equal(on[name].top - off[name].top, down, `${name} ${screen.width}×${screen.height}`);
    assert.equal(on['FPS 수치'].top, off['작은 지도'].top);
    assert.ok(!('FPS 수치' in off));
  }
});
test('표적 글자는 어디의 적을 가리켜도 치트 단추, FPS 표시, 작은 지도, 건카메라를 덮지 않는다', () => {
  const label = 'LOCKED', name = '[FRA] LECLERC';
  for (const screen of [
    { width: 1280, height: 800 }, { width: 1280, height: 800, touch: false }, { width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 800, height: 600 },
    { width: 1194, height: 834, safe: [0, 0, 20] }, { width: 844, height: 390, phone: true }, { width: 667, height: 375, phone: true },
  ]) {
    const boxes = buttonBoxes(screen), scale = lockScale(screen.width, screen.height), width = screen.width / scale, height = screen.height / scale;
    const scaled = names => names.map(each => {
      const { left, top, right, bottom } = boxes[each];
      return { left: left / scale, top: top / scale, right: right / scale, bottom: bottom / scale, feed: each === '작은 지도' || each === '건카메라' };
    });
    const all = scaled(['치트', 'FPS 수치', '작은 지도', '건카메라']), late = all.slice(0, 2);
    /** 글자가 `late` 를 덮는 자리의 수. 앞의 수는 `feeds` 를 비키게 했을 때, 뒤의 수는 글자가 창 넷 가운데 하나를 덮은 자리다. */
    const sweep = feeds => {
      const mark = {}, subject = { inside: true };
      let lost = 0, hit = 0;
      for (let x = 0; x < width; x += 4) for (let y = 0; y < height; y += 4) {
        Object.assign(subject, { left: x - 18, right: x + 18, top: y - 11, bottom: y + 11, x, y });
        lockMark(mark, subject, width, height, 1, label, name, feeds);
        const texts = [[mark.x, mark.y - 6, mark.labelRight, mark.y], [mark.nameX, mark.y + 5, mark.nameX + stencilWidth(name), mark.y + 11]];
        if (texts.some(text => covered(late, ...text))) lost++;
        if (texts.some(text => covered(all, ...text))) hit++;
      }
      return { lost, hit };
    };
    const where = `${screen.width}×${screen.height}`;
    assert.deepEqual(sweep(all), { lost: 0, hit: 0 }, where);
    assert.ok(sweep(all.slice(2)).lost > 0, '단추와 표시를 빼면 덮는다 ' + where);
  }
});
test('CSS 의 무게, 조건, 이어받는 값을 브라우저처럼 셈한다', () => {
  const rules = rulesOf(`body { --a: calc(10cqw + 4px); --b: min(var(--a), 40px) } /* } */ #x { left: var(--b); width: 10px; inset: 1px 2px auto }
    @container (orientation: landscape) and ((width < 300px) or (340px <= height < 352px)) { .y { left: 50%; } body[data-k~=two]:not([data-p=q]) .y { top: max(5px, var(--none, 7px)); } }
    @media (prefers-reduced-motion: reduce) { #x { left: 0 } } :is(#z, .y) { bottom: 3px }`);
  const body = node(undefined, 'body', { 'data-k': 'one two' }), each = node(body, 'i', { id: 'x', classes: ['y'] });
  const wide = openValues(rules, { width: 500, height: 345 }), tall = openValues(rules, { width: 500, height: 360 });
  assert.deepEqual(['left', 'top', 'right', 'width'].map(name => wide.length(each, name, 500)), [2, 1, 2, 10]);
  assert.equal(wide.length(node(body, 'i', { classes: ['y'] }), 'left', 500), 250);
  assert.equal(wide.length(node(body, 'i', { classes: ['y'] }), 'top'), 7);
  assert.equal(tall.length(node(body, 'i', { classes: ['y'] }), 'left', 500), undefined);
  assert.equal(wide.length(body, '--b'), 40);
  assert.throws(() => openValues(rulesOf('@container style(--k: 1) { b { left: 1px } }'), { width: 1, height: 1 }), /모르는 조건/);
});

const stub = lines => ({ shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(lines) });
/** 주어진 이름의 모듈을 바꿔 끼우고 들여온다. */
async function loaded(path, stubs) {
  const hook = registerHooks({ resolve(id, context, next) { const found = Object.keys(stubs).find(name => id.endsWith(name)); return found && context.parentURL?.includes('/src/cheat/') ? stub(stubs[found]) : next(id, context); } });
  try { return await import(new URL('../../game-map/src/cheat/' + path, import.meta.url)); } finally { hook.deregister(); }
}
test('극단시험이 도는 동안 치트 단추를 치우고 끝나면 되돌린다', async t => {
  const told = [], defers = [], world = globalThis.cheatWorld = { told, gate: { clockNow: 0, abort() {}, until: () => new Promise(() => {}) } };
  Object.assign(globalThis, { window: globalThis, sessionStorage: { getItem: () => null } });
  t.after(() => { for (const run of defers.toReversed()) run(); for (const name of ['cheatWorld', 'window', 'sessionStorage', '__lqCheat']) delete globalThis[name]; });
  const { openCheat } = await loaded('index.js', {
    './gate.js': 'export const cheatNames = {}, kindNames = {}, lastLevel = 6, SECONDARY_IDS = [], SLOT_IDS = [], WEAPON_CATALOG = {}, strikes = [], openGate = () => globalThis.cheatWorld.gate;',
    './panel.js': 'export const mountPanel = () => ({ away: on => globalThis.cheatWorld.told.push(on ? "치움" : "되돌림"), idle() {}, close() {} });',
    './parts/kinds.js': 'export const switches = [];', './parts/pour.js': 'export const pours = {};', './parts/run.js': 'export const measureParts = async () => {};', './start.js': 'export const startFaults = () => [];',
    './sweep.js': 'export const sweep = async () => ({});', './stress.js': 'export const stress = () => new Promise((done, fail) => { globalThis.cheatWorld.told.push("시험"); Object.assign(globalThis.cheatWorld, { done, fail }); });',
  });
  openCheat({ lifetime: { defer: run => defers.push(run) } });
  const page = globalThis.__lqCheat, first = page.runStress();
  assert.equal(page.runStress(), first, '도는 동안 다시 부르면 같은 시험이다');
  assert.deepEqual(told, ['치움', '시험']);
  world.done({});
  await first;
  assert.deepEqual(told, ['치움', '시험', '되돌림']);
  const second = page.runStress();
  world.fail(new Error('끊김'));
  await assert.rejects(second, /끊김/);
  assert.equal(told.at(-1), '되돌림');
});
test('건카메라가 비춘 장은 주소에 debug 가 없어도 안다', async t => {
  const { openMeter } = await loaded('gate/meter.js', { 'field/hook.js': 'export const field = {};' });
  let shown = false, sent = 0;
  const renderer = { info: { render: {}, memory: {} }, shadowMap: { needsUpdate: false, render() {} }, render() { sent++; } }, battle = { step() {}, picture() { if (shown) { renderer.render({}); renderer.render({}); } } }, ends = [];
  const meter = openMeter({ renderer, battle, lifetime: { defer: work => ends.push(work) }, dimmed: () => false });
  t.after(() => { globalThis.cancelAnimationFrame ??= () => {}; for (const end of ends.reverse()) end(); });
  /** 한 장. 본 그림을 그린 뒤 건카메라를 그린다. */
  const frame = () => { renderer.render({}); battle.picture(); return meter.gunCamera; };
  assert.equal(meter.gunCamera, false);
  assert.equal(frame(), false, '본 그림만 그린 장');
  shown = true;
  assert.equal(frame(), true);
  renderer.render({});
  assert.equal(meter.gunCamera, true, '다음 걸음에서 읽을 때까지 남는다');
  shown = false;
  assert.equal(frame(), false);
  assert.equal(sent, 6);
});
