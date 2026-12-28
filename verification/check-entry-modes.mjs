// 정본: [화면 배치](../design/UI-CANON.md#화면-배치)
// 실행: node verification/check-entry-modes.mjs <로컬 Next 주소> <캡처 폴더>
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { leaveBattle, sortieAgain } from './leave-battle.mjs';
import { battleReady, checkHomeAddress, checkHomeKey, chooseBattle, chooseExplore, expectBuildings, exploreReady, goHome, homeReady, moveTank, openHome, openPlace, refuseAddress, toppleBuildings } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, out] = process.argv.slice(2);
const phase = process.env.LQ_ENTRY_PHASE;
assert.ok(origin && out);
await mkdir(out, { recursive: true });
const context = await chromium.launchPersistentContext(join(out, 'chrome'), {
  executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=metal', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'],
  viewport: { width: 1920, height: 1080 },
});
const report = { entry: [], modes: [], memory: [], sizes: [], battleSizes: [], errors: [] };
const sizes = [[1920, 1080], [1440, 900], [1180, 820], [820, 1180], [844, 390], [390, 844], [360, 640]];
const size = (width, height) => ({ width, height });
const capture = (page, name) => page.screenshot({ path: join(out, name + '.png'), timeout: 60000 });
const wait = { timeout: 120000 };
let mission = false;

async function attach(page) {
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) report.errors.push(message.text());
  });
  await page.route('**/api/me/**', route => route.fulfill({ json: mission ? {
    service: true, places: [], spots: [], title: '경안천 한 바퀴', label: '미션 열기', href: '/quests/entry-test',
    spot: { latitude: 37.413, longitude: 127.26 },
  } : { service: true, places: [], spots: [] } }));
  await page.route('**/api/failures', route => route.fulfill({ json: {} }));
}

async function gate(page, posterOnly) {
  await page.locator('#boot[data-loading] .boot-loading').waitFor(wait);
  assert.deepEqual(await menuBlocked(page), [true], '준비하는 동안 첫 화면의 메뉴가 막혀 있다');
  assert.equal(await page.locator('#boot nav :is(a, button):visible').count(), 0);
  assert.equal(await page.locator('.boot-loading strong').textContent(), 'NOW LOADING');
  await page.waitForFunction(() => {
    const boot = document.getElementById('boot');
    return !boot.hasAttribute('data-loading') || boot.hasAttribute('data-error');
  }, null, wait);
  const result = await page.evaluate(() => {
    const boot = document.getElementById('boot');
    const marks = Object.fromEntries(performance.getEntriesByType('mark').map(item => [item.name, item.startTime]));
    const count = key => {
      const node = boot.querySelector('[data-work="' + key + '"] progress');
      return [node.value, node.max];
    };
    return {
      loadingMs: window.loaderAt, menuMs: marks['첫 화면 준비 완료'], mapMs: marks['작전 지도 준비 완료'],
      gpuMs: marks['서울 진입 준비 완료'], models: count('models'), effects: count('effects'),
      live: boot.hasAttribute('data-live'), error: boot.hasAttribute('data-error'),
      posterVisible: getComputedStyle(boot.querySelector('#boot-poster')).visibility === 'visible',
    };
  });
  assert.equal(result.error, false, JSON.stringify([result, report.errors]));
  assert.ok(result.loadingMs > 0 && result.loadingMs < 1000, JSON.stringify(result));
  assert.ok(result.gpuMs > 0 && result.mapMs > 0 && Math.max(result.gpuMs, result.mapMs) <= result.menuMs);
  assert.deepEqual(result.models, [32, 32]);
  const library = JSON.parse(await readFile(new URL('../game-mode/public/audio/sounds.json', import.meta.url), 'utf8'));
  const effects = Object.values(library.sounds).filter(row => row.name !== 'LoFiBGM').flatMap(row => row.files).length;
  assert.ok(effects > 0);
  assert.deepEqual(result.effects, [effects, effects]);
  assert.equal(result.live, !posterOnly);
  assert.equal(result.posterVisible, posterOnly);
  assert.deepEqual(await menuBlocked(page), [false], '준비를 마치면 첫 화면의 메뉴가 열린다');
  assert.ok(await page.locator('#scene canvas').count() > 0);
  return result;
}
const menuBlocked = page => page.locator('#boot nav').evaluateAll(menus => menus.map(menu => menu.inert));
// 정본: [첫 화면의 도시 고르기](../design/UI-CANON.md#첫-화면의-도시-고르기)
/** 첫 화면의 단추는 `둘러보기`, `아르고스 투입`과 도시를 넘기는 단추 셋이고 주소가 붙은 링크는 없다. 도시 단추는 고른 도시의 이름만 보인다. 누를 수 있는 것은 44px 이상이고 서로와 제목을 덮지 않는다. */
async function firstMenu(page, city) {
  await page.waitForFunction(city => document.querySelector('.boot-turn').dataset.city === city && document.querySelectorAll('.boot-reel span[data-name]:not([data-off])').length === 1, city, wait);
  const state = await page.locator('#boot nav :is(a, button)').evaluateAll(nodes => nodes.map(node => ({
    name: node.matches('.boot-turn') ? '도시 넘기기' : node.textContent.trim(), entry: node.dataset.entry ?? '', link: node.matches('a'),
    shown: node.checkVisibility({ visibilityProperty: true }), blocked: Boolean(node.closest('[inert]')) || node.disabled === true,
  })));
  const button = (name, entry) => ({ name, entry, link: false, shown: true, blocked: false });
  assert.deepEqual(state, [button('둘러보기', 'explore'), button('아르고스 투입', 'battle'), button('도시 넘기기', '')]);
  assert.deepEqual(await page.locator('.boot-reel span[data-name]:not([data-off])').evaluateAll(names => names.map(name => name.dataset.name)), [city]);
  const open = '#boot nav button';
  for (const box of await page.locator(open).evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()))) {
    assert.ok(box.width >= 44 && box.height >= 44, '첫 화면 단추 크기 ' + JSON.stringify(box));
  }
  await bounds(page, open + ', #boot-title');
}
async function bounds(page, selector) {
  const result = await page.locator(selector).evaluateAll(nodes => nodes.filter(node => node.getClientRects().length).map(node => {
    const { x, y, right, bottom, width, height } = node.getBoundingClientRect();
    return { text: node.textContent.trim().slice(0, 32), x, y, right, bottom, width, height };
  }));
  const { width, height } = page.viewportSize();
  for (const item of result) assert.ok(item.x >= -1 && item.y >= -1 && item.right <= width + 1 && item.bottom <= height + 1, JSON.stringify(item));
  for (const [i, a] of result.entries()) for (const b of result.slice(i + 1)) {
    assert.ok(Math.min(a.right, b.right) - Math.max(a.x, b.x) < 2 || Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) < 2, JSON.stringify([a, b]));
  }
}

/** 전환 하나를 시작하고, 화면을 덮는 막을 멈춰 가며 찍는다. `cover` 와 `clear` 는 덮고 걷히는 시간(ms)이다. */
async function fadeShots(page, name, [cover, clear], act) {
  await page.evaluate(cover => {
    window.captureFade = true;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options);
      if ((this.id === 'mode-fade' || this.className === 'black') && window.captureFade) {
        animation.pause();
        animation.currentTime = options.duration === cover ? 0 : options.duration / 2;
        window.fadePart = animation;
      }
      return animation;
    };
  }, cover);
  const shoot = async () => {
    await page.waitForFunction(cover => window.fadePart?.effect.getTiming().duration === cover, cover, wait);
    await capture(page, name + '-누른뒤');
    await page.evaluate(cover => { window.fadePart.currentTime = cover / 2; }, cover);
    await capture(page, name + '-밝아지는중');
    await page.evaluate(cover => { window.fadePart.currentTime = cover - .1; }, cover);
    await capture(page, name + '-가장밝을때');
    await page.evaluate(() => window.fadePart.finish());
    await page.waitForFunction(clear => window.fadePart?.effect.getTiming().duration === clear, clear, wait);
    await capture(page, name + '-걷히는중');
    await page.evaluate(() => { window.captureFade = false; window.fadePart.finish(); });
  };
  await Promise.all([act(), shoot()]);
}

/** 세워 둔 지도 위에서 바꾸는 동안 로딩 막이 뜨면 실패한다. 페이지를 새로 열어도 실패한다. */
async function withoutVeil(page, what, act) {
  await page.evaluate(() => {
    window.veilWatch?.disconnect();
    window.veiled = [];
    const look = () => { for (const screen of document.querySelectorAll('#boot[data-loading]')) if (screen.checkVisibility()) window.veiled.push(screen.querySelector('.boot-phase').textContent); };
    window.veilWatch = new MutationObserver(look);
    window.veilWatch.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-loading'] });
  });
  await act();
  assert.deepEqual(await page.evaluate(() => window.veiled ?? '페이지를 새로 엶'), [], what + '에 로딩 막이 떴다');
}
/** 첫 화면 → 전투. 출격하기를 누른 투입은 오프닝이 검게 덮었다가 밝힌다. */
async function launch(page, { shots, ...choice } = {}) {
  const act = () => chooseBattle(page, { inspect: false, wait, ...choice });
  await withoutVeil(page, '투입', () => shots ? fadeShots(page, '전환-투입', [600, 900], act) : act());
}
/** 전투 → 첫 화면. 서 있는 지도 위에 메뉴만 뜬다. */
const leave = page => withoutVeil(page, '전투에서 나갈 때', () => leaveBattle(page));
/** 둘러보기 → 첫 화면. */
const home = page => withoutVeil(page, '둘러보기에서 나갈 때', () => goHome(page, { wait }));
/** 나온 첫 화면 → 둘러보기. 하얀 막이 밝아졌다가 걷힌다. */
async function look(page, { shots, timed = true } = {}) {
  await page.evaluate(() => { performance.clearMarks(); performance.mark('검사가 누름'); });
  const act = () => chooseExplore(page);
  await withoutVeil(page, '둘러보기로 들어갈 때', () => shots ? fadeShots(page, '전환-둘러보기', [200, 400], act) : act());
  // 막이 다 걷힌 뒤에 잰다.
  await page.waitForFunction(() => document.getElementById('mode-fade').hidden, null, wait);
  if (shots || !timed) return;
  const marks = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType('mark').map(item => [item.name, item.startTime])));
  const times = { to: 'explore', prepareMs: marks['모드 전환 밝아짐'] - marks['검사가 누름'], peakMs: marks['모드 전환 걷힘'] - marks['모드 전환 가장 밝음'] };
  assert.ok(times.peakMs <= 150, JSON.stringify(times));
  report.modes.push(times);
}
/** 뒤로·앞으로 간 뒤에도 첫 화면이고 전투가 돌지 않는다. */
async function moveInHistory(page, way) {
  await page[way]({ waitUntil: 'commit' });
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('city'), null, wait);
  await page.waitForTimeout(500);
  await homeReady(page, wait);
  checkHomeAddress(page.url());
}
/** 첫 화면의 두 단추를 한 번에 누른다. 먼저 누른 것만 듣는다. */
const pressBoth = (page, first, second) => page.evaluate(names => { for (const name of names) document.querySelector(`#boot [data-entry=${name}]`).click(); }, [first, second]);

try {
  const page = context.pages()[0];
  await attach(page);
  await page.addInitScript(skipOpening);
  await page.addInitScript(() => {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.identifier === '서울 출발') window.posterAt = entry.renderTime || entry.startTime;
        if (entry.identifier === '서울 로딩') window.loaderAt ??= entry.renderTime || entry.startTime;
      }
    }).observe({ type: 'element', buffered: true });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  if (phase !== 'battle') for (const [width, height] of sizes) {
    await page.setViewportSize(size(width, height));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await cdp.send('Network.clearBrowserCache');
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    const loading = await gate(page, true);
    await firstMenu(page, 'seoul');
    await page.locator('.boot-turn').click(wait);
    await firstMenu(page, 'gwangju');
    await page.locator('.boot-turn').click(wait);
    await firstMenu(page, 'seoul');
    const timing = await page.evaluate(async () => {
      const photo = document.querySelector('#boot-poster img');
      await photo.decode();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const resources = performance.getEntriesByType('resource');
      const src = photo.currentSrc;
      return { poster: new URL(src).pathname, posterReadyMs: window.posterAt || performance.now(), bytes: resources.reduce((sum, item) => sum + item.transferSize, 0) + performance.getEntriesByType('navigation')[0].transferSize };
    });
    report.entry.push({ width, height, ...loading, ...timing });
    if ([1920, 820, 390].includes(width)) await capture(page, `첫화면-${width}`);
  }
  if (phase !== 'battle') {
    await page.setViewportSize(size(1440, 900));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await cdp.send('Network.clearBrowserCache');
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    report.firstFlight = await gate(page, false);
    await page.locator('#boot-title').waitFor(wait);
    await page.locator('#boot-poster img').evaluate(photo => photo.decode());
    await capture(page, '그림');
    await page.locator('#boot[data-live]').waitFor(wait);
    await page.waitForFunction(() => performance.getEntriesByName('서울 비행 시작').length, null, wait);
    await capture(page, '실제시작');
    report.flight = await page.evaluate(() => ({
      ...Object.fromEntries(performance.getEntriesByType('mark').map(item => [item.name, item.startTime])),
      bytes: performance.getEntriesByType('resource').reduce((sum, item) => sum + item.transferSize, 0) + performance.getEntriesByType('navigation')[0].transferSize,
    }));
    for (let i = 1; i <= 4; i++) {
      await capture(page, `비행-${i}`);
      if (i < 4) await page.waitForTimeout(5500);
    }
    await page.evaluate(() => window.testCanvas = document.querySelector('#scene canvas'));
    await page.getByRole('button', { name: '둘러보기' }).click(wait);
    await page.locator('#boot').waitFor({ state: 'hidden', ...wait });
    await exploreReady(page, '3d', wait);
    assert.ok(await page.evaluate(() => window.testCanvas === document.querySelector('#scene canvas')));
    assert.match(page.url(), /city=seoul.*view=3d/);
    const name = page.locator('.place-name');
    for (const [width, height] of sizes) {
      await page.setViewportSize(size(width, height));
      await page.mouse.move(110, 110);
      await bounds(page, '.place-name, #go-home, .tools button, #timeline:not([hidden]), .music-key');
      await checkHomeKey(page);
      await name.click();
      // 열린 장소 목록은 낮은 화면에서 장소 이름을 덮는다. 목록이 실제로 덮은 때만 그 이름을 겹침에서 뺀다.
      const covered = await name.evaluate(element => {
        const box = element.getBoundingClientRect();
        return Boolean(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('.trail-panel'));
      });
      await bounds(page, (covered ? '' : '.place-name, ') + '#go-home, .place-close, .trail-panel .cities a, .trail-panel .region-views button, .trail-panel .pick-now');
      report.sizes.push([width, height]);
      if (width === 1440 || width === 390) await capture(page, `장소목록-${width}`);
      await page.locator('.place-close').click();
      await name.evaluate(element => element.blur());
    }
    await page.setViewportSize(size(1440, 900));
    await page.mouse.move(480, 580);
    await capture(page, '탐색');
    await page.locator('body[data-explore-idle]').waitFor({ state: 'attached', ...wait });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.tools')).opacity === '0');
    await capture(page, '조작숨김');
    await page.locator('#zoom-in').focus();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.tools')).opacity === '1');
    await page.locator('#zoom-in').blur();
    // 스크립트 목록은 메뉴를 열기 전의 로딩에서만 받는다.
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(({ name, startTime }) => name.endsWith('/battle-prefetch.json') && startTime > performance.getEntriesByName('서울 진입 준비 완료')[0].startTime)), false);
    await home(page);
    await firstMenu(page, 'seoul');
    await capture(page, '둘러보기에서나온첫화면');
    await launch(page);
    assert.ok(await page.evaluate(() => window.testCanvas === document.querySelector('#scene canvas')));
    await page.keyboard.press('Escape');
    await page.locator('#battle-command[data-paused]').waitFor(wait);
    assert.match(await page.locator('#battle-command').innerText(), /자동[\s\S]*도시 복구[\s\S]*직접/);
    await capture(page, '조종메뉴');
    await page.keyboard.press('ArrowRight');
    await page.locator('#battle-command').waitFor({ state: 'hidden' });
    await capture(page, '전투');
    await leave(page);
    await firstMenu(page, 'seoul');
    await capture(page, '전투에서나온첫화면');
    // 들어가고 나오기를 되풀이해도 방문 기록이 늘지 않는다.
    const entries = await page.evaluate(() => history.length);
    await look(page);
    await capture(page, '탐색복귀');
    await home(page);
    await launch(page);
    await leave(page);
    assert.equal(await page.evaluate(() => history.length), entries, '모드를 드나드는 동안 방문 기록이 늘었다');
    // 뒤로·앞으로는 어느 모드도 시작하지 않는다. 둘러보기와 전투에서 뒤로 가면 첫 화면이다.
    await moveInHistory(page, 'goBack');
    await moveInHistory(page, 'goForward');
    await look(page);
    await moveInHistory(page, 'goBack');
    await moveInHistory(page, 'goForward');
    await launch(page);
    await moveInHistory(page, 'goBack');
    await capture(page, '뒤로간첫화면');
    await moveInHistory(page, 'goForward');
    // 2D 지도에서도 같은 자리의 단추로 나간다.
    await look(page);
    await page.mouse.move(480, 580);
    await page.locator('.tools [data-mode="2d"]').click(wait);
    await exploreReady(page, '2d', wait);
    for (const [width, height] of sizes) {
      await page.setViewportSize(size(width, height));
      await page.mouse.move(110, 110);
      await bounds(page, '.place-name, #go-home, .tools button, .music-key');
      await checkHomeKey(page);
      if (width === 1440 || width === 390) await capture(page, `2D나가기-${width}`);
    }
    await page.setViewportSize(size(1440, 900));
    await page.mouse.move(480, 580);
    await home(page);
    await firstMenu(page, 'seoul');
    assert.ok(await page.evaluate(() => window.testCanvas.isConnected), '2D를 다녀오며 3D 지도를 새로 만들었다');
    // 연타. 먼저 누른 단추만 듣고, 나중 누름은 뒤에도 실행하지 않는다.
    await pressBoth(page, 'explore', 'battle');
    await exploreReady(page, '3d', wait);
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('.argos-operation[open], body[data-battle]').count(), 0, '둘러보기를 누른 뒤의 투입이 실행됐다');
    await page.locator('#go-home').dblclick(wait);
    await homeReady(page, wait);
    await page.waitForTimeout(1500);
    await homeReady(page, wait);
    checkHomeAddress(page.url());
    await pressBoth(page, 'battle', 'explore');
    await page.locator('.argos-operation[open] [data-go]:enabled').waitFor(wait);
    assert.equal(await page.locator('.argos-operation[open]').count(), 1);
    await page.locator('.argos-operation[open] [data-close]').click(wait);
    await page.waitForTimeout(1500);
    await homeReady(page, wait);
    checkHomeAddress(page.url());
    await look(page, { shots: true });
    await capture(page, '전환-둘러보기');
    await home(page);
    await launch(page, { shots: true });
    await capture(page, '전환-전투');
    for (const [width, height] of sizes) {
      await page.setViewportSize(size(width, height));
      await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h &&
        (document.body.dataset.device === 'phone') === (Math.min(w, h) < 600), [width, height]);
      await bounds(page, '#battle-feeds');
      report.battleSizes.push([width, height]);
    }
    // 전투는 가로로만 그린다. 세로로 들면 화면을 돌려 그려 끄는 방향이 달라진다.
    await page.setViewportSize(size(844, 390));
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 425, 190);
    await touch('touchEnd');
    const button = await page.locator('[data-touch=command]').boundingBox();
    assert.ok(button);
    const x = button.x + button.width / 2, y = button.y + button.height / 2;
    await touch('touchStart', x, y);
    await touch('touchMove', x, y + 56);
    await page.locator('#battle-command').getByText('도시 복구').waitFor(wait);
    await capture(page, '조종메뉴-휴대전화');
    await touch('touchEnd');
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.setViewportSize(size(1440, 900));
  }
  if (phase !== 'entry') {
    mission = true;
    // 받은 코스 링크도 첫 화면을 거친다. 링크의 도시가 먼저 골라져 있다.
    await openPlace(page, origin, 'city=gwangju&view=3d&run=entry-test&light=day');
    assert.match(page.url(), /city=gwangju.*view=3d.*run=entry-test/);
    await checkHomeKey(page);
    assert.equal(await page.locator('#course-now').getAttribute('href'), '/quests/entry-test');
    await capture(page, '코스진행');
    mission = false;

    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } }));
    await cdp.send('Network.clearBrowserCache');
    await openPlace(page, origin, 'city=gwangju&view=2d&light=day&debug=1');
    await checkHomeKey(page);
    // 광주는 나가면 첫 화면을 새로 연다. 투입은 광주를 다시 골라 정해진 출발 자리에서 시작하고, 나가면 다시 첫 화면이다.
    await goHome(page, { wait });
    await chooseBattle(page, { city: 'gwangju', inspect: false, wait });
    assert.match(page.url(), /city=gwangju.*view=3d.*battle=1/);
    await capture(page, '광주전투');
    await leaveBattle(page);
    await firstMenu(page, 'seoul');

    // 주소로는 어느 모드도 시작하지 못한다.
    report.refused = [];
    for (const address of ['/?battle=1', '/?city=seoul&view=2d', '/game-map/index.html?city=seoul&view=3d', '/game-map/index.html?city=seoul&view=3d&operation=1', '/game-map/index.html?city=seoul&view=3d&battle=1&run=entry-test', '/game-map/index.html?city=gwangju&view=3d&battle=1']) {
      await refuseAddress(page, origin + address);
      assert.equal(await page.evaluate(() => history.state?.entryPlace), undefined, '이을 장소가 없는 주소다: ' + address);
      report.refused.push(address);
    }

    // 전투에서 부순 것은 재출격과 이어서 투입한 전투에만 남고, 둘러보기와 처음부터 투입한 전투는 원형이다. 다리가 있는 청계천 옆에서 부순다.
    await openHome(page, origin, 'debug=1&seed=2');
    await launch(page, { inspect: true });
    const streetSpot = [37.56855, 126.9915];
    await moveTank(page, streetSpot);
    await page.waitForFunction(() => {
      const { field, tankRoot, world } = window.__battle, { x, z } = tankRoot.position;
      // 멀리 있는 조각의 거리 시설은 카메라가 돌아서면 짓지 않는다. 전차가 선 조각의 시설을 기다린다.
      const tile = field.tiles.get(world.frame.at(x, z));
      if (!tile?.details) return false;
      const [ox, oz] = tile.offset;
      const names = new Set(['Utility poles', 'Street lamps', 'Signal light', 'Street boxes']);
      let fixture, nearest = Infinity;
      tile.details.take((localX, localZ, mesh) => {
        const away = Math.hypot(localX + ox - x, localZ + oz - z);
        if (names.has(mesh.name) && away < nearest) {
          nearest = away;
          fixture = [localX + ox, localZ + oz, mesh.name, tile.id];
        }
        return false;
      }, [x - ox, z - oz, 500]);
      window.testFixture = fixture;
      return Boolean(fixture);
    }, null, { ...wait, polling: 250 });
    await page.evaluate(() => window.__battle.field.lockDrive(true));
    const { keys, before } = await toppleBuildings(page, 3);
    for (const house of before) assert.ok(house.state === 'intact' && house.hp > 0, '부수기 전에 온전하지 않은 건물이다 ' + JSON.stringify(house));
    report.toppled = { before, after: await expectBuildings(page, keys, '잔해', '무너뜨린 직후') };
    const damaged = await page.evaluate(() => {
      const { field, game, tankRoot } = window.__battle;
      const { x, z } = tankRoot.position;
      const spans = [...field.tiles.values()].flatMap(tile => (tile.decks ?? []).flatMap(deck => deck.spans));
      const deck = spans.find(b => !b.lasting && b.state === 'intact' && b.bridge?.tile?.state === 'built');
      if (deck) game.collapseBuilding(deck);
      field.knock(x, z, 80);
      const fixture = window.testFixture;
      if (fixture) field.knock(fixture[0], fixture[1], 4);
      window.testDamage = { deck };
      const restore = field.restoreStreets;
      field.restoreStreets = () => {
        const tiles = restore();
        window.testDamage.streetTiles = tiles.size;
        return tiles;
      };
      return { houses: field.near(x, z, 145).filter(b => !b.isDeck && b.state !== 'intact').length, deck: deck && deck.name + ' ' + deck.part, fixture: fixture?.[2], street: { ...field.stats.street } };
    });
    assert.ok(damaged.houses >= keys.length);
    assert.ok(damaged.deck, '무너뜨릴 다리가 없다');
    assert.ok(damaged.fixture && Object.keys(damaged.street).some(name => name !== '나무'));
    await page.waitForFunction(() => window.testDamage.deck.state === 'ruined', null, wait);
    /** 지도에 적힌 무너진 건물의 수와, 거리 시설을 되돌린 조각의 수. */
    const mended = () => page.evaluate(() => ({ streetTiles: window.testDamage.streetTiles, removedBuildings: [...window.__battle.hooks.fallen.values()].reduce((sum, ids) => sum + ids.size, 0) }));
    await capture(page, '무너진건물-전투');

    // 재출격은 부서진 도시를 이어받는다.
    await sortieAgain(page);
    await battleReady(page, { wait });
    report.toppled.resortie = await expectBuildings(page, keys, '잔해', '재출격한 전투');
    assert.equal((await mended()).streetTiles, undefined, '재출격이 거리를 되돌렸다');
    assert.equal(await page.evaluate(() => window.testDamage.deck.state), 'ruined', '재출격한 전투에 다리가 되살아났다');
    await capture(page, '무너진건물-재출격');

    // 첫 화면을 거친 둘러보기에는 건물, 다리, 거리 시설이 모두 처음대로 있다.
    await leave(page);
    await look(page);
    report.toppled.explore = await expectBuildings(page, keys, '원형', '전투에서 나온 둘러보기');
    const restored = await mended();
    assert.ok(restored.streetTiles > 0);
    assert.equal(restored.removedBuildings, 0);
    const wholeStreet = () => page.waitForFunction(() => {
      const { field } = window.__battle, [x, z, name, id] = window.testFixture;
      const tile = field.tiles.get(id);
      const prior = window.testDamage.deck;
      const deck = field.tiles.get(prior.bridge.tile.id)?.decks?.flatMap(each => each.spans)
        .find(each => each.name === prior.name && each.part === prior.part);
      if (!tile?.details || deck?.state !== 'intact') return false;
      const [ox, oz] = tile.offset;
      let found = false;
      tile.details.take((a, b, mesh) => {
        if (mesh.name === name && Math.hypot(a + ox - x, b + oz - z) < .2) found = true;
        return false;
      }, [x - ox, z - oz, 1]);
      return found;
    }, null, { ...wait, polling: 250 });
    await wholeStreet();
    report.restored = { damaged, restored, streetFixtureBack: true };
    await capture(page, '원형-탐색');

    // 이어서 투입하면 부순 건물이 다시 잔해이고, 전투의 도시 복구가 되돌린다.
    await home(page);
    await launch(page, { session: 'resume', inspect: true });
    report.toppled.resumed = await expectBuildings(page, keys, '잔해', '이어서 투입한 전투');
    await capture(page, '무너진건물-이어서');
    await page.keyboard.press('Escape');
    // 복구 직후의 기록에 새로 무너지는 집이 섞이지 않게 전투 시계만 멈춘다.
    const heldAt = await page.evaluate(() => { window.__battle.hold(true); return window.__battle.field.tick; });
    await page.keyboard.press('ArrowRight');
    await page.locator('#battle-command').waitFor({ state: 'hidden' });
    await expectBuildings(page, keys, '원형', '도시 복구를 누른 전투');
    assert.equal((await mended()).removedBuildings, 0);
    assert.equal(await page.evaluate(() => window.__battle.field.tick), heldAt);
    // 이어서 투입한 자리는 처음 부순 곳에서 250m쯤 떨어져 있다. 같은 자리에 돌아가 같은 방향에서 시설을 본다.
    await page.evaluate(() => window.__battle.hold(false));
    await moveTank(page, streetSpot);
    await page.evaluate(() => window.__battle.field.lockDrive(true));
    await wholeStreet();
    report.restored.battleFixtureBack = true;

    // 다시 부수고 나가서 처음부터 투입하면 원형이다.
    const again = await toppleBuildings(page, 3);
    await leave(page);
    // 새 전투가 시작하자마자 다른 집이 무너질 수 있다. 첫 걸음 전에 이전 전투가 남긴 자리를 검사한다.
    await page.evaluate(() => window.__battle.hold(true));
    await launch(page, { session: 'fresh' });
    report.toppled.fresh = await expectBuildings(page, again.keys, '원형', '처음부터 투입한 전투');
    assert.equal((await mended()).removedBuildings, 0);
    await page.evaluate(() => window.__battle.hold(false));
    await battleReady(page, { wait });

    // 같은 조각과 전투 상태에서 전환이 더 잡아 두는 메모리를 잰다. 한 바퀴는 둘러보기 → 첫 화면 → 전투 → 첫 화면 → 둘러보기다.
    await page.evaluate(() => window.__battle.hold(true));
    const snapshot = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const memory = await page.evaluate(() => window.__battle?.renderer.info.memory);
      const heap = await cdp.send('Runtime.getHeapUsage');
      return { ...memory, heap: heap.usedSize };
    };
    await leave(page);
    await look(page);
    await page.waitForTimeout(2200);
    report.memory.push(await snapshot());
    for (let cycle = 0; cycle < 10; cycle++) {
      await home(page);
      await launch(page);
      await leave(page);
      await look(page);
      report.memory.push(await snapshot());
    }
    // 바퀴마다 빠짐없이 늘면 전환이 놓지 않는 것이 있다.
    for (const kind of ['geometries', 'textures']) {
      const last = report.memory.slice(-6).map(row => row[kind]);
      assert.ok(last.every(Number.isFinite) && !last.every((count, i) => !i || count > last[i - 1]), `모드를 드나들 때마다 ${kind} 가 늘었다 ${last}`);
    }
    for (const only of ['#battle-hud', '#boot', '#mode-fade', '#go-home', '#timeline']) assert.equal(await page.locator(only).count(), 1, only);
    assert.equal(await page.locator('.argos-operation[open], #argos-opening').count(), 0);
    await home(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.id === 'mode-fade') window.modeDuration = options.duration;
        return animate.call(this, frames, options);
      };
    });
    await look(page, { timed: false });
    assert.equal(await page.evaluate(() => window.modeDuration), 300);
    report.reducedMotionMs = 300;
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } }));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await gate(page, true);
    assert.equal(await page.locator('#boot[data-live]').count(), 0);
    report.dataSaver = true;
  }
  assert.deepEqual(report.errors, []);
} finally {
  await context.close();
  await writeFile(join(out, '측정.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
