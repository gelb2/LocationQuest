// Phone-sized view with a slowed CPU. Reports load time, frame time and per-mesh triangles when the build exposes the scene.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const rate = Number(process.argv[2] ?? 4);
for (const [name, spot] of [['시장', '37.409817,127.258279'], ['청석공원', '37.413234,127.262718']]) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }), p = await c.newPage();
  const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await cdp.send('Network.enable');
  let bytes = 0; cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
  p.on('pageerror', e => console.log('ERR', e.message));
  const from = Date.now(); await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?measure=1&view=3d&name=x&spot=' + spot);
  await p.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 120000 }); const ready = Date.now() - from;
  await p.waitForTimeout(9000);
  console.log(name, '준비', ready, 'ms', (bytes / 1e6).toFixed(1), 'MB', await p.locator('.render-measure').innerText().catch(() => ''), 'heap', await p.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)) + 'MB');
  const rows = await p.evaluate(() => {
    const s = window.__scene; if (!s) return null; const out = {};
    s.traverseVisible(o => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); const k = o.name || o.material.name || ('mat ' + o.material.type.slice(4, 7) + ' #' + (o.material.color?.getHexString() ?? '') + (o.material.map ? ' map' : '')); out[k] = (out[k] ?? 0) + n; });
    return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => k + ' ' + Math.round(n / 1000) + 'k');
  });
  console.log('   한 장면:', JSON.stringify(await p.evaluate(() => window.__bench?.())));
  if (rows) console.log('   ' + rows.join(' | '));
  await c.close();
}
await b.close();
