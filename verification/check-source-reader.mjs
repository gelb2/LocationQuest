// 정본: [원문 안내 화면](../design/UI-CANON.md#원문-안내-화면)
// 웹에서 실제 안내창을 연다. 앱에 전달한 자리와 단추를 대조하되 외부 브라우저와 공유창은 실행하지 않는다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { holdGpu } from './cheat/gpu-lock.mjs';

const assets = new Map(['reader.mjs', 'history.mjs', 'reader.css'].map(name =>
  ['/source-reader/' + name, readFileSync(new URL('../public/source-reader/' + name, import.meta.url))]));
const url = 'https://tauri.localhost/';
const item = { id: 'test', district: 'mapo', origin: 'https://example.org', original: 'https://example.org/info',
  details: ['서울특별시 마포구', '토요일과 일요일에 문을 엽니다.'] };

async function run(engine, page, width, height, lang) {
  const calls = [], label = [engine, width, height, lang].join(' ');
  await page.route('**/*', route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><button id="pin">원문 안내</button>' });
    if (assets.has(path)) return route.fulfill({ body: assets.get(path),
      contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript' });
    if (path !== '/__source-reader') return route.abort();
    const action = JSON.parse(req.postData());
    calls.push(action);
    return route.fulfill({ json: { ok: true, loading: false } });
  });
  await page.goto(url);
  await page.evaluate(async data => {
    const reader = await import('/source-reader/reader.mjs');
    const button = document.getElementById('pin');
    button.onclick = () => reader.showSource(data, button);
  }, { ...item, lang, title: '서울의 공원 안내 '.repeat(10) });
  await page.locator('#pin').click();
  await page.waitForFunction(() => document.querySelector('link[href="/source-reader/reader.css"]')?.sheet != null);
  await page.locator('.source-primary').click();
  await page.locator('.source-nav:visible').waitFor();
  await page.waitForFunction(() => !document.querySelector('.source-status').textContent);
  const bounds = await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = selector => document.querySelector('.lq-source-reader ' + selector).getBoundingClientRect().toJSON();
    return { hidden: !rect('.source-details').height, body: rect('section'), preview: rect('.source-preview'),
      header: rect('header'), footer: rect('footer') };
  });
  const { hidden, preview, body, header, footer } = bounds;
  assert(hidden, label);
  assert(preview.width > 12 && preview.height > 12, label);
  const frame = calls.filter(c => c.op === 'frame' || c.op === 'open').at(-1).frame;
  const [x, y, w, h] = frame;
  assert(x >= body.left - 1 && x + w <= body.right + 1 && y >= header.bottom - 1 && y + h <= footer.top + 1, label);
  assert(Math.abs(preview.height - body.height) < 1 && Math.abs(h - preview.height) < 1, JSON.stringify({ label, frame, bounds }));
  for (const [selector, op] of [['.source-nav .source-external', 'external'], ['.source-share', 'share'], ['.source-dismiss', 'close']]) {
    await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/__source-reader') && JSON.parse(r.request().postData()).op === op),
      page.locator(selector).click(),
    ]);
  }
  await page.waitForFunction(() => document.activeElement?.id === 'pin');
  const seen = calls.map(c => c.op).filter(op => !['state', 'frame'].includes(op));
  assert.deepEqual(seen, ['open', 'external', 'share', 'close'], label);
  assert.equal(new Set(calls.map(c => c.token)).size, 1, label);
  console.log(label, '통과');
}

const free = await holdGpu('LocationQuest-reader');
try {
  for (const engine of ['webkit', 'chrome']) {
    const browser = engine === 'webkit' ? await webkit.launch() : await launchBrowser();
    try {
      for (const [width, height] of [[844, 390], [1366, 1024]]) {
        for (const lang of ['ko', 'en', 'ja', 'de']) {
          const page = await browser.newPage({ viewport: { width, height }, hasTouch: true,
            userAgent: 'Mozilla/5.0 (' + (width < 900 ? 'iPhone' : 'iPad') + ') AppleWebKit/605.1.15' });
          page.setDefaultTimeout(6000);
          try { await run(engine, page, width, height, lang); }
          finally { await page.close(); }
        }
      }
    } finally { await browser.close(); }
  }
} finally { free(); }
