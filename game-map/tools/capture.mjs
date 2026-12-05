// Pictures and measurements of the built game map in headless Chrome. Build the map first: npm run -s build:map
//   node game-map/tools/capture.mjs look <sheet.jpg> '[["view=3d&region=gonjiam"], ["view=3d&spot=37.3459,127.342&name=x", [120, 0], 2]]'
//     each view: the query of game-map/index.html, a drag in pixels and clicks on zoom (minus zooms out). Prints the frame measure.
//   node game-map/tools/capture.mjs stills <folder> [regex] [dawn|day|dusk|night]
//     the place pictures of db/places, named like public/places, and contact sheets of 21 pictures.
//     Without a light each picture takes the one recorded in geodata/builds.json: midday for the listed ones, else dawn.
//   node game-map/tools/capture.mjs phone 'region=gonjiam' 'spot=37.3459,127.342'
//     390×844 at 3x with the CPU slowed four times: time until the places show, bytes, frame measure and heap
import { createReadStream, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const root = new URL('../../', import.meta.url).pathname, served = join(root, 'public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const server = createServer((request, response) => {
  // The app answers this for a visitor without a session.
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(served, normalize(decodeURIComponent(request.url.split('?')[0])));
  try {
    const { size } = statSync(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
    createReadStream(file).pipe(response);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const map = query => `http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`;
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const opened = page => page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 });
const measure = page => page.locator('.render-measure').innerText().catch(() => '');
const sheet = (tiles, width, height, columns, file) => sharp({ create: { width: width * columns, height: height * Math.ceil(tiles.length / columns), channels: 3, background: '#000' } })
  .composite(tiles.map((input, i) => ({ input, left: i % columns * width, top: Math.floor(i / columns) * height }))).jpeg({ quality: 84 }).toFile(file);
const [command, ...rest] = process.argv.slice(2);

if (command === 'look') {
  const [out, list] = rest, tiles = [];
  for (const [query, [dx, dy] = [0, 0], zoom = 0] of JSON.parse(list)) {
    const page = await browser.newPage({ viewport: { width: 1262, height: 752 } });
    page.on('pageerror', error => console.log('ERR', error.message));
    await page.goto(map('measure=1&' + query));
    await opened(page);
    await page.waitForTimeout(2500);
    const box = await page.locator('#scene canvas, .stage canvas').first().boundingBox(), x = box.x + box.width / 2, y = box.y + box.height * .6;
    if (dx || dy) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 12 }); await page.mouse.up(); }
    for (let i = 0; i < Math.abs(zoom); i++) await page.locator(zoom > 0 ? '#zoom-in' : '#zoom-out').click();
    await page.waitForTimeout(5500);
    console.log(query, await measure(page));
    tiles.push(await sharp(await page.screenshot({ clip: box })).resize(900, 700, { fit: 'cover' }).toBuffer());
    await page.close();
  }
  await sheet(tiles, 900, 700, 2, out);
} else if (command === 'stills') {
  const [out, only = '.', chosen] = rest, places = join(root, 'db/places');
  const daylit = new Set(JSON.parse(readFileSync(join(root, 'game-map/geodata/builds.json'), 'utf8')).stills.day);
  mkdirSync(out, { recursive: true });
  const jobs = readdirSync(places).filter(file => file.endsWith('.json')).flatMap(file => JSON.parse(readFileSync(join(places, file), 'utf8')).places
    .map(place => ({ file: (place.osm ?? place.record).replace(/\W/g, '-'), at: place.latitude + ',' + place.longitude })))
    .filter(job => new RegExp(only).test(job.file)), tiles = [];
  for (const job of jobs) {
    const light = chosen ?? (daylit.has(job.file) ? 'day' : 'dawn');
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    page.on('pageerror', error => console.log('ERR', job.file, error.message));
    await page.goto(map(new URLSearchParams({ view: '3d', spot: job.at, name: 'x', still: 1, light })));
    await opened(page);
    await page.addStyleTag({ content: '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}' });
    await page.waitForTimeout(3200);
    const png = await page.screenshot();
    await sharp(png).resize(960, 520, { fit: 'cover' }).webp({ quality: 64, effort: 6 }).toFile(join(out, job.file + '.webp'));
    const label = Buffer.from(`<svg width="600" height="325"><rect width="600" height="22" fill="#0009"/><text x="6" y="16" font-size="15" fill="#fff">${job.file} ${job.at} ${light}</text></svg>`);
    tiles.push(await sharp(png).resize(600, 325, { fit: 'cover' }).composite([{ input: label }]).toBuffer());
    await page.close();
  }
  for (let n = 0; n * 21 < tiles.length; n++) await sheet(tiles.slice(n * 21, n * 21 + 21), 600, 325, 3, join(out, `sheet-${n}.jpg`));
  console.log(jobs.length, 'pictures', out);
} else if (command === 'phone') {
  for (const query of rest) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    let bytes = 0;
    cdp.on('Network.loadingFinished', event => { bytes += event.encodedDataLength; });
    page.on('pageerror', error => console.log('ERR', error.message));
    const start = Date.now();
    await page.goto(map('measure=1&view=3d&name=x&' + query));
    await opened(page);
    const ready = Date.now() - start;
    await page.waitForTimeout(9500);
    const heap = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6));
    console.log(query, '| 열림', ready, 'ms |', (bytes / 1e6).toFixed(2), 'MB |', await measure(page), '| 메모리', heap, 'MB');
    await context.close();
  }
} else {
  console.log('look <sheet.jpg> <views> | stills <folder> [regex] [light] | phone <query>...');
}
await browser.close();
server.close();
