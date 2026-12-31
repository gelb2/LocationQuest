// 정본: [통합](../BRANCH-MANAGEMENT.md)
// node verification/check-merge-flow.mjs <로컬 주소> <기록 폴더> [chrome desktop|webkit phone]. 휴대폰 WebKit은 묶음을 닫을 때 한 번 돌린다.
// 브랜치를 묶음에 합칠 때마다 한 번 연다. 첫 화면 → 둘러보기 → 홍대 → 메인화면으로 나가기 → 투입 5초 → 건물 무너뜨리기 → 뒤로 → 첫 화면 → 둘러보기에서 원형 확인.
// 오류가 하나라도 나거나, "화면이 멈췄습니다"가 뜨거나, 뒤로 간 첫 화면이 28초 안에 열리지 않으면 실패한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { checkHomeAddress, chooseBattle, chooseExplore, expectBuildings, goHome } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, out, engine = 'chrome', shape = 'desktop'] = process.argv.slice(2);
assert.ok(['chrome desktop', 'webkit phone'].includes(engine + ' ' + shape));
assert.ok(out && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const report = { engine, shape, errors: [], at: {}, passed: false }, from = Date.now();
await mkdir(out, { recursive: true });
let browser, page;
const step = async name => { report.at[name] = +((Date.now() - from) / 1000).toFixed(1); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); };
// 시간이 다 되어 멈추라는 신호를 받아도 띄운 Chrome을 닫는다.
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await browser?.close(); process.exit(143); });
try {
  browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices['iPhone 15 landscape'];
  page = await (await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' })).newPage();
  // WebKit에는 음소거 인수가 없다. 마지막 출력만 막는다.
  if (engine === 'webkit') await page.addInitScript(() => {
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
  });
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => report.errors.push(String(error.stack ?? error).slice(0, 500)));
  page.on('console', line => { if (line.type() === 'error' && !line.text().startsWith('Failed to load resource')) report.errors.push(line.text().slice(0, 500)); });
  // 로컬 서버에는 운영 API가 없다.
  page.on('response', response => { if (response.status() >= 400 && !new URL(response.url()).pathname.startsWith('/api/')) report.errors.push(response.status() + ' ' + response.url()); });
  await page.addInitScript(skipOpening);
  await page.addInitScript(() => document.addEventListener('lq:frame-stalled', event => console.error('화면이 멈췄다', String(event.detail?.error?.stack ?? '')), true));
  const still = () => page.locator('dialog.frame-stalled').count();
  /** 조건이 될 때까지 기다리되, 화면이 멈추면 바로 끝낸다. */
  const until = async (ready, what) => {
    await page.waitForFunction(source => document.querySelector('dialog.frame-stalled') || new Function('return (' + source + ')()')(), ready.toString());
    assert.equal(await still(), 0, what + ': 화면이 멈췄습니다');
  };
  await page.goto(origin + '/?debug&measure=1&seed=2', { waitUntil: 'domcontentloaded' });
  await until(() => document.querySelector('#boot[data-error], #boot:not([data-loading]) [data-entry=explore]'), '첫 화면');
  assert.equal(await page.locator('#boot[data-error]').count(), 0, '첫 화면이 열리지 않았다');
  await step('1-첫화면');
  await page.locator('[data-entry=explore]').first().click();
  await until(() => !document.body.hasAttribute('data-boot') && window.__view?.().built > 0, '탐색');
  await page.waitForTimeout(1000);
  const [x, z] = await page.evaluate(() => { const { target } = window.__view(); return [target[0], target[2]]; });
  await step('2-탐색');
  await page.locator('.place-name').click();
  await page.locator('.region-views [data-view=places]').click();
  const row = page.locator('.region-list [role=option]', { hasText: '홍대' }).first();
  if (!await row.isVisible()) await page.locator('.region-list .pick-now').click();
  await row.click();
  await until(`() => { const view = window.__view(); return Math.hypot(view.target[0] - ${x}, view.target[2] - ${z}) > 700 && view.built > 0 && view.built === view.tiles; }`, '홍대');
  const close = page.locator('.place-close').first();
  if (await close.isVisible()) await close.click();
  await page.waitForTimeout(1000);
  await step('3-홍대');
  await goHome(page);
  await step('3-나간첫화면');
  await chooseBattle(page);
  await until(() => document.body.hasAttribute('data-battle') && window.__battle?.field.clock > 5, '투입');
  report.battle = await page.evaluate(() => ({ clock: +window.__battle.field.clock.toFixed(1), errors: [...window.__battle.field.stats.errors].map(String) }));
  await step('4-투입5초');
  // 잔해가 선 조각을 붙든 채로 떠나면 첫 화면이 제 조각을 놓을 칸을 얻지 못한다. 여러 조각에서 하나씩, 넷 넘게 무너뜨린다.
  report.felled = await page.evaluate(() => {
    const { field, game, tankRoot } = window.__battle, { x, z } = tankRoot.position, perTile = new Map();
    const far = b => Math.hypot(b.x - x, b.z - z);
    window.felled = field.near(x, z, 400).filter(b => !b.isDeck && b.state === 'intact' && b.tile.state === 'built').sort((a, b) => far(a) - far(b))
      .filter(b => { const n = perTile.get(b.tile.id) ?? 0; perTile.set(b.tile.id, n + 1); return n < 2; }).slice(0, 8);
    for (const house of window.felled) game.collapseBuilding(house);
    return { houses: window.felled.length, tiles: perTile.size };
  });
  assert.ok(report.felled.houses > 3, '무너뜨릴 건물이 넷보다 적다');
  await until(() => window.felled.filter(house => house.state === 'ruined').length > 3, '건물 무너짐');
  await step('5-무너뜨림');
  // 전투 쪽 객체는 떠난 뒤 사라지므로 오류 목록을 먼저 읽는다.
  report.battle.errors = await page.evaluate(() => [...window.__battle.field.stats.errors].map(String));
  const fell = await page.evaluate(() => window.felled.filter(house => house.state === 'ruined').map(house => house.key));
  const back = Date.now();
  await page.goBack({ waitUntil: 'commit' });
  await page.waitForFunction(() => document.querySelector('dialog.frame-stalled, #boot[data-error]') || document.querySelector('#boot:not([hidden]):not([data-loading]) [data-entry=battle]')?.checkVisibility(), null, { timeout: 28000 })
    .catch(() => { throw Error('뒤로 간 첫 화면이 28초 안에 열리지 않았다'); });
  report.backSeconds = +((Date.now() - back) / 1000).toFixed(1);
  assert.equal(await page.locator('#boot[data-error]').count(), 0, '뒤로 간 첫 화면이 열리지 않았다');
  checkHomeAddress(page.url());
  await step('6-뒤로첫화면');
  assert.equal(await still(), 0, '화면이 멈췄습니다');
  await chooseExplore(page);
  report.restored = await expectBuildings(page, fell, '원형', '뒤로 나온 뒤의 둘러보기');
  await step('7-둘러보기원형');
  assert.equal(await still(), 0, '화면이 멈췄습니다');
  assert.deepEqual([...report.errors, ...report.battle.errors], []);
  report.passed = true;
} catch (error) {
  report.failure = String(error).slice(0, 500);
  await step('실패').catch(() => {});
  process.exitCode = 1;
} finally {
  await browser?.close();
  await writeFile(join(out, 'merge-flow.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure, at: report.at, battle: report.battle, felled: report.felled, backSeconds: report.backSeconds, errors: report.errors.slice(0, 3) }));
}
