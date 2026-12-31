// 정본: [서울 관광코스 화면](../design/UI-CANON.md#서울-관광코스-화면)
// 만들어 둔 지도(public/game-map)를 열어 서울 관광코스를 켜고, 넘기고, 끝내고, 투입했다 돌아온다. 단추가 겹치지 않는지 재고 장면마다 사진을 남긴다.
// node verification/check-course-screens.mjs [--engine=chrome|webkit] [--size=746x420] [--out=사진 폴더]
import assert from 'node:assert/strict';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { holdGpu } from './cheat/gpu-lock.mjs';
import { leaveBattle } from './leave-battle.mjs';
import { checkHomeKey, chooseExplore, goHome, openPlace } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const root = new URL('../', import.meta.url).pathname;
const option = (name, value) => process.argv.find(each => each.startsWith(`--${name}=`))?.split('=')[1] ?? value;
const engine = option('engine', 'chrome'), size = option('size', '746x420'), out = resolve(option('out', join(root, '.local-data/course-screens')));
const [width, height] = size.split('x').map(Number), phone = height < 500;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
mkdirSync(out, { recursive: true });

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(request.url.split('?')[0]));
  // 로그인하지 않은 방문자의 답이다. 운영자가 저장한 값은 없다.
  if (path.startsWith('/api/me/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = [join(root, 'public', path), path.startsWith('/game-mode/') && join(root, 'game-mode/public', path.slice(11))].find(each => each && statSync(each, { throwIfNoEntry: false })?.isFile());
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(response);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));

const free = await holdGpu('LocationQuest-course-screens');
const browser = engine === 'webkit' ? await webkit.launch({ headless: true }) : await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
const errors = [], wrong = [], start = Date.now();
let shots = 0;
try {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, ...phone && engine !== 'webkit' && { isMobile: true } });
  const page = await context.newPage(), asked = [];
  await page.addInitScript(skipOpening);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', line => { if (line.type() === 'error' && !/Failed to load resource/u.test(line.text())) errors.push(line.text().slice(0, 300)); });
  // blob: 과 data: 주소는 네트워크로 나가지 않는다. WebKit 은 이것도 요청으로 알린다.
  page.on('request', request => { const address = new URL(request.url()); if (!['blob:', 'data:'].includes(address.protocol)) asked.push(address.pathname); });
  // 1초마다 도는 타이머를 센다. 코스를 여는 동안 생긴 것은 코스가 끝나면 없어야 한다.
  await page.addInitScript(() => {
    const beats = window.__beats = new Map(), start = window.setInterval, stop = window.clearInterval;
    window.setInterval = (run, ms, ...rest) => {
      const id = start(ms === 1000 ? () => { const at = performance.now(); run(); beats.get(id)?.push(performance.now() - at); } : run, ms, ...rest);
      if (ms === 1000) beats.set(id, []);
      return id;
    };
    window.clearInterval = id => { beats.delete(id); stop(id); };
  });
  const beats = () => page.evaluate(() => [...window.__beats.keys()]);
  const rest = ms => page.waitForTimeout(ms), seen = selector => page.evaluate(each => Boolean(document.querySelector(each)?.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector);
  const until = (what, run, arg) => page.waitForFunction(run, arg, { timeout: 90000 }).catch(() => { throw new Error('기다리다 끝남: ' + what); });
  const expect = (what, found, wanted) => { try { assert.deepEqual(found, wanted); } catch { wrong.push(`${what}: ${JSON.stringify(found)} (기대 ${JSON.stringify(wanted)})`); } };
  const now = () => page.evaluate(() => ({
    row: document.querySelector('.tour-row')?.checkVisibility() ? document.querySelector('.tour-now').textContent : '', key: Boolean(document.querySelector('.tour-key')?.checkVisibility()),
    marks: document.querySelectorAll('.real-marker:not(.self)').length, course: new URLSearchParams(location.search).get('course'), battle: document.body.hasAttribute('data-battle'),
  }));
  /** 보이는 조작끼리 겹치거나 화면을 벗어난 것. */
  const crossed = () => page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.place-name,#go-home,#course-now,.tour-key,.tour-row,.tour-panel,.tools button,#timeline,.music-key,.music-player')]
      .filter(each => each.checkVisibility({ visibilityProperty: true })).map(each => ({ name: each.id || each.className || each.dataset.mode, box: each.getBoundingClientRect() })).filter(({ box }) => box.width && box.height);
    const found = [];
    for (const [i, { name, box: a }] of boxes.entries()) {
      if (a.left < 0 || a.top < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) found.push(name + ' 화면 밖');
      for (const { name: other, box: b } of boxes.slice(i + 1)) if (/tour/u.test(name + other) && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) found.push(name + ' × ' + other);
    }
    return found;
  });
  async function scene(name, { clear = true } = {}) {
    await page.screenshot({ path: join(out, `${engine}-${size}-${String(++shots).padStart(2, '0')}-${name}.png`) });
    if (clear) expect(name + ' 겹침', await crossed(), []);
    console.log(`${((Date.now() - start) / 1000).toFixed(0)}초`, name, JSON.stringify(await now()));
  }
  // 낮은 화면에서는 손을 떼면 조작이 흐려진다. 누르기 앞서 깨운다.
  const wake = () => page.mouse.move(width / 2 + Math.random() * 20, height / 2);
  const press = async selector => { await wake(); await page.click(selector, { timeout: 15000 }); };
  let tour = [];
  async function openCourse(index) {
    asked.length = 0;
    const others = await beats();
    await press('.tour-key');
    await rest(400);
    expect('단추를 누른 뒤 새로 받은 파일', asked.filter(path => !/\/(?:tiles|far|buildings|rings)\//u.test(path)), []);
    await page.click(`.tour-rows li:nth-child(${index}) button`);
    await rest(3500);
    tour = (await beats()).filter(id => !others.includes(id));
    expect('코스를 보는 동안의 1초 타이머', tour.length, 1);
    const costs = await page.evaluate(id => window.__beats.get(id) ?? [], tour[0]);
    console.log('높이 읽기(ms)', costs.map(cost => cost.toFixed(2)).join(' '));
  }
  const stopped = async when => expect(when + ' 남은 코스 타이머', (await beats()).filter(id => tour.includes(id)), []);

  await openPlace(page, `http://127.0.0.1:${server.address().port}`, 'city=seoul&view=3d&region=jongno&light=day');
  await until('관광코스 단추', () => document.querySelector('.tour-key')?.checkVisibility() && !document.querySelector('dialog[open]'));
  await rest(1500);
  const before = await now();
  await scene('탐색');
  await press('.tour-key'); await rest(400);
  await scene('목록', { clear: false });
  await page.click('.tour-panel .tour-end');
  await openCourse(4);
  const first = await now();
  await scene('코스');
  expect('코스의 첫 장소', [first.key, /^1\//u.test(first.row), Boolean(first.course)], [false, true, true]);
  await press('.tour-after'); await rest(3000);
  expect('다음 장소', /^2\//u.test((await now()).row), true);
  await scene('다음 장소');
  await press('.tour-now'); await rest(400);
  await scene('장소 목록', { clear: false });
  await page.click('.tour-panel .tour-end');
  if (await seen('.music-key')) {
    await press('.music-key'); await rest(700);
    await scene('음악');
    await press('.music-key'); await rest(300);
  }
  await press('.tour-row .tour-end'); await rest(1200);
  const ended = await now();
  expect('끝낸 뒤', ended, before);
  await stopped('끝낸 뒤');
  await scene('끝내기');

  // 2D 지도에는 단추가 없고, 세워 둔 3D 지도로 돌아오면 다시 나온다.
  await press('.tools [data-mode="2d"]');
  await until('2D 지도', () => document.querySelector('#scene').dataset.mode === '2d');
  await rest(1500);
  expect('2D 지도의 코스 단추', (await now()).key, false);
  await checkHomeKey(page);
  await scene('2D 지도');
  await press('.tools [data-mode="3d"]');
  await until('2D에서 돌아온 단추', () => document.querySelector('#scene').dataset.mode === '3d' && document.querySelector('.tour-key')?.checkVisibility());
  await rest(1500);
  await scene('2D에서 돌아온 3D');

  // 다른 구역으로 옮겨 그 자리에서 연다. 코스를 보다가 구역을 바꾸면 코스가 끝난다.
  const move = async index => {
    await press('.place-name'); await rest(300);
    await page.click('.region-list .pick-now'); await rest(200);
    await page.locator('.region-list [role=option]').nth(index).click();
    await rest(3500);
    if (await seen('.place-close')) await page.click('.place-close');
    await rest(300);
  };
  await move(3);
  await openCourse(7);
  expect('다른 구역에서 연 코스', /^1\//u.test((await now()).row), true);
  await scene('다른 구역에서 코스');
  await move(1);
  const moved = await now();
  expect('구역을 옮긴 뒤', [moved.row, moved.key, moved.course], ['', true, null]);
  await scene('구역을 옮긴 뒤');

  // 코스를 보다가 첫 화면으로 나가면 코스가 끝난다. 거기서 투입한다. 작전 화면 아래의 코스 줄은 눌리지 않아야 한다.
  await openCourse(9);
  await wake();
  await goHome(page);
  await rest(1200);
  const left = await now();
  expect('첫 화면의 코스', [left.row, left.course], ['', null]);
  await stopped('첫 화면');
  const under = () => page.evaluate(() => [...document.querySelectorAll('.tour button')].filter(each => each.checkVisibility()).some(each => {
    const box = each.getBoundingClientRect();
    return each.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
  }));
  expect('첫 화면 아래에서 눌리는 코스 단추', await under(), false);
  await scene('나온 첫 화면', { clear: false });
  await page.click('#boot [data-entry=battle]');
  await until('작전 화면', () => document.querySelector('dialog.argos-operation[open] [data-go]:not([disabled])'));
  await rest(500);
  expect('작전 화면 아래에서 눌리는 코스 단추', await under(), false);
  await scene('작전 화면', { clear: false });
  await page.click('dialog.argos-operation [data-go]');
  await until('전투', () => document.body.hasAttribute('data-battle') && document.querySelector('#battle-hud')?.checkVisibility());
  await rest(4000);
  const fight = await now();
  expect('전투 화면의 코스', [fight.row, fight.key, fight.course], ['', false, null]);
  await stopped('전투 중');
  await scene('전투', { clear: false });
  await wake();
  await leaveBattle(page, async target => { if (await page.locator('#battle-debrief[data-modal]').count()) await scene('결산', { clear: false }); await target.click(); });
  await scene('전투에서 나온 첫 화면', { clear: false });
  await chooseExplore(page);
  await until('돌아온 탐색', () => !document.body.hasAttribute('data-battle') && document.querySelector('.tour-key')?.checkVisibility());
  await rest(2500);
  await scene('돌아온 탐색');
  await openCourse(2);
  expect('돌아와서 연 코스', /^1\//u.test((await now()).row), true);
  await scene('돌아와서 코스');
} catch (error) { wrong.push('멈춤: ' + error.message.slice(0, 500)); } finally {
  await browser.close();
  server.close();
  free();
}
console.log(JSON.stringify({ engine, size, seconds: Math.round((Date.now() - start) / 1000), shots, out, errors, wrong }, null, 1));
process.exit(errors.length || wrong.length ? 1 : 0);
