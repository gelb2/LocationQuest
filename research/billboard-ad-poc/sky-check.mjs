// 정본: [하늘 광고 매체](../../SKY-ADS-CANON.md#하늘-광고-매체)
// 지도에 건 하늘 광고(game-map/src/ads/)를 로컬 빌드로 확인한다: 광주와 광고를 끈 서울은 광고 파일을 받지 않고,
// ads=1인 서울은 매체를 띄워 노출을 기록한다. 프레임은 재지 않는다. GPU 측정 잠금을 잡은 셸에서 실행한다.
// 사용: LQ_MAP_PORT=43951 node research/billboard-ad-poc/sky-check.mjs <결과 폴더> [노출 관찰 초]
import { createReadStream, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const output = resolve(process.argv[2] ?? '/tmp/locationquest-sky-check');
const watchSeconds = Number(process.argv[3] ?? 120);
await mkdir(output, { recursive: true });
const project = resolve(new URL('../../', import.meta.url).pathname), port = Number(process.env.LQ_MAP_PORT);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };
const server = createServer((q, r) => {
  if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(project, 'public', normalize(decodeURIComponent(q.url.split('?')[0])));
  try { const s = statSync(file); r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size }); createReadStream(file).pipe(r); }
  catch { r.writeHead(404).end(); }
}).listen(port, '127.0.0.1');
const spot = 'spot=37.551081,126.990927&name=' + encodeURIComponent('하늘 광고 확인');
const cases = [
  ['gwangju', 'measure=1&view=3d', 0],
  ['seoul-off', `city=seoul&measure=1&view=3d&${spot}&eye=213,30,-2.7,215,10,-202`, 0],
  ['seoul-ads', `city=seoul&measure=1&view=3d&ads=1&${spot}&eye=213,30,-2.7,215,10,-202`, watchSeconds],
];
const result = { observedAt: new Date().toISOString(), cases: {}, errors: [] };
let browser;
try {
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
  for (const [name, query, seconds] of cases) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await context.newPage(), adRequests = [], errors = [];
    await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    page.on('request', request => { if (/\/game-map\/(ads\/|assets\/ads-)/u.test(new URL(request.url()).pathname)) adRequests.push(new URL(request.url()).pathname); });
    page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
    const started = Date.now();
    await page.goto(`http://127.0.0.1:${port}/game-map/index.html?${query}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    const ready = Date.now() - started;
    await page.waitForTimeout(8000);
    const entry = { ready, adRequests, errors, skyAds: await page.evaluate(() => Boolean(window.__ads?.()?.sky)), flights: [], shots: [] };
    for (let second = 0; second < seconds; second++) {
      const flying = await page.evaluate(() => window.__ads?.()?.sky?.flying ?? null);
      if (flying && (!entry.flights.length || entry.flights.at(-1).token !== flying.token)) entry.flights.push({ at: second, ...flying });
      if (flying) Object.assign(entry.flights.at(-1), flying);
      // 매체마다 지나가는 중간쯤에 한 장.
      if (flying && entry.shots.length < 2 && !entry.shots.some(shot => shot.kind === flying.kind) && flying.best > 1000) {
        const file = `sky-${flying.kind}.png`;
        await page.screenshot({ path: join(output, file) });
        entry.shots.push({ kind: flying.kind, file, at: second });
      }
      await page.waitForTimeout(1000);
    }
    entry.log = await page.evaluate(() => window.__ads?.()?.sky?.log ?? null);
    entry.header = await page.evaluate(() => window.__ads?.()?.sky?.header?.source ?? null);
    result.cases[name] = entry;
    console.log(name, '광고 파일', adRequests.length, '하늘 광고', entry.skyAds, '지나감', entry.flights.length, '노출', entry.log?.length ?? 0, errors.length ? '오류 ' + errors.length : '');
    await context.close();
  }
} catch (error) {
  result.errors.push(error.stack ?? String(error));
} finally {
  await browser?.close();
  server.close(); server.closeAllConnections();
  await writeFile(join(output, 'sky-check.json'), JSON.stringify(result, null, 1) + '\n');
  console.log('결과', join(output, 'sky-check.json'));
}
