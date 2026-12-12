// Taps that used to be lost: a login sent before the scripts arrive, and a button on the city map that moved away when pressed.
import assert from 'node:assert/strict';
import { newSiteContext, launchBrowser } from './browser.mjs';

const origin = process.argv[2];
const browser = await launchBrowser({ headless: true });
try {
  const context = await newSiteContext(browser, origin, { hasTouch: true }), page = await context.newPage();
  let scripts;
  const held = new Promise(resolve => { scripts = resolve; });
  await page.route('**/_next/static/**/*.js', async route => { await held; await route.continue(); });
  // The sign-in form moved from /account to /login on 2026-12-07; /account links to it.
  await page.goto(origin + '/login', { waitUntil: 'commit' });
  const form = page.locator('form').filter({ has: page.getByRole('button', { name: '로그인', exact: true }) });
  await form.getByLabel('닉네임').fill('시험');
  await form.getByLabel('비밀번호').fill('not-in-the-address');
  await form.getByRole('button').click();
  const sent = page.waitForRequest('**/api/session/login');
  scripts();
  assert.equal((await sent).postDataJSON().password, 'not-in-the-address');
  assert.equal(page.url(), origin + '/login');

  await context.request.post(origin + '/api/local-session', { headers: { Origin: origin, Authorization: 'Bearer ' + process.env.LOCATIONQUEST_TEST_SECRET } });
  await page.goto(origin + '/places/report', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '지도에서 고르기' }).tap();
  await page.getByRole('button', { name: '초월' }).tap({ timeout: 4_000 });
  await page.getByText('지도를 끌어 입구를 노란 표시에 맞추세요.').waitFor();
  console.log('Chrome 스크립트가 오기 전에 누른 로그인이 주소에 비밀번호를 남기지 않고 전송되고, 시 지도의 지역 버튼이 눌립니다.');
} finally {
  await browser.close();
}
