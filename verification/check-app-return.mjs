// 정본: [뒤로 내렸다 돌아올 때](../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// node verification/check-app-return.mjs <로컬 지도 주소> <기록 폴더> <chrome|webkit> <phone|desktop> [stay|again] [무너진 건물 수]
// stay 는 화면이 살아 있는 두 길과 저장 횟수, again 은 화면을 다시 여는 두 길만 본다. 안 적으면 모두 본다.
// 무너진 건물 수는 0, 3(안 적었을 때), 또는 더 큰 수다. 셋까지는 실제로 무너뜨리고, 나머지는 가까운 건물부터 무너진 것으로 적어 저장한다.
// 전투 중에 다른 앱에 갔다 돌아오는 길을 차례로 밟는다. 숨음과 소리 끊김은 로딩 막도, 새 요청도 없이 같은 전투가 이어져야 한다.
// WebGL 끊김과 버려진 페이지는 같은 자리에서 이어져야 하고, 돌아오는 데 걸린 시간과 받은 파일 수를 적는다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { chooseBattle, homePage, openHome, refuseAddress } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, out, engine, shape, part = 'all', count = '3'] = process.argv.slice(2);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape) && ['all', 'stay', 'again'].includes(part) && Number.isInteger(Number(count)));
const many = Number(count), name = [engine, shape, part, count].join('-'), limitMs = part === 'all' ? 480000 : 240000;
const report = { engine, shape, part, count: many, errors: [], wrong: [], stage: '화면 열기', steps: [], passed: false };
await mkdir(out, { recursive: true });
let browser, page, asked = [];
const press = target => shape === 'phone' ? target.tap() : target.click();

/** 틀린 것을 모아 두고 다음 길까지 밟는다. 끝에 하나라도 있으면 실패다. */
const judge = act => { try { act(); } catch (error) { report.wrong.push(String(error.message).slice(0, 700)); } };
const begin = stage => { report.stage = stage; };
/** 막힌 자리의 전투. */
const stuckAt = () => Promise.race([new Promise(done => setTimeout(done, 5000, '화면이 답하지 않는다')), page.evaluate(() => {
  const battle = window.__battle, veil = document.querySelector('[data-loading]:not([hidden]) .boot-loading');
  return { address: location.href, veil: veil?.textContent.replace(/\s+/g, ' ').slice(0, 120), clock: battle?.field.clock, wave: battle?.field.waves.number, foes: battle?.field.foesLeft?.().length, felling: window.felling?.map(b => b.key + ' ' + b.state + ' ' + b.hp) };
})]).catch(error => String(error).slice(0, 200));

/** 화면이 바뀌어도 막과 소리 장치를 지켜본다. 숨김은 브라우저 창 대신 문서의 값으로 흉내 낸다. */
function watch() {
  if (window !== window.top) return;
  const { connect, disconnect } = AudioNode.prototype, silent = new WeakMap(), contexts = new Set();
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
    contexts.add(to.context);
    if (!silent.has(to)) { const gain = to.context.createGain(); gain.gain.value = 0; connect.call(gain, to); silent.set(to, gain); }
    connect.call(this, silent.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) {
    if (silent.has(args[0])) args[0] = silent.get(args[0]);
    return disconnect.apply(this, args);
  };
  let hidden = false;
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible' });
  window.hide = on => { hidden = on; document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); };
  window.sound = { states: () => [...contexts].map(context => context.state), stop: () => Promise.all([...contexts].map(context => context.suspend())) };
  // 이 페이지의 표시. 다시 열면 바뀐다. WebKit 의 performance.timeOrigin 은 같은 페이지에서도 1ms 씩 달라진다.
  window.born = crypto.getRandomValues(new Uint32Array(2)).join();
  window.veils = 0;
  // 기기 저장소에 쓴 때. 다시 열 자리만 따로 센다.
  window.writes = [];
  const { setItem } = Storage.prototype, { replaceState } = history;
  Storage.prototype.setItem = function (key, value) { window.writes.push({ at: performance.now(), key: String(key), bytes: String(value).length }); return setItem.call(this, key, value); };
  history.replaceState = function (...args) { window.writes.push({ at: performance.now(), key: 'history' }); return replaceState.apply(this, args); };
  // 전투 중 15초마다 하는 저장(battle/on-page/keeper.js).
  const repeat = window.setInterval;
  window.setInterval = function (act, ms, ...rest) { if (ms === 15000 && /document\.hidden/.test(String(act))) window.periodic = act; return repeat.call(this, act, ms, ...rest); };
  const seen = () => {
    if ([...document.querySelectorAll('[data-loading]:not([hidden]) .boot-loading')].some(node => node.checkVisibility({ visibilityProperty: true }))) window.veils++;
    requestAnimationFrame(seen);
  };
  requestAnimationFrame(seen);
  const first = () => {
    const field = window.__battle?.field;
    if (field?.clock > 0) window.firstFoes = field.foesLeft();
    else requestAnimationFrame(first);
  };
  requestAnimationFrame(first);
}
const state = () => page.evaluate(() => {
  const { field, tankRoot, renderer } = window.__battle, ruins = field.ruinsLeft();
  return { foes: field.foesLeft(), waves: field.waves.checkpoint(field.clock), ruins: Object.entries(ruins.tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id)).sort(),
    standing: [...field.tiles.values()].flatMap(tile => (tile.houses ?? []).filter(b => b.state !== 'intact').map(b => b.key + ':' + b.state + ':' + Boolean(b.rubbleMesh))).sort(), clock: field.clock, wave: field.waves.number, seed: field.seed, at: [tankRoot.position.x, tankRoot.position.z], geometries: renderer.info.memory.geometries, sound: window.sound.states(), veils: window.veils, origin: window.born };
});
/** `at` 둘레 150m에서 무너졌다고 적힌 건물과, 그 가운데 잔해가 한 조각이라도 빠진 건물. 궤도로 밀어낸 조각(false)은 빠진 것이 아니다. */
const rubbleNear = at => page.evaluate(([x, z]) => {
  const { field, hooks } = window.__battle, seen = new Map();
  // 그려지는 묶음에 실제로 적힌 자리. 자료에 있어도 묶음이 꺼져 있으면 화면에는 없다.
  const placed = set => {
    if (!seen.has(set)) {
      const spots = new Set();
      for (const mesh of [set.mesh, ...set.lent ?? []]) if (mesh?.visible) for (let i = 0; i < mesh.count; i++) spots.add(mesh.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15).join());
      seen.set(set, spots);
    }
    return seen.get(set);
  };
  // `false` 는 궤도로 밀어낸 조각이고 `null` 은 자리를 빼앗긴 조각이다.
  const whole = ({ scraps = [] } = {}) => scraps.length > 0 && scraps.every(slot => slot === false || slot && placed(slot.set).has(slot.matrix.slice(12, 15).join()));
  const near = [...field.tiles.values()].flatMap(tile => tile.houses ?? []).filter(b => hooks.fallen.get(b.tile.id)?.has(b.id) && Math.hypot(b.x - x, b.z - z) < 150);
  return { fallen: near.map(b => b.key).sort(), lost: near.filter(b => !whole(b.rubbleMesh?.userData)).map(b => b.key).sort() };
}, at);
const troubles = report.troubles = [];
report.missing = [];
/** 전투가 설 때까지 기다린다. 화면 오류가 나온 뒤 25초 안에 서지 않으면 그 까닭을 적고 끝낸다. */
async function running() {
  const from = troubles.length;
  let watching;
  const stuck = new Promise((_, reject) => { watching = setInterval(() => { const first = troubles[from]; if (first && Date.now() - first.at > 25000) reject(new Error('전투가 서지 않았다: ' + troubles.slice(from, from + 4).map(({ text }) => text).join(' / ') + ' · 없는 파일 ' + report.missing.slice(0, 4).join(', '))); }, 1000); });
  try { await Promise.race([stuck, page.waitForFunction(() => window.__battle?.field.clock > .5 && !document.querySelector('[data-loading]:not([hidden]) .boot-loading')?.checkVisibility({ visibilityProperty: true }), null, { timeout: 150000 })]); } finally { clearInterval(watching); }
}
/** 한 길을 밟고 앞뒤의 전투, 막, 요청을 적는다. */
async function step(name, act) {
  begin(name);
  const before = await state();
  asked = [];
  const started = Date.now();
  await act();
  const ms = Date.now() - started;
  const after = await state(), row = { name, ms, before, after, asked: asked.length, kinds: {} };
  for (const path of asked) { const kind = path.match(/\/(tiles|meshes|audio)\//)?.[1] ?? path.split('.').pop().split('?')[0]; row.kinds[kind] = (row.kinds[kind] ?? 0) + 1; }
  row.paths = asked.slice(0, 40);
  report.steps.push(row);
  console.log(JSON.stringify({ name, ms, asked: row.asked, kinds: row.kinds, veils: after.veils - (after.origin === before.origin ? before.veils : 0), clock: [before.clock, after.clock].map(value => +value.toFixed(1)), wave: [before.wave, after.wave], sound: [before.sound, after.sound], moved: +Math.hypot(after.at[0] - before.at[0], after.at[1] - before.at[1]).toFixed(1) }));
  return row;
}
/** 다시 연 화면의 전투가 막 시작했을 때의 적과 잔해. 적은 곧 움직이므로 첫 걸음에서 읽는다. */
const firstFoes = () => page.evaluate(() => window.firstFoes);
const fallMs = 40000;
/** 가까운 보통 건물 넷을 때려 무너진 것의 열쇠를 돌려준다. */
async function topple() {
  const keys = await page.evaluate(() => {
    const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position;
    window.felling = field.near(x, z, 120).filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').slice(0, 4);
    return window.felling.map(b => b.key);
  });
  // 따로 만든 모형이 선 자리는 모형을 읽은 뒤에 무너지므로, 선 것은 다시 때린다.
  const hit = () => page.evaluate(() => {
    const { tankRoot, game } = window.__battle;
    for (const b of window.felling) if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new (tankRoot.position.constructor)(b.x, b.baseY + 3, b.z));
    return window.felling.map(b => ({ key: b.key, state: b.state, clock: +window.__battle.field.clock.toFixed(1), frame: window.__battle.renderer.info.render.frame }));
  });
  const from = Date.now();
  let seen;
  do { seen = await hit(); await page.waitForTimeout(500); } while (Date.now() - from < fallMs && seen.some(b => b.state !== 'ruined'));
  console.log('무너뜨리기', Date.now() - from, 'ms', JSON.stringify(seen));
  const fell = seen.filter(b => b.state === 'ruined').map(b => b.key);
  assert.ok(fell.length >= 2, '건물이 무너지지 않았다: ' + JSON.stringify(seen) + ' 고른 것 ' + keys.length);
  return fell;
}
/** 많이 무너진 전투의 저장을 만든다. 가까운 건물부터 무너진 것으로 적기만 하고, 다시 연 화면이 잔해를 놓는다. */
const noteMore = more => page.evaluate(more => {
  const { field, hooks, tankRoot } = window.__battle, { x, z } = tankRoot.position;
  const near = [...field.tiles.values()].flatMap(tile => tile.houses ?? []).filter(b => b.state === 'intact' && !b.lasting && !b.over).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  for (const b of near.slice(0, Math.max(0, more))) {
    if (!hooks.fallen.has(b.tile.id)) hooks.fallen.set(b.tile.id, new Set());
    hooks.fallen.get(b.tile.id).add(b.item.id);
  }
  // 열린 조각의 건물로 모자라면 떠나온 조각의 몫을 같은 길이의 번호로 채운다.
  for (let i = near.length; i < more; i++) {
    const tile = '900_' + i % 40;
    if (!hooks.fallen.has(tile)) hooks.fallen.set(tile, new Set());
    hooks.fallen.get(tile).add('gis_buildings/' + (11110000000000 + i) + ':0');
  }
}, more);
/** 전투 중 15초마다 하는 저장을 그대로 100번 불러 크기와 시간을 잰다. 만들기와 쓰기를 나눠 적어 오래 걸린 한 번의 까닭을 남긴다. */
const saving = () => page.evaluate(async () => {
  const counts = 100, rows = [], put = Storage.prototype.setItem, make = JSON.stringify;
  let writing = 0, making = 0, size = 0;
  Storage.prototype.setItem = function (key, value) { const at = performance.now(); put.call(this, key, value); writing += performance.now() - at; size += value.length; };
  JSON.stringify = function (...args) { const at = performance.now(), text = make.apply(this, args); making += performance.now() - at; return text; };
  try {
    // 실제 저장은 15초에 한 번이라 이어서 쓰지 않고 띄운다. Safari의 시계는 1ms 단위라 평균도 함께 본다.
    for (let i = 0; i < counts; i++) {
      const heap = performance.memory?.usedJSHeapSize;
      writing = making = size = 0;
      const at = performance.now();
      window.periodic();
      rows.push({ turn: i, ms: performance.now() - at, making, writing, size, freedKB: heap && Math.max(0, Math.round((heap - performance.memory.usedJSHeapSize) / 1024)) });
      await new Promise(done => setTimeout(done, 50));
    }
  } finally { Storage.prototype.setItem = put; JSON.stringify = make; }
  const ms = value => +value.toFixed(3), times = rows.map(row => row.ms).sort((a, b) => a - b), short = ({ turn, ms: all, making, writing, freedKB }) => ({ turn, ms: ms(all), making: ms(making), writing: ms(writing), freedKB });
  const list = window.__battle.field.ruinsLeft();
  return { length: rows.at(-1).size, listLength: make(list).length, ruins: Object.values(list.tiles).reduce((sum, ids) => sum + ids.length, 0),
    meanMs: ms(times.reduce((sum, value) => sum + value, 0) / counts), medianMs: ms(times[counts / 2]), p95Ms: ms(times[Math.ceil(counts * .95) - 1]), mostMs: ms(times.at(-1)), slowest: [...rows].sort((a, b) => b.ms - a.ms).slice(0, 5).map(short) };
});
let held;
/** 앱을 내린다. 그 순간 그리기가 멈추므로 이때 읽은 전투가 저장한 전투다. */
const away = async () => { await page.evaluate(() => window.hide(true)); held = await state(); held.near = await rubbleNear(held.at); };
const back = () => page.evaluate(() => window.hide(false));

/** 화면이 살아 있는 두 길과 저장 횟수. */
async function stay() {
  begin('저장 횟수');
  // 앞에 떠 있는 전투 20초 동안 쓴 횟수. 자리는 15초마다 적는다.
  report.writing = await page.evaluate(async () => {
    const from = window.writes.length, frame = window.__battle.renderer.info.render.frame;
    await new Promise(done => setTimeout(done, 20000));
    const keys = {};
    for (const { key } of window.writes.slice(from)) keys[key] = (keys[key] ?? 0) + 1;
    return { seconds: 20, frames: window.__battle.renderer.info.render.frame - frame, keys };
  });
  console.log('전투 20초의 저장', JSON.stringify(report.writing));
  report.saving = await saving();
  report.kept = await page.evaluate(() => localStorage.getItem('lq:argos-return')?.length);
  console.log('저장', JSON.stringify(report.saving), '기기에 적힌 글자', report.kept, '무너뜨린 건물', report.toppled.length);
  const hidden = await step('숨었다 돌아옴', async () => {
    await away(); await page.waitForTimeout(8000); await back(); await page.waitForTimeout(700);
  });
  const quiet = await step('소리 장치만 끊김', async () => {
    await page.evaluate(() => window.sound.stop()); await page.waitForTimeout(500);
    await page.keyboard.press('Shift'); await page.waitForTimeout(700);
  });
  judge(() => assert.ok((report.writing.keys['lq:argos-return'] ?? 0) <= 2, '전투 중 자리를 15초보다 자주 적는다'));
  judge(() => assert.ok(Object.values(report.writing.keys).reduce((sum, count) => sum + count, 0) < report.writing.frames / 10, '전투 중 저장소에 너무 자주 쓴다'));
  for (const row of [hidden, quiet]) {
    judge(() => assert.equal(row.after.origin, row.before.origin, row.name + ': 페이지를 다시 열었다'));
    judge(() => assert.equal(row.after.veils, row.before.veils, row.name + ': 로딩 막이 떴다'));
    judge(() => assert.ok(row.after.clock > row.before.clock, row.name + ': 전투가 멈췄다'));
  }
  judge(() => assert.ok(hidden.after.clock - hidden.before.clock < 6, '숨은 동안 전투가 흘렀다'));
}
/** 화면을 다시 여는 두 길. */
async function again() {
  const lost = await step('숨은 동안 WebGL이 끊김', async () => {
    await away();
    await page.evaluate(() => window.__battle.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await page.waitForTimeout(1500);
    const loaded = page.waitForEvent('domcontentloaded', { timeout: 60000 });
    await back(); await loaded; await running();
  });
  Object.assign(lost, { held, first: await firstFoes(), near: await rubbleNear(held.at) });
  const rebuilt = await page.evaluate(() => [...window.__battle.field.tiles.values()].flatMap(tile => tile.houses ?? []).filter(b => b.state === 'ruined').map(b => Boolean(b.rubbleMesh?.userData.scraps.some(Boolean) || b.rubbleMesh?.userData.cuts.length)));
  report.rebuilt = { ruined: rebuilt.length, shown: rebuilt.filter(Boolean).length };
  console.log('다시 선 잔해', JSON.stringify(report.rebuilt), '받은 것', report.noted ?? 0);
  await page.screenshot({ path: join(out, `${name}-끊긴-뒤.jpg`), type: 'jpeg', quality: 86 });
  const dropped = await step('숨은 동안 페이지가 버려짐', async () => {
    const address = page.url();
    // 버려진 탭이 전투의 주소로 다시 열려도 첫 화면이 먼저 뜬다. 거기서 `아르고스 투입`을 누르면 작전 화면 없이 이어진다.
    await away(); await page.goto('about:blank'); await refuseAddress(page, address);
    await chooseBattle(page, { resumes: true, press, wait: { timeout: 150000 } }); await running();
  });
  Object.assign(dropped, { held, first: await firstFoes(), near: await rubbleNear(held.at) });
  for (const row of [lost, dropped]) {
    judge(() => assert.ok(row.after.wave - row.held.wave <= 1, row.name + ': 웨이브가 건너뛰었다'));
    // 앱을 내린 뒤 멈춘 화면의 적이 그대로 선다.
    const list = foes => foes.map(foe => foe.id + ' ' + Math.round(foe.hp)).sort();
    judge(() => assert.deepEqual(list(row.first), list(row.held.foes), row.name + ': 싸우던 적이 다르다'));
    // 자리는 종류와 체력이 같은 것끼리 가장 가까운 것과 잰다. 전투기는 새로 들어온다.
    row.off = row.held.foes.filter(foe => foe.at).map(foe => Math.min(...row.first.filter(each => each.at && each.id === foe.id && Math.round(each.hp) === Math.round(foe.hp)).map(({ at }) => Math.hypot(at[0] - foe.at[0], at[2] - foe.at[2]))));
    console.log(row.name, '적', row.held.foes.length, '자리 차이(m)', JSON.stringify(row.off.map(off => +off.toFixed(1))), '무너진 건물', row.held.ruins.length);
    judge(() => assert.ok(row.off.every(off => off < 3), row.name + ': 적의 자리가 다르다'));
    const again = row.held.ruins.filter(key => !row.after.ruins.includes(key));
    judge(() => assert.deepEqual(again, [], row.name + ': 무너진 건물이 다시 섰다 ' + again.slice(0, 3)));
    const had = row.held.near.fallen, has = had.filter(key => row.near.fallen.includes(key) && !row.near.lost.includes(key));
    console.log(row.name, '전차 둘레 150m의 무너진 건물', had.length, '다시 연 뒤 잔해가 온전한 것', has.length);
    judge(() => assert.equal(has.length, had.length, row.name + ': 가까운 잔해가 빠졌다 ' + had.filter(key => !has.includes(key)).slice(0, 3)));
    for (const key of report.toppled) judge(() => assert.ok(row.after.standing.includes(key + ':ruined:true'), row.name + ': 잔해가 없다 ' + key));
    judge(() => assert.equal(row.after.seed, row.held.seed, row.name + ': 다른 전투를 열었다'));
  }
}
async function walk() {
  browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15 landscape' : 'Pixel 7 landscape'];
  const context = await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' });
  page = await context.newPage();
  await page.addInitScript(watch);
  await page.addInitScript(skipOpening);
  page.on('pageerror', error => report.errors.push(String(error)));
  // WebGL이 끊겼다는 알림은 검사가 일부러 낸 것이다. 없는 파일은 코드가 다른 이름으로 다시 받기도 하므로 적기만 한다.
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource|WebGL|context/i.test(message.text())) troubles.push({ at: Date.now(), text: message.text().slice(0, 600) }); });
  page.on('response', response => { const { pathname } = new URL(response.url()); if (response.status() >= 400 && !/^\/api\/|favicon|battle-prefetch\.json$/.test(pathname)) report.missing.push(`${response.status()} ${pathname}`); });
  page.on('request', request => { const { protocol, pathname } = new URL(request.url()); if (protocol.startsWith('http') && !pathname.startsWith('/api/')) asked.push(pathname); });
  const opened = Date.now();
  await openHome(page, origin, 'debug&seed=2', { path: homePage });
  await chooseBattle(page, { press, wait: { timeout: 150000 } });
  await running();
  report.opened = { ms: Date.now() - opened, asked: asked.length };
  console.log('처음 열기', JSON.stringify(report.opened));
  // 자동 조종을 멈추지 않는 키로 소리를 켠다.
  await page.keyboard.press('Shift');
  await page.waitForTimeout(6000);

  // 첫 무리가 다 나온 뒤에 건물을 무너뜨리고 잰다.
  begin('적을 기다림');
  await page.waitForFunction(() => window.__battle.field.foesLeft().length >= 3, null, { timeout: 40000 });
  report.toppled = [];
  if (many) {
    begin('건물을 무너뜨림');
    report.toppled = await topple();
    await noteMore(many - report.toppled.length);
    const noted = await page.evaluate(() => Object.entries(window.__battle.field.ruinsLeft().tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id)));
    report.noted = noted.length;
    for (const key of report.toppled) judge(() => assert.ok(noted.includes(key), '무너진 건물이 저장에 없다 ' + key));
  }
  await page.waitForTimeout(2000);
  if (part !== 'again') await stay();
  if (part !== 'stay') await again();
  begin('끝');
  judge(() => assert.deepEqual(report.errors, []));
}

let clock;
try {
  await Promise.race([walk(), new Promise((_, reject) => { clock = setTimeout(() => reject(new Error(limitMs / 1000 + '초 안에 끝나지 않았다')), limitMs); })]);
  assert.deepEqual(report.wrong, []);
  report.passed = true;
} catch (error) {
  report.failure = report.stage + ': ' + error;
  if (page) report.stuck = await stuckAt();
  await page?.screenshot({ path: join(out, `${name}-실패.jpg`), type: 'jpeg', quality: 80 }).catch(() => {});
  throw error;
} finally {
  clearTimeout(clock);
  await browser?.close();
  await writeFile(join(out, `${name}-return.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, part, stage: report.stage, wrong: report.wrong, stuck: report.stuck, passed: report.passed, failure: report.failure?.slice(0, 400), errors: report.errors.slice(0, 4), troubles: troubles.slice(0, 4).map(({ text }) => text.slice(0, 200)), missing: report.missing.slice(0, 6) }));
}
