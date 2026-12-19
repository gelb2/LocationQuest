// 명소 모듈을 일부러 못 불러오게 하고 서울 여섯 구역을 열어, 모든 구역에서 일반 건물이 그려지고 fallback이 module로 남는지 본다.
//   node tools/factory/mapuse/fallback-check.mjs [막을 파일 이름의 정규식(기본 seoul-landmarks)]   (사전: npm run -s build:map)
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const served = new URL('../../../../public', import.meta.url).pathname, block = new RegExp(process.argv[2] ?? 'seoul-landmarks');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer((request, response) => {
  if (request.url.startsWith('/api/')) return response.writeHead(404).end();
  const file = join(served, normalize(decodeURIComponent(request.url.split('?')[0])));
  try { const { size } = statSync(file); response.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': size }); createReadStream(file).pipe(response); } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const quit = code => browser.close().catch(() => {}).finally(() => { server.close(); process.exit(code); });
process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143));
let failed = false;
try {
  for (const region of ['namsan', 'jongno', 'gangnam', 'dongdaemun', 'hongdae', 'samseong']) {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    let blocked = 0;
    await page.route('**/*', route => { if (block.test(route.request().url())) { blocked++; route.abort(); } else route.continue(); });
    page.on('pageerror', error => console.log('ERR', region, error.message.slice(0, 120)));
    await page.goto(`http://127.0.0.1:${server.address().port}/game-map/index.html?measure=1&view=3d&city=seoul&region=${region}&light=day`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 });
    await page.waitForTimeout(6000);
    const rows = await page.evaluate(() => window.__buildings());
    const by = {};
    for (const row of rows) by[row.fallback ?? '없음'] = (by[row.fallback ?? '없음'] ?? 0) + 1;
    const kinds = {};
    for (const row of rows) kinds[row.kind] = (kinds[row.kind] ?? 0) + 1;
    console.log(region, '막은 요청', blocked, '건물 기록', rows.length, 'fallback', JSON.stringify(by), 'kind', JSON.stringify(kinds));
    await page.close();
  }
} catch (error) { console.error(error); failed = true; }
quit(failed ? 1 : 0);
