// 정본: [3D 지도 프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#3d-지도-프레임)
// Serves the built map and measures the 3D map in Chrome (390×844, scale 3, CPU four times slower) and in WebKit with
// iPhone 15 settings: frame intervals while the camera comes down to the photo point, at the ground view and from above,
// and the time of one frame with the GPU finished. Fails when a value is worse than the baseline by the allowed margin.
// node verification/check-map-frames.mjs          compare with verification/map-frames-baseline.json
// node verification/check-map-frames.mjs --save   write the values measured now as the baseline
// LOCATIONQUEST_FRAMES_DELAY=<ms> makes each map frame that much slower, to see the check fail.
// One frame check runs at a time on this Mac. Each run waits until the rest of the Mac is quiet (CPU, load average and GPU), and a run
// during which it got busy decides nothing but a pass. Exit 1 is a slower map; exit 75 is a Mac that stayed busy, to run again later.
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus, loadavg } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { devices, webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { holdMachineLock } from './machine-lock.mjs';

const root = new URL('../public', import.meta.url).pathname, baselineFile = new URL('map-frames-baseline.json', import.meta.url);
const save = process.argv.includes('--save'), machine = cpus()[0].model;
// The field test starts at the terminal, and Gwangju-daero around it is the busiest 3D scene.
const spot = '37.408807,127.261098', name = '광주종합터미널';
// Worse than the baseline by more than this share and this many milliseconds fails.
const margin = { share: 0.3, frame: 2, interval: 4 };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };

// Every worktree, ship folder and clone on this Mac takes the same lock, so two frame checks never draw at once.
const lockDir = process.env.LOCATIONQUEST_FRAMES_LOCK ?? '/tmp/locationquest-map-frames.lock';
// The rest of the Mac is quiet when other programs use less than this GPU time per second, fewer cores than this, and the one-minute
// load average is under this. On 2026-12-06 other sessions used 6 to 8 of the 12 cores (load average 12 to 137) and WebKit's ground
// frame took 14ms against 7.3ms in the baseline, whatever map build was drawn; a second frame check alongside took the GPU to 0.44.
const cores = cpus().length;
const gpuLimit = Number(process.env.LOCATIONQUEST_FRAMES_GPU ?? 0.35);
const coreLimit = Number(process.env.LOCATIONQUEST_FRAMES_CORES ?? Math.max(2, Math.round(cores * 0.25)));
const loadLimit = Number(process.env.LOCATIONQUEST_FRAMES_LOAD ?? cores * 0.5);
// How long the check waits for the lock, and for the Mac to quiet down.
const patience = Number(process.env.LOCATIONQUEST_FRAMES_PATIENCE ?? 1200) * 1000;
const BUSY = 75;

const lines = (program, args) => { try { return execFileSync(program, args, { encoding: 'utf8', maxBuffer: 16 << 20 }).split('\n').filter(Boolean); } catch { return []; } };
const cpuSeconds = text => text.trim().split(/[-:]/u).reverse().reduce((sum, part, index) => sum + Number(part) * [1, 60, 3600, 86400][index], 0);

/** Every process as PID, parent and CPU seconds. No names, command lines or environments are read. */
function processes() {
  const out = new Map();
  for (const line of lines('ps', ['-A', '-o', 'pid=,ppid=,time='])) {
    const [pid, parent, time] = line.trim().split(/\s+/u);
    out.set(pid, { parent, seconds: cpuSeconds(time) });
  }
  return out;
}

/** GPU seconds so far of every GPU client, by client: { pid, seconds }. */
function gpuClients() {
  const out = new Map();
  for (const block of lines('ioreg', ['-c', 'AGXDeviceUserClient', '-r', '-d', '1']).join('\n').split('+-o AGXDeviceUserClient').slice(1)) {
    const id = block.match(/id (0x[0-9a-f]+)/u)?.[1], pid = block.match(/"IOUserClientCreator" = "pid (\d+),/u)?.[1];
    if (id && pid) out.set(id, { pid, seconds: [...block.matchAll(/"accumulatedGPUTime"=(\d+)/gu)].reduce((sum, match) => sum + Number(match[1]), 0) / 1e9 });
  }
  return out;
}

/**
 * How busy the rest of the Mac kept the cores and the GPU since `start()`, as averages per second, and the highest one-minute load
 * average seen. Cores are all of the Mac's CPU time less this check's: node, the processes under it, and the processes launchd
 * started during the window, which are WebKit's page, GPU and network helpers (macOS does not start them under the browser).
 */
function loadMeter() {
  const machine = () => cpus().reduce((sum, cpu) => sum + cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq, 0) / 1000;
  let began, before, seen, gpuFirst, gpuSeen, own, last, load, timer;
  const sample = () => {
    const now = processes();
    for (const [pid, entry] of now) {
      if (!before.has(pid) && entry.parent === '1') own.add(pid);
      for (let up = entry.parent, hops = 0; up && up !== '0' && hops < 64; up = now.get(up)?.parent, hops++) if (up === String(process.pid) || own.has(up)) { own.add(pid); break; }
      if (own.has(pid)) seen.set(pid, Math.max(seen.get(pid) ?? 0, entry.seconds - (before.get(pid)?.seconds ?? 0)));
    }
    for (const [id, client] of gpuClients()) gpuSeen.set(id, { pid: client.pid, seconds: Math.max(gpuSeen.get(id)?.seconds ?? 0, client.seconds) });
    const usage = process.cpuUsage();
    load = Math.max(load, loadavg()[0]);
    last = { at: Date.now(), machine: machine(), node: (usage.user + usage.system) / 1e6 };
  };
  return {
    /** Call before the browser starts: processes already running then belong to other programs. */
    start() {
      before = processes(); own = new Set(); seen = new Map(); gpuSeen = new Map(); load = 0;
      sample();
      began = last; gpuFirst = new Map(gpuSeen);
      timer = setInterval(sample, 1000).unref();
    },
    /** { cores, gpu, load } used outside this check since start. */
    stop() {
      if (!timer) return undefined;
      clearInterval(timer);
      timer = undefined;
      sample();
      let mine = last.node - began.node, others = 0;
      for (const time of seen.values()) mine += time;
      for (const [id, client] of gpuSeen) if (!own.has(client.pid) && client.pid !== String(process.pid)) others += client.seconds - (gpuFirst.get(id)?.seconds ?? 0);
      const seconds = (last.at - began.at) / 1000, round = value => Math.max(0, Math.round(value / seconds * 100) / 100);
      return { cores: round(last.machine - began.machine - mine), gpu: round(others), load: Math.round(load * 100) / 100 };
    },
  };
}
const meter = loadMeter();
// A run is judged by what the rest of the Mac did while it drew. Its own browser adds to the load average, so the load average is
// checked before each run, with the cores and the GPU.
const disturbed = busy => busy.cores >= coreLimit || busy.gpu >= gpuLimit;
const busyText = busy => `다른 프로그램 GPU ${busy.gpu} · 코어 ${busy.cores}개 · 1분 부하 평균 ${busy.load}`;

/** Waits until the rest of the Mac has stayed quiet for ten seconds. Returns the seconds waited, or undefined at the deadline. */
async function quiet(deadline) {
  const began = Date.now();
  let told = false;
  for (;;) {
    meter.start();
    await sleep(10_000);
    const busy = meter.stop();
    if (!disturbed(busy) && busy.load < loadLimit) return Math.round((Date.now() - began) / 1000);
    if (Date.now() > deadline) return undefined;
    if (!told) console.log(`${busyText(busy)}: 조용해질 때까지 기다립니다(GPU ${gpuLimit}·코어 ${coreLimit}개·부하 평균 ${loadLimit} 아래).`);
    told = true;
  }
}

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
  // Thirty frames of the same moment back to back first. Between frames that each wait for the GPU it idles, and macOS lowers its clock:
  // on 2026-12-06, with nothing else drawing, WebKit's ground frame took 14.3 ms without them and 6.3 ms with them, whatever the build.
  for (let warm = 0; warm < 30; warm++) window.__frame(now);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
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
  meter.start();
  const browser = chrome
    ? await launchBrowser({ gpu: true, headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] })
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
    result.busy = meter.stop();
    return result;
  } finally {
    meter.stop();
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

const line = (browserName, r) => [browserName + ` · ${busyText(r.busy)}` + (disturbed(r.busy) ? ' (바빠진 맥에서 잰 값)' : '') + (r.waited ? ` · 조용해지기를 ${r.waited}초 기다림` : ''),
  `열림 ${(r.ready / 1000).toFixed(1)}초`, `첫 내려오기 p50 ${r.firstDescent.p50} p95 ${r.firstDescent.p95}`,
  ...['descent', 'ground', 'above'].map(view => `${view} 간격 p50 ${r[view].p50} p95 ${r[view].p95} · 한 장면 ${r[view].frame} (95% ${r[view].frame95}) · ${r[view].size} 배율 ${r[view].ratio}`)].join('\n  ');

const started = Date.now(), measured = {}, failures = [];
let busyReason;
const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : null;
const compared = baseline && !save && baseline.machine === machine;
const combine = (runs, pick) => {
  const result = structuredClone(runs[0]);
  for (const again of runs.slice(1)) for (const view of ['descent', 'ground', 'above']) for (const key of ['p50', 'p95', 'frame', 'frame95']) result[view][key] = pick(result[view][key], again[view][key]);
  delete result.busy;
  delete result.waited;
  return result;
};
const busyExit = text => {
  console.error(`맥이 바빠 3D 지도 프레임을 재지 못했습니다(성능 회귀 아님). ${text} 이 맥의 다른 작업이 끝난 뒤 다시 실행하세요.`);
  server.close();
  process.exit(BUSY);
};
try {
  const waitedForLock = await holdMachineLock(lockDir, patience, '다른 프레임 검사');
  if (waitedForLock > 1000) console.log(`다른 프레임 검사를 ${Math.round(waitedForLock / 1000)}초 기다렸습니다.`);
} catch (error) {
  busyExit(error.message);
}
const deadline = Date.now() + patience;
try {
  for (const browserName of ['chrome', 'webkit']) {
    // Every run starts once the rest of the Mac has been quiet for ten seconds. A value counts as worse only when it is over in every
    // run and in two runs during which the Mac stayed quiet; a run under the margin settles it, since a busy Mac only slows the map.
    // A run that got busy partway decides nothing else and is measured again. The baseline keeps the slower of two quiet runs.
    const runs = [], calm = () => runs.filter(r => !disturbed(r.busy));
    let over = [];
    while (runs.length < 6) {
      const waited = await quiet(deadline);
      if (waited === undefined) break;
      const result = await run(browserName);
      if (waited) result.waited = waited;
      runs.push(result);
      if (save ? calm().length >= 2 : !compared) break;
      over = worse(baseline[browserName], combine(runs, Math.min));
      if (!over.length || calm().length >= 2) break;
      console.log(`${browserName} 다시 잽니다: ${over.join(', ')}` + (disturbed(result.busy) ? ` (${busyText(result.busy)}인 측정)` : ''));
    }
    for (const r of runs) console.log(line(browserName, r));
    const enough = save ? calm().length >= 2 : runs.length > 0 && (!compared || !over.length || calm().length >= 2);
    if (!enough) {
      busyReason = `${browserName}: ${patience / 60_000}분 동안 조용한 측정이 ${calm().length}번이었습니다(측정 ${runs.length}번` + (runs.length ? ': ' + runs.map(r => busyText(r.busy)).join(' / ') : '') + `). 조용함은 다른 프로그램 GPU ${gpuLimit}·코어 ${coreLimit}개·1분 부하 평균 ${loadLimit} 아래다.` + (over.length ? ` 바쁠 때 잰 값: ${over.join(', ')}` : '');
      break;
    }
    const result = save ? combine(calm(), Math.max) : combine(runs, Math.min);
    measured[browserName] = result;
    const resized = baseline && !save ? ['descent', 'ground', 'above'].filter(view => result[view].size !== baseline[browserName][view].size || result[view].ratio !== baseline[browserName][view].ratio) : [];
    if (resized.length) console.log(`  그리는 해상도가 기준과 다릅니다: ${resized.map(view => `${view} ${baseline[browserName][view].size} 배율 ${baseline[browserName][view].ratio}`).join(', ')}`);
    failures.push(...over.map(text => browserName + ' ' + text));
  }
} finally {
  server.close();
}
if (busyReason) busyExit(busyReason);
const seconds = Math.round((Date.now() - started) / 1000);
const note = '이 맥(' + machine + ')의 GPU로 그린 값이다. 휴대폰 GPU가 아니므로 휴대폰의 60fps 판단은 /check의 결과로 한다. Chrome은 CPU만 4배 느리게 했다.';
if (save) {
  writeFileSync(baselineFile, JSON.stringify({ machine, measured: new Date().toISOString().slice(0, 10), note, address: address.replace(/^http:\/\/[^/]+/, ''), ...measured }, null, 2) + '\n');
  console.log(`기준값을 저장했습니다. ${seconds}초`);
} else if (!compared) {
  console.log(`기준값이 이 맥(${machine})에서 잰 것이 아니라 비교하지 않았습니다. ${seconds}초`);
} else if (failures.length) {
  console.error('3D 지도 프레임이 기준보다 나빠졌습니다. 조용한 측정 두 번 모두 넘었습니다.\n' + failures.join('\n') + '\n고칠 수 없는 변화라면 이유를 기록하고 --save로 기준값을 다시 저장하세요.');
  process.exit(1);
} else {
  console.log(`3D 지도 프레임이 기준(${baseline.measured}) 안에 있습니다. ${note} ${seconds}초`);
}
