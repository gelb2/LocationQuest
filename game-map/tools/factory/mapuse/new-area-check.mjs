// run이 만든 새 구역 조각(seoul/factory/run/tiles/<이름>/public/tiles)을 지금 서울 조각 목록에 이어 붙여 로컬 지도에서 연다.
// 조각이 열리고 건물이 그려지는지, 구역 이름 없이 주소의 spot만으로 가까이 가는지 본다.
//   node tools/factory/mapuse/new-area-check.mjs <이름> <위도,경도> <사진.png>   (사전: npm run -s build:map)
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const [name, spot, picture] = process.argv.slice(2);
const served = new URL('../../../../public', import.meta.url).pathname;
const area = `${process.env.HOME}/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache/seoul/factory/run/tiles/${name}/public/tiles`;
const tilesUrl = '/game-map/cities/seoul/tiles/';
const own = JSON.parse(readFileSync(join(served, 'game-map/cities/seoul/tiles/index.json'))), more = JSON.parse(readFileSync(join(area, 'index.json')));
const merged = Buffer.from(JSON.stringify({ ...own, tiles: { ...own.tiles, ...more.tiles } }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const send = (response, file) => { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); };
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (request.url.startsWith('/api/')) return response.writeHead(404).end();
  if (path === tilesUrl + 'index.json') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(merged);
  try {
    const sub = path.slice(tilesUrl.length), id = sub.split('/')[0];
    if (path.startsWith(tilesUrl) && more.tiles[id] && !own.tiles[id]) return send(response, join(area, normalize(sub)));
    send(response, join(served, normalize(path)));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
try {
  const page = await browser.newPage({ viewport: { width: 1262, height: 752 } });
  const errors = [];
  process.on('exit', () => { if (errors.length) console.log('오류', JSON.stringify(errors.slice(0, 8))); });
  page.on('pageerror', error => errors.push(error.message.slice(0, 160)));
  page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text().slice(0, 160)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?measure=1&view=3d&city=seoul&spot=${spot}&name=${encodeURIComponent(name)}&kind=역&light=day`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(9000);
  const view = await page.evaluate(() => ({ ...window.__view(), uses: window.__buildings().length, tilesOf: [...new Set(window.__buildings().map(row => row.tile))] }));
  mkdirSync(join(picture, '..'), { recursive: true });
  await page.screenshot({ path: picture });
  console.log(JSON.stringify({ tiles: view.tiles, built: view.built, buildings: view.uses, tilesWithBuildings: view.tilesOf, errors }));
} catch (error) { console.error(error); quit(1); }
quit(0);
