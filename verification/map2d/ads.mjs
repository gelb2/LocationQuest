// 정본: [2D 지도 광고](../../SKY-ADS-CANON.md#2d-지도-광고)
// LQ_CHEAT_BUILD=<웹 빌드> node verification/map2d/ads.mjs <저장 폴더> screen|poster|gwangju [0~15] [--touch]
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { argosAtlasSize, argosCreative, argosKindOf } from '../../game-map/src/ads/argos-ci.js';
import { argosAdvertiser, groundArt } from '../../game-map/src/ads/ground-art.js';
import { readSites } from '../../game-map/src/ads/sites.js';
import { epsg5186, tileOf } from '../../game-map/src/mapped/tile-index.js';
import { launchBrowser } from '../browser.mjs';
import { serveCheat } from '../cheat/serve.mjs';
import { exploreReady, openPlace } from '../mode-entry.mjs';

const [out, kind, number = '0'] = process.argv.slice(2).filter(arg => arg !== '--touch');
const variant = Number(number), touch = process.argv.includes('--touch'), wait = { timeout: 90000 };
assert.ok(out && ['screen', 'poster', 'gwangju'].includes(kind) && Number.isInteger(variant) && variant >= 0 && variant < 16);
const prefix = join(out, kind + '-' + variant + (touch ? '-touch' : ''));
await mkdir(out, { recursive: true });

async function place() {
  if (kind === 'gwangju') return { city: 'gwangju', region: 'gyeongan', at: '37.409909,127.261292' };
  const file = JSON.parse(await readFile(new URL('../../game-map/public/ads/seoul-ground-sites.json', import.meta.url)));
  const pick = groundArt();
  for (const site of readSites(file)) {
    const art = pick(site);
    if (art.layer !== argosAdvertiser || art.variant !== variant || argosKindOf(site.kind) !== kind || site.kind === 'shelter' || site.share) continue;
    const [col, row] = tileOf(site.tile), { grid } = file;
    const east = grid.west + (col + .5) * grid.size + site.at[0], north = grid.north - (row + .5) * grid.size - site.at[2];
    let lat = 37.55, lon = 127;
    for (let i = 0; i < 6; i++) {
      const [x, y] = epsg5186(lon, lat);
      lat += (north - y) / 111000;
      lon += (east - x) / 88500;
    }
    return { city: 'seoul', region: 'namsan', id: site.id, at: lat.toFixed(6) + ',' + lon.toFixed(6), expected: argosCreative(kind, variant) };
  }
  throw new Error('지상 광고 자리를 찾지 못했습니다.');
}

const target = await place(), { city, region, at, expected } = target;
const { server, port } = await serveCheat(), errors = [];
let browser, page, frame;
try {
  browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const viewport = touch ? { width: 844, height: 390 } : { width: 1200, height: 760 };
  page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push([response.status(), new URL(response.url()).pathname]); });
  await page.route('**/api/me/**', r => r.fulfill({ json: { service: true, places: [], spots: [] } }));
  await page.route('**/api/failures', r => r.fulfill({ json: {} }));
  // 화면에 들어온 그림의 원본 사각형만 기록한다. 광고 번호·시각·비행 순서는 손대지 않는다.
  await page.addInitScript(({ expected, size }) => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
      const result = draw.call(this, image, ...args);
      if (args.length !== 8 || !this.canvas.classList.contains('real-pixel') || !(image instanceof ImageBitmap)) return result;
      const [sx, sy, sw, sh, x, y, w, h] = args, m = this.getTransform(), px = m.a * (x + w / 2) + m.c * (y + h / 2) + m.e, py = m.b * (x + w / 2) + m.d * (y + h / 2) + m.f;
      if (px < w / 2 || py < h / 2 || px + w / 2 >= this.canvas.width || py + h / 2 >= this.canvas.height) return result;
      const scale = image.width / (expected ? size : 1152);
      const source = [sx, sy, sw, sh].map(v => Math.round(v / scale));
      const wanted = expected ? [expected.x, expected.y, expected.width, expected.height] : [512, 608, 640, 192];
      if (source.every((v, i) => v === wanted[i])) window.seenAd = { image: [image.width, image.height], source, px, py, w, h, now: performance.now() };
      return result;
    };
  }, { expected, size: argosAtlasSize });
  const press = control => touch ? control.tap(wait) : control.click(wait);
  await openPlace(page, 'http://127.0.0.1:' + port, new URLSearchParams({ city, region, view: '2d', at, light: 'day' }), { press });
  await exploreReady(page, '2d', wait);
  for (let i = 0; i < 7; i++) await press(page.locator('#zoom-in'));
  await page.waitForFunction(() => document.querySelector('.real-pixel[data-drawn=yes]') && performance.now() - window.seenAd?.now < 250, null, wait);
  frame = await page.evaluate(() => window.seenAd);
  await page.screenshot({ path: prefix + '.png' });
  assert.deepEqual(errors, []);
} catch (error) {
  await page?.screenshot({ path: prefix + '-failed.png' }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  const report = JSON.stringify({ target, frame, errors }, null, 2);
  await writeFile(prefix + '.json', report);
  console.log(report);
}
