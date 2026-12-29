// 안내: [3D 지도 프레임 회귀 검사](../FIELD-CHECK-GUIDE.md#3d-지도-프레임)
// Serves the built map and measures the 3D map in Chrome (390×844, scale 3, CPU four times slower) and in WebKit with
// iPhone 15 settings: frame intervals while the camera comes down to the photo point, at the ground view and from above,
// and the time of one frame with the GPU finished. Fails when a value is worse than the baseline by the allowed margin.
// node verification/check-map-frames.mjs          compare with verification/map-frames-baseline.json
// node verification/check-map-frames.mjs --save   write the values measured now as the baseline
// LOCATIONQUEST_FRAMES_DELAY=<ms> makes each map frame that much slower, to see the check fail.
// One frame check runs at a time on this Mac, and a run during which other programs kept the Mac busy is measured again.
// Exit 1 is a slower map. Exit 75 is a Mac that stayed busy: no lock, or not two quiet runs, within the patience. Run it again later.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus } from 'node:os';
import { dirname, extname, join, normalize } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { devices, webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { holdGpuMeasureLock, holdMachineLock } from './machine-lock.mjs';
import { checkHomeAddress, exploreReady, homeReady } from './mode-entry.mjs';

const root = new URL('../public', import.meta.url).pathname, baselineFile = new URL('map-frames-baseline.json', import.meta.url);
const save = process.argv.includes('--save'), machine = cpus()[0].model;
const matchSize = process.argv.includes('--baseline-size');
if (save && matchSize) throw new Error('같은 크기 비교에서 기준을 덮어쓸 수 없습니다.');
// The field test starts at the terminal, and Gwangju-daero around it is the busiest 3D scene.
const spot = '37.408807,127.261098', name = '광주종합터미널';
// Worse than the baseline by more than this share and this many milliseconds fails.
const margin = { share: 0.3, frame: 2, interval: 4 };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };

// Every worktree, ship folder and clone on this Mac takes the same lock, so two frame checks never draw at once.
const lockDir = process.env.LOCATIONQUEST_FRAMES_LOCK ?? '/tmp/locationquest-map-frames.lock';
// A run counts as disturbed when other programs kept the GPU busy, or nearly all the cores, while it drew. The GPU share is GPU
// time per second from macOS's count for each process. On 2026-12-06 the display and terminals took 0.16 to 0.28, and a second
// frame check alongside made it 0.44 to 0.51 and pushed both over the margin; ten busy cores of twelve alone did not.
const gpuLimit = Number(process.env.LOCATIONQUEST_FRAMES_GPU ?? 0.35);
const coreLimit = Number(process.env.LOCATIONQUEST_FRAMES_CORES ?? Math.round(cpus().length * 0.9));
// How long the check waits for the lock, and for the Mac to quiet down before a run.
const patience = Number(process.env.LOCATIONQUEST_FRAMES_PATIENCE ?? 1200) * 1000;
const BUSY = 75;

const lines = (program, args) => { try { return execFileSync(program, args, { encoding: 'utf8', maxBuffer: 16 << 20 }).split('\n').filter(Boolean); } catch { return []; } };
const descendants = pid => lines('pgrep', ['-P', String(pid)]).flatMap(child => [child, ...descendants(child)]);
const cpuSeconds = text => text.trim().split(/[-:]/u).reverse().reduce((sum, part, index) => sum + Number(part) * [1, 60, 3600, 86400][index], 0);
// macOS starts WebKit's page, GPU and network processes itself, not as children of the browser: they are found by their folder.
const webkitFolder = dirname(webkit.executablePath());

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
 * How busy the rest of the Mac kept the cores and the GPU since `start()`, as averages per second: all of the Mac's CPU time
 * and every GPU client's time, less this check's (node, the processes it started and WebKit's helpers). Reads PIDs and times only.
 */
function loadMeter() {
  const machine = () => cpus().reduce((sum, cpu) => sum + cpu.times.user + cpu.times.nice + cpu.times.sys + cpu.times.irq, 0) / 1000;
  let began, cpuFirst, cpuSeen, gpuFirst, gpuSeen, own, foreign, last, timer;
  const sample = () => {
    const pids = [...new Set([...descendants(process.pid), ...lines('pgrep', ['-f', webkitFolder + '/']).filter(pid => !foreign.has(pid))])];
    for (const pid of pids) own.add(pid);
    for (const line of pids.length ? lines('ps', ['-o', 'pid=,time=', '-p', pids.join(',')]) : []) {
      const [pid, time] = line.trim().split(/\s+/u);
      cpuSeen.set(pid, Math.max(cpuSeen.get(pid) ?? 0, cpuSeconds(time)));
    }
    for (const [id, client] of gpuClients()) gpuSeen.set(id, { pid: client.pid, seconds: Math.max(gpuSeen.get(id)?.seconds ?? 0, client.seconds) });
    const usage = process.cpuUsage();
    last = { at: Date.now(), machine: machine(), node: (usage.user + usage.system) / 1e6 };
  };
  return {
    /** Call before the browser starts: WebKit processes already running then belong to another program. */
    start() {
      own = new Set(); cpuSeen = new Map(); gpuSeen = new Map();
      const children = new Set(descendants(process.pid));
      foreign = new Set(lines('pgrep', ['-f', webkitFolder + '/']).filter(pid => !children.has(pid)));
      sample();
      began = last; cpuFirst = new Map(cpuSeen); gpuFirst = new Map(gpuSeen);
      timer = setInterval(sample, 1000).unref();
    },
    /** { cores, gpu } used outside this check since start, per second. */
    stop() {
      if (!timer) return undefined;
      clearInterval(timer);
      timer = undefined;
      sample();
      let mine = last.node - began.node, others = 0;
      for (const [pid, time] of cpuSeen) mine += time - (cpuFirst.get(pid) ?? 0);
      for (const [id, client] of gpuSeen) if (!own.has(client.pid)) others += client.seconds - (gpuFirst.get(id)?.seconds ?? 0);
      const seconds = (last.at - began.at) / 1000, round = value => Math.max(0, Math.round(value / seconds * 100) / 100);
      return { cores: round(last.machine - began.machine - mine), gpu: round(others) };
    },
  };
}
const meter = loadMeter();
const disturbed = busy => busy.cores >= coreLimit || busy.gpu >= gpuLimit;
const busyText = busy => `다른 프로그램 GPU ${busy.gpu} · 코어 ${busy.cores}개`;

/** Waits until the rest of the Mac has stayed under the limits for five seconds, or the deadline passes. Returns the seconds waited. */
async function quiet(deadline) {
  const began = Date.now();
  let told = false;
  for (;;) {
    meter.start();
    await sleep(5000);
    const busy = meter.stop();
    if (!disturbed(busy) || Date.now() > deadline) return Math.round((Date.now() - began) / 1000);
    if (!told) console.log(`${busyText(busy)}: 조용해질 때까지 기다립니다.`);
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

/** 장소 링크는 첫 화면에 보관된다. 도시를 다시 고르면 링크가 사라지므로 처음 고른 도시를 확인하고 둘러보기를 누른다. */
async function enterTerminal(page) {
  await page.goto(address);
  const deadline = Date.now() + 180_000, wait = () => ({ timeout: Math.max(1, deadline - Date.now()) });
  await homeReady(page, wait());
  checkHomeAddress(page.url());
  const city = await page.locator('#boot .boot-turn').getAttribute('data-city', wait());
  assert.equal(city, 'gwangju', '첫 화면이 광주를 고르지 않았다');
  await page.locator('#boot [data-entry=explore]').click(wait());
  await exploreReady(page, '3d', wait());
  const query = new URL(page.url()).searchParams;
  for (const [key, value] of new URL(address).searchParams) assert.equal(query.get(key), value, '장소 링크가 달라졌다. ' + key);
  assert.equal(query.get('city') ?? city, city);
  assert.equal(await page.locator('#light').getAttribute('data-time', wait()), 'day');
  assert.equal(await page.locator('#stops [data-landmark=mission][aria-pressed=true]').count(), 1, '촬영 지점을 고르지 않았다');
  await page.locator('#scene[data-mode="3d"] canvas').waitFor(wait());
  return { city, spot, name, light: query.get('light') };
}

// While held, keeps every frame callback of the page in a queue. __frame runs one turn of it, as the browser would: the map is not the
// only one that asks (the music player and the HUD do too), and until 2026-12-26 only the last asker was kept, so the map was not drawn.
function instrument(delay) {
  const ask = window.requestAnimationFrame.bind(window), drop = window.cancelAnimationFrame.bind(window);
  let waiting = new Map(), ticket = 0;
  window.__ask = ask;
  window.requestAnimationFrame = callback => {
    const slowed = delay ? now => { const began = performance.now(); while (performance.now() - began < delay); callback(now); } : callback;
    if (!window.__hold) return ask(slowed);
    waiting.set(--ticket, slowed);
    return ticket;
  };
  window.cancelAnimationFrame = id => { if (!waiting.delete(id)) drop(id); };
  window.__frame = now => {
    const turn = waiting;
    waiting = new Map();
    for (const callback of turn.values()) callback(now);
    return turn.size;
  };
  // film.js는 미리 그린 프로그램과 화면에 쓴 프로그램을 함께 보관할 수 있다.
  // FullScreenQuad가 캔버스에 마지막으로 그린 재질의 프로그램과 그때 넘긴 시점을 기억한다.
  const films = new WeakMap();
  const dev = window.__THREE_DEVTOOLS__ ??= new EventTarget();
  dev.addEventListener('observe', ({ detail: renderer }) => {
    if (!renderer?.isWebGLRenderer) return;
    const render = renderer.render, state = { passes: 0, eye: [], aim: [], forward: [] };
    films.set(renderer.getContext(), state);
    renderer.render = (object, camera) => {
      const result = render.call(renderer, object, camera);
      const material = object.material, values = material?.uniforms;
      if (values?.overviewCorners && renderer.getRenderTarget() === null) {
        state.program = renderer.properties.get(material).currentProgram;
        state.passes++;
        state.overview = values.overview.value;
        values.eye.value.toArray(state.eye);
        values.aim.value.toArray(state.aim);
        values.forward.value.toArray(state.forward);
      }
      return result;
    };
  });
  // 단추까지 전달된 누름과 그 뒤에 새로 그린 화면을 구분한다.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('#reset, #close-view');
    if (!button) return;
    const gl = document.querySelector('#scene canvas')?.getContext('webgl2');
    const state = films.get(gl);
    if (state) state.press = { id: button.id, passes: state.passes };
  });
  window.__mapFilm = gl => {
    const state = films.get(gl);
    if (!state) throw Error('지도 캔버스의 렌더러를 찾지 못했다.');
    const { passes, press, program, overview, eye, aim, forward } = state;
    return { passes, press, program: program?.id, overview, eye: [...eye], aim: [...aim], forward: [...forward] };
  };
  // 프레임 시간을 재는 구간 밖에서 실제로 그린 시점과 시선 방향을 읽는다.
  window.__mapPose = (gl, above, before, wheels) => {
    const sent = window.__mapFilm(gl), film = films.get(gl).program?.program;
    const info = { above, before, sent, wheels };
    if (sent.passes <= before.passes || !film || !gl.isProgram(film) || gl.isContextLost())
      throw Error('측정 중 새로 그린 지도 화면을 확인하지 못했다. ' + JSON.stringify(info));
    const read = name => {
      const location = gl.getUniformLocation(film, name);
      if (!location) throw Error('화면 프로그램에서 시점 값을 찾지 못했다. ' + name);
      return gl.getUniform(film, location);
    };
    const pose = { overview: read('overview'), eye: [...read('eye')], aim: [...read('aim')], forward: [...read('forward')] };
    const matches = key => pose[key].every((value, i) => Number.isFinite(value) && value === Math.fround(sent[key][i]));
    if (pose.overview !== sent.overview || !['eye', 'aim', 'forward'].every(matches))
      throw Error('화면에 넘긴 시점과 프로그램에 남은 값이 다르다. ' + JSON.stringify({ ...info, pose }));
    if (pose.overview !== above || !(Math.hypot(...pose.forward) > .99) || above && !(pose.eye[1] > pose.aim[1] && pose.forward[1] < 0))
      throw Error('예상한 시점과 다르다. ' + JSON.stringify({ ...info, pose }));
    if (wheels && !wheels.handled) throw Error('지도에서 휠 입력을 한 번도 받지 않았다. ' + JSON.stringify(info));
    return { ...pose, program: sent.program, passes: sent.passes - before.passes, before, wheels };
  };
}

/** Runs in the page. `kind` is 'intervals' (frame times for `length` ms) or 'frames' (draw on demand). */
function measure({ kind, length, count, step, nudge, above = false }) {
  const canvas = document.querySelector('#scene canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl || !canvas.checkVisibility() || document.body.hasAttribute('data-boot') || document.body.hasAttribute('data-battle'))
    throw Error('둘러보기 지도가 보이지 않는다.');
  // A hair of wheel each frame moves the camera, so the map draws every frame as it does under a finger.
  const wheels = nudge ? { sent: 0, handled: 0 } : undefined;
  const move = () => {
    // approach.js에서 지도가 휠을 받으면 브라우저의 기본 동작을 막는다.
    if (!nudge) return;
    const deltaY = wheels.sent++ % 2 ? -10 : 10;
    if (!canvas.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }))) wheels.handled++;
  };
  let before = window.__mapFilm(gl);
  const pose = () => window.__mapPose(gl, above, before, wheels);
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
  }).then(result => ({ ...result, pose: pose() }));
  // The loop is parked: its next request is kept and not scheduled. Frames are drawn here, each one waiting for the GPU,
  // and timed four at a time because WebKit's clock counts whole milliseconds.
  const pixel = new Uint8Array(4), times = [];
  // Counted only here, on the warming frames, so neither the intervals nor the timed frames carry the cost. It proves that the map is drawn.
  const many = gl.getExtension('WEBGL_multi_draw'), counted = [];
  let draws = 0;
  const watch = (owner, kind) => { const own = owner[kind]; counted.push([owner, kind]); owner[kind] = (...args) => { draws++; return own.apply(owner, args); }; };
  for (const kind of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) watch(gl, kind);
  if (many) for (const kind of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) watch(many, kind);
  let now = performance.now();
  // Thirty frames of the same moment back to back first. Between frames that each wait for the GPU it idles, and macOS lowers its clock:
  // on 2026-12-06, with nothing else drawing, WebKit's ground frame took 14.3 ms without them and 6.3 ms with them, whatever the build.
  for (let warm = 0; warm < 30; warm++) { move(); window.__frame(now); }
  for (const [owner, kind] of counted) delete owner[kind];
  draws = Math.round(draws / 30);
  if (draws < 20) throw new Error(`붙잡은 장이 지도를 그리지 않았다: 한 장의 드로우콜 ${draws}번`);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  // 준비한 서른 장을 측정 구간의 그림이나 휠 입력으로 세지 않는다.
  before = window.__mapFilm(gl);
  if (wheels) wheels.sent = wheels.handled = 0;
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
  return { frames: times, draws, pose: pose(), ...size() };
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
    const device = chrome ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { ...devices['iPhone 15'] };
    // 그리는 크기의 상한에 걸려 배율이 정수가 아니므로, 크기와 배율에서 되짚지 않고 기준을 잰 창 크기를 그대로 쓴다.
    if (matchSize) {
      const { width, height } = baseline[browserName].viewport ?? {};
      if (![width, height].every(n => Number.isInteger(n) && n > 0)) throw new Error('기준 창 크기 오류 ' + browserName);
      device.viewport = { width, height };
    }
    const context = await browser.newContext(device);
    await context.addInitScript(instrument, Number(process.env.LOCATIONQUEST_FRAMES_DELAY ?? 0));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (chrome) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const began = Date.now();
    const terminal = await enterTerminal(page);
    const ready = Date.now() - began, result = { ready, viewport: device.viewport, terminal, poses: {} };
    // The first flight also compiles and uploads what the close view needs. It is reported, and the second one is compared.
    const first = await page.evaluate(measure, { kind: 'intervals', length: 2800 });
    await page.waitForTimeout(1200);
    const ground = await page.evaluate(measure, { kind: 'intervals', length: 2500, nudge: true });
    await page.locator('#reset').click();
    await page.waitForTimeout(500);
    const above = await page.evaluate(measure, { kind: 'intervals', length: 2500, nudge: true, above: true });
    await page.locator('#close-view').click();
    const descent = await page.evaluate(measure, { kind: 'intervals', length: 2800 });
    await page.waitForTimeout(1200);
    // Park the loop, then draw each view on demand.
    await page.evaluate(() => new Promise(resolve => { window.__hold = true; window.__ask(() => window.__ask(resolve)); }));
    const groundFrames = await page.evaluate(measure, { kind: 'frames', count: 48, step: 40, nudge: true });
    await page.evaluate(() => document.getElementById('reset').click());
    const aboveFrames = await page.evaluate(measure, { kind: 'frames', count: 48, step: 40, nudge: true, above: true });
    await page.evaluate(() => document.getElementById('close-view').click());
    const descentFrames = await page.evaluate(measure, { kind: 'frames', count: 68, step: 50 });
    for (const [view, flowing, drawn] of [['descent', descent, descentFrames], ['ground', ground, groundFrames], ['above', above, aboveFrames]]) {
      result.poses[view] = { intervals: flowing.pose, frames: drawn.pose, draws: drawn.draws };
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

/** A run after the Mac has quieted down, or once the deadline has passed. */
async function calmRun(browserName, deadline) {
  const waited = await quiet(deadline), result = await run(browserName);
  if (waited) result.waited = waited;
  return result;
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

const line = (browserName, r) => [browserName + ` · ${busyText(r.busy)}` + (disturbed(r.busy) ? ' (방해받은 측정)' : '') + (r.waited ? ` · 조용해지기를 ${r.waited}초 기다림` : ''),
  `${r.terminal.name} ${r.terminal.spot} 한낮 · 위에서 내려다본 높이 ${(r.poses.above.intervals.eye[1] - r.poses.above.intervals.aim[1]).toFixed(1)}m`,
  `열림 ${(r.ready / 1000).toFixed(1)}초`, `첫 내려오기 p50 ${r.firstDescent.p50} p95 ${r.firstDescent.p95}`,
  ...['descent', 'ground', 'above'].map(view => `${view} 간격 p50 ${r[view].p50} p95 ${r[view].p95} · 한 장면 ${r[view].frame} (95% ${r[view].frame95}) · ${r[view].size} 배율 ${r[view].ratio}`)].join('\n  ');

const started = Date.now(), measured = {}, failures = [], busyNotes = [], samples = {};
const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : null;
const combine = (runs, pick) => {
  const result = structuredClone(runs[0]);
  for (const again of runs.slice(1)) for (const view of ['descent', 'ground', 'above']) for (const key of ['p50', 'p95', 'frame', 'frame95']) result[view][key] = pick(result[view][key], again[view][key]);
  delete result.busy;
  delete result.waited;
  // 여러 회차를 합친 값에 첫 회차의 카메라를 붙이지 않는다. 실제 시점은 samples에 회차별로 남긴다.
  delete result.terminal;
  delete result.poses;
  return result;
};
const busyExit = text => {
  console.error(`맥이 바빠 3D 지도 프레임을 재지 못했습니다(성능 회귀 아님). ${text} 이 맥의 다른 작업이 끝난 뒤 다시 실행하세요.`);
  if (server.listening) server.close();
  process.exit(BUSY);
};
try {
  const waitedForLock = await holdMachineLock(lockDir, patience, '다른 프레임 검사');
  if (waitedForLock > 1000) console.log(`다른 프레임 검사를 ${Math.round(waitedForLock / 1000)}초 기다렸습니다.`);
  // Then the Mac's GPU measuring lock, shared with the other projects: up to 30 minutes, and a Mac that stayed busy is not a failure.
  const waitedForGpu = await holdGpuMeasureLock(Number(process.env.GPU_MEASURE_PATIENCE ?? 1800) * 1000);
  if (waitedForGpu > 1000) console.log(`다른 프로젝트의 GPU 측정을 ${Math.round(waitedForGpu / 1000)}초 기다렸습니다.`);
} catch (error) {
  busyExit(error.message);
}
const deadline = Date.now() + patience;
try {
  for (const browserName of ['chrome', 'webkit']) {
    if (matchSize && baseline?.machine !== machine) throw Error('기준과 같은 기종에서만 비교할 수 있습니다.');
    // The first run starts at once. Other work on the same Mac slows a run now and then, so a value counts as worse only when it is
    // over in every run and in two calm runs, during which the rest of the Mac stayed under the limits; a run under the margin
    // settles it. Runs after the first wait for the Mac to quiet down. The baseline keeps the slower of two calm runs.
    const runs = [await run(browserName)], calm = () => runs.filter(r => !disturbed(r.busy));
    const compared = baseline && !save && baseline.machine === machine;
    let over = compared ? worse(baseline[browserName], combine(runs, Math.min)) : [];
    while ((save ? calm().length < 2 : over.length && calm().length < 2) && Date.now() < deadline && runs.length < 6) {
      if (!save) console.log(`${browserName} 다시 잽니다: ${over.join(', ')}` + (disturbed(runs.at(-1).busy) ? ` (${busyText(runs.at(-1).busy)}인 측정)` : ''));
      runs.push(await calmRun(browserName, deadline));
      if (compared) over = worse(baseline[browserName], combine(runs, Math.min));
    }
    samples[browserName] = runs;
    const result = save ? combine(calm().length ? calm() : runs, Math.max) : combine(runs, Math.min);
    if (calm().length < 2 && (save || over.length)) busyNotes.push(`${browserName}: 다른 프로그램이 GPU ${gpuLimit}·코어 ${coreLimit}개 아래로 쓴 조용한 측정이 ${calm().length}번뿐입니다(측정 ${runs.length}번: ${runs.map(r => busyText(r.busy)).join(' / ')}).`);
    for (const r of runs) console.log(line(browserName, r));
    measured[browserName] = result;
    const resized = baseline && !save ? ['descent', 'ground', 'above'].filter(view => result[view].size !== baseline[browserName][view].size || result[view].ratio !== baseline[browserName][view].ratio) : [];
    if (matchSize && runs.some(run => ['descent', 'ground', 'above'].some(view =>
      run[view].size !== baseline[browserName][view].size || run[view].ratio !== baseline[browserName][view].ratio))) {
      throw new Error(browserName + ' 기준 크기 또는 배율과 다릅니다.');
    }
    if (resized.length) console.log(`  그리는 해상도가 기준과 다릅니다: ${resized.map(view => `${view} ${baseline[browserName][view].size} 배율 ${baseline[browserName][view].ratio}`).join(', ')}`);
    failures.push(...over.map(text => browserName + ' ' + text));
  }
} finally {
  server.close();
}
const seconds = Math.round((Date.now() - started) / 1000);
if (process.env.LQ_VALIDATION_OUT && !save) {
  const compared = baseline?.machine === machine;
  writeFileSync(join(process.env.LQ_VALIDATION_OUT, matchSize ? 'frames-baseline.json' : 'frames-current.json'),
    JSON.stringify({ machine, compared, matchSize, measured, samples, failures, busyNotes, seconds,
      passed: compared && !failures.length && !busyNotes.length }, null, 2) + '\n');
}
const note = '이 맥(' + machine + ')의 GPU로 그린 값이다. 휴대폰 GPU가 아니므로 휴대폰의 60fps 판단은 /check의 결과로 한다. Chrome은 CPU만 4배 느리게 했다.';
// Not two quiet runs where they decide: a value over the margin in busy runs only, or a baseline to save.
if (busyNotes.length) busyExit(busyNotes.join(' ') + (failures.length ? ' 바쁠 때 넘은 값: ' + failures.join(', ') : ''));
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
