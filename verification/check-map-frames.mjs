// 정본: [3D 지도 프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#3d-지도-프레임)
// Serves the built map and measures the 3D map in Chrome (390×844, scale 3, CPU four times slower) and in WebKit with
// iPhone 15 settings: frame intervals while the camera comes down to the photo point, at the ground view and from above,
// and the time of one frame with the GPU finished. Fails when a value is worse than the baseline by the allowed margin.
// node verification/check-map-frames.mjs          compare with verification/map-frames-baseline.json
// node verification/check-map-frames.mjs --save   write the values measured now as the baseline
// LOCATIONQUEST_FRAMES_DELAY=<ms> makes each map frame that much slower, to see the check fail.
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium, devices, webkit } from 'playwright-core';

const root = new URL('../public', import.meta.url).pathname, baselineFile = new URL('map-frames-baseline.json', import.meta.url);
const save = process.argv.includes('--save'), machine = cpus()[0].model;
// The field test starts at the terminal, and Gwangju-daero around it is the busiest 3D scene.
const spot = '37.408807,127.261098', name = '광주종합터미널';
// Worse than the baseline by more than this share and this many milliseconds fails.
const margin = { share: 0.3, frame: 2, interval: 4 };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };

// Without a session the app answers /api/me/* with nothing to add, which is what this server does.
const server = createServer((request, response) => {
  const path = decodeURIComponent(request.url.split('?')[0]);
  if (path.startsWith('/api/')) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(path === '/api/me/places' ? '{"places":[]}' : '{}');
  const file = join(root, normalize(path));
  if (!file.startsWith(root + '/') || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(response);
}).listen(0, '127.0.0.1');
await new Promise(resolve => server.on('listening', resolve));
const address = `http://127.0.0.1:${server.address().port}/game-map/index.html?view=3d&light=day&spot=${spot}&name=${encodeURIComponent(name)}`;

// Keeps the map's frame callback so a frame can be drawn on demand, and the WebGL context to wait for the GPU.
function instrument(delay) {
  const ask = window.requestAnimationFrame.bind(window);
  window.__ask = ask;
  window.requestAnimationFrame = callback => {
    const slowed = delay ? now => { const began = performance.now(); while (performance.now() - began < delay); callback(now); } : callback;
    window.__frame = slowed;
    return window.__hold ? 1 : ask(slowed);
  };
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    const made = context.call(this, kind, options);
    if (/webgl/.test(kind) && made) window.__gl = made;
    return made;
  };
}

/** Runs in the page. `kind` is 'intervals' (frame times for `length` ms) or 'frames' (draw on demand). */
function measure({ kind, length, count, step, nudge }) {
  const canvas = document.querySelector('#scene canvas');
  // A hair of wheel each frame moves the camera, so the map draws every frame as it does under a finger.
  let turn = 0;
  const move = () => nudge && canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: turn++ % 2 ? -10 : 10, bubbles: true, cancelable: true }));
  const size = () => ({ size: canvas.width + '×' + canvas.height, ratio: Math.round(canvas.width / canvas.clientWidth * 100) / 100 });
  if (kind === 'intervals') return new Promise(resolve => {
    const times = [];
    const tick = now => {
      times.push(now);
      if (now - times[0] >= length) return resolve({ intervals: times.slice(1).map((time, index) => time - times[index]), ...size() });
      move();
      window.__ask(tick);
    };
    window.__ask(tick);
  });
  // The loop is parked: its next request is kept and not scheduled. Frames are drawn here, each one waiting for the GPU,
  // and timed four at a time because WebKit's clock counts whole milliseconds.
  const gl = window.__gl, pixel = new Uint8Array(4), times = [];
  let now = performance.now();
  for (let index = 0; index < count; index += 4) {
    const began = performance.now();
    for (let part = 0; part < 4; part++) {
      move();
      window.__frame(now += step);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    }
    times.push((performance.now() - began) / 4);
  }
  return { frames: times, ...size() };
}

const at = (values, share) => {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.max(0, Math.ceil(sorted.length * share) - 1)] * 10) / 10;
};

async function run(browserName) {
  const chrome = browserName === 'chrome';
  const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = chrome
    ? await chromium.launch({ executablePath: process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined), headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] })
    : await webkit.launch({ headless: true });
  try {
    const context = await browser.newContext(chrome ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : devices['iPhone 15']);
    await context.addInitScript(instrument, Number(process.env.LOCATIONQUEST_FRAMES_DELAY ?? 0));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (chrome) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const began = Date.now();
    await page.goto(address);
    await page.locator('#scene[data-mode="3d"]').waitFor({ timeout: 180_000 });
    const ready = Date.now() - began, result = { ready };
    // The first flight also compiles and uploads what the close view needs. It is reported, and the second one is compared.
    const first = await page.evaluate(measure, { kind: 'intervals', length: 2800 });
    await page.waitForTimeout(1200);
    const ground = await page.evaluate(measure, { kind: 'intervals', length: 2500, nudge: true });
    await page.locator('#reset').click();
    await page.waitForTimeout(500);
    const above = await page.evaluate(measure, { kind: 'intervals', length: 2500, nudge: true });
    await page.locator('#close-view').click();
    const descent = await page.evaluate(measure, { kind: 'intervals', length: 2800 });
    await page.waitForTimeout(1200);
    // Park the loop, then draw each view on demand.
    await page.evaluate(() => new Promise(resolve => { window.__hold = true; window.__ask(() => window.__ask(resolve)); }));
    const groundFrames = await page.evaluate(measure, { kind: 'frames', count: 48, step: 40, nudge: true });
    await page.evaluate(() => document.getElementById('reset').click());
    const aboveFrames = await page.evaluate(measure, { kind: 'frames', count: 48, step: 40, nudge: true });
    await page.evaluate(() => document.getElementById('close-view').click());
    const descentFrames = await page.evaluate(measure, { kind: 'frames', count: 68, step: 50 });
    for (const [view, flowing, drawn] of [['descent', descent, descentFrames], ['ground', ground, groundFrames], ['above', above, aboveFrames]]) {
      result[view] = { p50: at(flowing.intervals, 0.5), p95: at(flowing.intervals, 0.95), frame: at(drawn.frames, 0.5), frame95: at(drawn.frames, 0.95), size: flowing.size, ratio: flowing.ratio };
    }
    result.firstDescent = { p50: at(first.intervals, 0.5), p95: at(first.intervals, 0.95) };
    if (errors.length) throw new Error(browserName + ' page errors: ' + errors.join(' | '));
    return result;
  } finally {
    await browser.close();
  }
}

/** Values over the margin, as readable lines. */
function worse(base, now) {
  const lines = [];
  for (const view of ['descent', 'ground', 'above']) {
    for (const [key, extra] of [['frame', margin.frame], ['p95', margin.interval], ['p50', margin.interval]]) {
      const limit = base[view][key] * (1 + margin.share) + extra;
      if (now[view][key] > limit) lines.push(`${view} ${key} ${now[view][key]}ms > ${Math.round(limit * 10) / 10}ms (기준 ${base[view][key]}ms)`);
    }
  }
  return lines;
}

const line = (browserName, r) => [browserName, `열림 ${(r.ready / 1000).toFixed(1)}초`, `첫 내려오기 p50 ${r.firstDescent.p50} p95 ${r.firstDescent.p95}`,
  ...['descent', 'ground', 'above'].map(view => `${view} 간격 p50 ${r[view].p50} p95 ${r[view].p95} · 한 장면 ${r[view].frame} (95% ${r[view].frame95}) · ${r[view].size} 배율 ${r[view].ratio}`)].join('\n  ');

const started = Date.now(), measured = {}, failures = [];
const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : null;
const merge = (result, again, pick) => {
  for (const view of ['descent', 'ground', 'above']) for (const key of ['p50', 'p95', 'frame', 'frame95']) result[view][key] = pick(result[view][key], again[view][key]);
};
try {
  for (const browserName of ['chrome', 'webkit']) {
    let result = await run(browserName), over = baseline && !save && baseline.machine === machine ? worse(baseline[browserName], result) : [];
    // Other work on the same Mac slows a run now and then. The baseline keeps the slower of two runs,
    // and a value counts as worse only when a second run is also over.
    if (save) merge(result, await run(browserName), Math.max);
    if (over.length) {
      console.log(browserName + ' 다시 잽니다: ' + over.join(', '));
      merge(result, await run(browserName), Math.min);
      over = worse(baseline[browserName], result);
    }
    measured[browserName] = result;
    console.log(line(browserName, result));
    const resized = baseline && !save ? ['descent', 'ground', 'above'].filter(view => result[view].size !== baseline[browserName][view].size || result[view].ratio !== baseline[browserName][view].ratio) : [];
    if (resized.length) console.log(`  그리는 해상도가 기준과 다릅니다: ${resized.map(view => `${view} ${baseline[browserName][view].size} 배율 ${baseline[browserName][view].ratio}`).join(', ')}`);
    failures.push(...over.map(text => browserName + ' ' + text));
  }
} finally {
  server.close();
}
const seconds = Math.round((Date.now() - started) / 1000);
const note = '이 맥(' + machine + ')의 GPU로 그린 값이다. 휴대폰 GPU가 아니므로 휴대폰의 60fps 판단은 /check의 결과로 한다. Chrome은 CPU만 4배 느리게 했다.';
if (save) {
  writeFileSync(baselineFile, JSON.stringify({ machine, measured: new Date().toISOString().slice(0, 10), note, address: address.replace(/^http:\/\/[^/]+/, ''), ...measured }, null, 2) + '\n');
  console.log(`기준값을 저장했습니다. ${seconds}초`);
} else if (!baseline || baseline.machine !== machine) {
  console.log(`기준값이 이 맥(${machine})에서 잰 것이 아니라 비교하지 않았습니다. ${seconds}초`);
} else if (failures.length) {
  console.error('3D 지도 프레임이 기준보다 나빠졌습니다.\n' + failures.join('\n') + '\n고칠 수 없는 변화라면 이유를 기록하고 --save로 기준값을 다시 저장하세요.');
  process.exit(1);
} else {
  console.log(`3D 지도 프레임이 기준(${baseline.measured}) 안에 있습니다. ${note} ${seconds}초`);
}
