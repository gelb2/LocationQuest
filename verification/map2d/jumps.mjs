// 정본: [2D 이동 중의 지도](../../design/RENDERING-STRATEGY-CANON.md#2d-이동-중의-지도)
// LQ_CHEAT_BUILD=<웹 빌드> node verification/map2d/jumps.mjs <저장 폴더> seoul|gwangju [--touch]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { launchBrowser } from '../browser.mjs';
import { serveCheat } from '../cheat/serve.mjs';
import { exploreReady, openPlace } from '../mode-entry.mjs';

const [out, city, flag] = process.argv.slice(2), touch = flag === '--touch';
assert.ok(out && ['seoul', 'gwangju'].includes(city));
const [region, at] = city === 'seoul' ? ['namsan', '37.551169,126.988227'] : ['gyeongan', '37.409909,127.261292'];
const prefix = join(out, city + (touch ? '-touch' : '')), wait = { timeout: 90000 };
await mkdir(out, { recursive: true });
const { server, port } = await serveCheat(), errors = [];
let browser, page;
try {
  browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const viewport = touch ? { width: 844, height: 390 } : { width: 1200, height: 760 };
  page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push([response.status(), new URL(response.url()).pathname]); });
  await page.route('**/api/me/**', r => r.fulfill({ json: { service: true, places: [], spots: [] } }));
  await page.route('**/api/failures', r => r.fulfill({ json: {} }));
  const press = control => touch ? control.tap(wait) : control.click(wait);
  await openPlace(page, 'http://127.0.0.1:' + port, new URLSearchParams({ city, region, view: '2d', at, light: 'day' }), { press });
  await exploreReady(page, '2d', wait);
  const ready = page.locator('#scene .real-pixel[data-drawn=yes]');
  await ready.waitFor(wait);
  await ready.evaluate(canvas => {
    window.frames2d = [];
    let last = '';
    function sample() {
      if (!canvas.isConnected) return;
      const key = canvas.dataset.drawn;
      if (key !== last || key === 'no' && window.frames2d.length < 150) {
        const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let blank = 0;
        for (let i = 0; i < rgba.length; i += 4) if (rgba[i] === 141 && rgba[i + 1] === 146 && rgba[i + 2] === 118) blank++;
        window.frames2d.push({ time: performance.now(), key, fraction: blank * 4 / rgba.length });
        last = key;
      }
      requestAnimationFrame(sample);
    }
    sample();
  });
  for (let i = 0; i < 4; i++) {
    const y = viewport.height * .56;
    await page.mouse.move(viewport.width * .78, y);
    await page.mouse.down();
    await page.mouse.move(viewport.width * .21, y, { steps: 2 });
    await page.mouse.up();
  }
  await page.screenshot({ path: prefix + '-drag.png' });
  await press(page.locator('#zoom-in'));
  await press(page.locator('#reset'));
  await page.screenshot({ path: prefix + '-reset.png' });
  if (touch) await page.setViewportSize({ width: viewport.height, height: viewport.width });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await ready.waitFor(wait);
  await page.screenshot({ path: prefix + '-final.png' });
  const frames = await page.evaluate(() => window.frames2d);
  const moving = frames.filter(frame => frame.key === 'no'), peak = Math.max(...moving.map(frame => frame.fraction));
  await writeFile(prefix + '.json', JSON.stringify({ frames, peak, errors }, null, 2));
  console.log({ peak, frames: moving.length, errors });
  assert.deepEqual(errors, []);
  assert.ok(moving.length && peak < .01);
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
