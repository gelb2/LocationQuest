// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// node verification/check-entry-owner.mjs <로컬 주소> <기록 폴더> [운영]
// `debug` 로 연 회차는 `__battle` 을 읽으므로 치트 빌드(npm run build:cheat, npm run cheat)를 연다. 두 회차가 모두 돈다.
// 운영 빌드에는 손잡이가 없으므로 끝에 `운영` 을 적어 `debug` 없는 회차만 돈다.
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { battleReady, checkHomeAddress, chooseBattle, homeReady, openHome } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, folder, build] = process.argv.slice(2);
assert.ok(folder && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname) && [undefined, '운영'].includes(build));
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
  for (const debug of build === '운영' ? [false] : [false, true]) {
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
      window.__battle = guest;
      if (debug) {
        let live = guest;
        Object.defineProperty(window, '__battle', { configurable: true, get: () => live, set(value) {
          live = value;
          if (value?.field) window.originalBattle = value;
        } });
      }
    }, debug);
    /** 첫 화면이 떴고 전투는 어디에도 서 있지 않다. */
    const menu = async () => {
      await homeReady(page);
      await page.waitForFunction(() => !document.querySelector('[data-entry][aria-busy=true]'), null, { timeout: 60000 });
      checkHomeAddress(page.url());
    };
    await openHome(page, origin, debug ? 'debug&seed=2' : 'seed=2');
    if (debug) await chooseBattle(page, { plan: 'short', inspect: false });
    else {
      await page.locator('#boot [data-entry=battle]').click();
      await page.locator('.argos-operation[open] [data-plan=short]').click();
      await page.locator('.argos-operation[open] [data-go]:enabled').click();
      await page.locator('#argos-opening, body[data-battle]').first().waitFor({ state: 'attached', timeout: 60000 });
      assert.equal(new URL(page.url()).pathname, '/game-map/battle.html');
    }
    await page.goBack({ waitUntil: 'commit' });
    await menu();
    // 앞으로 가기는 새 투입도, 앞선 전투의 복원도 아니다. 첫 화면에 머물고 전투의 시계도 멈춰 있다.
    await page.goForward({ waitUntil: 'commit' });
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('battle'), null, { timeout: 15000 });
    await page.waitForTimeout(2000);
    await menu();
    assert.deepEqual(await page.evaluate(() => ({ operations: document.querySelectorAll('.argos-operation[open]').length, huds: document.querySelectorAll('#battle-hud').length, clock: window.originalBattle?.field.clock })),
      { operations: 0, huds: 0, clock: undefined }, '앞으로 가기로 전투가 움직였다');
    // 다시 투입해도 `이어서`를 직접 누르기 전에는 앞선 작전을 고르지 않는다.
    await page.locator('#boot [data-entry=battle]').click();
    const again = page.locator('.argos-operation[open]');
    await again.locator('[data-go]:enabled').waitFor({ timeout: 90000 });
    // 작전 화면을 건드려 자동 출발을 멈춘다.
    await again.locator('[data-plan=short]').click();
    assert.equal(await again.locator('[data-resume]').getAttribute('aria-pressed'), 'false', '누르지 않은 이어서가 골라져 있다');
    await again.locator('[data-resume]').click();
    assert.equal(await again.locator('[data-resume]').getAttribute('aria-pressed'), 'true');
    await again.locator('[data-go]:enabled').click();
    await battleReady(page, { inspect: false });
    assert.equal(await page.locator('#battle-hud').count(), 1, '전투 화면이 겹쳤다');
    if (debug) await page.waitForFunction(() => window.originalBattle?.field.clock > 0, null, { timeout: 30000 });
    const result = await page.evaluate(debug => {
      const clock = window.originalBattle?.field.clock;
      const controls = () => ['battle-hud', 'battle-command'].map(id => document.querySelectorAll('#' + id).length);
      const active = controls();
      if (debug) {
        window.__battle = window.guest;
        window.originalBattle.destroy();
        window.originalBattle.destroy();
      }
      return { debug, clock, preserved: window.__battle === window.guest, reads: window.reads, active, remaining: controls() };
    }, debug);
    states.push(result);
    await page.goBack();
    await menu();
    assert.equal(await page.locator('#battle-hud, #battle-command').count(), 0);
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
