// Signing out drops the unsaved operator input this tab kept, and nothing else the tab stored. OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본
// Run against the local app of check-web.py, reached as https://preview.example, with a program anyone may join:
//   node verification/check-sign-out.mjs <app port> <open program ID>
import assert from 'node:assert/strict';
import http from 'node:http';
import { newSiteContext, launchBrowser } from './browser.mjs';

const [port, program] = process.argv.slice(2), origin = 'https://preview.example';
const browser = await launchBrowser({ headless: true });
try {
  const context = await newSiteContext(browser, origin, { viewport: { width: 390, height: 844 } });
  await context.route(origin + '/**', async route => {
    const request = route.request(), url = new URL(request.url()), headers = { ...await request.allHeaders(), host: 'preview.example' };
    for (const key of Object.keys(headers)) if (key.startsWith(':') || key === 'accept-encoding') delete headers[key];
    const reply = await new Promise((resolve, reject) => {
      const sent = http.request({ host: '127.0.0.1', port: Number(port), path: url.pathname + url.search, method: request.method(), headers }, response => {
        const parts = [];
        response.on('data', part => parts.push(part));
        response.on('end', () => resolve({ response, body: Buffer.concat(parts) }));
      });
      sent.on('error', reject);
      const body = request.postDataBuffer();
      if (body) sent.write(body);
      sent.end();
    });
    const replyHeaders = {};
    for (const [key, value] of Object.entries(reply.response.headers)) if (key !== 'transfer-encoding') replyHeaders[key] = Array.isArray(value) ? value.join('\n') : value;
    // Chromium does not route the request a fulfilled redirect leads to, so the page follows it as a new request instead.
    const { statusCode } = reply.response, location = replyHeaders.location;
    if (statusCode >= 300 && statusCode < 400 && location) {
      const kept = Object.fromEntries(Object.entries(replyHeaders).filter(([key]) => key === 'set-cookie'));
      await route.fulfill({ status: 200, headers: { ...kept, 'content-type': 'text/html; charset=utf-8' },
        body: `<!doctype html><meta http-equiv="refresh" content="0;url=${new URL(location, origin).pathname}">` });
      return;
    }
    await route.fulfill({ status: statusCode, headers: replyHeaders, body: reply.body });
  });
  const page = await context.newPage();
  await page.goto(origin + '/account');
  const nickname = '로그아웃' + String(Date.now()).slice(-6);
  const statuses = await page.evaluate(async ({ program, nickname }) => {
    const post = (path, body) => fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(response => response.status);
    return [await post('/api/programs/' + program + '/join', {}), await post('/api/session/nickname', { nickname, password: 'sign-out-check-12' })];
  }, { program, nickname });
  assert.deepEqual(statuses, [200, 201]);
  await page.goto(origin + '/account');
  await page.getByRole('heading', { level: 1, name: nickname }).waitFor();
  // Two kept inputs, as the draft editor and the place form leave them, and one value that is not a kept input.
  await page.evaluate(() => {
    sessionStorage.setItem('lq-kept:abcdef0123456789:draft:00000000-0000-4000-8000-000000000001:3', JSON.stringify({ savedAt: Date.now(), value: { title: '저장 못 한 제목' } }));
    sessionStorage.setItem('lq-kept:abcdef0123456789:place:new:0', JSON.stringify({ savedAt: Date.now(), value: { name: '저장 못 한 장소' } }));
    sessionStorage.setItem('lq-other', 'stays');
  });
  // The record page's own button; the header carries another since the 2026-12-07 sign-up screens.
  await page.locator('#main').getByRole('button', { name: '로그아웃', exact: true }).click();
  await page.waitForURL(origin + '/');
  const left = await page.evaluate(() => Object.keys(sessionStorage));
  assert.ok(left.includes('lq-other') && !left.some(key => key.startsWith('lq-kept:')), left.join(', '));
  await page.goto(origin + '/account');
  assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), '내 기록');
  console.log('로그아웃을 누르면 그 탭의 보존 입력 2개가 지워지고 다른 값 1개는 남으며, 내 기록이 로그인 전 화면으로 돌아갑니다.');
} finally {
  await browser.close();
}
