// 정본: [지도의 서울 행사](../design/UI-CANON.md#지도의-서울-행사) · [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면)
// 만들어 둔 지도(public/game-map)에서 행사와 가 볼 곳의 마크를 세고 누르고, 목록에서 고르고 내리고, 자치구 화면을 네 언어로 휴대폰과 데스크톱 폭에서 연다. 장면마다 사진을 남긴다.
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
const { events, places = [] } = JSON.parse(readFileSync(join(made, 'seoul-events/map.json'), 'utf8'));

// 운영자가 고친 목록. 처음에는 저장한 적이 없는 답이다.
let changes = { v: 1, revision: 0, content: {} };
const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(request.url.split('?')[0]));
  if (path === '/api/map/sights') return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(changes));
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

const sourceAddress = (entry, lang = 'ko') => {
  const raw = entry.links?.[lang] ?? (typeof entry.link === 'string' ? entry.link : entry.link?.[lang] ?? entry.link?.ko);
  if (!raw) return undefined;
  try { return new URL(raw).href; } catch { return raw; }
};
async function readSourceModal(page) {
  await page.click('.near-link');
  await page.waitForFunction(() => document.querySelector('.lq-source-reader[open]'), undefined, { timeout: 15_000 });
  const modal = await page.evaluate(() => ({
    title: document.querySelector('.lq-source-reader #lq-source-title')?.textContent,
    link: document.querySelector('.lq-source-reader .source-primary')?.href,
  }));
  await page.click('.lq-source-reader .source-dismiss');
  await page.waitForFunction(() => !document.querySelector('.lq-source-reader[open]'), undefined, { timeout: 15_000 });
  return modal;
}

async function openMap(page, url) {
  await page.addInitScript(href => {
    if (location.href === href) sessionStorage.setItem('lq:entry-pass', JSON.stringify({ mode: 'explore', href, at: Date.now() }));
  }, url);
  await page.goto(url);
}

async function map() {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, ...phone && { isMobile: true } });
  const page = await context.newPage(), asked = [];
  watch(page);
  page.on('request', request => asked.push(new URL(request.url()).pathname));
  const until = (what, run, arg) => page.waitForFunction(run, arg, { timeout: 90_000 }).catch(() => { throw new Error('기다리다 끝남: ' + what); });
  let shots = 0;
  const scene = async name => { await page.screenshot({ path: join(out, `map-${size}-${++shots}-${name}.png`) }); console.log(name, ((Date.now() - start) / 1000).toFixed(0) + '초', JSON.stringify(await now())); };
  const now = () => page.evaluate(() => ({ rows: document.querySelectorAll('.near-events .stop').length, on: document.querySelector('.near-events .stop[aria-pressed=true] span:last-child')?.firstChild.textContent, reader: Boolean(document.querySelector('.near-link')), pins: document.querySelectorAll('.real-marker:not(.self)').length,
    signs: document.querySelectorAll('.sign').length, shown: document.querySelectorAll('.sign:not([hidden])').length, named: document.querySelectorAll('.sign[data-named]:not([hidden])').length, chosen: document.querySelector('.sign.on:not([hidden]) span')?.textContent, places: document.querySelectorAll('.sign.place:not([hidden])').length, status: document.querySelector('#walk-status').textContent }));
  // 자치구 화면의 '3D 지도에서 보기'로 들어온 것처럼 연다.
  const wanted = events.find(event => /광화문/u.test(event.title.ko)) ?? events[0];
  await openMap(page, `${origin}/game-map/index.html?city=seoul&view=3d&region=jongno-gu&light=day&at=${wanted.at.join()}&event=${wanted.id}`);
  await until('고른 행사', () => document.querySelector('.near-events .stop[aria-pressed=true]') && !document.querySelector('dialog[open]'));
  await page.waitForTimeout(3000);
  if (!await page.evaluate(() => document.body.hasAttribute('data-places-open'))) { await page.mouse.move(width / 2, height / 2); await page.click('.place-name'); await page.waitForTimeout(500); }
  await page.evaluate(() => document.querySelector('.near-events').scrollIntoView());
  await page.waitForTimeout(300);
  await scene('주소로 연 행사');
  const first = await now(), lang = await page.evaluate(() => document.documentElement.lang || 'ko'), title = wanted.title[lang] ?? wanted.title.ko;
  const source = first.reader ? await readSourceModal(page) : { title: undefined, link: undefined };
  expect('주소로 고른 행사', [first.on, first.reader, source.title, source.link], [title, true, title, sourceAddress(wanted, lang)]);
  asked.length = 0;
  await page.click('.near-events .stop[aria-pressed=false]'); await page.waitForTimeout(2500);
  await scene('다른 행사');
  const second = await now();
  expect('고른 마크의 이름', [first.chosen, second.chosen], [first.on, second.on]);
  expect('구역의 장소 표식은 그대로다', second.pins, first.pins);
  expect('다른 행사를 골랐다', second.on !== first.on && Boolean(second.on), true);
  expect('행사를 고른 뒤 새로 받은 목록', asked.filter(path => /^\/(?:seoul-events|api\/map\/sights)/u.test(path)), []);
  await page.click('#stops .stop:not([hidden])'); await page.waitForTimeout(2000);
  await scene('구역의 장소');
  const third = await now();
  expect('다른 장소를 고르면 고른 행사가 지워진다', [third.on, third.chosen, third.pins], [undefined, undefined, first.pins]);
  const findSpot = tone => page.evaluate(([tone, width, height]) => {
    const pins = [...document.querySelectorAll(`.sign.${tone}:not([hidden]):not(.on)`)].map(mark => ({ name: mark.querySelector('span').textContent, box: mark.querySelector('svg').getBoundingClientRect() }));
    const found = pins.map(({ name, box }) => ({ name, x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 })).filter(({ x, y }) => document.elementFromPoint(x, y)?.tagName === 'CANVAS' && ![...document.querySelectorAll('.real-marker:not([hidden])')].some(pin => { const box = pin.getBoundingClientRect(); return x > box.left && x < box.right && y > box.top && y < box.bottom; }));
    return found.sort((a, b) => Math.hypot(a.x - width / 2, a.y - height / 2) - Math.hypot(b.x - width / 2, b.y - height / 2))[0];
  }, [tone, width, height]);
  // 고른 장소가 화면에 행사가 없는 자리면 누를 마크도 없다. 처음 열었던 행사 둘레나 다른 구역 장소로 옮겨 누를 행사 마크를 찾는다.
  for (let i = 0; i < 4; i++) {
    if (await page.evaluate(() => document.body.hasAttribute('data-places-open'))) { await page.click('.place-close'); await page.waitForTimeout(700); }
    if (await findSpot('event')) break;
    await page.click('.place-name'); await page.waitForTimeout(500);
    const back = page.locator('.near-events .stop', { hasText: title });
    if (await back.count()) { await back.first().click(); await page.waitForTimeout(4000); continue; }
    const stop = page.locator('#stops .stop:not([hidden])').nth(i + 1);
    if (await stop.count()) { await stop.click(); await page.waitForTimeout(2500); }
    else { await page.locator('.near-events .stop').first().click(); await page.waitForTimeout(4000); }
  }
  // 목록을 닫고 화면에 보이는 마크를 눌러 본다. 행사 하나와 가 볼 곳 하나다.
  for (const tone of places.length ? ['event', 'place'] : ['event']) {
    if (await page.evaluate(() => document.body.hasAttribute('data-places-open'))) { await page.click('.place-close'); await page.waitForTimeout(700); }
    await scene(`${tone} 마크를 누르기 앞`);
    const overlaps = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('.sign:not([hidden]) svg')].map(pin => pin.getBoundingClientRect());
      return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6)).length;
    });
    expect('겹친 마크', overlaps, 0);
    const spot = await findSpot(tone);
    if (!spot) { wrong.push(`누를 ${tone} 마크가 화면에 없다`); continue; }
    if (phone) await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(3500);
    await scene(`${tone} 마크를 누른 뒤`);
    const after = await now();
    expect(`${tone} 마크를 누르면 그것이 골라지고 목록이 열린다`, [after.on, after.chosen, await page.evaluate(() => document.body.hasAttribute('data-places-open'))], [spot.name, spot.name, true]);
    const seen = await page.evaluate(() => { const row = document.querySelector('.near-events .stop[aria-pressed=true]').getBoundingClientRect(), panel = document.querySelector('.near-events').closest('aside').getBoundingClientRect(), pin = document.querySelector('.sign.on svg').getBoundingClientRect(); return { row: row.top >= panel.top - 1 && row.top < panel.bottom, covered: pin.right > panel.left && pin.left < panel.right && pin.bottom > panel.top && pin.top < panel.bottom }; });
    expect(`${tone} 줄이 목록에 보이고 마크가 목록에 가리지 않는다`, seen, { row: true, covered: false });
  }
  expect('마크를 누르는 동안 새로 받은 목록', asked.filter(path => /^\/(?:seoul-events|api\/map\/sights)/u.test(path)), []);
  await context.close();
}

/** 운영 화면에서 이름과 링크를 고친 행사와 숨긴 행사를 주소로 연다. */
async function edited() {
  const wanted = events.find(event => /광화문/u.test(event.title.ko)) ?? events[0], away = ({ at }) => Math.hypot(at[0] - wanted.at[0], at[1] - wanted.at[1]);
  const [hidden] = events.filter(event => event !== wanted).sort((a, b) => away(a) - away(b)), name = '운영자가 고친 이름', link = 'https://example.test/changed';
  changes = { v: 1, revision: 1, content: { events: [{ id: wanted.id, set: { title: { ko: name, en: name, ja: name, de: name }, link } }, { id: hidden.id, hidden: true, set: {} }], places: [] } };
  const page = await browser.newPage({ viewport: { width, height } }), asked = [];
  watch(page);
  page.on('request', request => asked.push(new URL(request.url()).pathname));
  for (const [event, title, address] of [[wanted, name, link], [hidden, undefined, undefined]]) {
    asked.length = 0;
    await openMap(page, `${origin}/game-map/index.html?city=seoul&view=3d&light=day&at=${event.at.join()}&event=${event.id}`);
    await page.waitForFunction(() => document.querySelector('.place-name') && !document.querySelector('dialog[open]'), undefined, { timeout: 90_000 });
    await page.waitForTimeout(3000);
    if (!await page.evaluate(() => document.body.hasAttribute('data-places-open'))) await page.click('.place-name', { timeout: 90_000 });
    await page.waitForFunction(() => document.querySelector('.near-events .stop'), undefined, { timeout: 90_000 });
    const on = await page.evaluate(() => document.querySelector('.near-events .stop[aria-pressed=true] span:last-child')?.firstChild.textContent);
    if (title) {
      const source = await readSourceModal(page);
      expect('고친 행사', [on, source.title, source.link], [title, title, address]);
    } else {
      expect('숨긴 행사', [on, await page.evaluate(() => Boolean(document.querySelector('.near-link')))], [undefined, false]);
    }
    expect('고친 목록을 받은 횟수', asked.filter(path => path === '/api/map/sights').length, 1);
    await page.screenshot({ path: join(out, `edited-${size}-${title ? 'changed' : 'hidden'}.png`) });
  }
  await page.close();
}

try {
  if (only !== 'map') await pages();
  if (only !== 'pages') { await map(); await edited(); }
} catch (error) { wrong.push('멈춤: ' + error.message.slice(0, 500)); } finally { await browser.close(); server.close(); free(); }
console.log(JSON.stringify({ size, seconds: Math.round((Date.now() - start) / 1000), out, errors, wrong }, null, 1));
process.exit(errors.length || wrong.length ? 1 : 0);
