// 정본: [화면 배치](../design/UI-CANON.md#화면-배치)
// 실행: node verification/check-entry-modes.mjs <로컬 Next 주소> <캡처 폴더>
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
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
const map = query => '/game-map/index.html?' + query;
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

const ready = (page, view = '3d') => page.locator(`#scene[data-mode="${view}"]`).waitFor({ state: 'attached', ...wait });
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
/** 첫 화면의 링크는 셋이고, 다음 도시의 링크는 보이지도 눌리지도 않는다. 누를 수 있는 것은 44px 이상이고 서로와 제목을 덮지 않는다. */
async function firstMenu(page, city) {
  const state = await page.locator('#boot a, #boot button:not([hidden])').evaluateAll(nodes => nodes.map(node => ({
    name: node.matches('button') ? '도시 넘기기' : node.textContent.trim(),
    shown: node.checkVisibility({ visibilityProperty: true }), blocked: Boolean(node.closest('[inert]')),
  })));
  const link = (name, shown) => ({ name, shown, blocked: !shown });
  assert.deepEqual(state, [link('서울 탐색', city === 'seoul'), link('경기도 광주시 탐색', city === 'gwangju'), link('도시 넘기기', true), link('ARGOS 투입', true)]);
  const open = '#boot nav a:not([data-off]), #boot nav button';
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

async function timing(page, on, source = '#mode-switch', shots = false) {
  await page.evaluate(() => performance.clearMarks());
  if (on && source === '#mode-switch') {
    const { x, y } = await page.locator(source).boundingBox();
    await page.mouse.move(x + 4, y + 4);
  }
  const operation = on && await page.evaluate(() => {
    const address = new URLSearchParams(location.search);
    return address.get('city') === 'seoul' || Boolean(document.querySelector('#boot:not([hidden])'));
  });
  // 출격하기를 누른 투입은 오프닝이 검게 덮었다가 밝히고, 나머지는 하얀 막이 밝아졌다가 걷힌다.
  const [cover, clear] = operation ? [600, 900] : [350, 700];
  if (shots) await page.evaluate(cover => {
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
  if (on) await page.locator(source).click(wait);
  else {
    // 나가기는 멈춤 화면에 있다. 회차가 있는 서울은 결산 판에서 한 번 더 고르고, 광주시는 바로 나간다. 판이 뜬 뒤 0.35초 안의 누름은 받지 않는다.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    await page.locator('#battle-command [data-exit=explore]').click(wait);
    if (new URL(page.url()).searchParams.get('city') === 'seoul') { await page.waitForTimeout(400); await page.locator('#battle-debrief[data-modal] .debrief-go').click(wait); }
  }
  if (operation) await page.locator('.argos-operation [data-go]').click(wait);
  if (shots) {
    await page.waitForFunction(cover => window.fadePart?.effect.getTiming().duration === cover, cover, wait);
    await capture(page, '전환-누른뒤');
    await page.evaluate(cover => { window.fadePart.currentTime = cover / 2; }, cover);
    await capture(page, '전환-밝아지는중');
    await page.evaluate(cover => { window.fadePart.currentTime = cover - .1; }, cover);
    await capture(page, '전환-가장밝을때');
    await page.evaluate(() => window.fadePart.finish());
    await page.waitForFunction(clear => window.fadePart?.effect.getTiming().duration === clear, clear, wait);
    await capture(page, '전환-걷히는중');
    await page.evaluate(() => { window.captureFade = false; window.fadePart.finish(); });
  }
  await page.waitForFunction(on => document.body.hasAttribute('data-battle') === on &&
    !document.querySelector('[aria-busy="true"]#mode-switch, [aria-busy="true"][data-exit], [aria-busy="true"][data-entry=battle]'), on, wait);
  const marks = await page.evaluate(() => Object.fromEntries(performance.getEntriesByType('mark').map(item => [item.name, item.startTime])));
  if (!shots && marks['모드 전환 밝아짐']) {
    const times = { on, prepareMs: marks['모드 전환 밝아짐'] - marks['모드 전환 누름'], peakMs: marks['모드 전환 걷힘'] - marks['모드 전환 가장 밝음'] };
    assert.ok(times.peakMs <= 150, JSON.stringify(times));
    report.modes.push(times);
  }
}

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
    await page.getByRole('link', { name: '서울 탐색' }).click(wait);
    await page.locator('#boot').waitFor({ state: 'hidden', ...wait });
    await ready(page);
    assert.ok(await page.evaluate(() => window.testCanvas === document.querySelector('#scene canvas')));
    assert.match(page.url(), /city=seoul.*view=3d/);
    const name = page.locator('.place-name');
    for (const [width, height] of sizes) {
      await page.setViewportSize(size(width, height));
      await page.mouse.move(110, 110);
      await bounds(page, '.place-name, #mode-switch, .tools button, #timeline:not([hidden]), .music-key');
      await name.click();
      // 열린 장소 목록은 낮은 화면에서 장소 이름을 덮는다. 목록이 실제로 덮은 때만 그 이름을 겹침에서 뺀다.
      const covered = await name.evaluate(element => {
        const box = element.getBoundingClientRect();
        return Boolean(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('.trail-panel'));
      });
      await bounds(page, (covered ? '' : '.place-name, ') + '#mode-switch, .place-close, .trail-panel .cities a, .trail-panel .region-views button, .trail-panel .pick-now');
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
    await timing(page, true);
    assert.ok(await page.evaluate(() => window.testCanvas === document.querySelector('#scene canvas')));
    await page.keyboard.press('Escape');
    await page.locator('#battle-command[data-paused]').waitFor(wait);
    assert.match(await page.locator('#battle-command').innerText(), /자동[\s\S]*도시 복구[\s\S]*직접/);
    await capture(page, '조종메뉴');
    await page.keyboard.press('ArrowRight');
    await page.locator('#battle-command').waitFor({ state: 'hidden' });
    await capture(page, '전투');
    await timing(page, false);
    await capture(page, '탐색복귀');
    await page.goBack();
    await page.locator('body[data-battle]').waitFor({ state: 'attached', ...wait });
    await page.waitForFunction(() => !document.querySelector('#mode-switch').hasAttribute('aria-busy'), null, wait);
    await page.goForward();
    await page.locator('body[data-battle]').waitFor({ state: 'detached', ...wait });
    await page.waitForFunction(() => !document.querySelector('#mode-switch').hasAttribute('aria-busy'), null, wait);
    await timing(page, true, '#mode-switch', true);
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
    await page.goto(origin + map('city=gwangju&view=3d&run=entry-test&light=day'), { waitUntil: 'domcontentloaded' });
    await ready(page);
    assert.equal(await page.locator('#course-now').getAttribute('href'), '/quests/entry-test');
    await capture(page, '코스진행');
    mission = false;

    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } }));
    await cdp.send('Network.clearBrowserCache');
    await page.goto(origin + map('city=gwangju&view=2d&light=day&debug=1'), { waitUntil: 'domcontentloaded' });
    await ready(page, '2d');
    await timing(page, true);
    assert.match(page.url(), /view=3d.*battle=1.*at=/);
    await page.waitForFunction(() => {
      const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position;
      const names = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes']);
      let fixture, nearest = Infinity;
      for (const { details, offset: [ox, oz] } of field.tiles.values()) details?.take((localX, localZ, mesh) => {
        const away = Math.hypot(localX + ox - x, localZ + oz - z);
        if (names.has(mesh.name) && away < nearest) {
          nearest = away;
          fixture = [localX + ox, localZ + oz, mesh.name];
        }
        return false;
      }, [x - ox, z - oz, 500]);
      window.testFixture = fixture;
      return Boolean(fixture);
    }, null, { ...wait, polling: 250 });
    const damaged = await page.evaluate(() => {
      const { field, game, tankRoot } = window.__battle;
      field.lockDrive(true);
      const { x, z } = tankRoot.position;
      const houses = field.near(x, z, 145).filter(b => !b.isDeck && b.state === 'intact' && b.tile.state === 'built');
      houses.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      const house = houses[0];
      if (!house) return null;
      game.collapseBuilding(house);
      const spans = [...field.tiles.values()].flatMap(tile => (tile.decks ?? []).flatMap(deck => deck.spans));
      const deck = spans.find(b => !b.lasting && b.state === 'intact' && b.bridge?.tile?.state === 'built');
      if (deck) game.collapseBuilding(deck);
      field.knock(x, z, 80);
      const fixture = window.testFixture;
      if (fixture) field.knock(fixture[0], fixture[1], 4);
      window.testDamage = { house, deck };
      const restore = field.restoreStreets;
      field.restoreStreets = () => {
        const tiles = restore();
        window.testDamage.streetTiles = tiles.size;
        return tiles;
      };
      return { house: house.key, deck: deck && deck.name + ' ' + deck.part, fixture: fixture?.[2], street: { ...field.stats.street } };
    });
    assert.ok(damaged?.house);
    await page.waitForFunction(() => window.testDamage.house.state === 'ruined', null, wait);
    await timing(page, false);
    assert.equal(await page.evaluate(() => window.testDamage.house.state), 'ruined');
    await capture(page, '무너진건물-탐색');
    await timing(page, true);
    await page.keyboard.press('Escape');
    await page.keyboard.press('ArrowRight');
    await page.locator('#battle-command').waitFor({ state: 'hidden' });
    const restored = await page.evaluate(() => {
      const { house, deck } = window.testDamage;
      const { hooks } = window.__battle;
      return { house: house.state, deck: deck?.state, streetTiles: window.testDamage.streetTiles, removedBuildings: [...hooks.fallen.values()].reduce((sum, ids) => sum + ids.size, 0) };
    });
    assert.equal(restored.house, 'intact');
    assert.ok(damaged.deck);
    assert.equal(restored.deck, 'intact');
    assert.ok(damaged.fixture && Object.keys(damaged.street).some(name => name !== '나무'));
    assert.ok(restored.streetTiles > 0);
    assert.equal(restored.removedBuildings, 0);
    await page.waitForFunction(() => {
      const { field, world } = window.__battle, [x, z, name] = window.testFixture;
      const tile = field.tiles.get(world.frame.at(x, z));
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
    report.restored = { damaged, restored, streetFixtureBack: true };
    // 같은 조각과 전투 상태에서 전환이 더 잡아 두는 메모리를 잰다.
    await page.evaluate(() => window.__battle.hold(true));
    const snapshot = async () => {
      await cdp.send('HeapProfiler.collectGarbage');
      const memory = await page.evaluate(() => window.__battle?.renderer.info.memory);
      const heap = await cdp.send('Runtime.getHeapUsage');
      return { ...memory, heap: heap.usedSize };
    };
    await timing(page, false);
    await page.waitForTimeout(2200);
    report.memory.push(await snapshot());
    for (let cycle = 0; cycle < 10; cycle++) {
      await timing(page, true);
      await timing(page, false);
      report.memory.push(await snapshot());
    }
    assert.equal(await page.locator('#battle-hud').count(), 1);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.id === 'mode-fade') window.modeDuration = options.duration;
        return animate.call(this, frames, options);
      };
    });
    await timing(page, true);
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
