// 촬영대를 여는 공통 코드. 게임 폴더를 그대로 내주는 개발 서버와 설치된 크롬을 쓴다.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url);
export async function openBench() {
  const { createServer } = await import(require.resolve('vite').replace(/index\.cjs$/, 'dist/node/index.js')).catch(() => import('vite'));
  const server = await createServer({ root: join(here, '../..'), configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 0, watch: null, hmr: false, fs: { allow: [join(here, '../../..')] } }, optimizeDeps: { include: ['three'] }, cacheDir: join(process.env.LQ_UNIT_CACHE ?? '/tmp', 'vite') });
  await server.listen();
  let browser;
  async function close() {
    try { await browser?.close(); } finally { await server.close(); }
  }
  try {
    const { chromium } = require('playwright-core');
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } }), errors = [];
    page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 600)));
    await page.goto(`${server.resolvedUrls.local[0]}tools/unit-factory/bench/index.html`);
    await page.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => { throw new Error('촬영대가 열리지 않았다: ' + errors.join('\n')); });
    return { page, errors, save: (url, path) => writeFileSync(path, Buffer.from(url.split(',')[1], 'base64')), close };
  } catch (error) {
    await close();
    throw error;
  }
}
