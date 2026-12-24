// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-explore-move.mjs <로컬 주소> <기록 폴더> <chrome|webkit> <phone|desktop> [구역,…] [가까운 거리 m]
// 첫 화면에서 탐색으로 들어가 동네 단추로 다섯 곳을 차례로 옮긴다. 20초 안에 조각이 다 서지 않거나, 숨은 묶음이나 가까운 먼 상자 건물이 남으면 실패한다.
// 장소 판의 목록을 끝까지 밀었을 때 닫기 단추가 판 밖으로 나가도 실패한다.
// 가까운 거리는 보는 곳에서 700m다. 탐색에서 위에서 볼 때는 모든 기기가 820m 안의 조각을 연다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const places = { hongdae: ['places', '홍대'], namsan: ['places', '남산'], jamsil: ['places', '잠실'], gangnam: ['places', '강남역·신논현'], nowon: ['districts', '노원구'] };
const [origin, out, engine, shape, pick = Object.keys(places).join(), near = 700] = process.argv.slice(2), ids = pick.split(',');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape) && ids.every(id => places[id]) && Number(near) > 0);
const report = { engine, shape, near: Number(near), errors: [], places: {}, missedTaps: 0, close: [], passed: false };
await mkdir(out, { recursive: true });
await takeSlot(console.log);
let browser, page;
try {
  browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15' : 'Pixel 7'];
  const context = await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' });
  page = await context.newPage();
  // 맥이 바쁘면 화면이 몇 초씩 멎는다. 누름은 넉넉히 기다리고, 조각이 서는 시간은 아래에서 따로 20초로 잰다.
  page.setDefaultTimeout(60000);
  // WebKit에는 음소거 인수가 없다. 마지막 출력만 막는다.
  await page.addInitScript(() => {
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
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('console', line => { if (line.type() === 'error' && !line.text().startsWith('Failed to load resource')) report.errors.push(line.text().slice(0, 400)); });
  const press = target => shape === 'phone' ? target.tap() : target.click();
  const look = () => page.evaluate(near => {
    const view = window.__view(), [x, , z] = view.target;
    let hidden = 0, boxes = 0;
    window.__scene.traverse(object => {
      // 멀어서 끈 차는 숨은 조각이 아니다.
      const { held } = object.userData;
      if (held?.size && !(held.size === 1 && held.has('far'))) hidden++;
      if (object.name !== 'Far buildings' || !object.visible) return;
      const at = object.geometry.attributes.farBox.array;
      for (let i = 0; i < object.geometry.instanceCount; i++) if (Math.hypot(at[i * 4] - x, at[i * 4 + 1] - z) < near) boxes++;
    });
    return { name: document.querySelector('.place-name').textContent, target: [Math.round(x), Math.round(z)], tiles: view.tiles, built: view.built, hidden, boxes };
  }, Number(near));
  await page.goto(origin + '/?measure=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#boot[data-error], #boot:not([data-loading]) [data-entry=explore]'), null, { timeout: 90000 });
  assert.equal(await page.locator('#boot[data-error]').count(), 0, '첫 화면이 열리지 않았다');
  await press(page.locator('[data-entry=explore]').first());
  await page.waitForFunction(() => !document.body.hasAttribute('data-boot') && window.__view && window.__scene, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  let last = (await look()).target;
  for (const id of ids) {
    const [view, title] = places[id];
    const views = page.locator('.region-views');
    for (let tap = 0; tap < 4 && !await views.isVisible(); tap++) {
      if (tap) report.missedTaps++;
      await press(page.locator('.place-name'));
      await page.waitForTimeout(500);
    }
    await press(page.locator(`.region-views [data-view=${view}]`));
    const row = page.locator('.region-list [role=option]', { hasText: title }).first();
    if (!await row.isVisible()) await press(page.locator('.region-list .pick-now'));
    await press(row);
    const from = Date.now();
    const close = page.locator('.place-close').first();
    // 목록을 끝까지 밀어도 닫기 단추는 판 안에 남아 눌린다.
    if (await close.isVisible()) {
      const held = await close.evaluate(button => {
        const panel = button.closest('.trail-panel');
        panel.scrollTop = panel.scrollHeight;
        const box = button.getBoundingClientRect(), frame = panel.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return { scrolled: Math.round(panel.scrollTop), inside: box.top >= frame.top && box.bottom <= frame.bottom && button.contains(hit) };
      });
      report.close.push(held);
      await press(close);
    }
    let seen, ready;
    do {
      await page.waitForTimeout(500);
      seen = await look();
      // 앞 동네의 조각을 새 동네의 결과로 읽지 않게 보는 곳이 옮겨 간 뒤부터 센다.
      ready = Math.hypot(seen.target[0] - last[0], seen.target[1] - last[1]) > 700 && seen.name === title && seen.built > 0 && seen.built === seen.tiles && !seen.hidden && !seen.boxes;
    } while (!ready && Date.now() - from < 20000);
    last = seen.target;
    report.places[id] = { ...seen, ready, seconds: +((Date.now() - from) / 1000).toFixed(1) };
    await page.screenshot({ path: join(out, `${engine}-${shape}-${id}.jpg`), type: 'jpeg', quality: 84 });
  }
  assert.deepEqual(Object.entries(report.places).filter(([, place]) => !place.ready).map(([id]) => places[id][1]), [], '옮긴 동네에 숨은 조각이나 먼 상자 건물이 남았다');
  assert.ok(report.close.length && report.close.every(({ inside }) => inside), '목록을 밀면 닫기 단추가 판 밖으로 나간다');
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  report.screen = await page?.evaluate(() => document.body.innerText.slice(0, 300)).catch(() => null);
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-explore-move.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure?.slice(0, 300), places: report.places, missedTaps: report.missedTaps, close: report.close, errors: report.errors.slice(0, 4), screen: report.screen }));
}
