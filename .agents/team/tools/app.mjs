import http from 'node:http';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
export async function open({ width = 390, height = 844, scale = 2, geo = { latitude: 37.4108, longitude: 127.2582, accuracy: 6 } } = {}) {
  const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  // Close Chrome on a failure, Ctrl-C or SIGTERM too: a killed Chrome leaves its code-sign clone folder behind.
  const quit = (code, error) => { if (error) console.error(error); browser.close().catch(() => {}).finally(() => process.exit(code)); };
  process.once('SIGINT', () => quit(130)); process.once('SIGTERM', () => quit(143)); process.once('uncaughtException', error => quit(1, error));
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, geolocation: geo, permissions: ['geolocation', 'camera'] });
  await context.route('https://preview.example/**', async route => {
    const q = route.request(), u = new URL(q.url()), headers = { ...await q.allHeaders(), host: 'preview.example' };
    for (const k of Object.keys(headers)) if (k.startsWith(':')) delete headers[k];
    delete headers['accept-encoding'];
    try {
      const r = await new Promise((ok, no) => { const x = http.request({ host: '127.0.0.1', port: Number(process.env.LQ_PORT), path: u.pathname + u.search, method: q.method(), headers }, s => { const d = []; s.on('data', v => d.push(v)); s.on('end', () => ok({ s, body: Buffer.concat(d) })); }); x.on('error', no); const p = q.postDataBuffer(); if (p) x.write(p); x.end(); });
      const h = {}; for (const [k, v] of Object.entries(r.s.headers)) if (k !== 'transfer-encoding') h[k] = Array.isArray(v) ? v.join('\n') : v;
      await route.fulfill({ status: r.s.statusCode, headers: h, body: r.body });
    } catch { await route.abort().catch(() => {}); }
  });
  const page = await context.newPage(), shots = [];
  page.on('pageerror', e => console.log('ERR', e.message)); page.on('console', m => m.type() === 'error' && console.log('CON', m.text().slice(0, 250)));
  const shot = async (name, full) => { await page.waitForTimeout(700); console.log(name, page.url().slice(23, 50), '넘침', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), '높이', await page.evaluate(() => document.documentElement.scrollHeight)); shots.push(await page.screenshot({ fullPage: !!full })); };
  async function sheet(out, cols = 4, tall = 1000) {
    const t = await Promise.all(shots.map(s => sharp(s).resize({ height: tall, width: Math.round(tall * width / height), fit: 'cover', position: 'top' }).toBuffer())), w = Math.round(tall * width / height);
    await sharp({ create: { width: (w + 12) * cols, height: (tall + 12) * Math.ceil(t.length / cols), channels: 3, background: '#888' } }).composite(t.map((input, i) => ({ input, left: i % cols * (w + 12), top: Math.floor(i / cols) * (tall + 12) }))).jpeg({ quality: 86 }).toFile(out);
  }
  return { browser, context, page, shot, sheet };
}
