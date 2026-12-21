// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { launchBrowser } from '../browser.mjs';
import { takeSlot } from '../../game-map/tools/capture-slot.mjs';
import { plan } from './scenarios.mjs';
import { extraLoops } from './argos-loop.mjs';

const [address, out, engine, ...selection] = process.argv.slice(2);
const { origin, hostname, protocol, port } = new URL(address);
assert.ok(hostname === '127.0.0.1' && protocol === 'http:' && port && out);
assert.ok(['chrome', 'webkit'].includes(engine));
const audible = selection.includes('--audible');
const ids = selection.filter(id => id !== '--all-routes' && id !== '--audible');
const allRoutes = selection.includes('--all-routes');
const available = plan.flatMap(test => test.id === 'loop' ? [test, ...extraLoops] : [test]);
assert.ok(ids.every(id => available.some(test => test.id === id)), '알 수 없는 검사 경로');
const cases = available.filter(test => (ids.length ? ids.includes(test.id) : plan.includes(test))
  || allRoutes && test.conditions.route);
const results = cases.map(({ id, title, conditions }) => ({ id, title, conditions, status: 'pending', evidence: [], captures: [], errors: [] }));
assert.ok(results.length);
mkdirSync(out, { recursive: true });
// WebKit page.screenshot injects a <style> tag to sync animations. Keep the site's CSP and
// capture a native JPEG frame instead. A missing frame or a blocked style remains a failure.
async function nativeFrame(page) {
  const { promise, resolve } = Promise.withResolvers();
  await page.screencast.start({ size: page.viewportSize(), onFrame: ({ data }) => resolve(data) });
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('WebKit 화면 미수신')), 15000);
    });
    const bytes = await Promise.race([promise, timeout]);
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    return bytes;
  } finally {
    clearTimeout(timer);
    await page.screencast.stop();
  }
}

const log = join(out, engine + '.json');
function save() {
  writeFileSync(log + '.tmp', JSON.stringify({ engine, audible, results }, null, 2));
  renameSync(log + '.tmp', log);
}
save();
await takeSlot(console.log, { handleSignals: false });
let browser;
const stop = async code => { try { await browser?.close(); } finally { save(); process.exit(code); } };
process.once('SIGTERM', () => stop(143));
process.once('SIGINT', () => stop(130));
try {
  browser = engine === 'webkit' ? await webkit.launch({ headless: true })
    : await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--enable-automation', ...(audible ? [] : ['--mute-audio'])],
      ignoreDefaultArgs: audible ? ['--mute-audio'] : [] });
  if (engine === 'chrome') {
    const cdp = await browser.newBrowserCDPSession();
    const flags = (await cdp.send('Browser.getBrowserCommandLine')).arguments;
    await cdp.detach();
    const muted = flags.some(flag => flag.split('=')[0] === '--mute-audio');
    console.log('Chrome --mute-audio', muted);
    assert.equal(muted, !audible, 'Chrome 출력 설정 불일치');
  }
  for (const [i, { run }] of cases.entries()) {
    const row = results[i], began = Date.now();
    const { width, height } = row.conditions;
    row.status = 'running';
    save();
    console.log(engine, row.id, row.title);
    let context, page;
    const error = e => {
      if (row.status === 'passed') row.status = 'failed';
      if (row.errors.length < 25) { row.errors.push(String(e).slice(0, 700)); save(); }
    };
    const record = (step, actual) => { row.evidence.push({ step, actual }); save(); };
    const capture = async label => {
      const file = engine + '-' + row.id + '-' + label + '.jpg';
      const bytes = engine === 'webkit' ? await nativeFrame(page)
        : await page.screenshot({ type: 'jpeg', quality: 86, timeout: 15000 });
      writeFileSync(join(out, file), bytes);
      row.captures.push({ label, file, sha256: createHash('sha256').update(bytes).digest('hex') });
      save();
    };
    try {
      context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 700,
        locale: 'ko-KR', deviceScaleFactor: 1, serviceWorkers: 'block' });
      // No private profile, user cookies, production API or credentials.
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        error('외부 주소 요청 ' + url.hostname);
        return route.abort();
      });
      page = await context.newPage();
      if (row.id === 'argos' || row.id === 'gwangju')
        await page.addInitScript(() => performance.setResourceTimingBufferSize(6000));
      page.setDefaultTimeout(30000);
      page.on('pageerror', e => error(e.stack ?? e));
      page.on('crash', () => error('브라우저 중단'));
      page.on('response', r => {
        const url = new URL(r.url());
        if (r.status() >= 400) error(r.status() + ' ' + url.pathname);
      });
      page.on('console', m => {
        if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION|WebGL: INVALID|context lost|셰이더 링크 오류|not big enough/i.test(m.text())) error(m.text());
      });
      const start = async path => {
        const url = new URL(path, origin);
        assert.equal(url.origin, origin);
        const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
        assert.ok(response?.ok(), path);
        assert.equal(new URL(page.url()).origin, origin);
      };
      await run({ start, page, record, capture });
      assert.ok(row.evidence.length && row.captures.length);
    } catch (e) {
      error(e.stack ?? e);
      if (page && !page.isClosed()) await capture('failure').catch(error);
    } finally {
      await context?.close().catch(error);
      row.wallMs = Date.now() - began;
      row.status = row.errors.length ? 'failed' : 'passed';
      console.log(row.status, row.wallMs + 'ms', row.errors.slice(0, 2).map(e => e.slice(0, 170)));
      save();
    }
  }
} finally { await browser?.close(); save(); }
if (results.some(r => r.status !== 'passed' || r.errors.length)) process.exitCode = 1;
