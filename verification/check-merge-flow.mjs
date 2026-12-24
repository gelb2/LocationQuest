// 정본: [통합](../BRANCH-MANAGEMENT.md)
// node verification/check-merge-flow.mjs <로컬 주소> <기록 폴더>
// 브랜치를 묶음에 합칠 때마다 한 번 연다. 첫 화면 → 탐색 → 홍대 → 투입 5초. 오류가 하나라도 나거나 "화면이 멈췄습니다"가 뜨면 실패한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchGameChrome } from './cheat/chrome.mjs';

const [origin, out] = process.argv.slice(2);
assert.ok(out && ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const report = { errors: [], at: {}, passed: false }, from = Date.now();
await mkdir(out, { recursive: true });
let browser, page;
const step = async name => { report.at[name] = +((Date.now() - from) / 1000).toFixed(1); await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 80 }); };
// 시간이 다 되어 멈추라는 신호를 받아도 띄운 Chrome을 닫는다.
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await browser?.close(); process.exit(143); });
try {
  browser = await launchGameChrome({ report });
  page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', serviceWorkers: 'block' })).newPage();
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => report.errors.push(String(error.stack ?? error).slice(0, 500)));
  page.on('console', line => { if (line.type() === 'error' && !line.text().startsWith('Failed to load resource')) report.errors.push(line.text().slice(0, 500)); });
  // 로컬 서버에는 운영 API가 없다.
  page.on('response', response => { if (response.status() >= 400 && !new URL(response.url()).pathname.startsWith('/api/')) report.errors.push(response.status() + ' ' + response.url()); });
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
  await page.locator('#mode-switch').click();
  await page.locator('.argos-operation[open] [data-go]:enabled').click();
  await until(() => document.body.hasAttribute('data-battle') && window.__battle?.field.clock > 5, '투입');
  report.battle = await page.evaluate(() => ({ clock: +window.__battle.field.clock.toFixed(1), errors: [...window.__battle.field.stats.errors].map(String) }));
  await step('4-투입5초');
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
  console.log(JSON.stringify({ passed: report.passed, failure: report.failure, at: report.at, battle: report.battle, errors: report.errors.slice(0, 3) }));
}
