// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// node verification/check-entry-owner.mjs <로컬 Cloudflare 주소> <기록 폴더>
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, folder] = process.argv.slice(2);
assert.ok(folder && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--mute-audio', '--lq-owner=' + process.pid] });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  await browser.close();
  process.exit(130);
});

const issues = [], states = [];
try {
  for (const debug of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await page.addInitScript(skipOpening);
    page.on('pageerror', error => issues.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error') issues.push(message.text().slice(0, 250));
    });
    await page.addInitScript(debug => {
      window.reads = [];
      const guest = window.guest = {};
      for (const name of ['eye', 'rate', 'hudRate']) Object.defineProperty(guest, name, {
        get() { window.reads.push(name); },
      });
      if (!debug) window.__battle = guest;
    }, debug);
    const menu = () => page.waitForSelector('#boot:not([data-loading]) [data-entry=battle]', { timeout: 90000 });
    await page.goto(new URL(debug ? '/?debug&seed=2' : '/?seed=2', origin).href, { waitUntil: 'domcontentloaded' });
    await menu();
    if (debug) await page.evaluate(() => {
      window.originalBattle = window.__battle;
      window.__battle = window.guest;
    });
    await page.locator('#boot [data-entry=battle]').click();
    await page.locator('.argos-operation [data-plan=short]').click();
    await page.locator('.argos-operation [data-go]').click();
    if (!debug) {
      await page.waitForURL(url => url.searchParams.get('battle') === '1', { timeout: 60000 });
      const busy = await page.evaluate(() => !!document.querySelector('[data-entry=battle][aria-busy=true]'));
      assert.ok(busy, '전투로 아직 바뀌는 동안에 뒤로 가기를 눌러야 합니다.');
      await page.goBack({ waitUntil: 'commit' });
      await menu();
      assert.equal(await page.locator('#boot[data-error]').count(), 0);
      await page.goForward({ waitUntil: 'commit' });
    }
    await page.waitForFunction(() => document.querySelector('#boot').hidden &&
      !document.querySelector('[data-entry][aria-busy=true]'), null, { timeout: 60000 });
    await page.waitForTimeout(700);
    await page.goBack();
    await menu();
    const result = await page.evaluate(debug => {
      const clock = window.originalBattle?.field.clock;
      const controls = () => ['battle-hud', 'battle-command'].map(id => document.querySelectorAll('#' + id).length);
      const active = controls();
      if (debug) {
        window.originalBattle.destroy();
        window.originalBattle.destroy();
      }
      return { debug, clock, preserved: window.__battle === window.guest, reads: window.reads, active, remaining: controls() };
    }, debug);
    states.push(result);
    await page.close();
    assert.ok(result.preserved);
    assert.deepEqual(result.active, [1, 1]);
    assert.deepEqual(result.remaining, debug ? [0, 0] : [1, 1]);
    if (debug) assert.ok(result.clock > 0);
    assert.deepEqual(result.reads, []);
  }
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
  await writeFile(join(folder, 'owner.json'), JSON.stringify({ states, issues }));
}
