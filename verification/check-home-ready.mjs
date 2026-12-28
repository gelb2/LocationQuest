// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// node verification/check-home-ready.mjs <로컬 주소> <기록 폴더> <chrome|webkit> [--faults] [--audible]
/* global top */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { nativeFrame } from './cheat/native-frame.mjs';
import { checkHomeAddress, chooseExplore, goHome, homeReady } from './mode-entry.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, out, engine, ...flags] = process.argv.slice(2);
const faults = flags.includes('--faults');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine));
const lib = JSON.parse(await readFile(new URL('../game-mode/public/audio/sounds.json', import.meta.url)));
const effects = Object.values(lib.sounds).filter(({ name }) => name !== 'LoFiBGM').flatMap(row => row.files).length;
const report = { engine, faults, errors: [], requests: [], captures: [], ready: [], passed: false };
await mkdir(out, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
let browser, page, injecting = false, failingStartup = false;
const save = () => writeFile(join(out, engine + '-home.json'), JSON.stringify(report, null, 2));
const quit = code => async () => {
  try { await browser?.close(); } finally { await save(); process.exit(code); }
};
process.once('SIGINT', quit(130));
process.once('SIGTERM', quit(143));

async function capture(name) {
  const file = engine + '-' + name + '.jpg';
  const bytes = engine === 'webkit' ? await nativeFrame(page)
    : await page.screenshot({ type: 'jpeg', quality: 86, timeout: 15000 });
  await writeFile(join(out, file), bytes);
  report.captures.push({ file, sha256: createHash('sha256').update(bytes).digest('hex') });
  await save();
}
async function ready() {
  const first = report.ready[0];
  await page.waitForFunction(() => {
    const node = document.getElementById('boot');
    return node && !node.hidden && (node.hasAttribute('data-error') || !node.hasAttribute('data-loading'));
  }, null, { timeout: 120000 });
  const info = await page.evaluate(() => {
    const node = document.getElementById('boot');
    const marks = Object.fromEntries(performance.getEntriesByType('mark').map(item => [item.name, item.startTime]));
    return {
      marks, error: node.hasAttribute('data-error'), text: node.innerText,
      previews: performance.getEntriesByName('서울 비행 화면 제출').at(-1)?.detail?.frames,
      work: [...node.querySelectorAll('progress')].map(p => p.closest('[data-work]')?.dataset.work),
      loaded: [...node.querySelectorAll('progress')].map(p => [p.value, p.max]),
      inert: node.querySelectorAll('nav[inert]').length,
      poster: getComputedStyle(node.querySelector('#boot-poster')).visibility,
      rest: node.hasAttribute('data-rest'),
      sameCanvas: window.firstMap === document.querySelector('#scene canvas'),
      waiting: [...document.querySelectorAll('.argos-operation')].map(dialog =>
        [dialog.open, dialog.inert, getComputedStyle(dialog).visibility, dialog.querySelector('.operation-log').textContent]),
      canvas: document.querySelectorAll('#scene canvas').length,
    };
  });
  report.ready.push(info);
  await save();
  assert.ok(!info.error && !info.inert && info.canvas, JSON.stringify([info, report.errors]));
  assert.equal(info.rest, Boolean(first));
  // 돌아온 메뉴는 세워 둔 지도가 다시 움직이면 그림을 걷는다. returnHome 이 그때를 기다린다.
  if (!first) assert.equal(info.poster, 'hidden');
  assert.deepEqual(info.waiting, first ? [] : [[false, true, 'hidden', '']]);
  assert.deepEqual(info.work, ['tiles', 'models', 'effects']);
  const mb = info.loaded[0][1];
  assert.ok(Number.isSafeInteger(mb) && mb > 0, '지도 용량 누락');
  assert.deepEqual(info.loaded, [[mb, mb], [32, 32], [effects, effects]]);
  assert.match(info.text, /둘러보기/);
  assert.match(info.text, /아르고스 투입/);
  const end = info.marks['첫 화면 준비 완료'];
  assert.equal(info.previews?.length, 3);
  assert.ok(info.previews.every((at, i) => at > (info.previews[i - 1] ?? 0) &&
    at <= info.marks['서울 비행 화면 제출']));
  assert.ok(info.marks['서울 비행 화면 제출'] <= info.marks['서울 진입 준비 완료']);
  for (const key of ['서울 진입 준비 완료', '작전 지도 준비 완료', '작전 화면 첫 그림', '서울 비행 첫 장면'])
    assert.ok(info.marks[key] > 0 && info.marks[key] <= end, JSON.stringify(info.marks));
  if (!first) assert.equal(info.marks['작전 화면 열기'], undefined);
  else {
    // 데스크톱은 2D 뒤의 지도를 그대로 꺼낸다. 새 메뉴 표시와 기존 비행 기록을 함께 확인한다.
    assert.ok(info.sameCanvas && report.backAt > end && info.marks['첫 화면 메뉴'] >= report.backAt);
    assert.deepEqual(info.previews, first.previews);
    assert.deepEqual(info.loaded, first.loaded);
    for (const key of ['작전 화면 첫 그림', '서울 비행 화면 제출', '서울 진입 준비 완료', '서울 비행 첫 장면', '첫 화면 준비 완료'])
      assert.equal(info.marks[key], first.marks[key], key + ' 다시 실행');
  }
  return end;
}
async function returnHome() {
  report.backAt = await page.evaluate(() => performance.now());
  await page.goBack({ waitUntil: 'commit' });
  await page.locator('#scene[data-mode="3d"]').waitFor({ state: 'attached' });
  await ready();
  await page.waitForFunction(() => {
    const node = document.getElementById('boot');
    return node.hasAttribute('data-live') && !node.hasAttribute('data-loading') && getComputedStyle(node.querySelector('#boot-poster')).visibility === 'hidden';
  }, null, { timeout: 15000 });
}
/** 첫 화면에서 앞으로 가도 둘러보기가 되살아나지 않는다. 주소도 첫 화면으로 남고, `둘러보기`를 눌러야 세워 둔 지도로 들어간다. */
async function refuseForward() {
  await page.goForward({ waitUntil: 'commit' });
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('city'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await homeReady(page);
  checkHomeAddress(page.url());
  await chooseExplore(page);
  assert.ok(await page.evaluate(() => window.firstMap === document.querySelector('#scene canvas')), '둘러보기가 지도를 새로 만들었다');
}
async function open2D() {
  await page.mouse.move(100, 100);
  await page.getByRole('button', { name: '2D 환경', exact: true }).click();
  await page.locator('#scene[data-mode="2d"]').waitFor({ state: 'attached', timeout: 90000 });
}
async function home() {
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  const loading = page.locator('#boot[data-loading] .boot-loading');
  await loading.waitFor({ timeout: 10000 });
  assert.ok((await loading.innerText()).includes('NOW LOADING'));
  report.loader = await page.evaluate(async () => {
    const cover = document.querySelector('#boot .boot-loading');
    const { left, top, right, bottom } = cover.getBoundingClientRect();
    const full = left <= 0 && top <= 0 && right >= innerWidth && bottom >= innerHeight;
    const open = !document.querySelector('#boot [data-entry]:not([hidden])') ||
      [...document.querySelectorAll('#boot [data-entry]')].every(a => getComputedStyle(a).visibility === 'hidden');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const ms = window.loaderAt ?? window.loaderFrame;
    return { ms, full, choicesHidden: open, measurement: window.loaderAt == null ? 'visible-frame' : 'element' };
  });
  assert.ok(report.loader.full && report.loader.choicesHidden, JSON.stringify(report.loader));
  assert.ok(report.loader.ms > 0 && report.loader.ms < 1000, JSON.stringify(report.loader));
  assert.equal(await page.locator('#boot nav[inert]').count(), 1);
  assert.equal(await page.locator('[data-entry]:visible').count(), 0);
  const entryPoints = await page.locator('#boot [data-entry]').evaluateAll(items => items.map(item => {
    const { left, top, width, height } = item.getBoundingClientRect();
    const x = left + width / 2, y = top + height / 2;
    return { x, y, covered: !!document.elementFromPoint(x, y)?.closest('.boot-loading') };
  }));
  assert.equal(entryPoints.length, 2);
  report.loader.pointer = entryPoints;
  const before = page.url();
  for (const { x, y, covered } of entryPoints) {
    assert.ok(covered, JSON.stringify(entryPoints));
    await page.mouse.click(x, y);
  }
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(page.url(), before);
  assert.equal(await page.locator('#boot[data-loading]').count(), 1);
  assert.equal(await page.locator('.argos-operation[open]').count(), 0);
}
try {
  browser = engine === 'webkit' ? await webkit.launch({ headless: true })
    : await launchGameChrome({ audible: flags.includes('--audible'), report });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    if (self !== top) return;
    performance.setResourceTimingBufferSize(6000);
    if (globalThis.PerformanceObserver?.supportedEntryTypes.includes('element')) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) if (entry.identifier === '서울 로딩')
          window.loaderAt ??= entry.renderTime || entry.startTime;
      }).observe({ type: 'element', buffered: true });
    }
    function firstFrame() {
      const label = document.querySelector('#boot[data-loading] .boot-loading strong');
      if (label?.offsetWidth && getComputedStyle(label).visibility === 'visible' && label.textContent.includes('NOW LOADING'))
        window.loaderFrame = performance.now();
      else if (performance.now() < 10000) requestAnimationFrame(firstFrame);
    }
    requestAnimationFrame(firstFrame);
  });
  page.on('pageerror', error => {
    if (injecting && String(error).includes('LQ-test-draw')) report.drawErrors = (report.drawErrors ?? 0) + 1;
    // 크기 관찰자의 알림은 남은 알림을 다음 장에 넘긴다는 뜻이고, 화면은 멈추지 않는다.
    else if (!/^ResizeObserver loop/.test(error.message)) report.errors.push(String(error));
  });
  page.on('console', line => {
    const text = line.text().slice(0, 320);
    if (failingStartup && line.type() === 'error') {
      (report.startupErrors ??= []).push(text);
      return;
    }
    if (injecting && text.includes('LQ-test-draw')) return;
    if (line.type() === 'error' || /GL_INVALID|INVALID_OPERATION|not big enough/i.test(text)) report.errors.push(text);
  });
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/navigation/') || path.endsWith('battle-prefetch.json') || /\.m?js$/.test(path) || path.includes('/audio/'))
      report.requests.push([path, report.ready.length]);
  });
  if (faults) {
    failingStartup = true;
    await page.addInitScript(() => {
      const error = console.error;
      const describe = value => value instanceof AggregateError
        ? value.errors.map(describe) : String(value?.stack ?? value).slice(0, 1024);
      console.error = function (...args) {
        for (const value of args) {
          if (value instanceof AggregateError) (window.startupCauses ??= []).push(describe(value));
        }
        error.apply(this, args);
      };
    });
    // 조작판이 이미 붙은 뒤에 읽는 모듈을 막아 초기화 중단을 재현한다.
    const part = /\/assets\/gun-camera-[^/]+\.js(?:\?.*)?$/;
    const controls = () => page.evaluate(() =>
      ['battle-hud', 'battle-command'].map(id => document.querySelectorAll('#' + id).length));
    await page.route(part, async route => {
      report.partial = await controls();
      await route.abort();
    });
    await home();
    await page.locator('#boot[data-error] .boot-retry').waitFor({ timeout: 90000 });
    assert.deepEqual(report.partial, [1, 1]);
    report.cleaned = await controls();
    assert.deepEqual(report.cleaned, [0, 0]);
    assert.equal(await page.locator('[data-entry]:visible').count(), 0);
    await page.unroute(part);
    report.startupCauses = await page.evaluate(() => window.startupCauses ?? []);
    assert.deepEqual(report.startupCauses, []);
    assert.ok(report.startupErrors?.length && !report.startupErrors.some(line => /AggregateError|GL_INVALID/.test(line)));
    await page.route('**/navigation/roads.bin.gz', route => route.abort());
    await home();
    await page.locator('#boot[data-error] .boot-retry').waitFor({ timeout: 90000 });
    assert.equal(await page.locator('[data-entry]:visible').count(), 0);
    await capture('준비-실패');
    await page.unroute('**/navigation/roads.bin.gz');
    await page.locator('.boot-retry').click();
    await page.waitForLoadState('domcontentloaded');
    failingStartup = false;
  } else {
    await home();
    await capture('로딩');
  }
  await page.waitForFunction(() => [...document.querySelectorAll('.boot-counts progress')].some(n => n.position > 0) ||
    document.querySelector('#boot[data-error]'), null, { timeout: 90000 });
  await capture('진행');
  const menuAt = await ready();
  await capture('메뉴');
  await page.evaluate(() => {
    window.firstMap = document.querySelector('#scene canvas');
    window.operationCanvas = document.querySelector('.argos-operation[data-preparing] canvas');
  });
  await page.locator('[data-entry=battle]').click();
  await page.locator('.argos-operation[open] [data-go]:enabled').waitFor();
  report.operation = await page.evaluate(() => ({
    opened: performance.getEntriesByName('작전 화면 열기').at(-1)?.startTime,
    painted: performance.getEntriesByName('작전 화면 첫 그림').length,
    reused: window.operationCanvas === document.querySelector('.argos-operation[open]:not([inert]) canvas'),
    clock: document.querySelector('.argos-operation .operation-log').textContent,
  }));
  assert.ok(report.operation.opened >= menuAt);
  assert.equal(report.operation.painted, 1);
  assert.equal(report.operation.reused, true);
  assert.match(report.operation.clock, /조작 입력 대기|AWAITING OPERATOR INPUT/);
  const final = page.getByRole('button', { name: '신림동 · 최종 목적지' });
  assert.match(await final.evaluate(button => getComputedStyle(button).boxShadow), /rgb\(117, 224, 210\)/);
  // 초읽기를 멈추는 첫 누름이 경유지 글자 위여도 같은 동작으로 길이 선택돼야 한다.
  const long = page.locator('.argos-operation [data-plan=long]');
  await long.locator('small').click();
  assert.equal(await long.getAttribute('aria-pressed'), 'true', '긴 길 설명을 처음 눌렀을 때 선택되지 않음');
  await page.locator('.argos-operation [data-plan=short]').click();
  const selected = await page.locator('.argos-operation [data-plan][aria-pressed=true]').evaluateAll(buttons =>
    buttons.map(n => [n.dataset.plan, getComputedStyle(n).borderTopColor]));
  assert.deepEqual(selected, [['short', 'rgb(250, 166, 91)']]);
  await capture('작전');
  await page.locator('.argos-operation [data-close]').click();
  await page.waitForFunction(() => !document.querySelector('.argos-operation'));
  assert.equal(await page.evaluate(() => window.operationCanvas.width + window.operationCanvas.height), 0);
  await page.evaluate(() => { delete window.operationCanvas; });
  await page.locator('[data-entry=explore]').click();
  await page.locator('#boot').waitFor({ state: 'hidden' });
  assert.ok(await page.evaluate(() => window.firstMap === document.querySelector('#scene canvas')));
  await capture('탐색');
  const count = path => report.requests.filter(([url]) => url.endsWith(path)).length;
  // 2D 지도까지 든 스크립트 목록도 메뉴를 열기 전에 한 번 받는다. 메뉴 뒤의 요청은 아래에서 본다.
  assert.equal(count('battle-prefetch.json'), 1);
  if (!faults) assert.equal(count('navigation/roads.bin.gz'), 1);
  report.after = report.requests.filter(([, n]) => n > 0).map(([path]) => path);
  // JS가 메뉴를 보여 준 시각과 Playwright가 이를 읽은 시각 사이의 요청도 센다.
  report.afterTiming = await page.evaluate(start => performance.getEntriesByType('resource')
    .filter(item => item.startTime >= start)
    .map(item => ({ path: new URL(item.name).pathname, at: item.startTime }))
    .filter(({ path }) => path.includes('/navigation/') || path.endsWith('battle-prefetch.json') ||
      /\.m?js$/.test(path) || path.includes('/audio/')), menuAt);
  assert.deepEqual(report.afterTiming, []);
  assert.deepEqual(report.after, []);
  if (faults) {
    injecting = true;
    await page.evaluate(() => {
      window.throwCount = 3;
      const gl = WebGL2RenderingContext.prototype, draw = gl.drawElements;
      gl.drawElements = function (...args) {
        if (this.canvas === window.firstMap && window.throwCount > 0) {
          if (--window.throwCount === 0) gl.drawElements = draw;
          throw new Error('LQ-test-draw');
        }
        return draw.apply(this, args);
      };
    });
    await page.locator('.frame-stalled[open]').waitFor();
    await capture('계속하기');
    assert.equal(report.drawErrors, 3);
    await page.locator('.frame-stalled button').first().click();
    await page.locator('.frame-stalled').waitFor({ state: 'detached' });
    injecting = false;
  }
  if (faults) {
    report.stage = '2D 자료를 기다리던 중 첫 화면 복귀';
    await save();
    // 2D의 응답은 3D가 돌아온 뒤에 보낸다. 늦은 요청이 새 지도의 자료를 바꾸면 안 된다.
    const manifest = /\/data\/[^/]+\/manifest\.json(?:\?.*)?$/;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route(manifest, async route => {
      await pending;
      await route.continue();
    }, { times: 1 });
    try {
      const requested = page.waitForRequest(manifest, { timeout: 15000 });
      await page.getByRole('button', { name: '2D 환경', exact: true }).click();
      const request = await requested;
      await returnHome();
      release();
      assert.ok((await request.response())?.ok());
      await refuseForward();
      assert.equal(await page.locator('#overlay:visible').count(), 0);
      report.interrupted2D = true;
    } finally {
      release();
      await page.unroute(manifest);
    }
  }
  report.stage = '탐색에서 2D 열기';
  await save();
  await open2D();
  report.stage = '2D에서 첫 화면으로 복귀';
  await save();
  await returnHome();
  await capture('재진입');
  report.stage = '앞으로 가기를 거부한 뒤 둘러보기에서 2D로 복귀';
  await save();
  await refuseForward();
  await open2D();
  report.stage = '2D에서 메인화면으로 나가기';
  await save();
  await goHome(page);
  assert.ok(await page.evaluate(() => document.querySelector('#boot').hasAttribute('data-rest') && window.firstMap === document.querySelector('#scene canvas')), '나가기 단추가 세워 둔 지도를 쓰지 않았다');
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  if (page && !page.isClosed()) report.diagnostic = await page.evaluate(() => ({
    mode: document.querySelector('#scene')?.dataset.mode,
    screen: document.querySelector('#boot')?.hidden,
    status: document.querySelector('#overlay:not([hidden])')?.innerText.slice(0, 200),
    errors: performance.getEntriesByType('resource').filter(r => r.responseStatus >= 400).slice(-8)
      .map(r => [r.responseStatus, new URL(r.name).pathname])
  })).catch(() => null);
  if (page && !page.isClosed()) await capture('진단').catch(() => {});
  throw error;
} finally {
  try { await browser?.close(); }
  finally { await save(); console.log(JSON.stringify({ engine, passed: report.passed, failure: report.failure, errors: report.errors.length })); }
}
