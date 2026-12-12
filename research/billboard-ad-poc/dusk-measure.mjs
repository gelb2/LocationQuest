// 정본: [하늘 광고와 서울 광고 메쉬 기록](../../records/BILLBOARD-ADS-AERIAL-20261212.md#dusksortie-객체-도입)
// 서울 남산 지도에 DuskSortie 비행선·수송기를 DuskSortie 비행 계산으로 선회시키고, 광고판·플래카드의 노출과 프레임·드로우콜을 잰다.
// DuskSortie 저장소는 읽기만 한다(파일을 그대로 내려준다). 실제 휴대폰은 쓰지 않는다.
// 사용: LQ_PORT=43950 LQ_MAP_PORT=43951 DUSK_ROOT=<DuskSortie 저장소> node research/billboard-ad-poc/dusk-measure.mjs <결과 폴더> [CPU 감속 배율]
import { createReadStream, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const [outArg, rateArg] = process.argv.slice(2);
const output = resolve(outArg ?? '/tmp/locationquest-dusk-aerial');
await mkdir(output, { recursive: true });
const rate = Number(rateArg ?? 4);
const project = resolve(new URL('../../', import.meta.url).pathname);
const dusk = resolve(process.env.DUSK_ROOT ?? '/Users/sokol/Git/ProjectGameDev-Hub/DuskSortie', 'prototypes/dusk-patrol');
const mapPort = Number(process.env.LQ_MAP_PORT), assetPort = Number(process.env.LQ_PORT);
if (!mapPort || !assetPort) throw new Error('LQ_PORT와 LQ_MAP_PORT가 필요합니다');
const spot = '37.551081,126.990927';
const airshipMs = Number(process.env.AD_AIRSHIP_MS ?? 160000), transportMs = Number(process.env.AD_TRANSPORT_MS ?? 90000);

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const mapServer = createServer((q, r) => {
  if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(project, 'public', normalize(decodeURIComponent(q.url.split('?')[0])));
  try {
    const s = statSync(file);
    r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size });
    createReadStream(file).pipe(r);
  } catch { r.writeHead(404).end(); }
}).listen(mapPort, '127.0.0.1');
// 시험 코드와 three, DuskSortie 파일(읽기 전용 경로 몇 개만).
const allowed = new Set(['game/flight.js', 'gfx/shared.js', 'gfx/parts.js', 'gfx/targets.js', 'gfx/targets-air.js']);
const assetServer = createServer(async (q, r) => {
  const path = new URL(q.url, 'http://x').pathname;
  const file = path.startsWith('/dusk/') && allowed.has(path.slice(6)) ? join(dusk, path.slice(6))
    : { '/map-probe.js': join(project, 'research/billboard-ad-poc/map-probe.js'), '/dusk-probe.js': join(project, 'research/billboard-ad-poc/dusk-probe.js'),
      '/three.module.js': join(project, 'node_modules/three/build/three.module.js'), '/three.core.js': join(project, 'node_modules/three/build/three.core.js') }[path];
  if (!file) return r.writeHead(404).end();
  r.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Content-Type': 'text/javascript; charset=utf-8' }).end(await readFile(file));
}).listen(assetPort, '127.0.0.1');

const result = { observedAt: new Date().toISOString(), target: 'mac-browser', cpuThrottle: rate, spot, airshipMs, transportMs, errors: [] };
let browser;
async function cleanup() {
  try { await browser?.close(); } catch (error) { result.errors.push('정리 ' + error.message); }
  for (const server of [mapServer, assetServer]) { server.close(); server.closeAllConnections(); }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { result.errors.push('중단 ' + signal); cleanup().finally(() => process.exit(1)); });

try {
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  if (rate > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
  result.browser = browser.version();
  page.on('pageerror', error => result.errors.push('page ' + error.message.slice(0, 300)));
  const origin = `http://127.0.0.1:${assetPort}`;
  const viewpoints = [['overlook', `spot=${spot}&eye=213,30,-2.7,215,10,-202`], ['shelter', `spot=${spot}`]].filter(([label]) => !process.env.AD_VIEWS || process.env.AD_VIEWS.split(',').includes(label));
  result.viewpoints = {};
  for (const [label, query] of viewpoints) {
    const vp = result.viewpoints[label] = { runs: [] };
    await page.goto(`http://127.0.0.1:${mapPort}/game-map/index.html?city=seoul&measure=1&view=3d&name=${encodeURIComponent('하늘 광고 시험')}&${query}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    await page.waitForTimeout(Number(process.env.AD_SETTLE ?? 15000));
    vp.loaded = await page.evaluate(async o => { window.dusk = await import(o + '/dusk-probe.js'); return window.dusk.loadDusk(o + '/dusk'); }, origin);
    result.budget ??= await page.evaluate(() => window.dusk.budget());
    const caption = () => page.evaluate(() => document.querySelector('.render-measure')?.textContent ?? '');
    // 첫 판: 없음·비행선·수송기. 둘째 판(AD_PLAN=layouts): 수송기 경기장형 길과 비행선 판 배치 네 가지.
    const plan = process.env.AD_PLAN === 'layouts'
      ? [['transport', 'transport', transportMs], ...['full', 'ratio', 'pair', 'filler'].map(layout => ['airship-' + layout, 'airship', Number(process.env.AD_LAYOUT_MS ?? 34000), layout])]
      : [['none', null, 0], ['airship', 'airship', airshipMs], ['transport', 'transport', transportMs]];
    for (const [name, kind, ms, layout] of plan.filter(([name]) => !process.env.AD_CONDITIONS || process.env.AD_CONDITIONS.split(',').includes(name))) {
      const running = page.evaluate(async ([k, d, l]) => {
        const flying = k ? window.dusk.fly(k, d, { layout: l }) : null;
        // 기체가 화면을 지나는 동안의 프레임을 잡도록 첫 지나감 무렵부터 잰다.
        if (k) await new Promise(r => setTimeout(r, 4000));
        const measured = await window.dusk.frames(600, { viewEvery: Infinity });
        return { measured, exposure: flying ? await flying : null };
      }, [kind, ms, layout]);
      // 둘째 판은 매체가 화면 가운데쯤일 때 한 장씩 남긴다.
      if (process.env.AD_PLAN === 'layouts' && label === 'overlook') {
        await page.waitForTimeout(kind === 'airship' ? 9000 : 9500);
        await page.screenshot({ path: join(output, `dusk-${name}.png`) });
      }
      const run = await running;
      run.caption = await caption();
      vp.runs.push({ name, ...run });
      const passes = run.exposure?.passes ?? [];
      console.log(label, name, 'p95', run.measured.p95.toFixed(1), run.caption.split('·').slice(-3).join('·'),
        run.exposure ? `띄움 ${run.exposure.launched} 지나감 ${passes.length} 노출 ${passes.filter(p => p.impression !== null).length}` : '');
    }
    if (label === 'overlook' && process.env.AD_PLAN !== 'layouts') {
      // 화면 한가운데를 지날 때 한 장씩: 비행선은 띄운 뒤 약 6초, 수송기 플래카드는 약 4초.
      for (const [kind, wait, file] of [['airship', 9000, 'dusk-airship.png'], ['transport', 7000, 'dusk-transport.png']]) {
        await page.evaluate(k => { window.dusk.fly(k, 20000); }, kind);
        await page.waitForTimeout(wait);
        await page.screenshot({ path: join(output, file) });
        await page.waitForTimeout(20000 - wait + 1000);
      }
    }
  }
} catch (error) {
  result.errors.push(error.stack ?? String(error));
} finally {
  await cleanup();
  await writeFile(join(output, 'dusk-mac.json'), JSON.stringify(result, null, 1) + '\n');
  console.log('결과', join(output, 'dusk-mac.json'));
  process.exit(result.errors.length ? 1 : 0);
}
