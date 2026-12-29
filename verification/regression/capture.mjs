// 정본 [프레임](../../design/RENDERING-STRATEGY-CANON.md) · [검사 브라우저](../../INFRASTRUCTURE-MIGRATION-CANON.md#검사-브라우저)
import { devices, webkit } from 'playwright-core';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { directoryRoot, eventFile } from '../../scripts/seoul-directory.mjs';
import { holdGpu } from '../cheat/gpu-lock.mjs';
import { launchGameChrome } from '../cheat/chrome.mjs';
import { serve } from './server.mjs';
import { play } from './gameplay.mjs';
import { fixedMap } from './poses.mjs';
import { watchOpening } from './transition.mjs';

const profiles = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false, deviceScaleFactor: 1 },
  phone: { ...devices['iPhone 15 landscape'], viewport: { width: 844, height: 390 } },
  tablet: { ...devices['iPad Pro 11 landscape'], viewport: { width: 1194, height: 834 } },
};
function sample(n) {
  const scene = window.__scene, prior = scene?.onBeforeRender;
  let submitted = false, lastFrame, lastDraw, draws = 0;
  const from = window.__view?.(), raf = [], rendered = [], begin = performance.now();
  function seen(...args) {
    submitted = true;
    return prior.apply(this, args);
  }
  if (typeof prior === 'function') scene.onBeforeRender = seen;
  return new Promise(resolve => {
    let id;
    const limit = setTimeout(end, 15000);
    function end() {
      clearTimeout(limit);
      cancelAnimationFrame(id);
      const intact = scene && scene === window.__scene && scene.onBeforeRender === seen;
      if (scene?.onBeforeRender === seen) scene.onBeforeRender = prior;
      resolve({ raf, rendered, draws, intact: !!intact, from, to: window.__view?.(), hidden: document.hidden,
        time: performance.now() - begin, caption: document.querySelector('.render-measure')?.textContent });
    }
    function tick(at) {
      if (lastFrame !== undefined) raf.push(at - lastFrame);
      lastFrame = at;
      // 한 브라우저 프레임에 반사와 본 화면 등 여러 번 그려도 한 번만 센다.
      if (submitted) {
        if (lastDraw !== undefined) rendered.push(at - lastDraw);
        lastDraw = at;
        submitted = false;
        draws++;
      }
      if (raf.length < n) id = requestAnimationFrame(tick);
      else end();
    }
    id = requestAnimationFrame(tick);
  });
}
export async function capture(folder, output, engine, profile) {
  if (!['chrome', 'webkit'].includes(engine) || !Object.hasOwn(profiles, profile)) throw Error('chrome|webkit desktop|phone|tablet');
  const commit = (await readFile(join(folder, 'commit'), 'utf8')).trim();
  if (!/^[a-f0-9]{40}$/.test(commit)) throw Error('빌드 판본을 확인하세요.');
  await mkdir(dirname(resolve(output)), { recursive: true });
  await mkdir(output);
  const report = { commit, engine, profile, started: new Date().toISOString(), frames: {}, errors: [], pictures: [] };
  const release = await holdGpu('LocationQuest-regression-' + profile);
  let server, browser, page, limit;
  try {
    server = await serve(folder, { events: join(directoryRoot(), eventFile) });
    browser = engine === 'chrome' ? await launchGameChrome({ audible: false, report }) : await webkit.launch({ headless: true });
    limit = setTimeout(() => { report.errors.push('시간 초과'); void browser.close(); }, 240000);
    const { defaultBrowserType, ...profileSettings } = profiles[profile];
    report.version = browser.version();
    const context = await browser.newContext({ ...profileSettings, locale: 'ko-KR', serviceWorkers: 'block' });
    const origin = server.origin;
    report.opened = new Date().toISOString();
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
      report.errors.push('외부 요청 차단 ' + url.hostname);
      return route.abort();
    });
    page = await context.newPage();
    const error = value => { if (report.errors.length < 25) report.errors.push(String(value).slice(0, 500)); };
    page.on('pageerror', error);
    page.on('crash', () => error('브라우저 페이지 종료'));
    page.on('console', message => {
      if (message.type() === 'error' && /WebGL|shader|GLSL|THREE\./i.test(message.text())) error(message.text());
    });
    await page.addInitScript(watchOpening);
    await page.addInitScript(() => {
      window.__regressionLost = 0;
      document.addEventListener('webglcontextlost', () => window.__regressionLost++, true);
    });
    async function checkpoint(name) {
      if (!report.screen) report.screen = await page.evaluate(() => ({
        width: innerWidth, height: innerHeight, ratio: devicePixelRatio, touch: navigator.maxTouchPoints,
      }));
      const span = ['explore', 'battle'].includes(name) ? 180 : 12;
      report.frames[name] = await page.evaluate(sample, span);
      await page.screenshot({ path: join(output, name + '.png'), timeout: 12000 });
      report.pictures.push(name);
      console.log(commit.slice(0, 9), engine, profile, name, report.frames[name].draws);
    }
    report.game = await play(page, { origin, checkpoint, touch: profileSettings.hasTouch });
    if (report.game.stoppedAt) await page.screenshot({ path: join(output, 'failure.png'), timeout: 5000 }).catch(error);
    if (!report.game.stoppedAt) {
      report.fixed = {};
      await fixedMap(page, report.game.touch, checkpoint, report.fixed);
    }
    report.activity = await page.evaluate(() => ({ lost: window.__regressionLost,
      marks: performance.getEntriesByType('mark').filter(m => /준비|오프닝|전투|첫 그림/.test(m.name)).slice(-80).map(m => [m.name, m.startTime]) }));
    if (report.activity.lost) error('WebGL 컨텍스트 손실');
    const bad = server.requests.filter(r => r.status >= 400);
    report.network = { requests: server.requests.length, bytes: server.requests.reduce((n, r) => n + r.bytes, 0), bad: bad.slice(0, 25) };
    if (bad.length) error('필요한 파일 응답 실패');
  } catch (error) {
    report.errors.push(String(error).slice(0, 800));
  } finally {
    clearTimeout(limit);
    try { await browser?.close(); } finally { try { await server?.close(); } finally { release(); } }
    report.finished = new Date().toISOString();
    report.passed = !report.errors.length && !!report.game && !report.game.stoppedAt &&
      report.game.assertions.length > 0 && report.game.assertions.every(a => a.ok);
    await writeFile(join(output, 'capture.json'), JSON.stringify(report, null, 2) + '\n');
  }
  console.log(profile, report.passed ? '동작 통과' : '확인 필요', report.errors, report.game?.assertions.filter(a => !a.ok).map(a => a.name));
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await capture(...process.argv.slice(2));
  if (!result.passed) process.exitCode = 1;
  await new Promise(resolve => setTimeout(resolve, 1000));
}
