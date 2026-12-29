// 정본: [지도의 서울 행사](../design/UI-CANON.md#지도의-서울-행사)
// node verification/check-map-labels.mjs webkit|chrome phone|tablet|desktop 결과폴더
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { directoryRoot } from '../scripts/seoul-directory.mjs';
import { holdGpu } from './cheat/gpu-lock.mjs';
import { serveCheat } from './cheat/serve.mjs';
import { openPage } from './explore-page.mjs';
import { chooseExplore, goHome, openHome } from './mode-entry.mjs';

// 부모가 숨었어도 자식이 visibility를 다시 지정하면 글자만 그려진다. 각 요소를 직접 검사한다.
function marks() {
  const list = selector => [...document.querySelectorAll('.map-markers ' + selector)];
  const shown = node => getComputedStyle(node).visibility === 'visible' && node.getClientRects().length > 0;
  const count = selector => list(selector).filter(shown).length;
  const named = list('.sign[data-named]:not([hidden]) span');
  return {
    named: named.length, measured: named.filter(label => label.offsetWidth > 0).length,
    pins: count('.real-marker'), icons: count('.sign svg'), badges: count('.sign b:not(:empty)'),
    names: count('span'), placeNames: named.filter(shown).length,
  };
}

const [engine, shape, out] = process.argv.slice(2);
assert.ok(['webkit', 'chrome'].includes(engine) && ['phone', 'tablet', 'desktop'].includes(shape) && out);
await mkdir(out, { recursive: true });
const report = { engine, shape, errors: [], scenes: {}, leaks: [] };
const free = await holdGpu('LocationQuest-map-labels');
let server, browser;
try {
  const local = await serveCheat({ directory: directoryRoot() });
  server = local.server;
  const opened = await openPage({ engine, shape: shape === 'tablet' ? 'phone' : shape, report });
  browser = opened.browser;
  const { page, press } = opened;
  if (shape === 'tablet') await page.setViewportSize({ width: 1366, height: 1024 });
  const scene = async (name, exploring = false) => {
    if (exploring) await page.waitForSelector('.map-signs .sign[data-named]:not([hidden]) span', { state: 'visible', timeout: 12000 });
    const row = report.scenes[name] = await page.evaluate(marks);
    console.log(name, JSON.stringify(row));
    await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 85 });
    if (row.named) assert.equal(row.measured, row.named, name + '에서 이름의 폭을 잴 수 없습니다.');
    if (exploring) {
      assert.ok(row.icons > 0 && row.placeNames > 0, name + '에 핀과 이름이 필요합니다.');
    } else if (row.names || row.icons || row.badges || row.pins) report.leaks.push(name);
  };
  await openHome(page, 'http://127.0.0.1:' + local.port, 'seed=2');
  await chooseExplore(page, { city: 'seoul', press });
  await scene('01-map', true);
  await goHome(page, { press });
  await scene('02-menu');
  await page.waitForSelector('#boot[data-rest][data-live]', { timeout: 25000 });
  await scene('03-live');
  await press(page.locator('#boot [data-entry=battle]'));
  const plan = page.locator('.argos-operation[open]');
  await plan.waitFor({ state: 'visible' });
  await scene('04-operation');
  await press(plan.locator('[data-armory-tab]'));
  const shop = page.locator('body[data-armory] .armory[open]');
  await shop.waitFor({ state: 'visible' });
  await scene('05-armory');
  await press(shop.locator('[data-close]'));
  await plan.locator('[data-armory-tab]:enabled').waitFor({ state: 'visible' });
  await press(plan.locator('[data-close]'));
  await scene('06-menu');
  await chooseExplore(page, { press });
  await scene('07-map', true);
  assert.deepEqual(report.leaks, [], '둘러보기를 떠난 뒤 마크 또는 이름이 남았습니다.');
  assert.deepEqual(report.errors, []);
  report.passed = true;
} finally {
  await browser?.close();
  server?.close();
  free();
  await writeFile(join(out, 'labels.json'), JSON.stringify(report, null, 2));
}
