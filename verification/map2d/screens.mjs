// 정본: [두 지도 완성 기준](../../design/GRAPHICS-RENDERING-CANON.md#완성-기준)
// LQ_CHEAT_BUILD=<웹 빌드> node verification/map2d/screens.mjs <저장 폴더> summit [--touch]
// 주소의 위치를 확인하고 같은 자리를 나란히 저장한다. 건물·길과 가림 판정은 두 그림을 직접 보고 한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';
import { launchBrowser } from '../browser.mjs';
import { serveCheat } from '../cheat/serve.mjs';
import { exploreReady, openPlace } from '../mode-entry.mjs';

const places = {
  summit: ['seoul', 'namsan', 37.551169, 126.988227, '남산 타워와 받침 건물, 산책로'],
  gate: ['seoul', 'namsan', 37.559984, 126.975307, '숭례문과 성벽, 우회 차도'],
  border: ['seoul', 'songpa', 37.493902, 127.164645, '4_7 서울 건물·도로와 2D 광주 추가분'],
  terminal: ['gwangju', 'gyeongan', 37.409909, 127.261292, '광주종합터미널 남쪽 승강장과 병원 방향'],
  station: ['gwangju', 'gonjiam', 37.350256, 127.346458, '곤지암역 출입구·선로와 길'],
  rock: ['gwangju', 'gonjiam', 37.349729, 127.338704, '곤지암 바위의 갈라진 틈과 길'],
};
const [out, key, flag] = process.argv.slice(2), touch = flag === '--touch';
assert.ok(out && Object.hasOwn(places, key) && (touch || !flag), Object.keys(places).join(' '));
const [city, region, lat, lon, check] = places[key], prefix = join(out, key + (touch ? '-touch' : ''));
const [east, north] = epsg5186(lon, lat), wait = { timeout: 90000 };
await mkdir(out, { recursive: true });
const { server, port } = await serveCheat(), notes = [], errors = [];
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
  await openPlace(page, 'http://127.0.0.1:' + port, new URLSearchParams({ city, region, view: '3d', at: [lat, lon].join(','), light: 'day' }), { press });
  async function capture(view, name) {
    await exploreReady(page, view, wait);
    if (view === '2d') await page.locator('#scene .real-pixel[data-drawn=yes]').waitFor(wait);
    const query = new URL(page.url()).searchParams, point = query.get('at')?.split(',').map(Number);
    assert.ok(point?.length === 2 && point.every(Number.isFinite));
    const [x, y] = epsg5186(point[1], point[0]);
    const errorM = Math.hypot(x - east, y - north);
    notes.push({ name, city: query.get('city'), point, errorM });
    await page.screenshot({ path: prefix + '-' + name + '.png' });
    // 주소가 소수점 여섯 자리이며 마지막 자리 반올림이 0.1m 안에 든다.
    assert.ok(errorM < .3, JSON.stringify(notes));
  }
  await capture('3d', 'first');
  await press(page.locator('.tools [data-mode="2d"]'));
  await exploreReady(page, '2d', wait);
  for (let i = 0; i < 7; i++) await press(page.locator('#zoom-in'));
  await page.waitForFunction(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  await capture('2d', 'close');
  await press(page.locator('.tools [data-mode="3d"]'));
  await capture('3d', 'return');
  await sharp({ create: { ...viewport, width: viewport.width * 2, channels: 3, background: 'black' } })
    .composite(['return', 'close'].map((name, i) => ({ input: prefix + '-' + name + '.png', left: viewport.width * i, top: 0 })))
    .png().toFile(prefix + '-pair.png');
  assert.deepEqual(errors, []);
} catch (error) {
  await page?.screenshot({ path: prefix + '-failed.png' }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  const report = JSON.stringify({ key, check, lat, lon, notes, errors }, null, 2);
  await writeFile(prefix + '.json', report);
  console.log(report);
}
