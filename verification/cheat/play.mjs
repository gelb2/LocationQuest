// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { launchGameChrome } from './chrome.mjs';
import { takeSlot } from '../../game-map/tools/capture-slot.mjs';
import { nativeFrame } from './native-frame.mjs';
import { countNotice } from './notices.mjs';
import { plan } from './scenarios.mjs';
import { extraLoops } from './argos-loop.mjs';
import { judgeMemory, routeMemory } from './route-memory.mjs';
import { macMonitor } from '../web-instruments/system.mjs';
import { skipOpening } from '../skip-opening.mjs';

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
const results = cases.map(({ id, title, conditions }) => ({ id, title, conditions, status: 'pending', evidence: [], captures: [], errors: [], notices: {} }));
assert.ok(results.length);
mkdirSync(out, { recursive: true });
const log = join(out, engine + '.json');
const report = { engine, audible, results };
function save() {
  writeFileSync(log + '.tmp', JSON.stringify(report, null, 2));
  renameSync(log + '.tmp', log);
}
save();
await takeSlot(console.log, { handleSignals: false });
let browser;
const stop = async code => {
  const active = results.find(r => r.status === 'running');
  if (active) {
    active.status = 'failed';
    active.errors.push('검사 중단 ' + code);
  }
  try { await browser?.close(); } finally { save(); process.exit(code); }
};
process.once('SIGTERM', () => stop(143));
process.once('SIGINT', () => stop(130));
try {
  const monitor = cases.some(c => c.conditions.route) ? await macMonitor(engine).catch(() => null) : null;
  browser = engine === 'webkit' ? await webkit.launch({ headless: true })
    : await launchGameChrome({ audible, report });
  for (const [i, { run }] of cases.entries()) {
    const row = results[i], began = Date.now();
    const { width, height, touch = width < 700 } = row.conditions;
    row.status = 'running';
    save();
    console.log(engine, row.id, row.title);
    let context, page, memory, memorySamples, firstShaderError;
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
      context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: Boolean(row.conditions.touch),
        locale: 'ko-KR', deviceScaleFactor: 1, serviceWorkers: 'block' });
      // No private profile, user cookies, production API or credentials.
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        error('외부 주소 요청 ' + url.hostname);
        return route.abort();
      });
      page = await context.newPage();
      await page.addInitScript(skipOpening);
      if (['argos', 'gwangju', 'return'].includes(row.id))
        await page.addInitScript(() => performance.setResourceTimingBufferSize(6000));
      page.setDefaultTimeout(30000);
      // 크기 관찰자의 알림은 남은 알림을 다음 장에 넘긴다는 뜻이고, 화면은 멈추지 않는다. WebKit은 이 알림을 stack이 빈 예외로 준다.
      page.on('pageerror', e => { if (countNotice(row.notices, e.message)) save(); else error((e.name + ': ' + e.message + '\n' + (e.stack ?? '')).trim() + ' ' + page.url()); });
      page.on('crash', () => error('브라우저 중단'));
      page.on('response', r => {
        const url = new URL(r.url());
        if (r.status() >= 400) error(r.status() + ' ' + url.pathname);
      });
      page.on('console', m => {
        const text = m.text();
        if (!firstShaderError && text.includes('지도 3D 재질을 컴파일할 수 없습니다.')) {
          const cause = m.args()[0]?.evaluate(value => typeof value?.cause === 'string' ? value.cause : undefined);
          firstShaderError = (cause ?? Promise.resolve()).catch(() => undefined).then(cause => {
            row.firstShaderError = { message: text.split('\n')[0], cause };
            save();
          });
        }
        if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION|WebGL: INVALID|context lost|셰이더 링크 오류|not big enough/i.test(text)) error(text || '빈 콘솔 오류 ' + JSON.stringify(m.location()));
      });
      const start = async path => {
        const url = new URL(path, origin);
        assert.equal(url.origin, origin);
        const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
        assert.ok(response?.ok(), path);
        assert.equal(new URL(page.url()).origin, origin);
      };
      if (monitor && row.conditions.route) {
        row.memoryFile = engine + '-' + row.id + '-memory.ndjson';
        const path = join(out, row.memoryFile);
        writeFileSync(path, '', { flag: 'wx' });
        memorySamples = [];
        memory = routeMemory(monitor, sample => {
          memorySamples.push({ game: sample.game && { driven: sample.game.driven }, pids: sample.pids });
          appendFileSync(path, JSON.stringify(sample) + '\n');
        });
        memory.start();
        save();
      }
      await run({ start, page, record, capture, position: memory?.position });
      assert.ok(row.evidence.length && row.captures.length);
    } catch (e) {
      error(e.stack ?? e);
      if (page && !page.isClosed()) await capture('failure').catch(error);
    } finally {
      await memory?.stop().catch(error);
      if (memorySamples && !row.errors.length) {
        row.memory = judgeMemory(memorySamples);
        row.memory.problems.forEach(problem => error(problem));
      }
      await firstShaderError?.catch(error);
      await context?.close().catch(error);
      row.wallMs = Date.now() - began;
      row.status = row.errors.length ? 'failed' : 'passed';
      console.log(row.status, row.wallMs + 'ms', row.errors.slice(0, 2).map(e => e.slice(0, 170)), row.notices);
      save();
    }
  }
} finally { await browser?.close(); save(); }
if (results.some(r => r.status !== 'passed' || r.errors.length)) process.exitCode = 1;
