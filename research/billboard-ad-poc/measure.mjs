import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { cpus, release, arch } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const output = resolve(process.argv[2] ?? '/tmp/locationquest-billboard');
await mkdir(output, { recursive: true });
const result = { observedAt: new Date().toISOString(), node: process.version, cpu: cpus()[0].model,
  os: { platform: process.platform, release: release(), arch: arch() }, checks: {}, requests: [], browserMessages: [] };
const pids = new Set([process.pid]);
let chrome;
let browser;
let server;
let forced = false;
let interrupted = false;
let cleanupPromise;
const chromeOptions = {
  channel: 'chrome', headless: true,
  handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
  ignoreDefaultArgs: ['--disable-back-forward-cache'],
  args: ['--disable-breakpad', '--disable-crash-reporter'],
};

function collectPids() {
  const tree = execFileSync('ps', ['-ax', '-o', 'pid=,ppid='], { encoding: 'utf8' })
    .trim().split('\n').map(line => line.trim().split(/\s+/).map(Number));
  function children(pid) {
    for (const [child, parent] of tree) {
      if (parent !== pid) continue;
      pids.add(child);
      children(child);
    }
  }
  if (server?.pid) children(server.pid);
  if (chrome) children(chrome.process().pid);
}

function alive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}

const processFile = resolve(output, 'processes.json');
let pidWrite = Promise.resolve();
function recordProcesses() {
  const data = JSON.stringify({ runner: process.pid, server: server?.pid,
    chrome: chrome?.process().pid, pids: [...pids] }, null, 2) + '\n';
  pidWrite = pidWrite.then(() => writeFile(processFile, data));
  return pidWrite;
}

function cleanup() {
  cleanupPromise ??= (async () => {
    const errors = [];
    try {
      collectPids();
      await recordProcesses();
    } catch (error) {
      errors.push(String(error));
    }
    for (const instance of [browser, chrome]) {
      try { await instance?.close(); } catch (error) { errors.push(String(error)); }
    }
    if (server?.pid && alive(server.pid)) {
      const exit = once(server, 'exit');
      process.kill(server.pid, 'SIGTERM');
      await Promise.race([exit, delay(4000, null, { ref: false })]);
    }
    const own = [...pids].filter(pid => pid !== process.pid);
    for (let attempt = 0; attempt < 20 && own.some(alive); attempt++) await delay(100);
    const remaining = own.filter(alive);
    if (remaining.length) {
      forced = true;
      remaining.forEach(pid => process.kill(pid, 'SIGTERM'));
      await delay(1000);
    }
    result.shutdown = { runner: process.pid, server: server?.pid, chrome: chrome?.process().pid,
      recorded: own, remaining: own.filter(alive), forced, errors };
  })();
  return cleanupPromise;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    interrupted = true;
    result.interrupted = signal;
    process.exitCode = 1;
    if (chrome) void cleanup().catch(error => console.error(error));
  });
}

async function check(name, work, verify) {
  if (interrupted) throw new Error('실행 중단');
  try {
    const data = await work();
    result.checks[name] = { data, pass: true };
    verify?.(data);
  } catch (error) {
    result.checks[name] = { ...result.checks[name], pass: false, error: String(error) };
  }
  console.log(`${name} ${result.checks[name].pass ? '통과' : '실패'}`);
}

async function snapshot(page, name) {
  const bytes = await page.screenshot({ path: resolve(output, name + '.png') });
  const rgba = await page.evaluate(async base64 => {
    const image = await createImageBitmap(await fetch('data:image/png;base64,' + base64).then(r => r.blob()));
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
    image.close();
    return [...ctx.getImageData(0, 0, 1, 1).data];
  }, bytes.toString('base64'));
  return { file: name + '.png', centerRgba: rgba };
}

const sanitize = message => message.replace(/https?:\/\/[^\s'")]+/g, string => {
  try {
    const url = new URL(string);
    if (url.hostname === '127.0.0.1') return string;
    if (url.hostname === 'iab-publicfiles.s3.amazonaws.com' && !url.search) return string;
    return url.origin + '/…';
  } catch { return string; }
});

try {
  server = fork(fileURLToPath(new URL('server.mjs', import.meta.url)), { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  pids.add(server.pid);
  await recordProcesses();
  const started = await Promise.race([
    once(server, 'message').then(([message]) => message),
    once(server, 'exit').then(([code]) => { throw new Error(`서버가 먼저 종료했습니다 (${code})`); }),
    delay(8000, null, { ref: false }).then(() => { throw new Error('서버 기동 시간 초과'); }),
  ]);
  result.origins = started;
  if (interrupted) throw new Error('실행 중단');

  chrome = await chromium.launchServer(chromeOptions);
  pids.add(chrome.process().pid);
  collectPids();
  await recordProcesses();
  console.log('기록한 PID', process.pid, server.pid, chrome.process().pid);
  if (interrupted) throw new Error('실행 중단');
  browser = await chromium.connect(chrome.wsEndpoint());
  if (interrupted) {
    await browser.close();
    throw new Error('실행 중단');
  }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', message => {
    if (message.type() === 'warning' || message.type() === 'error') {
      result.browserMessages.push({ type: message.type(), text: sanitize(message.text()) });
    }
  });
  page.on('pageerror', error => result.browserMessages.push({ type: 'pageerror', text: sanitize(String(error)) }));
  page.on('response', response => {
    if (response.request().resourceType() === 'media' || new URL(response.url()).pathname === '/vast') {
      result.requests.push({ url: sanitize(response.url()), status: response.status(),
        cors: response.headers()['access-control-allow-origin'] ?? null });
    }
  });
  page.on('requestfailed', request => {
    if (request.resourceType() === 'image' || request.resourceType() === 'media') {
      result.requests.push({ url: sanitize(request.url()), error: request.failure()?.errorText });
    }
  });

  await page.goto(started.page);
  await page.waitForFunction(() => window.billboard);
  const events = () => fetch(started.page + '/events').then(response => response.json());
  const viewState = () => page.evaluate(() => window.billboard.viewState());
  result.environment = { chrome: browser.version(), channel: 'chrome', headless: true,
    ...await page.evaluate(() => window.billboard.stats()) };

  await check('이미지 CORS 허용', async () => ({
    ...await page.evaluate(() => window.billboard.imageTrial(false)), capture: await snapshot(page, 'image-open'),
  }), data => {
    assert.equal(data.outcome, 'texture');
    assert.notDeepEqual(data.pixels, data.baseline);
  });
  await check('이미지 CORS 차단과 기본 소재', async () => ({
    ...await page.evaluate(() => window.billboard.imageTrial(true)), capture: await snapshot(page, 'image-fallback'),
  }), data => {
    assert.equal(data.outcome, 'fallback');
    assert.match(data.error, /EncodingError/);
    assert.match(data.webglError, /SecurityError/);
    assert.deepEqual(data.pixels, data.baseline);
  });

  await check('네이티브 소재와 추적', async () => {
    const native = await page.evaluate(() => window.billboard.nativeTrial());
    const capture = await snapshot(page, 'native');
    await page.waitForFunction(() => window.billboard.viewState().sent, null, { timeout: 5000 });
    await page.evaluate(() => window.billboard.flush());
    return { ...native, capture, view: await viewState(), events: (await events()).filter(item => item.group === 'native') };
  }, data => {
    assert.equal(data.upload.uploads, 1);
    assert.notDeepEqual(data.drawn, data.base);
    assert.deepEqual(data.events.map(item => item.target).sort(), [
      '/pixel/event-imp', '/pixel/event-viewable', '/pixel/legacy-imp',
    ]);
    const displayed = data.events.filter(item => item.phase === 'impression');
    const viewable = data.events.find(item => item.phase === 'viewable');
    assert(displayed.every(item => Number(item.pageMs) >= data.renderedAtMs));
    assert(Number(viewable.continuousMs) >= 1000 && displayed.every(item => item.receivedMs < viewable.receivedMs));
  });

  await check('CSS3D와 교차 출처 iframe', async () => {
    const result = await page.evaluate(() => window.billboard.iframeTrial());
    const overlay = await snapshot(page, 'iframe-css3d');
    await page.evaluate(() => window.billboard.overlayVisible(false));
    const webgl = await snapshot(page, 'iframe-webgl');
    await page.evaluate(() => window.billboard.overlayVisible(true));
    return { ...result, overlay, webgl };
  }, data => {
    assert.match(data.errors.document, /SecurityError/);
    assert.match(data.errors.canvas, /TypeError/);
    assert.match(data.errors.webgl, /TypeError/);
    assert.equal(data.visibility.creativeShare, 0);
    assert(data.iframeZ < data.buildingZ);
    assert.notDeepEqual(data.overlay.centerRgba, data.webgl.centerRgba);
    assert.deepEqual(data.webgl.centerRgba, data.buildingPixel);
  });

  await check('시야와 연속 노출', async () => {
    await page.evaluate(() => window.billboard.nativeTrial('view'));
    const scenarios = [
      ['가림', { blocked: true }], ['일부 가림', { blocked: 'partial' }],
      ['화면 경계', { x: 2.3 }], ['작은 광고판', { scale: 0.35 }],
      ['비스듬한 각도', { angle: 65 }],
    ];
    const observations = {};
    for (const [name, setup] of scenarios) {
      observations[name] = await page.evaluate(params => {
        window.billboard.layout(params);
        return window.billboard.measure();
      }, setup);
    }
    await delay(1150);
    const rejected = await viewState();
    await page.evaluate(() => window.billboard.layout());
    await page.waitForFunction(() => {
      const { continuousMs, sent } = window.billboard.viewState();
      return continuousMs >= 300 && !sent;
    }, null, { timeout: 3000 });
    const beforeHidden = await viewState();
    // Chrome이 실제로 숨긴 문서의 visibilitychange를 같은 출처 저장소에서 읽는다.
    await page.goto(started.page + '/hidden-probe');
    const hidden = await page.evaluate(() => JSON.parse(sessionStorage.getItem('billboard-visibility') ?? '[]'));
    await delay(1250);
    const whileHidden = (await events()).filter(item => item.group === 'view' && item.phase === 'viewable');
    await page.evaluate(() => { setTimeout(() => history.back(), 0); });
    await page.waitForURL(started.page + '/', { waitUntil: 'commit', timeout: 5000 });
    await page.waitForFunction(() => window.billboard);
    const restoredFromCache = await page.evaluate(() => window.billboard.viewState().reports !== undefined);
    if (!restoredFromCache) return { observations, rejected, beforeHidden, hidden, whileHidden, restoredFromCache };
    await page.waitForFunction(() => window.billboard.viewState().sent, null, { timeout: 5000 });
    await delay(1100);
    await page.evaluate(() => window.billboard.flush());
    return { observations, rejected, beforeHidden, hidden, whileHidden, restoredFromCache,
      afterRestore: await viewState(), events: (await events()).filter(item =>
        item.group.startsWith('view') && item.phase === 'viewable') };
  }, data => {
    assert.equal(data.observations['가림'].creativeShare, 0);
    assert(data.observations['일부 가림'].creativeShare > 0 && data.observations['일부 가림'].creativeShare < 1);
    assert(data.observations['화면 경계'].creativeShare < 0.5);
    assert(data.observations['작은 광고판'].screenShare < 0.015);
    assert(data.observations['비스듬한 각도'].angleDegrees > 55);
    assert(!data.rejected.sent);
    assert(!data.beforeHidden.sent && data.beforeHidden.continuousMs < 1000);
    assert(data.hidden.some(item => item.hidden && item.trusted && item.beforeResetMs > 0 && item.afterResetMs === 0));
    assert.equal(data.whileHidden.length, 0);
    assert(data.restoredFromCache, '같은 광고판을 뒤로 가기 캐시에서 복원하지 못했습니다');
    assert.equal(data.events.length, 1);
    assert(data.afterRestore.reports[0].continuousMs >= 1000);
  });

  await check('VAST 공개 샘플', async () => {
    const attempts = [];
    for (const source of ['google', 'iab']) {
      const observed = await page.evaluate(sample => window.billboard.vastTrial(sample), source);
      attempts.push(observed);
    }
    return { attempts, events: (await events()).filter(item => item.group.startsWith('vast-')) };
  }, ({ attempts, events: logged }) => {
    const played = attempts.find(item => item.outcome === 'played');
    assert(played, '두 공개 VAST 샘플이 재생되지 않았습니다');
    assert(played.upload.uploads > 1);
    assert.equal(played.upload.errors.length, 0);
    assert.equal(played.trackingErrors.length, 0);
    for (const [phase, count] of Object.entries(played.trackingCounts)) {
      assert(count > 0);
      assert.equal(logged.filter(event => event.group === `vast-${played.source}` && event.phase === phase).length, count);
    }
    assert(played.timings.start < 0.5);
    assert(played.timings.firstQuartile >= played.duration / 4 && played.timings.firstQuartile < played.duration / 4 + 0.3);
    assert.equal(played.timings.complete, played.duration);
    assert.equal(played.view.length, 1);
    assert(played.view[0].continuousMs >= 2000);
    assert.equal(logged.filter(item => item.group === `vast-${played.source}` && item.phase === 'viewable').length, 1);
  });

  for (const count of [0, 3, 10]) {
    await check(`광고판 ${count}개 성능`, () => page.evaluate(n => window.billboard.benchmark(n), count), data => {
      assert.equal(data.drawCalls, count + 1);
      assert.equal(data.frames, 180);
      assert.equal(data.adTextureBytes, count * 512 * 256 * 4);
    });
  }
  result.events = await events();
} catch (error) {
  result.error = sanitize(error.stack ?? String(error));
} finally {
  try { await cleanup(); } catch (error) { result.cleanupError = String(error); }
  const target = resolve(output, 'results.json');
  await writeFile(target, JSON.stringify(result, null, 2) + '\n');
  console.log('시험 결과', target);
  if (result.error || result.cleanupError || result.shutdown?.remaining.length ||
    result.shutdown?.errors.length || Object.values(result.checks).some(item => !item.pass)) process.exitCode = 1;
}
