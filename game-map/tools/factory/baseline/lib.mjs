// 광주·서울 화면 기준 도구가 함께 쓰는 서버·브라우저·장면 열기.
// 지도를 먼저 만든다: npm run -s build:map (public/game-map). 프레임 시간은 재지 않는다.
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

export const root = new URL('../../../../', import.meta.url).pathname;
export const here = new URL('.', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };

/** 저장소 public/ 을 읽는 서버와 헤드리스 Chrome. 끝낼 때 close()를 부른다. */
export async function start({ publicDir = join(root, 'public'), area, settingsDir } = {}) {
  // 새 구역(run이 만든 조각)은 지금 서울 조각 목록에 이어 붙여 내준다(mapuse의 new-area-check.mjs와 같은 방식).
  const tilesUrl = '/game-map/cities/seoul/tiles/';
  let merged, more, areaDir;
  if (area) {
    areaDir = join(process.env.FACTORY_DIR ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory'), 'run/tiles', area, 'public/tiles');
    const own = JSON.parse(readFileSync(join(publicDir, tilesUrl, 'index.json')));
    more = JSON.parse(readFileSync(join(areaDir, 'index.json')));
    merged = Buffer.from(JSON.stringify({ ...own, tiles: { ...more.tiles, ...own.tiles }, regions: { ...more.regions, ...own.regions } }));
    more.own = own;
  }
  const server = createServer((request, response) => {
    if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
    if (settingsDir && request.url.startsWith('/game-map/cities/seoul/buildings/')) {
      try { const file = join(settingsDir, normalize(decodeURIComponent(request.url.split('?')[0]).slice('/game-map/cities/seoul/buildings/'.length))), { size } = statSync(file); response.writeHead(200, { 'Content-Type': extname(file) === '.json' ? 'application/json' : 'application/gzip', 'Content-Length': size }); return createReadStream(file).pipe(response); } catch { return response.writeHead(404).end(); }
    }
    if (area) {
      const path = decodeURIComponent(request.url.split('?')[0]);
      if (path === tilesUrl + 'index.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(merged);
      if (path.startsWith(tilesUrl)) {
        const sub = path.slice(tilesUrl.length), tile = sub.split('/')[0];
        if (more.tiles[tile] && !more.own.tiles[tile]) { try { const file = join(areaDir, normalize(sub)), { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); return createReadStream(file).pipe(response); } catch { return response.writeHead(404).end(); } }
      }
    }
    const file = join(publicDir, normalize(decodeURIComponent(request.url.split('?')[0])));
    try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  await takeSlot(() => {});
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
  const close = async () => { await browser.close().catch(() => {}); server.close(); };
  const quit = code => close().finally(() => process.exit(code));
  process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
  return { browser, close, url: query => `http://127.0.0.1:${server.address().port}/game-map/index.html?${query}` };
}

export const hide = '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay,.landmark-marker,[data-landmark]{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}';

/** 지도를 연다(measure=1, still=1). 오류를 errors에 모은다. */
export async function openMap(app, query, { width = 1262, height = 752, wait = 3500 } = {}) {
  const page = await app.browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 200)); });
  await page.goto(app.url(new URLSearchParams({ view: '3d', measure: 1, still: 1, ...query })));
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
  await page.addStyleTag({ content: hide });
  await page.waitForTimeout(wait);
  await page.waitForFunction(() => { const v = window.__view?.(); return v && (v.tiles === undefined || v.built >= v.tiles); }, null, { timeout: 120000 }).catch(() => {});
  return { page, errors };
}
