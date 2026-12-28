// 정본: [두 지도 완성 기준](../../design/GRAPHICS-RENDERING-CANON.md#완성-기준)
// LQ_CHEAT_BUILD=<웹 빌드> node verification/map2d/screens.mjs <저장 폴더> summit [--touch] [--match]
// 주소의 위치를 확인하고 같은 자리를 나란히 저장한다. 건물·길과 가림 판정은 두 그림을 직접 보고 한다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { epsg5186 } from '../../game-map/src/mapped/tile-index.js';
import { steps } from '../../game-map/src/pixel-real/projection.js';
import { lensOf } from '../../game-map/src/world-real/camera/explore-zoom.js';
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
const [out, key, ...flags] = process.argv.slice(2), touch = flags.includes('--touch'), match = flags.includes('--match');
assert.ok(out && Object.hasOwn(places, key) && flags.every(flag => ['--touch', '--match'].includes(flag)), Object.keys(places).join(' '));
const [city, region, lat, lon, check] = places[key], prefix = join(out, key + (touch ? '-touch' : '') + (match ? '-match' : ''));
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
  await openPlace(page, 'http://127.0.0.1:' + port, new URLSearchParams({ city, region, view: '3d', at: [lat, lon].join(','), light: 'day', ...(match && { measure: '1', debug: '1' }) }), { press });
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
  // 3D 카메라의 중심과 위치가 12프레임 동안 1mm 안에 머물렀는지 확인한다.
  async function still() {
    await page.waitForFunction(() => typeof window.__view === 'function', null, wait);
    return page.evaluate(async () => {
      const start = performance.now();
      let before, frames = 0;
      while (performance.now() - start < 12000) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        const { position, target, zoom } = window.__view(), here = [...position, ...target, zoom];
        if (!before || here.some((v, i) => Math.abs(v - before[i]) > .001)) { frames = 0; before = here; }
        if (++frames >= 12 && performance.now() - start >= 1500) return { position, target, zoom };
      }
      throw new Error('시점이 멈추지 않았습니다.');
    });
  }
  await capture('3d', 'first');
  await press(page.locator('.tools [data-mode="2d"]'));
  await exploreReady(page, '2d', wait);
  const metres = match ? (['border', 'summit'].includes(key) ? 1.6 : .6) : steps.at(-1);
  for (let i = 1; i < steps.length; i++) await press(page.locator('#zoom-in'));
  for (let i = steps.length - 1; i > steps.indexOf(metres); i--) await press(page.locator('#zoom-out'));
  await page.waitForFunction(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  await capture('2d', 'close');
  const extent = await page.locator('#scene .real-pixel').evaluate((canvas, metres) => {
    const { width, height } = canvas.parentElement.getBoundingClientRect();
    return { width: metres * canvas.width * width / canvas.getBoundingClientRect().width, aspect: width / height };
  }, metres);
  await press(page.locator('.tools [data-mode="3d"]'));
  await capture('3d', 'return');
  if (match) {
    const { target } = await still(), { width, aspect } = extent;
    await page.evaluate(({ target, width }) => window.__look({ target, width, offset: [0, 1, .32] }), { target, width });
    const pose = await still();
    const distance = Math.hypot(...pose.position.map((v, i) => v - pose.target[i]));
    const actual = 2 * distance * Math.tan(lensOf(aspect) * Math.PI / 360) * aspect / pose.zoom;
    const drift = Math.hypot(pose.target[0] - target[0], pose.target[2] - target[2]);
    notes.push({ ...pose, metres, width, actual, drift });
    await capture('3d', 'matched');
    // 원근 화면 가운데를 가로지르는 폭과 중심을 비교한다. 가장자리 왜곡과 가림은 그림에서 본다.
    assert.ok(Math.abs(actual - width) <= metres && drift <= metres, JSON.stringify(notes));
  }
  await sharp({ create: { ...viewport, width: viewport.width * 2, channels: 3, background: 'black' } })
    .composite([match ? 'matched' : 'return', 'close'].map((name, i) => ({ input: prefix + '-' + name + '.png', left: viewport.width * i, top: 0 })))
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
