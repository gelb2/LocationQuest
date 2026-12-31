// The script policies of the pages made ahead, in the running app: the game map in Chromium and WebKit through 2D, the first touch
// that wakes the sound, 3D and its workers, and the not-found page. Each must load with its policy and nothing refused.
// node verification/check-page-policies.mjs <origin>
// 정본: [브라우저 BFF와 응답](../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
import assert from 'node:assert/strict';
import { webkit } from 'playwright-core';
import { newSiteContext, launchBrowser } from './browser.mjs';

const origin = process.argv[2];
assert.ok(origin, 'node verification/check-page-policies.mjs <origin>');

// Refusals reach the page as events, and the console says so too, also for a worker. Each event is sent to this process as it happens:
// reading them back from the page afterwards needs its thread, which the 3D scene holds (SwiftShader draws on the CPU), and with the
// Mac at load 28-42 that read waited past 90 s (2026-12-13).
function watch() {
  document.addEventListener('securitypolicyviolation', event => window.__refused(`${event.effectiveDirective} ${event.blockedURI}`));
}

async function open(browser, name) {
  const context = await newSiteContext(browser, origin, { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 1 });
  const problems = [];
  await context.exposeBinding('__refused', (_source, line) => { problems.push('refused: ' + line); });
  await context.addInitScript(watch);
  const page = await context.newPage();
  page.on('pageerror', error => problems.push('error: ' + error.message));
  page.on('console', message => { if (/Content Security Policy|Refused to/iu.test(message.text())) problems.push('console: ' + message.text()); });
  page.on('worker', worker => worker.on('console', message => { if (/Content Security Policy|Refused to/iu.test(message.text())) problems.push('worker: ' + message.text()); }));
  return { context, page, problems, name };
}

function refused({ problems }) {
  return [...problems];
}

const chromium = await launchBrowser({ headless: true, args: ['--enable-unsafe-swiftshader'] });
const apple = await webkit.launch({ headless: true });
try {
  for (const [name, browser] of [['Chromium', chromium], ['WebKit', apple]]) {
    const tab = await open(browser, name), { page } = tab;
    const response = await page.goto(origin + '/game-map/index.html?view=2d&light=day&run=screen-check');
    const policy = response.headers()['content-security-policy'] ?? '';
    assert.match(policy, /script-src 'self';/u, name + ' map policy');
    assert.doesNotMatch(policy.split('script-src')[1].split(';')[0], /unsafe/u);
    assert.match(policy, /style-src 'self';/u, name + ' map styles are its own files');
    const navigation = page.waitForURL('**/game-map/explore.html?*');
    await page.locator('#boot:not([data-loading]) [data-entry=explore]').click();
    await navigation;
    const explore = await page.request.get(page.url());
    assert.match(explore.headers()['content-security-policy'], /script-src 'self';/u);
    await page.waitForFunction(() => document.getElementById('scene')?.dataset.mode === '2d', null, { timeout: 60_000 });
    await page.waitForFunction(() => document.querySelector('#scene canvas')?.width > 100, null, { timeout: 60_000 });
    // The first touch wakes the sound: an AudioContext and its code loaded then. The button's style comes from style.css, not a style element.
    await page.locator('#scene canvas').tap();
    await page.waitForFunction(() => document.querySelector('.bar .sound') && !document.querySelector('style'), null, { timeout: 15_000 });
    // Exploration hides the legacy bar. Check its stylesheet, then the controls the player can actually reach.
    await page.locator('.place-name').tap();
    const sound = page.locator('.place-sound');
    await sound.waitFor({ state: 'visible' });
    // 터치 기기는 늘 가로 화면이다. 400px 분기는 눕힌 창의 폭으로 양쪽을 보고, 세로로 든 390×844 는
    // 돌린 844px 화면의 값이어야 한다. 돌린 화면에서는 창에서 잰 폭과 높이가 뒤바뀐다.
    for (const [width, height, expected] of [[390, 300, 44], [400, 300, 44], [401, 300, 48], [390, 300, 44], [390, 844, 48]]) {
      await page.setViewportSize({ width, height });
      // WebKit 은 숨은 줄의 컨테이너 질의를 창 크기가 바뀌어도 다시 계산하지 않아, 값을 읽는 동안만 줄을 편다.
      const css = await page.locator('.bar .sound').evaluate(button => {
        const bar = button.closest('.bar'), was = bar.style.display;
        bar.style.display = 'flex';
        const { width } = getComputedStyle(button);
        bar.style.display = was;
        return width;
      });
      assert.equal(css, expected + 'px', name + ' sound button CSS at ' + width + '×' + height);
      const rect = await sound.boundingBox();
      const [across, down] = height > width ? [rect?.height, rect?.width] : [rect?.width, rect?.height];
      assert.ok(across >= 56 && down >= 44, name + ' sound button target at ' + width + '×' + height);
    }
    await sound.tap();
    const dialog = page.locator('#map-sound[open]');
    await dialog.getByRole('button', { name: '효과음 끄기' }).tap();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lq-game-mode-sound')).sfxMute), true);
    await dialog.getByRole('button', { name: '효과음 켜기' }).tap();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('lq-game-mode-sound')).sfxMute), false);
    await dialog.getByRole('button', { name: '닫기' }).tap();
    await page.locator('.place-close').tap();
    assert.deepEqual(refused(tab), [], name + ' map in 2D');
    await page.getByRole('button', { name: '3D 환경', exact: true }).first().click();
    await page.waitForFunction(() => document.getElementById('scene')?.dataset.mode === '3d', null, { timeout: 90_000 });
    // 3D and its workers load meanwhile; their refusals arrive as events and console lines, with no read from the page.
    await page.waitForTimeout(3000);
    assert.deepEqual(refused(tab), [], name + ' map');
    await tab.context.close();
  }

  // The not-found page is made ahead: no nonce, its own inline scripts and nothing from elsewhere.
  for (const [name, browser] of [['Chromium', chromium], ['WebKit', apple]]) {
    const tab = await open(browser, name), { page } = tab;
    const response = await page.goto(origin + '/no-such-page-' + Date.now());
    const policy = response.headers()['content-security-policy'] ?? '';
    assert.equal(response.status(), 404);
    assert.match(policy, /script-src 'self' 'unsafe-inline';/u, name + ' not-found policy');
    assert.match(policy, /frame-ancestors 'none'/u);
    assert.doesNotMatch(policy, /nonce-/u);
    await page.waitForLoadState('networkidle');
    // Next's scripts ran: the router is up.
    assert.equal(await page.evaluate(() => typeof window.next?.router), 'object', name + ' not-found scripts');
    assert.deepEqual(refused(tab), [], name + ' not-found');
    await tab.context.close();
  }
  console.log('게임 지도(2D, 첫 터치의 소리, 3D와 작업 스레드)와 없는 주소 화면이 Chromium·WebKit에서 각자의 스크립트 정책으로 막힌 자원 없이 열립니다.');
} finally {
  await chromium.close();
  await apple.close();
}
