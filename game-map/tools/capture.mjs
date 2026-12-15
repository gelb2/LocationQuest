// Pictures and measurements of the built game map in headless Chrome. Build the map first: npm run -s build:map
//   node game-map/tools/capture.mjs look <sheet.jpg> '[["view=3d&region=gonjiam"], ["view=3d&spot=37.3459,127.342&name=x", [120, 0], 2]]'
//     each view: the query of game-map/index.html, a drag in pixels and clicks on zoom (minus zooms out). Prints the frame measure.
//   node game-map/tools/capture.mjs stills <folder> [regex] [dawn|day|dusk|night]
//     the place pictures of db/places and db/places/<city>/ (regex over '<list>/<picture>', e.g. 'seoul/namsan'), named like public/places,
//     contact sheets of 21 pictures and subjects.json: the subject each arrival framed.
//     Without a light each picture takes the one recorded in geodata/builds.json: midday for the listed ones, else dawn.
//   node game-map/tools/capture.mjs phone 'region=gonjiam' 'spot=37.3459,127.342' 'desk:region=gonjiam'
//     390×844 at 3x with the CPU slowed four times (desk: 1262×752 at full speed): time until the places show, bytes as sent and as gzip,
//     frame gaps p95 during the first 3.4 s (the descent to a spot) and after landing, one picture drawn and read back alone, heap
import { createHash } from 'node:crypto';
import { takeSlot } from './capture-slot.mjs';
import { createReadStream, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { subjectName } from '../src/mapped/subject-name.js';

const root = new URL('../../', import.meta.url).pathname, served = join(root, 'public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const zipped = new Map();
const server = createServer((request, response) => {
  // The app answers this for a visitor without a session.
  if (request.url.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(served, normalize(decodeURIComponent(request.url.split('?')[0])));
  try {
    const { size } = statSync(file);
    if (!zipped.has(request.url.split('?')[0])) zipped.set(request.url.split('?')[0], /\.(webp|png|jpg|glb|gz)$/.test(file) ? size : gzipSync(readFileSync(file)).length);
    response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size });
    createReadStream(file).pipe(response);
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const map = query => `http://127.0.0.1:${server.address().port}/game-map/index.html?${query}`;
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
// Close Chrome on a failure, Ctrl-C or SIGTERM too: a killed Chrome leaves its code-sign clone folder behind.
const quit = (code, error) => { if (error) console.error(error); browser.close().catch(() => {}).finally(() => process.exit(code)); };
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143)); process.once('uncaughtException', error => quit(1, error));
const opened = page => page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 });
const measure = page => page.locator('.render-measure').innerText().catch(() => '');
const sheet = (tiles, width, height, columns, file) => sharp({ create: { width: width * columns, height: height * Math.ceil(tiles.length / columns), channels: 3, background: '#000' } })
  .composite(tiles.map((input, i) => ({ input, left: i % columns * width, top: Math.floor(i / columns) * height }))).jpeg({ quality: 84 }).toFile(file);
const [command, ...rest] = process.argv.slice(2);
// The browser and the server close however the run ends.
try {

// A record's picture name: its letters and digits, other characters as '-'. A record with other letters (a Korean name) also gets
// the first 10 hex digits of its SHA-1, or names of the same length would share one picture. build_courses.py names them the same way.
const pictureName = record => record.replace(/\W/g, '-') + (/[^\x00-\x7f]/.test(record) ? '-' + createHash('sha1').update(record).digest('hex').slice(0, 10) : '');

if (command === 'look') {
  const [out, list] = rest, tiles = [];
  for (const [query, [dx, dy] = [0, 0], zoom = 0] of JSON.parse(list)) {
    const page = await browser.newPage({ viewport: { width: 1262, height: 752 } });
    page.on('pageerror', error => console.log('ERR', error.stack ?? error.message));
    const board = new URLSearchParams(query).getAll('view').includes('board');
    await page.goto(map(board ? query : 'measure=1&' + query));
    await opened(page);
    if (board) await page.addStyleTag({ content: '.tools{display:none!important}' });
    await page.waitForTimeout(2500);
    const box = await page.locator('#scene canvas, .stage canvas').first().boundingBox(), x = box.x + box.width / 2, y = box.y + box.height * .6;
    if (dx || dy) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 12 }); await page.mouse.up(); }
    for (let i = 0; i < Math.abs(zoom); i++) await page.locator(zoom > 0 ? '#zoom-in' : '#zoom-out').click();
    await page.waitForTimeout(5500);
    if (!board) console.log(query, await measure(page));
    tiles.push(await sharp(await page.screenshot({ clip: box })).resize(900, 700, { fit: board ? 'contain' : 'cover', background: '#eef0ef' }).toBuffer());
    await page.close();
  }
  await sheet(tiles, 900, 700, 2, out);
} else if (command === 'stills') {
  // Every place of db/places and of each city's folder (db/places/<city>/*.json); a city's picture opens that city and is named
  // '<city>-<record>'. Each run also writes which subject the arrival framed (subjects.json): the table of place, model and picture.
  const [out, only = '.', chosen] = rest;
  const daylit = new Set(JSON.parse(readFileSync(join(root, 'game-map/geodata/builds.json'), 'utf8')).stills.day);
  const { allPlaces } = await import('./shots.mjs');
  mkdirSync(out, { recursive: true });
  const seen = new Set(), jobs = allPlaces().map(place => ({ city: place.city, list: place.list, name: place.name, kind: place.kind,
    file: (place.city ? place.city + '-' : '') + pictureName(place.osm ?? place.record), at: place.latitude + ',' + place.longitude }))
    .filter(job => !seen.has(job.file) && seen.add(job.file) && new RegExp(only).test(job.list + '/' + job.file)), tiles = [], table = [];
  for (const job of jobs) {
    const light = chosen ?? (daylit.has(job.file) ? 'day' : 'dawn');
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.log('ERR', job.file, error.message); });
    // A model that throws while its tile is built is left out with console.error; the picture would show the plain building.
    page.on('console', message => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) { errors.push(message.text().slice(0, 200)); console.log('ERR', job.file, message.text().slice(0, 200)); } });
    await page.goto(map(new URLSearchParams({ view: '3d', ...job.city && { city: job.city }, measure: 1, spot: job.at, name: job.name, kind: job.kind, still: 1, light })));
    await opened(page);
    await page.addStyleTag({ content: '.bar,.trail-panel,.tools,.modes,.stage-title,.stage-note,.real-marker,.render-measure,.overlay{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}' });
    await page.waitForTimeout(3200);
    const png = await page.screenshot(), subject = await page.evaluate(() => window.__subject?.() ?? null);
    await sharp(png).resize(960, 520, { fit: 'cover' }).webp({ quality: 64, effort: 6 }).toFile(join(out, job.file + '.webp'));
    table.push({ list: job.list, kind: job.kind, name: job.name, picture: job.file + '.webp', light, subject, errors });
    const text = `${job.file} ${job.kind} ${job.name} → ${subject ? subject.kind + ' ' + (subject.name ?? '') + ' ' + (subject.number ?? '') : '주인공 없음'}`.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const label = Buffer.from(`<svg width="600" height="325"><rect width="600" height="22" fill="#0009"/><text x="6" y="16" font-size="14" font-family="Apple SD Gothic Neo" fill="#fff">${text}</text></svg>`);
    tiles.push(await sharp(png).resize(600, 325, { fit: 'cover' }).composite([{ input: label }]).toBuffer());
    await page.close();
  }
  for (let n = 0; n * 21 < tiles.length; n++) await sheet(tiles.slice(n * 21, n * 21 + 21), 600, 325, 3, join(out, `sheet-${n}.jpg`));
  writeFileSync(join(out, 'subjects.json'), JSON.stringify(table, null, 1));
  const failed = table.filter(({ name, subject, errors }) => errors.length || !subject?.kind || subject.kind === 'undefined' || subjectName(name) !== subjectName(subject.name));
  for (const row of failed) console.error(row.picture, row.name, '→', row.subject, row.errors);
  console.log(jobs.length, 'pictures', failed.length, 'failed', out);
  if (failed.length) process.exitCode = 1;
} else if (command === 'phone') {
  // Frame gaps come from the page's own animation frames, so they hold whatever the map draws.
  const gaps = (page, ms) => page.evaluate(ms => new Promise(done => {
    const list = [];
    let last;
    const step = now => { if (last !== undefined) list.push(now - last); last = now; if (list.length && list.reduce((a, b) => a + b) > ms) done(list.sort((a, b) => a - b)); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }), ms);
  const p95 = list => list[Math.ceil(list.length * .95) - 1]?.toFixed(1);
  for (const query of rest) {
    const desk = query.startsWith('desk:'), context = await browser.newContext(desk ? { viewport: { width: 1262, height: 752 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    // One frame drawn and read back alone: the time of one picture, its GPU part included.
    await page.addInitScript(() => {
      const ask = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = draw => { if (window.__hold) { window.__draws.push(draw); return 1; } return ask(draw); };
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, options) { const context = get.call(this, kind, options); if (/webgl/.test(kind) && context) window.__gl = context; return context; };
    });
    const cdp = await context.newCDPSession(page);
    if (!desk) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    let bytes = 0;
    const urls = new Map();
    cdp.on('Network.requestWillBeSent', event => urls.set(event.requestId, event.request.url));
    cdp.on('Network.loadingFinished', event => { bytes += event.encodedDataLength; });
    page.on('pageerror', error => console.log('ERR', error.stack ?? error.message));
    const start = Date.now();
    const view = new URLSearchParams(query.replace(/^desk:/, ''));
    view.set('measure', '1');
    view.set('view', '3d');
    if (!view.has('name')) view.set('name', 'x');
    await page.goto(map(view));
    await opened(page);
    const ready = Date.now() - start, early = await gaps(page, 3400);
    await page.waitForTimeout(6000);
    const late = await gaps(page, 4000);
    const scene = await page.evaluate(() => {
      window.__draws = [];
      window.__hold = true;
      return new Promise(done => setTimeout(() => {
        const gl = window.__gl, pixel = new Uint8Array(4), times = [];
        let now = performance.now() + 1e5;
        for (let i = 0; i < 40; i++) {
          const draws = window.__draws.splice(0), at = performance.now();
          for (const draw of draws) draw(now += 17);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          times.push(performance.now() - at);
        }
        window.__hold = false;
        times.sort((a, b) => a - b);
        done([times[20], times[37]]);
      }, 100));
    });
    const heap = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6));
    const packed = [...urls.values()].reduce((sum, url) => sum + (zipped.get(new URL(url).pathname) ?? 0), 0);
    console.log(query, '| 열림', ready, 'ms |', (bytes / 1e6).toFixed(2), 'MB, 압축 전송', (packed / 1e6).toFixed(2), 'MB | 처음 3.4초 p95', p95(early), 'ms | 9.5초 뒤 p95', p95(late), 'ms | 한 장면', scene.map(value => value.toFixed(1)).join('/'), 'ms |', await measure(page), '| 메모리', heap, 'MB');
    await context.close();
  }
} else {
  console.log('look <sheet.jpg> <views> | stills <folder> [regex] [light] | phone <query>...');
}
} finally {
  await browser.close();
  server.close();
}
