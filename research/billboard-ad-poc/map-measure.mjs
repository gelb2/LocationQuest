// 정본: [광고판 연동 기록](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md#실제-지도-측정)
// 로컬 지도 빌드(public/game-map)를 열고 정류장 쉘터 광고 면에 소재를 올려 광고판 0·3·10개의 프레임·드로우콜·메모리를 잰다.
// 사용: LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/map-measure.mjs <결과 폴더> [mac|emulator] [CPU 감속 배율]
import { execFileSync } from 'node:child_process';
import { createReadStream, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const [outArg, target = 'mac', rateArg] = process.argv.slice(2);
const output = resolve(outArg ?? '/tmp/locationquest-billboard-map');
await mkdir(output, { recursive: true });
const rate = Number(rateArg ?? (target === 'mac' ? 4 : 1));
const project = resolve(new URL('../../', import.meta.url).pathname);
const mapPort = Number(process.env.LQ_MAP_PORT), creativePort = Number(process.env.LQ_PORT);
if (!mapPort || !creativePort) throw new Error('LQ_PORT와 LQ_MAP_PORT가 필요합니다');
// 실제 휴대폰(adb 실기기)은 쓰지 않는다(2026-12-12 사용자 지시). `-e`로 안드로이드 에뮬레이터에만 붙는다.
const adb = `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const emu = args => ['-e', ...args];
const devtoolsPort = mapPort + 8;
// 경기광주역입구 정류장(쉘터, 번호 54150): slots.mjs가 고른 쉘터가 가장 많은 조각 12_18에 있다.
const spot = process.env.AD_SPOT ?? '37.398346,127.253888';
const counts = [0, 3, 10], rounds = Number(process.env.AD_ROUNDS ?? 3), framesPerRun = 240;

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const publicRoot = join(project, 'public');
// 지도 정적 파일. .agents/team/tools/serve.mjs와 같은 응답이다.
const mapServer = createServer((q, r) => {
  if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(publicRoot, normalize(decodeURIComponent(q.url.split('?')[0])));
  try {
    const s = statSync(file);
    r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size });
    createReadStream(file).pipe(r);
  } catch { r.writeHead(404).end(); }
}).listen(mapPort, '127.0.0.1');

// 광고 소재와 시험 코드: 다른 출처에서 CORS 허용 헤더와 함께 준다.
const creative = (slot) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="832" viewBox="0 0 512 832">
<path fill="#0f3d5e" d="M0 0h512v832H0z"/><circle cx="256" cy="300" r="${120 + slot * 7 % 60}" fill="#f2b632"/>
<path fill="#36d1b0" d="M60 620l140-170 120 120 80-80 112 130z"/><path fill="#f4f7fa" d="M48 700h416v60H48z"/></svg>`;
const files = {
  '/map-probe.js': [join(project, 'research/billboard-ad-poc/map-probe.js'), 'text/javascript'],
  '/three.module.js': [join(project, 'node_modules/three/build/three.module.js'), 'text/javascript'],
  '/three.core.js': [join(project, 'node_modules/three/build/three.core.js'), 'text/javascript'],
};
const creativeServer = createServer(async (q, r) => {
  const url = new URL(q.url, 'http://x'), cors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
  if (url.pathname === '/creative.svg') return r.writeHead(200, { ...cors, 'Content-Type': 'image/svg+xml' }).end(creative(Number(url.searchParams.get('slot')) || 0));
  const entry = files[url.pathname];
  if (!entry) return r.writeHead(404, cors).end();
  r.writeHead(200, { ...cors, 'Content-Type': entry[1] + '; charset=utf-8' }).end(await readFile(entry[0]));
}).listen(creativePort, '127.0.0.1');

const result = { observedAt: new Date().toISOString(), target, cpuThrottle: rate, spot, rounds, framesPerRun, runs: [], errors: [] };
let browser, launched, page, ownTarget;
const cleanups = [];
async function cleanup() {
  for (const step of cleanups.reverse()) { try { await step(); } catch (error) { result.errors.push('정리 ' + error.message); } }
  mapServer.close(); creativeServer.close();
  mapServer.closeAllConnections(); creativeServer.closeAllConnections();
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { result.errors.push('중단 ' + signal); cleanup().finally(() => process.exit(1)); });

try {
  let mapOrigin = `http://127.0.0.1:${mapPort}`, creativeOrigin = `http://127.0.0.1:${creativePort}`;
  if (target === 'emulator') {
    // 휴대폰의 같은 포트를 이 맥의 서버로 돌리고, 휴대폰 Chrome의 개발자 도구 소켓을 이 맥의 포트로 연다. 끝나면 이 세 줄만 지운다.
    execFileSync(adb, emu(['reverse', `tcp:${mapPort}`, `tcp:${mapPort}`]));
    cleanups.push(() => execFileSync(adb, emu(['reverse', '--remove', `tcp:${mapPort}`])));
    execFileSync(adb, emu(['reverse', `tcp:${creativePort}`, `tcp:${creativePort}`]));
    cleanups.push(() => execFileSync(adb, emu(['reverse', '--remove', `tcp:${creativePort}`])));
    execFileSync(adb, emu(['forward', `tcp:${devtoolsPort}`, 'localabstract:chrome_devtools_remote']));
    cleanups.push(() => execFileSync(adb, emu(['forward', '--remove', `tcp:${devtoolsPort}`])));
    result.device = execFileSync(adb, emu(['shell', 'getprop', 'ro.product.model'])).toString().trim();
    result.android = execFileSync(adb, emu(['shell', 'getprop', 'ro.build.version.release'])).toString().trim();
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${devtoolsPort}`);
    const context = browser.contexts()[0];
    page = await context.newPage();
    ownTarget = page;
    cleanups.push(() => ownTarget.close());
  } else {
    launched = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
      args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info'] });
    cleanups.push(() => launched.close());
    result.chromePid = launched.process?.()?.pid ?? null;
    const context = await launched.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    page = await context.newPage();
    if (rate > 1) {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    }
  }
  result.browser = browser ? browser.version() : launched.version();
  page.on('pageerror', error => result.errors.push('page ' + error.message.slice(0, 300)));
  page.on('console', message => { if (message.type() === 'error') result.errors.push('console ' + message.text().slice(0, 300)); });
  const started = Date.now();
  await page.goto(`${mapOrigin}/game-map/index.html?measure=1&view=3d&name=${encodeURIComponent('광고판 시험')}&spot=${spot}`);
  await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
  result.readyMs = Date.now() - started;
  // 카메라가 정류장 앞에 내려앉고 주변 조각이 차는 시간을 준다.
  await page.waitForTimeout(Number(process.env.AD_SETTLE ?? 15000));
  result.environment = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent,
    gpu: (() => { const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null; })() }));
  await page.evaluate(async origin => { window.adProbe = await import(origin + '/map-probe.js'); }, creativeOrigin);
  await page.waitForTimeout(500);
  result.faces = await page.evaluate(() => {
    const list = window.adProbe.shelterFaces(), view = window.__view(), [tx, , tz] = view.target;
    return { loaded: list.length, nearest: list.map(f => Math.hypot(f.position.x - tx, f.position.z - tz)).sort((a, b) => a - b).slice(0, 12).map(d => +d.toFixed(1)),
      view: { position: view.position, target: view.target, zoom: view.zoom, tiles: view.tiles, built: view.built } };
  });
  // 0·3·10개를 번갈아 여러 번 잰다. 시야는 200ms마다 지도 깊이와 견준다. 첫 바퀴에는 시야 판정을 끈 10개와 장면을 다시 그리는 판정도 잰다.
  const conditions = round => [...counts.map(count => ({ count, mode: 'depth' })),
    ...(round === 0 ? [{ count: 10, mode: 'off' }, { count: 10, mode: 'scene' }] : [])];
  for (let round = 0; round < rounds; round++) {
    for (const { count, mode } of conditions(round)) {
      const placed = await page.evaluate(([n, origin]) => window.adProbe.place(n, origin), [count, creativeOrigin]);
      await page.waitForTimeout(1500);
      const view = await page.evaluate(m => window.adProbe.viewOnce({ mode: m }), mode === 'off' ? 'depth' : mode);
      const measured = await page.evaluate(([n, m]) => window.adProbe.frames(n, m === 'off' ? { viewEvery: Infinity } : { mode: m }), [framesPerRun, mode]);
      result.runs.push({ round, count, mode, placed, view, measured });
      console.log(`${round} ${count}개 ${mode} p95 ${measured.p95.toFixed(1)}ms 시야 ${measured.viewMsMedian.toFixed(2)}ms · ${measured.caption}`);
      if (round === 0 && mode === 'depth') await page.screenshot({ path: join(output, `map-${target}-${count}.png`) });
    }
  }
  // 정면 시점: 가장 가까운 쉘터 광고 면 7m 앞, 눈높이 1.6m에서 면을 보게 지도를 다시 연다(?measure=1&eye=…).
  const facing = await page.evaluate(() => {
    const view = window.__view(), [tx, , tz] = view.target;
    const [face] = window.adProbe.shelterFaces().sort((a, b) => Math.hypot(a.position.x - tx, a.position.z - tz) - Math.hypot(b.position.x - tx, b.position.z - tz));
    if (!face) return null;
    const eye = [face.position.x + face.normal.x * 7, 1.6, face.position.z + face.normal.z * 7];
    return { eye, target: [face.position.x, 1.18, face.position.z] };
  });
  await page.evaluate(() => window.adProbe.clear());
  if (facing) {
    const eye = [...facing.eye, ...facing.target].map(v => v.toFixed(2)).join(',');
    await page.goto(`${mapOrigin}/game-map/index.html?measure=1&view=3d&name=${encodeURIComponent('광고판 시험')}&spot=${spot}&eye=${eye}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    await page.waitForTimeout(Number(process.env.AD_SETTLE ?? 15000));
    await page.evaluate(async origin => { window.adProbe = await import(origin + '/map-probe.js?facing'); }, creativeOrigin);
    await page.waitForTimeout(500);
    const placed = await page.evaluate(origin => window.adProbe.place(2, origin), creativeOrigin);
    await page.waitForTimeout(1500);
    const view = await page.evaluate(() => window.adProbe.viewOnce());
    const gate = await page.evaluate(() => window.adProbe.gate(2000));
    await page.screenshot({ path: join(output, `map-${target}-facing.png`) });
    result.facing = { eye: facing, camera: await page.evaluate(() => window.__view()).then(v => ({ position: v.position, target: v.target })), placed, view, gate };
    console.log('정면', JSON.stringify(view.results?.map(r => [r.screenShare.toFixed(4), r.creativeShare.toFixed(2), r.angleDegrees.toFixed(0), r.passes])), JSON.stringify(gate));
    await page.evaluate(() => window.adProbe.clear());
  }
} catch (error) {
  result.errors.push(error.stack ?? String(error));
} finally {
  await cleanup();
  await writeFile(join(output, `map-${target}.json`), JSON.stringify(result, null, 1) + '\n');
  console.log('결과', join(output, `map-${target}.json`));
  await delay(200);
  process.exit(result.errors.some(e => !e.startsWith('console')) ? 1 : 0);
}
