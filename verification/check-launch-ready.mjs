// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-launch-ready.mjs <로컬 주소, 모든 길은 빌드 폴더> <기록 폴더> <chrome|webkit> <phone|desktop> [짧은 길|중간 길|긴 길|자동 출발|바로 열기|무너진 채 다시 열기|모든 길] [첫 화면|탐색|첫 화면에서 탐색|2D 주소|길 이름]
// 첫 화면의 로딩이 끝난 뒤 투입과 출발을 눌러 전투까지 간다. 로딩 막이 다시 뜨거나, 모형·효과음·스크립트나 출발지의 지도 조각을 새로 받으면 실패한다.
// `바로 열기`는 전투 주소를 열면 첫 화면이 뜨는지 보고 거기서 투입한다. 두 길 모두 전차 둘레의 고운 평면도를 로딩에서 올렸는지도 본다. `무너진 채 다시 열기`는 건물 셋이 무너진 저장을 남기고 전투 주소를 다시 열어 첫 화면에서 잇는다(ruins-entry.mjs).
// 지도에서 투입하는 길은 모두 `메인화면으로 나가기`로 첫 화면에 나온 뒤 `아르고스 투입`을 누른다(mode-entry.mjs).
// `모든 길` 은 첫 화면·3D·2D·전투 주소에서 투입까지 가고, 나왔다가 다시 투입하고, 동네를 옮긴다(late-requests.mjs journeys). 뒤에 길 이름을 적으면 그 길만 돈다. 주소 대신 빌드 폴더를 적는다. 검사가 운영과 같은 캐시 규칙으로 서버를 열고(kept-build.mjs), 막이 걷힌 뒤 지도 조각 말고 본문을 내려받은 파일이 있으면 실패한다. 임시 창은 받은 파일을 남기지 않아 길마다 새 프로필로 연다.
// 작전 지도에서 네 언어를 차례로 바꿔도 새로 받으면 실패한다. `탐색` 은 구역이 적힌 3D 링크를 받아 첫 화면에서 둘러보기를 누른 서울 지도에서 시작한다. 이때 막이 걷힌 뒤 투입을 누르기 전에 둘레의 조각이나 먼 땅을 새로 받아도 실패한다. 출발지 조각은 보던 자리와 달라 세지 않는다.
// `첫 화면에서 탐색` 은 첫 화면의 둘러보기로 들어간 뒤, `2D 주소` 는 2D 링크로 둘러보기를 열어 3D 단추를 누른 뒤 투입한다. `자동 출발` 은 작전 지도를 건드리지 않고 초읽기를 기다린다. 출발지를 다 지을 때까지 작전 화면에서 기다리므로 이때도 로딩 막이 뜨면 실패한다.
// `무너진 채 다시 열기`만 `__battle` 을 읽으므로 치트 빌드(npm run build:cheat, npm run cheat)를 연다. 나머지 길은 손잡이 없이 화면의 HUD 로 판정해 운영 빌드에서 돈다. `timings` 의 `firstBattleDrawObservedMs`, `uncoveredBattleFrameObservedMs` 는 치트 빌드에서만 적힌다.
// `timings` 는 마지막 문서의 시계로 투입마다 시각을 적는다. `나왔다 다시 투입` 에서는 전투에서 나온 요청과 다음 투입이 한 문서에 남는다. 못 본 값은 null 이다.
// `tabIcons` 는 `모든 길`에서 막이 걷힌 뒤 받은 탭 아이콘을 서버 시각과 바이트로 적는다.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, devices, webkit } from 'playwright-core';
import { installedChrome } from './browser.mjs';
import { launchGameChrome } from './cheat/chrome.mjs';
import { serveKept } from './kept-build.mjs';
import { brokenShader } from './launch-health.mjs';
import { journeys, takeJourney } from './late-requests.mjs';
import { battleReady, chooseBattle, exploreReady, goHome, homeReady, openHome, openPlace, refuseAddress } from './mode-entry.mjs';
import { reopenInRuins } from './launch-ruins.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, out, engine, shape, route = '중간 길', from = '첫 화면'] = process.argv.slice(2);
if (route === '모든 길') assert.ok(existsSync(join(origin, 'game-map/index.html')), '모든 길은 빌드 폴더로 돈다');
else assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape) && ['짧은 길', '중간 길', '긴 길', '자동 출발', '바로 열기', '무너진 채 다시 열기', '모든 길'].includes(route) && (route !== '모든 길' ? ['첫 화면', '탐색', '첫 화면에서 탐색', '2D 주소'] : process.argv[7] ? Object.keys(journeys) : [from]).includes(from));
const direct = from === '탐색', home = from.startsWith('첫 화면'), automatic = route === '자동 출발';
const report = { engine, shape, route, from, errors: [], fetched: [], timings: {}, passed: false };
const tileId = path => path.match(/\/(?:tiles|starts)\/(-?\d+_-?\d+)(?:\/|-[\da-f]+\.(?:bin|json(?:\.gz)?)|$)/)?.[1];
await mkdir(out, { recursive: true });
await takeSlot(console.log);
let browser, page;
/** 페이지 안에서 돈다. */
function silence() {
  // WebKit에는 음소거 인수가 없다. 소리를 풀고 섞는 일은 그대로 두고 마지막 출력만 막는다.
  const { connect, disconnect } = AudioNode.prototype, silent = new WeakMap();
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
    if (!silent.has(to)) { const gain = to.context.createGain(); gain.gain.value = 0; connect.call(gain, to); silent.set(to, gain); }
    connect.call(this, silent.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) {
    if (silent.has(args[0])) args[0] = silent.get(args[0]);
    return disconnect.apply(this, args);
  };
}
/** 페이지에서 입력·준비·그림을 관측한다. 시각은 문서가 열린 뒤 지난 밀리초다. */
function watchLaunchTimings() {
  const attempts = [], now = () => performance.now();
  const visible = element => element?.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  let attempt, handoff, restoreDraw;

  function afterVeils(record, canvas) {
    if (record !== attempt || document.body.hasAttribute('data-boot')) return;
    const fade = document.querySelector('#argos-opening, #mode-fade:not([hidden])');
    if (!document.hidden && !fade && document.body.hasAttribute('data-battle') && visible(canvas)) {
      const loading = [...document.querySelectorAll('[data-loading]:not([hidden])')].some(visible);
      if (!loading) { record.uncoveredBattleFrameObservedMs = now(); return; }
    }
    requestAnimationFrame(() => afterVeils(record, canvas));
  }

  function watchDraw() {
    const battle = window.__battle, film = battle?.world.film, record = attempt;
    if (!film) return;
    const render = film.render;
    restoreDraw = () => { film.render = render; restoreDraw = undefined; };
    // 비행·무장고·미리 그린 버퍼를 빼고, 전투 카메라가 주 캔버스에 그린 호출이 돌아온 때를 적는다.
    film.render = function (...args) {
      const [scene, camera, , , output] = args;
      const result = render.apply(this, args);
      if (output == null && scene === battle.world.scene && camera === battle.camera && !document.hidden && !document.body.hasAttribute('data-boot')) {
        record.firstBattleDrawObservedMs = now();
        restoreDraw();
        requestAnimationFrame(() => afterVeils(record, battle.renderer.domElement));
      }
      return result;
    };
  }

  window.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    if (event.target.closest('#boot [data-entry=battle]:enabled')) {
      handoff?.disconnect();
      restoreDraw?.();
      attempt = {
        deployClickMs: now(), launchClickMs: null, openingFrameObservedMs: null,
        firstBattleDrawObservedMs: null, uncoveredBattleFrameObservedMs: null, returnHomeRequestedMs: null,
      };
      attempts.push(attempt);
      // 첫 화면을 닫은 다음 프레임에 전투 카메라가 켜진다(mapped/change-mode.js).
      const boot = document.getElementById('boot');
      handoff = new MutationObserver(() => {
        if (!boot.hidden) return;
        handoff.disconnect();
        watchDraw();
      });
      handoff.observe(boot, { attributes: true, attributeFilter: ['hidden'] });
    } else if (attempt && event.target.closest('.argos-operation[open] [data-go]:enabled')) {
      attempt.launchClickMs ??= now();
    }
  }, true);
  window.addEventListener('lq:home', () => {
    if (attempt && document.body.hasAttribute('data-battle')) attempt.returnHomeRequestedMs ??= now();
  });
  window.addEventListener('lq:opening', event => {
    if (!attempt || !event.detail.on) return;
    const record = attempt;
    // 오프닝이 자기 첫 그림을 예약한 뒤 같은 프레임에서 표시 상태를 읽는다.
    queueMicrotask(() => requestAnimationFrame(() => {
      if (record === attempt && !document.hidden && visible(document.querySelector('#argos-opening #stage'))) record.openingFrameObservedMs ??= now();
    }));
  });
  window.__lqLaunchTimings = () => ({
    timeOriginMs: performance.timeOrigin,
    sameDocumentReentry: attempts.some((record, i) => record.returnHomeRequestedMs !== null && attempts[i + 1]?.deployClickMs >= record.returnHomeRequestedMs),
    attempts: attempts.map((record, i) => {
      const before = attempts[i + 1]?.deployClickMs ?? Infinity;
      const mark = name => performance.getEntriesByName(name, 'mark').find(({ startTime }) => startTime >= record.deployClickMs && startTime < before)?.startTime ?? null;
      return { ...record, openingStartedMs: mark('오프닝 시작'), battlePreparedMs: mark('오프닝 뒤 준비 끝'), battleRevealStartedMs: mark('오프닝에서 전투로') };
    }),
  });
}

/** 페이지 안에서 돈다. 운영 빌드에서도 보이는 전투의 첫 화면: 오프닝, 전환 막, 로딩, 작전 화면이 걷히고 전투 HUD 가 보인다. */
function battleShown() {
  const shown = element => element?.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  return Boolean(document.body?.hasAttribute('data-battle') && !document.body.hasAttribute('data-boot')
    && !document.querySelector('#argos-opening, #mode-fade:not([hidden]), .argos-operation[open]')
    && ![...document.querySelectorAll('[data-loading]:not([hidden])')].some(shown) && shown(document.getElementById('battle-hud')));
}
const readLaunchTimings = screen => screen.evaluate(() => window.__lqLaunchTimings?.() ?? null).catch(() => null);
/** 받은 파일이 다음 페이지까지 남는 새 프로필. */
const openProfile = (folder, options) => engine === 'webkit' ? webkit.launchPersistentContext(folder, options)
  : chromium.launchPersistentContext(folder, { ...options, executablePath: installedChrome, args: ['--use-angle=metal', '--mute-audio'] });
/** 오류와 받지 못한 파일을 적고 소리를 끈 새 방문. */
async function visit(phone, profile) {
  const options = { ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' };
  const context = profile ? await openProfile(profile, options) : await browser.newContext(options);
  page = await context.newPage();
  await page.addInitScript(silence);
  await page.addInitScript(skipOpening);
  await page.addInitScript(watchLaunchTimings);
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('console', line => { if (brokenShader(line.text()) || line.type() === 'error' && !line.text().startsWith('Failed to load resource')) report.errors.push(line.text().slice(0, 400)); });
  // 로컬 서버에는 운영 API가 없다. 다른 파일을 받지 못하면 실패다.
  page.on('response', response => { if (response.status() >= 400 && !new URL(response.url()).pathname.startsWith('/api/')) report.errors.push(response.status() + ' ' + response.url()); });
  return context;
}
/** 길마다 새로 온 방문으로 돌고, 막이 걷힌 뒤 내려받은 파일을 바이트와 함께 적는다. `asked` 는 그대로인지 서버에 묻기만 한 것까지 센 요청의 수다. */
async function everyWay(phone) {
  report.late = {}; report.asked = {}; report.tabIcons = {};
  const server = await serveKept(origin);
  try {
    for (const name of process.argv[7] ? [from] : Object.keys(journeys)) {
      const profile = await mkdtemp(join(tmpdir(), 'lq-visit-')), before = server.sent.length, context = await visit(phone, profile);
      try {
        const watch = await takeJourney(page, server.origin, name), served = server.sent.slice(before);
        const { late, tabIcons } = watch.classify(served);
        report.late[name] = late; report.tabIcons[name] = tabIcons; report.asked[name] = watch.late().length;
        // 아무것도 보지 못한 검사가 통과하지 않게 한다.
        assert.ok(served.length > 50 && watch.veils.some(([, on]) => !on), name + ': 로딩을 보지 못했다');
        await page.screenshot({ path: join(out, `${engine}-${shape}-${name}.jpg`), type: 'jpeg', quality: 84 });
      } finally {
        report.timings[name] = await readLaunchTimings(page);
        await context.close();
        await rm(profile, { recursive: true, force: true });
      }
    }
  } finally { await server.close(); }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(Object.entries(report.late).filter(([, late]) => late.length), [], '막이 걷힌 뒤 파일을 내려받았다');
  report.passed = true;
}
try {
  if (route !== '모든 길') browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15 landscape' : 'Pixel 7 landscape'];
  if (route === '모든 길') await everyWay(phone);
  else {
  await visit(phone);
  await page.addInitScript(() => {
    window.veils = [];
    // 기본값은 250개라 첫 로딩의 파일만으로 찬다.
    performance.setResourceTimingBufferSize(5000);
    const seen = () => {
      const veil = [...document.querySelectorAll('[data-loading]:not([hidden]) .boot-loading')].some(n => n.checkVisibility({ visibilityProperty: true }));
      const map = document.getElementById('scene');
      if (!window.liftedAt && map?.dataset.mode && document.getElementById('overlay')?.hidden && !document.querySelector('[data-loading]:not([hidden])')) window.liftedAt = performance.now();
      if (window.pressedAt && veil) window.veils.push(Math.round(performance.now() - window.pressedAt));
      requestAnimationFrame(seen);
    };
    requestAnimationFrame(seen);
  });
  let pressed = false;
  const flown = new Set();
  page.on('request', request => {
    const { protocol, pathname } = new URL(request.url());
    const tile = pathname.match(/\/(?:tiles|meshes)\/(-?\d+_-?\d+)/)?.[1];
    // 새 페이지는 앞 페이지가 받은 조각을 들고 있지 않다.
    if (request.isNavigationRequest()) flown.clear();
    if (!pressed) { if (tile) flown.add(tile); return; }
    // 누르기 전에 첫 화면의 비행이 요청한 조각의 건물 파일은 투입과 상관없다.
    if (pathname.includes('/meshes/') && flown.has(tile)) return;
    if (protocol.startsWith('http') && !pathname.startsWith('/api/')) report.fetched.push(pathname);
  });
  const plans = () => page.evaluate(() => performance.getEntriesByName('전투 평면도 준비 완료').map(({ startTime, detail }) => ({ at: Math.round(startTime), tiles: detail.tiles })));
  const resources = () => page.evaluate(() => performance.getEntriesByType('resource').map(({ name, startTime, responseEnd }) => ({ path: new URL(name).pathname, startTime, responseEnd })));
  if (route === '무너진 채 다시 열기') {
    await reopenInRuins(page, report, origin);
    await page.screenshot({ path: join(out, `${engine}-${shape}-${route}-전투.jpg`), type: 'jpeg', quality: 86 });
    report.passed = true;
  } else if (route === '바로 열기') {
    await refuseAddress(page, origin + '/game-map/index.html?debug&seed=2&city=seoul&view=3d&battle=1');
    // 전투의 첫 장면이 움직이기 시작한 때를 화면 시계로 적는다.
    await page.addInitScript(`(() => { const shown = ${battleShown}; const look = () => { if (shown()) window.startedAt = Math.round(performance.now()); else requestAnimationFrame(look); }; look(); })()`);
    await chooseBattle(page, { inspect: false, wait: { timeout: 120000 } });
    report.started = await page.waitForFunction(() => window.startedAt).then(handle => handle.jsonValue());
    report.plans = await plans();
    assert.deepEqual(report.errors, []);
    assert.ok(report.plans[0]?.tiles.length, '전투를 열기 전에 고운 평면도를 올리지 않았다');
    assert.ok(report.plans[0].at < report.started, '전투가 시작된 뒤에 평면도를 올렸다');
    await page.screenshot({ path: join(out, `${engine}-${shape}-${route}-전투.jpg`), type: 'jpeg', quality: 86 });
    report.passed = true;
  } else {
  if (direct) {
    await openPlace(page, origin, 'city=seoul&region=jongno&view=3d&debug&seed=2');
    await page.waitForFunction(() => window.liftedAt, null, { timeout: 60000 });
    const ready = await page.evaluate(() => window.liftedAt);
    report.openedMs = Math.round(ready);
    await page.waitForTimeout(5000);
    const loaded = await resources();
    report.late = loaded.filter(({ startTime }) => startTime > ready).map(({ path }) => path);
    assert.deepEqual(report.late.filter(path => !path.startsWith('/api/')), [], '탐색 지도의 막이 걷힌 뒤 새 파일을 받았다');
    assert.deepEqual(loaded.map(({ path }) => path).filter(path => /battle-prefetch|\/navigation\/|\/audio\//.test(path)), [], '탐색에서 전투 파일을 받았다');
  } else if (home) {
    await openHome(page, origin, 'debug&seed=2');
    report.ready = await page.evaluate(() => Math.round(performance.getEntriesByName('서울 진입 준비 완료').at(-1).startTime));
    assert.deepEqual(await plans(), [], '첫 화면에 전투 평면도를 올렸다');
  }
  // 쉬는 화면의 단추는 숨으므로 누르기 전에 화면을 건드린다.
  if (from === '첫 화면에서 탐색') await page.locator('#boot [data-entry=explore]').click();
  if (from === '2D 주소') {
    await openPlace(page, origin, 'city=seoul&region=jongno&view=2d&debug&seed=2');
    await page.mouse.move(300, 160);
    await page.locator('.tools [data-mode="3d"]').click();
  }
  if (from !== '첫 화면' && !direct) {
    await exploreReady(page);
    await page.waitForTimeout(3000);
    await page.mouse.move(320, 180);
  }
  // 전투 문서의 첫 로딩 막이 걷힌 때를 기준으로 이미 준비한 조각을 찾는다.
  if (from !== '첫 화면') { await goHome(page); await homeReady(page); }
  await page.locator('#boot [data-entry=battle]').click();
  await page.locator('.argos-operation[open]').waitFor();
  assert.equal(new URL(page.url()).pathname, '/game-map/battle.html');
  const ready = await page.waitForFunction(() => window.liftedAt, null, { timeout: 60000 }).then(handle => handle.jsonValue());
  report.battleReady = Math.round(ready);
  const readyPlans = await page.evaluate(at => performance.getEntriesByName('전투 평면도 준비 완료')
    .filter(mark => mark.startTime <= at).flatMap(mark => mark.detail.tiles), ready);
  const prepared = new Set([
    ...readyPlans,
    ...(await resources()).filter(({ responseEnd }) => responseEnd <= ready).map(({ path }) => tileId(path)).filter(Boolean),
  ]);
  report.prepared = [...prepared];
  assert.ok(prepared.size, '전투 문서가 준비한 출발지 조각을 찾지 못했다');
  if (!automatic) for (const tongue of ['English', '日本語', 'Deutsch', '한국어']) {
    await page.locator('.operation-language .pick-now').click();
    await page.locator('.operation-language [role=option]', { hasText: tongue }).click();
    await page.waitForTimeout(200);
  }
  report.dialogFetched = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname));
  assert.deepEqual(report.dialogFetched.filter(path => /pixel|tour-walks|source-reader/.test(path)), []);
  report.plans = await plans();
  await page.evaluate(() => { window.pressedAt = performance.now(); });
  pressed = true;
  if (!automatic) {
    await page.locator('.argos-operation[open] button', { hasText: route }).click();
    await page.locator('.argos-operation[open] [data-go]:enabled').click();
  }
  const limit = { timeout: automatic ? 90000 : 60000 };
  await battleReady(page, { inspect: false, wait: limit });
  await page.waitForFunction(battleShown, null, limit);
  // 전투가 선 뒤의 요청과 멈춤 화면까지 본다.
  await page.waitForTimeout(1500);
  await battleReady(page, { inspect: false });
  report.veils = await page.evaluate(() => window.veils);
  report.tiles = [...new Set(report.fetched.map(tileId).filter(Boolean))];
  await page.screenshot({ path: join(out, `${engine}-${shape}-${route}-${from}-전투.jpg`), type: 'jpeg', quality: 86 });
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.veils, [], '투입한 뒤 로딩 막이 다시 떴다');
  assert.deepEqual(report.fetched.filter(path => !path.includes('/tiles/')), [], '투입한 뒤 새 자산을 받았다');
  const afterReady = (await resources()).filter(({ startTime }) => startTime > ready).map(({ path }) => tileId(path));
  report.refetched = [...new Set([...afterReady, ...report.tiles].filter(id => prepared.has(id)))];
  assert.deepEqual(report.refetched, [], '전투 문서에서 준비한 출발지 조각을 다시 받았다');
  if (from === '첫 화면') assert.deepEqual(report.tiles, [], '출발지나 처음 달릴 길의 조각을 로딩에서 받지 않았다');
  const launched = (await plans()).at(-1);
  assert.ok(launched?.tiles.length, '투입했을 때 고운 평면도가 없다');
  report.passed = true;
  }
  }
} catch (error) {
  report.failure = String(error);
  report.screen = await page?.evaluate(() => ({ text: document.body.innerText.slice(0, 300), marks: performance.getEntriesByType('mark').slice(-6).map(m => [m.name, Math.round(m.startTime), m.detail]) })).catch(() => null);
  throw error;
} finally {
  if (route !== '모든 길' && page) report.timings[from] = await readLaunchTimings(page);
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-${route}-${from}-launch.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, route, passed: report.passed, failure: report.failure?.slice(0, 400), veils: report.veils?.length, fetched: report.fetched.length, tiles: report.tiles, late: report.late, tabIcons: report.tabIcons, screen: report.passed ? undefined : report.screen, errors: report.errors.slice(0, 4) }));
}
