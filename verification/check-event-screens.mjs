// 정본: [지도의 서울 행사](../design/UI-CANON.md#지도의-서울-행사) · [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 만들어 둔 지도(public/game-map)에서 가까운 행사를 고르고 내리고, 자치구 화면을 네 언어로 휴대폰과 데스크톱 폭에서 연다. 장면마다 사진을 남긴다.
// node verification/check-event-screens.mjs --made=<daily.mjs가 만든 out/districts 폴더> [--size=746x420] [--only=map|pages] [--out=사진 폴더]
import assert from 'node:assert/strict';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { launchBrowser } from './browser.mjs';
import { holdGpu } from './cheat/gpu-lock.mjs';

const root = new URL('../', import.meta.url).pathname;
const option = (name, value) => process.argv.find(each => each.startsWith(`--${name}=`))?.split('=')[1] ?? value;
const made = resolve(option('made', '')), size = option('size', '1280x800'), only = option('only'), out = resolve(option('out', join(root, '.local-data/event-screens')));
const [width, height] = size.split('x').map(Number), phone = height < 500;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
mkdirSync(out, { recursive: true });
const { events } = JSON.parse(readFileSync(join(made, 'seoul-events/map.json'), 'utf8'));

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(request.url.split('?')[0]));
  if (path.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = [join(root, 'public', path), join(made, path), join(made, path + '.html')].find(each => statSync(each, { throwIfNoEntry: false })?.isFile());
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(response);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`, free = await holdGpu('LocationQuest-event-screens');
const browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
const errors = [], wrong = [], start = Date.now();
const expect = (what, found, wanted) => { try { assert.deepEqual(found, wanted); } catch { wrong.push(`${what}: ${JSON.stringify(found)} (기대 ${JSON.stringify(wanted)})`); } };
const watch = page => {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', line => { if (line.type() === 'error' && !/Failed to load resource/u.test(line.text())) errors.push(line.text().slice(0, 300)); });
};

async function pages() {
  for (const [name, view] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) for (const tongue of ['ko', 'en', 'ja', 'de']) {
    const page = await browser.newPage({ viewport: view, deviceScaleFactor: name === 'phone' ? 2 : 1 });
    watch(page);
    for (const [label, path] of [['first', `/${tongue}/seoul`], ['jongno', `/${tongue}/seoul/jongno`]]) {
      await page.goto(origin + path);
      expect(`${name} ${path} 옆으로 넘침`, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      await page.screenshot({ path: join(out, `page-${name}-${tongue}-${label}.png`) });
      if (label === 'jongno') {
        const seen = await page.evaluate(() => ({ now: document.querySelectorAll('#now li').length, said: Number(document.querySelector('#now-events span').textContent), places: document.querySelectorAll('.place').length }));
        expect(`${path} 지금 열림의 수`, seen.now, seen.said);
        await page.evaluate(() => document.querySelector('#places').scrollIntoView());
        await page.screenshot({ path: join(out, `page-${name}-${tongue}-places.png`) });
      }
    }
    await page.close();
  }
  console.log('자치구 화면', ((Date.now() - start) / 1000).toFixed(0) + '초');
}

async function map() {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, ...phone && { isMobile: true } });
  const page = await context.newPage(), asked = [];
  watch(page);
  page.on('request', request => asked.push(new URL(request.url()).pathname));
  const until = (what, run, arg) => page.waitForFunction(run, arg, { timeout: 90_000 }).catch(() => { throw new Error('기다리다 끝남: ' + what); });
  let shots = 0;
  const scene = async name => { await page.screenshot({ path: join(out, `map-${size}-${++shots}-${name}.png`) }); console.log(name, ((Date.now() - start) / 1000).toFixed(0) + '초', JSON.stringify(await now())); };
  const now = () => page.evaluate(() => ({ rows: document.querySelectorAll('.near-events .stop').length, on: document.querySelector('.near-events .stop[aria-pressed=true] span:last-child')?.firstChild.textContent, link: document.querySelector('.near-link')?.href, marks: document.querySelectorAll('.real-marker:not(.self)').length, status: document.querySelector('#walk-status').textContent }));
  // 자치구 화면의 '3D 지도에서 보기'로 들어온 것처럼 연다.
  const wanted = events.find(event => /광화문/u.test(event.title.ko)) ?? events[0];
  await page.goto(`${origin}/game-map/index.html?city=seoul&view=3d&region=jongno-gu&light=day&at=${wanted.at.join()}&event=${wanted.id}`);
  await until('고른 행사', () => document.querySelector('.near-events .stop[aria-pressed=true]') && !document.querySelector('dialog[open]'));
  await page.waitForTimeout(3000);
  if (!await page.evaluate(() => document.body.hasAttribute('data-places-open'))) { await page.mouse.move(width / 2, height / 2); await page.click('.place-name'); await page.waitForTimeout(500); }
  await page.evaluate(() => document.querySelector('.near-events').scrollIntoView());
  await page.waitForTimeout(300);
  await scene('주소로 연 행사');
  const first = await now(), title = wanted.title[await page.evaluate(() => document.documentElement.lang || 'ko')] ?? wanted.title.ko;
  expect('주소로 고른 행사', [first.on, first.link], [title, wanted.link]);
  asked.length = 0;
  await page.click('.near-events .stop[aria-pressed=false]'); await page.waitForTimeout(2500);
  await scene('다른 행사');
  const second = await now();
  expect('표식은 하나만 바뀐다', second.marks, first.marks);
  expect('다른 행사를 골랐다', second.on !== first.on && Boolean(second.on), true);
  expect('행사를 고른 뒤 새로 받은 목록', asked.filter(path => path.startsWith('/seoul-events')), []);
  await page.click('#stops .stop:not([hidden])'); await page.waitForTimeout(2000);
  await scene('구역의 장소');
  const third = await now();
  expect('다른 장소를 고르면 행사 표식이 내려간다', [third.on, third.marks], [undefined, first.marks - 1]);
  await context.close();
}

try {
  if (only !== 'map') await pages();
  if (only !== 'pages') await map();
} catch (error) { wrong.push('멈춤: ' + error.message.slice(0, 500)); } finally { await browser.close(); server.close(); free(); }
console.log(JSON.stringify({ size, seconds: Math.round((Date.now() - start) / 1000), out, errors, wrong }, null, 1));
process.exit(errors.length || wrong.length ? 1 : 0);
