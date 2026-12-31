// 정본: [목적지와 경유지](../../design/BATTLE-CANON.md#목적지와-경유지)
// 작전 화면(game-map/src/battle/operation.js)을 작은 가짜 문서 위에 열고, 손짓마다 화면에 적은 것과 그린 것, 도로에 물은 것을 적는다.
// 다시 적기: node verification/battle-operation/record.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { canvasLayer, El, take, wrote } from '../fake-page.mjs';

// 말 고르는 목록은 자기 시험이 따로 있어 빈 칸으로 둔다.
const instead = { '.css': '', '/pick-list.js': "export function pickList({ className }) { const root = document.createElement('div'); root.className = 'pick-list ' + className; return root; }" };
registerHooks({ load(url, context, next) { const end = Object.keys(instead).find(each => url.endsWith(each)); return end ? { format: 'module', source: instead[end], shortCircuit: true } : next(url, context); } });

let lines = [], now = 0, timers = new Map(), timerId = 0;
globalThis.Path2D = class {};
const page = Object.assign(new EventTarget(), { hidden: false, documentElement: new El('html') });
const globals = {
  document: page, window: globalThis,
  setInterval: (run, every) => { wrote('시계 켬', every); timers.set(++timerId, run); return timerId; },
  clearInterval: id => { if (timers.delete(id)) wrote('시계 끔'); },
  matchMedia: query => ({ matches: globals.wide }),
  ResizeObserver: class { constructor(run) { globals.resized = run; } observe(el) { wrote('크기 봄', el); } disconnect() { wrote('크기 그만 봄'); } },
};

/** 한 판. `act` 는 연 화면에 할 일을 차례대로 부르고, 부를 때마다 줄 하나가 남는다. */
async function play(name, { saved, visits, center, armory = true, wide = false, size = [600, 400], blank = false, hidden = false, prepared = true, cancelled, fail, hold = false }, act) {
  await import('../../game-map/src/shared/copy/language.fixture.js');
  const { argosPlans } = await import('../../game-map/src/battle/argos-plans.js');
  const { defaultOrigin, presetsFromStart } = await import('../../game-map/src/battle/operation-plan.js');
  const operation = await import('../../game-map/src/battle/operation.js');
  const { epsg5186 } = await import('../../game-map/src/mapped/tile-index.js');
  const index = JSON.parse(readFileSync(new URL('../../game-map/public/cities/seoul/tiles/index.json', import.meta.url)));
  now = 1000; timers = new Map(); take(/$^/); page.hidden = hidden; globals.wide = wide;
  page.body = new El('body');
  const store = new Map();
  if (saved) store.set('lq:argos-operation', JSON.stringify({ version: 1, ...saved }));
  const heard = [], hear = globalThis.addEventListener;
  Object.assign(globalThis, { ...globals, devicePixelRatio: 2, localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => { wrote('저장', key, value); store.set(key, value); }, removeItem: key => store.delete(key) } });
  const world = new EventTarget();
  globalThis.addEventListener = world.addEventListener.bind(world);
  const clock = performance.now, mark = performance.mark;
  performance.now = () => now; performance.mark = value => wrote('표시', value);
  let layer;
  page.createElement = tag => {
    const el = new El(tag);
    return el;
  };
  El.prototype.getContext = () => layer ??= canvasLayer(blank);
  Object.defineProperties(El.prototype, { clientWidth: { get: () => size[0], configurable: true }, clientHeight: { get: () => size[1], configurable: true } });
  const waiting = [], building = [];
  const frame = { point(lon, lat) { const [east, y] = epsg5186(lon, lat); return [east - index.grid.west, index.grid.north - y]; } };
  const argos = argosPlans(frame), first = defaultOrigin(argos), plans = [...presetsFromStart(argos, first), { id: 'custom', stops: [argos.final] }];
  const legs = (from, list) => ({ snapped: [from[0] + 3, from[1] - 2], routes: list.map(stops => ({ metres: 1000 + stops.length * 777, paths: stops.map(([x, z]) => [[from[0] + 3, from[1] - 2], [from[0] + 40, from[1] + 10], [x, z]]) })) });
  const raster = { image: {}, large: { 그림: '서울' }, bounds: [-9000, -9000, 9000, 9000] };
  let largeReleased = false;
  const roads = {
    request: ask => { wrote('도로에 물음', ask); return new Promise((resolve, reject) => waiting.push(ok => ok ? resolve(legs(ask.from, ask.plans)) : reject(new Error('길 없음')))); },
    async largePicture() { return raster; },
    releaseLargePicture() { largeReleased = true; },
    close() { wrote('도로 닫음'); },
  };
  const asked = legs(first.at, plans.map(plan => plan.stops.map(stop => stop.at))), signal = new AbortController();
  const assets = { frame, argos, first, roads, raster, dongs: { at: (x, z) => Math.round(x / 1000) * 100 + Math.round(z / 1000), name: id => id % 2 ? '동' + id : '' }, defaults: asked, origin: asked.snapped, signal: signal.signal };
  const city = { id: 'seoul', regions: [] };
  const line = label => { lines.push(`${name} · ${label} | ${take(/글|오류|결과|disabled|저장|도로|닫음|펼침|시계|미리/).line}`.trimEnd()); };
  const settle = async () => { for (let i = 0; i < 6; i++) await null; };
  try {
    if (prepared) { try { operation.prepareOperationScreen(assets, city); } catch (error) { wrote('오류', error.message); } line('미리 그림'); }
    if (fail) return;
    // 미리 그린 뒤 다른 탭에서 다녀온 곳이 생긴다.
    if (visits) store.set('lq-battle-argos', JSON.stringify({ visits: Object.fromEntries(visits.map(id => [id, 1])), count: visits.length }));
    let done, dialog;
    const opened = operation.openOperation({ index, city, center, prepared: assets, cancelled, preview: at => { wrote('미리 보기', at); return hold ? new Promise((resolve, reject) => building.push(ok => ok ? resolve() : reject(new Error('못 지음')))) : undefined; }, armory: armory && (async at => { wrote('무장고', at); if (globals.broken) throw new Error('무장고 없음'); }) }).then(value => { done = true; wrote('결과', value); }, error => { done = true; wrote('오류', error.message); });
    await settle(); line('엶');
    dialog = page.body.children[0];
    const find = sought => dialog.querySelector(sought), canvas = find && dialog?.querySelector('canvas');
    const tools = {
      signal, page, size, find, canvas, place: id => dialog.querySelectorAll('[data-place]').find(el => el.dataset.place === id), plan: id => dialog.querySelectorAll('[data-plan]').find(el => el.dataset.plan === id),
      async step(label, run) { await run?.(); await settle(); line(label); },
      answer(ok = true, at = 0) { waiting.splice(at, 1)[0](ok); },
      /** 맨 처음 시작한 출발지를 다 지었거나(`ok`) 못 지었다. */
      built(ok = true) { building.shift()(ok); },
      pass(ms) { now += ms; for (const run of [...timers.values()]) run(); },
      show(on) { page.hidden = !on; page.dispatchEvent(new Event('visibilitychange')); },
      tongue() { world.dispatchEvent(new Event('lq:language')); },
      drag(id, type, offsetX, offsetY, button = 0) { canvas.send('pointer' + type, { pointerId: id, offsetX, offsetY, button }); },
      grow(w, h) { size[0] = w; size[1] = h; globals.resized(); }, dialog, store,
    };
    if (dialog) await act(tools);
    if (!done) { dialog?.close(); await opened; await settle(); line('닫힘'); }
    assert.ok(largeReleased, '작전 화면을 떠날 때 큰 그림을 놓는다');
    assert.equal(assets.panel, undefined, '작전 화면을 떠날 때 준비한 패널을 놓는다');
  } finally { performance.now = clock; performance.mark = mark; globalThis.addEventListener = hear; }
}
const custom = { origin: { id: 'hongdae_daeheung', name: '홍대', at: [-4000, -3000] }, plan: 'custom', stops: ['euljiro_3ga', { name: '경유지', at: [300, 400] }, 'sillim_dong'] };

export async function sessions() {
  lines = []; globals.broken = false;
  const error = console.error; console.error = () => wrote('오류를 적음');
  try {
    await play('손대지 않음', {}, async t => {
      for (const ms of [100, 3000, 6000]) await t.step(ms + 'ms', () => t.pass(ms));
      await t.step('가림', () => { t.show(false); t.pass(5000); }); await t.step('돌아옴', () => { t.show(true); t.pass(100); });
      await t.step('10초', () => t.pass(10000));
    });
    await play('고르기', {}, async t => {
      await t.step('긴 길', () => t.plan('long').press()); await t.step('시계', () => t.pass(100));
      await t.step('홍대에서', () => t.place('hongdae_daeheung').press()); await t.step('답', () => t.answer());
      await t.step('을지로로', () => t.place('euljiro_3ga').press());
      await t.step('직접', () => t.plan('custom').press()); await t.step('경유 하나', () => t.place('hongdae_daeheung').press()); await t.step('경유 둘', () => t.place('namsan')?.press() ?? t.dialog.querySelectorAll('[data-place]')[4].press());
      await t.step('늦은 답', () => { t.answer(true, 0); }); await t.step('제 답', () => { t.answer(true, 0); });
      await t.step('경유 뺌', () => t.place('hongdae_daeheung').press()); await t.step('못 찾음', () => t.answer(false)); await t.step('마지막 자리', () => t.place('sillim_dong').press()); await t.step('출발점과 같음', () => t.place('euljiro_3ga').press());
      await t.step('지우기', () => t.find('[data-clear]').press()); await t.step('말 바꿈', () => t.tongue());
      await t.step('출발점 고치기', () => t.find('[data-origin]').press()); await t.step('출발', () => t.find('[data-go]').press());
    });
    await play('지도', { wide: true, armory: false }, async t => {
      await t.step('돌림', () => t.canvas.send('wheel', { deltaY: -300, offsetX: 200, offsetY: 100 })); await t.step('키움', () => t.find('.operation-zoom').firstElementChild.press()); await t.step('줄임', () => { for (let i = 0; i < 9; i++) t.find('.operation-zoom').lastElementChild.press(); });
      await t.step('조금 끎', () => { t.drag(1, 'down', 300, 200); t.drag(1, 'move', 302, 201); }); await t.step('놓아 고름', () => t.drag(1, 'up', 302, 201)); await t.step('답', () => t.answer());
      await t.step('끎', () => { t.drag(1, 'down', 300, 200); t.drag(1, 'move', 340, 260); t.drag(1, 'move', 350, 250); t.drag(1, 'up', 350, 250); });
      await t.step('두 손가락', () => { t.drag(1, 'down', 200, 200); t.drag(2, 'down', 400, 200); t.drag(3, 'down', 10, 10); t.drag(1, 'move', 150, 200); t.drag(2, 'move', 450, 220); t.drag(1, 'up', 150, 200); t.drag(2, 'cancel', 450, 220); });
      await t.step('다른 단추', () => { t.drag(1, 'down', 200, 200, 2); t.drag(1, 'move', 260, 200); t.drag(1, 'up', 260, 200); }); await t.step('바깥', () => { t.drag(1, 'down', 2, 2); t.drag(1, 'up', 2, 2); });
      await t.step('직접 짜며 누름', () => { t.plan('custom').press(); t.drag(1, 'down', 300, 200); t.drag(1, 'up', 300, 200); });
      await t.step('같은 크기', () => t.grow(600, 400)); await t.step('다른 크기', () => t.grow(900, 500)); await t.step('숨은 크기', () => t.grow(0, 0)); await t.step('닫기', () => t.find('[data-close]').press());
    });
    await play('이어서', { saved: custom, center: [37.5, 126.95] }, async t => {
      await t.step('답', () => t.answer()); await t.step('이어서', () => t.find('[data-resume]').press()); await t.step('답', () => t.answer());
      await t.step('하나 더', () => t.dialog.querySelectorAll('[data-place]')[5].press()); await t.step('답', () => t.answer());
      await t.step('지우기', () => t.find('[data-clear]').press()); await t.step('답', () => t.answer());
      await t.step('다시 이어서', () => t.find('[data-resume]').press()); await t.step('답', () => t.answer()); await t.step('출발점 바꿈', () => { t.find('[data-origin]').press(); t.place('euljiro_3ga').press(); }); await t.step('답', () => t.answer());
      await t.step('처음부터', () => t.find('[data-fresh]').press()); await t.step('답', () => t.answer()); await t.step('짧은 길', () => t.plan('short').press()); await t.step('출발', () => t.find('[data-go]').press());
    });
    await play('무장고', { saved: { ...custom, plan: 'long', stops: ['euljiro_3ga', 'sillim_dong'] } }, async t => {
      await t.step('무장고', () => t.find('[data-armory-tab]').press()); globals.broken = true; await t.step('못 엶', () => t.find('[data-armory-tab]').press()); globals.broken = false;
      await t.step('이어서', () => t.find('[data-resume]').press()); await t.step('무장고', () => t.find('[data-armory-tab]').press()); await t.step('글쇠', () => t.dialog.dispatchEvent(new Event('keydown')));
      await t.step('끊긴 답', () => t.answer(false)); await t.step('출발 막힘', () => t.find('[data-go]').press()); await t.step('시계', () => t.pass(100));
    });
    await play('짓는 동안 출발', { hold: true, center: [37.5, 126.95] }, async t => {
      await t.step('답', () => t.answer()); await t.step('세는 동안 출발', () => { t.dialog.dispatchEvent(new Event('pointerdown')); t.find('[data-go]').press(); }); await t.step('앞자리 지음', () => t.built()); await t.step('제자리 지음', () => t.built());
    });
    await play('짓는 동안 마음 바꿈', { hold: true }, async t => {
      await t.step('출발', () => { t.dialog.dispatchEvent(new Event('pointerdown')); t.find('[data-go]').press(); }); await t.step('다른 길', () => t.plan('long').press()); await t.step('지음', () => t.built()); await t.step('출발', () => t.find('[data-go]').press());
    });
    await play('짓다가 못 지음', { hold: true }, async t => { await t.step('출발', () => { t.dialog.dispatchEvent(new Event('pointerdown')); t.find('[data-go]').press(); }); await t.step('못 지음', () => t.built(false)); });
    await play('가려진 채', { hidden: true }, async t => { await t.step('가림', () => t.pass(60000)); await t.step('봄', () => { t.show(true); t.pass(1); }); await t.step('손댐', () => t.dialog.dispatchEvent(new Event('pointerdown'))); await t.step('지남', () => t.pass(20000)); });
    await play('답이 닫은 뒤', {}, async t => { await t.step('홍대', () => t.place('hongdae_daeheung').press()); await t.step('닫기', () => t.find('[data-close]').press()); await t.step('늦은 답', () => t.answer()); });
    await play('지금 자리에서 자동', { center: [37.5, 126.95] }, async t => { await t.step('답', () => t.answer()); await t.step('10초', () => t.pass(10000)); });
    await play('지금 자리에 길 없음', { center: [37.5, 126.95] }, async t => { await t.step('끊긴 답', () => t.answer(false)); await t.step('시계', () => t.pass(12000)); });
    await play('지도에서 직접', {}, async t => { await t.step('직접', () => t.plan('custom').press()); await t.step('빈 땅', () => { t.drag(1, 'down', 300, 200); t.drag(1, 'up', 300, 200); }); await t.step('끝까지 키움', () => { for (let i = 0; i < 9; i++) t.find('.operation-zoom').firstElementChild.press(); }); });
    await play('이어서 바로 지움', { saved: custom }, async t => { await t.step('이어서', () => t.find('[data-resume]').press()); await t.step('지우기', () => t.find('[data-clear]').press()); });
    await play('이어서 바로 처음부터', { saved: { ...custom, plan: 'short', stops: ['sillim_dong'] } }, async t => { await t.step('이어서', () => t.find('[data-resume]').press()); await t.step('처음부터', () => t.find('[data-fresh]').press()); await t.step('무장고 두 번', () => { t.find('[data-armory-tab]').press(); t.find('[data-armory-tab]').press(); }); });
    await play('그사이 다녀옴', { visits: ['hongdae_daeheung'] }, async t => { await t.step('이미 간 곳', () => t.plan('long').press()); });
    await play('크기 없음', { size: [0, 0], fail: true }); await play('첫 그림 없음', { blank: true, fail: true });
    await play('그만둠', { cancelled: () => true }, async () => {}); await play('끊김', { fail: false }, async t => { await t.step('신호', () => t.signal.abort()); });
    await play('미리 그리지 않음', { prepared: false, saved: custom }, async t => { await t.step('시계', () => t.pass(2000)); });
  } finally { console.error = error; }
  return lines.join('\n') + '\n';
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(new URL('./golden.txt', import.meta.url), await sessions());
