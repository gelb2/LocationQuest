// 정본: [뒤로 내렸다 돌아올 때](../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// node verification/check-app-return.mjs <로컬 지도 주소> <기록 폴더> <chrome|webkit> <phone|desktop>
// 전투 중에 다른 앱에 갔다 돌아오는 길을 차례로 밟는다. 숨음과 소리 끊김은 로딩 막도, 새 요청도 없이 같은 전투가 이어져야 한다.
// WebGL 끊김과 버려진 페이지는 같은 자리에서 이어져야 하고, 돌아오는 데 걸린 시간과 받은 파일 수를 적는다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';

const [origin, out, engine, shape] = process.argv.slice(2);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape));
const report = { engine, shape, errors: [], steps: [], passed: false };
await mkdir(out, { recursive: true });
let browser, page, asked = [];

/** 화면이 바뀌어도 막과 소리 장치를 지켜본다. 숨김은 브라우저 창 대신 문서의 값으로 흉내 낸다. */
function watch() {
  if (window !== top) return;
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
  window.veils = 0;
  // 기기 저장소에 쓴 때. 다시 열 자리만 따로 센다.
  window.writes = [];
  const { setItem } = Storage.prototype, { replaceState } = history;
  Storage.prototype.setItem = function (key, value) { window.writes.push({ at: performance.now(), key: String(key), bytes: String(value).length }); return setItem.call(this, key, value); };
  history.replaceState = function (...args) { window.writes.push({ at: performance.now(), key: 'history' }); return replaceState.apply(this, args); };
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
    standing: [...field.tiles.values()].flatMap(tile => (tile.houses ?? []).filter(b => b.state !== 'intact').map(b => b.key + ':' + b.state + ':' + Boolean(b.rubbleMesh))).sort(), clock: field.clock, wave: field.waves.number, seed: field.seed, at: [tankRoot.position.x, tankRoot.position.z], geometries: renderer.info.memory.geometries, sound: window.sound.states(), veils: window.veils, origin: performance.timeOrigin };
});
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
/** 가까운 보통 건물 셋을 무너뜨린다. */
const topple = () => page.evaluate(() => {
  const { field, tankRoot, game } = window.__battle, { x, z } = tankRoot.position;
  const near = field.near(x, z, 120).filter(b => !b.isDeck && !b.lasting && b.state === 'intact').slice(0, 3);
  for (const b of near) game.damageBuilding(b, b.maxHp * 4, new (tankRoot.position.constructor)(b.x, b.baseY + 3, b.z));
  return near.map(b => b.key);
});
/** 저장 한 번의 크기와 시간. */
const saving = () => page.evaluate(() => {
  const times = [];
  let size = 0;
  for (let i = 0; i < 40; i++) {
    const at = performance.now(), text = JSON.stringify(window.__battle.recoveryStart);
    localStorage.setItem('lq:check-size', text);
    times.push(performance.now() - at); size = text.length;
  }
  localStorage.removeItem('lq:check-size');
  times.sort((a, b) => a - b);
  const { foes, ruins, waves } = window.__battle.recoveryStart;
  return { bytes: size, added: JSON.stringify({ foes, ruins, waves }).length, foes: foes.length, medianMs: +times[20].toFixed(3), mostMs: +times[39].toFixed(3) };
});
let held;
/** 앱을 내린다. 그 순간 그리기가 멈추므로 이때 읽은 전투가 저장한 전투다. */
const away = async () => { await page.evaluate(() => window.hide(true)); held = await state(); };
const back = () => page.evaluate(() => window.hide(false));

try {
  browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15 landscape' : 'Pixel 7 landscape'];
  const context = await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' });
  page = await context.newPage();
  await page.addInitScript(watch);
  page.on('pageerror', error => report.errors.push(String(error)));
  // WebGL이 끊겼다는 알림은 검사가 일부러 낸 것이다. 없는 파일은 코드가 다른 이름으로 다시 받기도 하므로 적기만 한다.
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource|WebGL|context/i.test(message.text())) troubles.push({ at: Date.now(), text: message.text().slice(0, 600) }); });
  page.on('response', response => { const { pathname } = new URL(response.url()); if (response.status() >= 400 && !/^\/api\/|favicon|battle-prefetch\.json$/.test(pathname)) report.missing.push(`${response.status()} ${pathname}`); });
  page.on('request', request => { const { protocol, pathname } = new URL(request.url()); if (protocol.startsWith('http') && !pathname.startsWith('/api/')) asked.push(pathname); });
  const opened = Date.now();
  await page.goto(new URL('?debug&seed=2&city=seoul&view=3d&battle=1', origin).href, { waitUntil: 'domcontentloaded' });
  await running();
  report.opened = { ms: Date.now() - opened, asked: asked.length };
  console.log('처음 열기', JSON.stringify(report.opened));
  // 자동 조종을 멈추지 않는 키로 소리를 켠다.
  await page.keyboard.press('Shift');
  await page.waitForTimeout(6000);

  // 첫 무리가 다 나온 뒤에 건물을 무너뜨리고 잰다.
  await page.waitForFunction(() => window.__battle.field.foesLeft().length >= 3, null, { timeout: 40000 });
  report.toppled = await topple();
  await page.waitForFunction(keys => keys.every(key => Object.entries(window.__battle.field.ruinsLeft().tiles).some(([tile, ids]) => ids.some(id => tile + '|' + id === key))), report.toppled, { timeout: 20000 });
  await page.waitForTimeout(8000);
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
  console.log('저장', JSON.stringify(report.saving), '무너뜨린 건물', report.toppled.length);
  const hidden = await step('숨었다 돌아옴', async () => {
    await away(); await page.waitForTimeout(8000); await back(); await page.waitForTimeout(700);
  });
  const quiet = await step('소리 장치만 끊김', async () => {
    await page.evaluate(() => window.sound.stop()); await page.waitForTimeout(500);
    await page.keyboard.press('Shift'); await page.waitForTimeout(700);
  });
  const lost = await step('숨은 동안 WebGL이 끊김', async () => {
    await away();
    await page.evaluate(() => window.__battle.renderer.getContext().getExtension('WEBGL_lose_context').loseContext());
    await page.waitForTimeout(1500);
    const loaded = page.waitForEvent('domcontentloaded', { timeout: 60000 });
    await back(); await loaded; await running();
  });
  Object.assign(lost, { held, first: await firstFoes() });
  await page.screenshot({ path: join(out, `${engine}-${shape}-끊긴-뒤.jpg`), type: 'jpeg', quality: 86 });
  const dropped = await step('숨은 동안 페이지가 버려짐', async () => {
    const address = page.url();
    await away(); await page.goto('about:blank'); await page.goto(address, { waitUntil: 'domcontentloaded' }); await running();
  });
  Object.assign(dropped, { held, first: await firstFoes() });
  for (const row of [hidden, quiet]) {
    assert.equal(row.after.origin, row.before.origin, row.name + ': 페이지를 다시 열었다');
    assert.equal(row.after.veils, row.before.veils, row.name + ': 로딩 막이 떴다');
    assert.ok(row.after.clock > row.before.clock, row.name + ': 전투가 멈췄다');
  }
  assert.ok(hidden.after.clock - hidden.before.clock < 6, '숨은 동안 전투가 흘렀다');
  for (const row of [lost, dropped]) {
    assert.ok(row.after.wave - row.held.wave <= 1, row.name + ': 웨이브가 건너뛰었다');
    // 앱을 내린 뒤 멈춘 화면의 적이 그대로 선다.
    const list = foes => foes.map(foe => foe.id + ' ' + Math.round(foe.hp)).sort();
    assert.deepEqual(list(row.first), list(row.held.foes), row.name + ': 싸우던 적이 다르다');
    // 자리는 종류와 체력이 같은 것끼리 가장 가까운 것과 잰다. 전투기는 새로 들어온다.
    row.off = row.held.foes.filter(foe => foe.at).map(foe => Math.min(...row.first.filter(each => each.at && each.id === foe.id && Math.round(each.hp) === Math.round(foe.hp)).map(({ at }) => Math.hypot(at[0] - foe.at[0], at[2] - foe.at[2]))));
    console.log(row.name, '적', row.held.foes.length, '자리 차이(m)', JSON.stringify(row.off.map(off => +off.toFixed(1))), '무너진 건물', row.held.ruins.length);
    assert.ok(row.off.every(off => off < 3), row.name + ': 적의 자리가 다르다');
    for (const key of row.held.ruins) assert.ok(row.after.ruins.includes(key), row.name + ': 무너진 건물이 다시 섰다 ' + key);
    for (const key of report.toppled) assert.ok(row.after.standing.includes(key + ':ruined:true'), row.name + ': 잔해가 없다 ' + key);
    assert.equal(row.after.seed, row.held.seed, row.name + ': 다른 전투를 열었다');
  }
  assert.ok((report.writing.keys['lq:argos-return'] ?? 0) <= 2, '전투 중 자리를 15초보다 자주 적는다');
  assert.ok(Object.values(report.writing.keys).reduce((sum, count) => sum + count, 0) < report.writing.frames / 10, '전투 중 저장소에 너무 자주 쓴다');
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  await page?.screenshot({ path: join(out, `${engine}-${shape}-실패.jpg`), type: 'jpeg', quality: 80 }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-return.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure?.slice(0, 400), errors: report.errors.slice(0, 4), troubles: troubles.slice(0, 4).map(({ text }) => text.slice(0, 200)), missing: report.missing.slice(0, 6) }));
}
