import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newSiteContext, launchBrowser } from './browser.mjs';

const { LOCATIONQUEST_TEST_ORIGIN: origin, LOCATIONQUEST_TEST_SECRET: secret, LOCATIONQUEST_TEST_RUN: run,
  LOCATIONQUEST_TEST_DB_LOG: dbLog, LOCATIONQUEST_TEST_PHASE: phase,
  LOCATIONQUEST_TEST_ISSUE: issue } = process.env;
if (!origin || !secret || !run || !dbLog) throw new Error('Disposable web test inputs are required.');

const browser = await launchBrowser({
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
try {
  const context = await newSiteContext(browser, origin, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const session = await context.request.post(origin + '/api/local-session', {
    headers: { Origin: origin, Authorization: 'Bearer ' + secret },
  });
  assert.equal(session.status(), 200);
  const page = await context.newPage();
  const errors = [];
  const external = [];
  page.on('request', request => {
    if (/^https?:/u.test(request.url()) && new URL(request.url()).origin !== origin) external.push(request.url());
  });
  page.on('pageerror', error => errors.push(error.message));
  if (phase === 'next') {
    await page.goto(origin + '/quests/' + issue);
    await page.getByText('+10점').waitFor();
    await page.getByText('기한 내 사진 접수').waitFor();
    await page.getByText('미션 성공', { exact: true }).waitFor();
    await page.getByRole('link', { name: '다음 미션 보기' }).click();
    await page.getByText('시장 입구 표지판 전체를 찍으세요.').waitFor();
    assert.equal(await page.locator('time').count(), 0);
    await page.getByRole('button', { name: '미션 수락' }).click();
    await page.waitForURL(/\/quests\/[^/]+$/u);
    await page.getByText('시장 입구 표지판 전체를 찍으세요.').waitFor();
    await page.locator('time').waitFor();
    console.log('Chrome 보상 재조회에서 다음 미션 제안·명시적 수락·타이머 전환 확인.');
  } else if (phase === 'expiry') {
    const expirations = [];
    page.on('request', request => {
      if (request.url().endsWith('/expire')) expirations.push(request.method());
    });
    await page.goto(origin + '/quests/' + issue);
    await page.getByText('시간 초과', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: '카메라 열기' }).count(), 0);
    assert.equal(await page.getByText('기한 내 사진 접수').count(), 0);
    assert.deepEqual(expirations, ['POST']);
    console.log('Chrome 마감 도달 후 만료 확인 요청 1건, 촬영 버튼 종료 확인.');
  } else {
    await page.goto(origin + '/runs/' + run, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: '미션 열기' }).click();
    await page.waitForURL('**/quests/**');
    await page.waitForLoadState('networkidle');

    const timer = page.locator('time');
    await timer.waitFor();
    const first = await timer.textContent();
    const requests = [];
    page.on('request', request => {
      if (['fetch', 'xhr', 'document'].includes(request.resourceType())) requests.push(new URL(request.url()).pathname);
    });
    const dbBefore = readFileSync(dbLog).length;
    await page.waitForFunction(previous => document.querySelector('time')?.textContent !== previous, first);
    await page.waitForFunction(previous => {
      const seconds = text => text.split(':').reduce((total, value) => total * 60 + Number(value), 0);
      const current = document.querySelector('time')?.textContent;
      return current && seconds(previous) - seconds(current) >= 4;
    }, first);
    assert.deepEqual(requests, []);
    const statements = readFileSync(dbLog).subarray(dbBefore).toString()
      .split('\n').filter(line => line.startsWith('[locationquest-web]'));
    assert.deepEqual(statements, []);
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    console.log('390px Chrome 진행 중 미션과 타이머 4초 관측. 브라우저 API·문서 요청과 PostgreSQL 문장 각각 0건.');

    await page.getByRole('button', { name: '카메라 열기' }).click();
    await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0);
    await page.getByRole('button', { name: '사진 찍기' }).click();
    await page.getByAltText('찍은 사진').waitFor();
    await page.route('**/capture-sessions/*/file', async route => {
      await route.fetch();
      await route.abort();
    }, { times: 1 });
    await page.getByRole('button', { name: '사진 제출' }).click();
    await page.getByText('제출 상태를 확인하지 못했습니다. 다시 시도하세요.').waitFor();
    await page.getByRole('button', { name: '다시 찍기' }).click();
    await page.getByRole('button', { name: '카메라 열기' }).click();
    // The fake camera starts its picture over with each stream, and the store keeps an upload of the same bytes as the first one
    // (evidence-store.mjs). Taken at the same moment of the new stream, the second photo matched the first now and then: the upload
    // went through without the 409, the screen kept its session, and the count below fell from 11 to 8. A second into the stream it differs.
    await page.waitForFunction(() => document.querySelector('video')?.videoWidth > 0 && document.querySelector('video').currentTime > 1);
    await page.getByRole('button', { name: '사진 찍기' }).click();
    await page.getByAltText('찍은 사진').waitFor();
    const stored = page.waitForResponse(response => response.url().endsWith('/submissions') && response.request().method() === 'POST');
    await page.getByRole('button', { name: '사진 제출' }).click();
    assert.equal((await stored).status(), 201);
    await page.getByText('기한 내 사진 접수').waitFor();
    await page.reload();
    await page.getByText('기한 내 사진 접수').waitFor();
    await page.getByText('사진 심사 중', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('Chrome 시험 카메라로 촬영·미리보기·JPEG 제출·서버 영수증·새로고침을 확인했습니다.');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
} finally {
  await browser.close();
}
