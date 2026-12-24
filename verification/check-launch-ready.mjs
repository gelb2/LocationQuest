// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-launch-ready.mjs <로컬 주소> <기록 폴더> <chrome|webkit> <phone|desktop>
// 첫 화면의 로딩이 끝난 뒤 투입과 출발을 눌러 전투까지 간다. 로딩 막이 다시 뜨거나, 모형·효과음·스크립트나 출발지의 지도 조각을 새로 받으면 실패한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, out, engine, shape] = process.argv.slice(2);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape));
const report = { engine, shape, errors: [], fetched: [], passed: false };
await mkdir(out, { recursive: true });
await takeSlot(console.log);
let browser;
try {
  browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15 landscape' : 'Pixel 7 landscape'];
  const context = await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.addInitScript(() => {
    // WebKit에는 음소거 인수가 없다. 소리를 풀고 섞는 일은 그대로 두고 마지막 출력만 막는다.
    const { connect } = AudioNode.prototype, silent = new WeakMap();
    AudioNode.prototype.connect = function (to, ...rest) {
      if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
      if (!silent.has(to)) { const gain = to.context.createGain(); gain.gain.value = 0; connect.call(gain, to); silent.set(to, gain); }
      connect.call(this, silent.get(to), ...rest);
      return to;
    };
    window.veils = [];
    const seen = () => {
      const veil = [...document.querySelectorAll('[data-loading]:not([hidden]) .boot-loading')].some(n => n.checkVisibility({ visibilityProperty: true }));
      if (window.pressedAt && veil) window.veils.push(Math.round(performance.now() - window.pressedAt));
      requestAnimationFrame(seen);
    };
    requestAnimationFrame(seen);
  });
  let pressed = false;
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('request', request => {
    const { protocol, pathname } = new URL(request.url());
    if (pressed && protocol.startsWith('http') && !pathname.startsWith('/api/')) report.fetched.push(pathname);
  });
  await page.goto(origin + '/?debug&seed=2', { waitUntil: 'domcontentloaded' });
  await page.locator('#boot:not([data-loading]) [data-entry=battle]').waitFor({ timeout: 120000 });
  report.prepared = await page.evaluate(() => performance.getEntriesByName('서울 진입 준비 완료').at(-1).detail.tiles);
  // 첫 화면의 비행이 다른 조각을 받는 동안에도 출발지가 남아 있어야 한다.
  await page.waitForTimeout(12000);
  await page.evaluate(() => { window.pressedAt = performance.now(); });
  pressed = true;
  await page.locator('[data-entry=battle]').click();
  await page.locator('.argos-operation[open] [data-go]:enabled').click();
  await page.waitForFunction(() => window.__battle?.field.clock > 1, null, { timeout: 60000 });
  report.veils = await page.evaluate(() => window.veils);
  report.tiles = [...new Set(report.fetched.map(path => path.match(/\/tiles\/(-?\d+_-?\d+)/)?.[1]).filter(Boolean))];
  await page.screenshot({ path: join(out, `${engine}-${shape}-전투.jpg`), type: 'jpeg', quality: 86 });
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.veils, [], '투입한 뒤 로딩 막이 다시 떴다');
  assert.deepEqual(report.fetched.filter(path => !path.includes('/tiles/')), [], '투입한 뒤 새 자산을 받았다');
  assert.deepEqual(report.tiles.filter(id => report.prepared.includes(id)), [], '준비한 조각을 닫고 다시 받았다');
  assert.deepEqual(report.tiles, [], '출발지나 처음 달릴 길의 조각을 로딩에서 받지 않았다');
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-launch.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure?.slice(0, 400), veils: report.veils?.length, fetched: report.fetched.length, tiles: report.tiles }));
}
