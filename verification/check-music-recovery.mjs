// 정본: [음악 플레이어](../game-mode/README.md#음악-플레이어)
// node verification/check-music-recovery.mjs <로컬 공용 지도 주소> <기록 폴더> [chrome|webkit]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, folder, engine = 'chrome'] = process.argv.slice(2);
assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname) && folder && ['chrome', 'webkit'].includes(engine));

// 유튜브 응답만 대신한다. 자동 재생을 거부하고 위치를 0초로 되돌리거나 그대로 둔다.
// 액자의 재생 시간은 저절로 늘지 않는다. seekTo로 지정한 값을 직접 검사한다.
function embed(block) {
  const info = window.music = { currentTime: 0, duration: 180, playerState: -1, calls: 0, seeks: 0 };
  let waitForPlay = false;
  const tell = (event, data = info) => parent.postMessage(JSON.stringify({ event, info: data }), new URLSearchParams(location.search).get('origin'));
  addEventListener('message', event => {
    if (event.source !== parent) return;
    const { event: type, func, args } = JSON.parse(event.data);
    if (type === 'listening') return tell('initialDelivery');
    if (type === 'fail') return tell('onError', 5);
    if (type === 'playing' && info.playerState === 3) {
      waitForPlay = false;
      info.playerState = 1;
    }
    if (func === 'setVolume') info.volume = args[0];
    if (func === 'mute' || func === 'unMute') info.muted = func === 'mute';
    if (func === 'seekTo') { info.seeks++; info.currentTime = args[0]; }
    if (func === 'pauseVideo') info.playerState = 2;
    if (func === 'playVideo') {
      info.calls++;
      if (block) {
        waitForPlay = block === 'reset';
        if (waitForPlay) info.currentTime = 0;
        info.playerState = 2;
        block = false;
        tell('onAutoplayBlocked');
      } else info.playerState = waitForPlay ? 3 : 1;
    }
    tell('infoDelivery');
  });
}

await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
let browser;
try {
  if (engine === 'chrome') {
    const { launchBrowser } = await import('./browser.mjs');
    browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
  } else {
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
      await browser?.close();
      process.exit(130);
    });
    browser = await webkit.launch();
  }
  const page = await browser.newPage({ viewport: { width: 1200, height: 790 } });
  const results = { engine, version: browser.version() };
  let block = false;
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({
    contentType: 'text/html', body: `<body><script>(${embed})(${JSON.stringify(block)})</script>`
  }));
  await page.addInitScript(() => {
    if (self !== top) return;
    addEventListener('lq:music-playing', ({ detail }) => {
      if (document.querySelector('#scene[data-mode]')) window.musicAfterScene = detail;
    });
    if (!localStorage.getItem('lq-game-mode-sound')) localStorage.setItem('lq-game-mode-sound', JSON.stringify({ music: .37, musicMute: true }));
    for (const name of ['webglcontextlost', 'webglcontextrestored']) document.addEventListener(name, event => {
      if (event.isTrusted) sessionStorage.setItem(name, 'yes');
    }, true);
  });
  const ready = () => page.waitForFunction(() => window.__battle?.field.clock > 0 && !__battle.renderer.getContext().isContextLost()
    && !history.state?.mapRecovery && document.querySelector('.music-key'), null, { timeout: 90000 });
  const frames = page.locator('.music-engine iframe');
  const signal = event => frames.evaluate((frame, event) => {
    frame.contentWindow.postMessage(JSON.stringify({ event }), 'https://www.youtube.com');
  }, event);
  const playing = () => page.locator('.music-player[data-playing=true]').waitFor({ state: 'attached' });
  const read = async () => {
    assert.equal(await frames.count(), 1);
    return frames.contentFrame().locator('body').evaluate(() => ({ ...window.music, song: location.pathname }));
  };
  async function lose(restore) {
    const loaded = page.waitForEvent('domcontentloaded');
    await page.evaluate(restore => {
      sessionStorage.removeItem('webglcontextlost');
      sessionStorage.removeItem('webglcontextrestored');
      const renderer = __battle.renderer, ext = renderer.getContext().getExtension('WEBGL_lose_context');
      if (restore) renderer.domElement.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 750), { once: true });
      ext.loseContext();
    }, restore);
    await loaded;
    await ready();
    const events = await page.evaluate(() => ['webglcontextlost', 'webglcontextrestored'].map(name => sessionStorage.getItem(name)));
    assert.deepEqual(events, ['yes', restore ? 'yes' : null]);
    // 장면이 열린 뒤에도 음소거 상태를 알린다.
    assert.equal(await page.evaluate(() => window.musicAfterScene), false);
    return events;
  }

  await page.goto(origin + '/?debug&seed=2', { waitUntil: 'domcontentloaded' });
  await page.locator('#boot:not([data-loading]) [data-entry=battle]').click({ timeout: 90000 });
  await page.locator('.argos-operation [data-plan=short]').click();
  await page.locator('.argos-operation [data-go]').click();
  await ready();
  const key = page.locator('.music-key'), toggle = page.locator('.music-player [data-do=play]');
  await key.click();
  await page.locator('.music-title').click();
  await page.locator('.music-list button').nth(1).click();
  await playing();
  await page.locator('.music-player input').fill('42.3');
  await page.waitForFunction(() => document.querySelector('.music-times span').textContent === '0:42');
  results.before = await read();
  assert.equal(results.before.currentTime, 42.3);
  assert.equal(results.before.volume, 37);
  assert.equal(results.before.muted, true);

  block = 'reset';
  results.restored = await lose(true);
  await page.waitForFunction(() => document.querySelector('.music-status')?.textContent.includes('다시'));
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })));
  results.blocked = await read();
  assert.equal(results.blocked.calls, 1);
  assert.equal(results.blocked.currentTime, 0);
  assert.notEqual(results.blocked.playerState, 1);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:42');
  await page.mouse.click(610, 390);
  // 재생 응답이 오기 전에 또 조작해도 같은 명령을 두 번 보내지 않는다.
  await page.keyboard.press('ArrowUp');
  await signal('playing');
  await playing();
  await page.keyboard.press('ArrowUp');
  results.resumed = await read();
  assert.deepEqual(results.resumed, { ...results.before, calls: 2, seeks: 2 });

  if (!await toggle.isVisible()) await key.click();
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.music-player').dataset.playing === 'false');
  block = 'keep';
  results.timeout = await lose(false);
  await page.keyboard.press('ArrowUp');
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:42');
  if (!await toggle.isVisible()) await key.click();
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.music-status')?.textContent.includes('다시'));
  results.manualBlocked = await read();
  assert.equal(results.manualBlocked.currentTime, 42.3);
  assert.equal(results.manualBlocked.calls, 1);
  // 게임 배경음악을 선택하면 뒤이은 지도 입력이 두 음악을 함께 틀지 않는다.
  await page.evaluate(() => dispatchEvent(new CustomEvent('lq:music', { detail: 'game' })));
  await page.mouse.click(610, 390);
  results.game = await read();
  assert.equal(results.game.playerState, 2);
  assert.equal(results.game.calls, 1);
  await toggle.click();
  await playing();
  results.manual = await read();
  assert.deepEqual(results.manual, { ...results.before, calls: 2, seeks: 1 });

  // WebKit에서 관측한 34.9초의 영상 오류 5. 한 번만 자동 복구하고 다음부터는 사용자 선택을 기다린다.
  const fail = async () => {
    const old = await frames.elementHandle();
    await signal('fail');
    await page.waitForFunction(frame => !frame.isConnected, old);
    await old.dispose();
  };
  block = false;
  await page.locator('.music-player input').fill('34.9');
  await fail();
  await playing();
  results.replaced = await read();
  assert.deepEqual(results.replaced, { ...results.before, currentTime: 34.9, calls: 1, seeks: 1 });
  await fail();
  await page.mouse.click(610, 390);
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:34');
  await toggle.click();
  await playing();
  results.retried = await read();
  assert.deepEqual(results.retried, results.replaced);
  await toggle.click();
  await fail();
  await page.mouse.click(610, 390);
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:34');

  // 첫 화면에서 음악 모듈을 못 읽으면 시작 메뉴 대신 다시 시도를 보여 준다.
  // WebKit이 앞에서 이미 읽은 모듈을 쓰지 않도록 새 브라우저 컨텍스트에서 연다.
  await page.close();
  const entry = await browser.newPage();
  let refused = false;
  await entry.route(url => /\/music-player(?:-[\w-]+)?\.js$/.test(url.pathname), route => {
    refused = true;
    return route.abort();
  });
  await entry.goto(origin + '/?debug&seed=3', { waitUntil: 'domcontentloaded' });
  await entry.locator('#boot[data-loading][data-error] .boot-retry').waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(refused);
  results.retry = true;
  await writeFile(join(folder, 'music-' + engine + '.json'), JSON.stringify(results, null, 2));
  console.log(results);
} finally {
  await browser?.close();
}
