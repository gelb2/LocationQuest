// What a participant reads when the network or the server fails, and the phone check's one-line result. FIELD-CHECK-GUIDE.md#휴대폰-점검
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { webkit } from 'playwright-core';
import { newSiteContext, launchBrowser } from './browser.mjs';

// The app imports `@/…` without file extensions. Node needs the folder and the extension.
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) return next(new URL('../src/' + specifier.slice(2) + '.ts', ${JSON.stringify(import.meta.url)}).href, context)
  return next(specifier, context)
}`));

// A host that fails sends a page, not JSON. Joining used to show the browser's JSON parse error.
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const { serverError, slowServer, unreachable } = await import('../src/shared/ui/request-problem.ts');
const { sessionRequest } = await import('../src/features/anonymous-account/ui/session-request.ts');
const answers = [
  () => new Response('<!DOCTYPE html><title>503: SERVICE_UNAVAILABLE</title>', { status: 503, headers: { 'Content-Type': 'text/html' } }),
  () => { throw new TypeError('Failed to fetch'); },
  () => { throw new DOMException('signal timed out', 'TimeoutError'); },
  () => Response.json({ code: 'TOO_MANY_REQUESTS' }, { status: 429 }),
];
const told = [];
for (const answer of answers) {
  globalThis.fetch = async () => answer();
  told.push(await sessionRequest('/api/programs/x/join').then(() => 'joined', error => error.message));
}
assert.deepEqual(told, [serverError, unreachable, slowServer, '한 시간에 할 수 있는 요청을 넘었습니다. 잠시 뒤 다시 시도하세요.']);
delete globalThis.fetch;
delete globalThis.navigator;

const [origin, run] = process.argv.slice(2);
const saved = { tried: {}, head: ['2026. 12. 5. 오후 8:00:00 · 앱 시험', '기기 iPhone · GPU Apple GPU · 화면 390×844 · 배율 3', 'agent'], findings: [
  ['브라우저', '정상', 'iPhone Safari'], ['카메라', '정상', '뒤쪽, 1280×720, 0.4초'], ['사진 저장', '정상', '210KB, 0.8초'],
  ['위치', '정상', '1.2초, 오차 8m, 가장 가까운 촬영 지점 광주종합터미널 0m'], ['3D 지도', '정상', '4.1초에 열림'],
  ['3D 내려오는 장면', '정상', 'p50 16.7ms · p95 17.1ms · 1170×2532 배율 3'], ['3D 지면 시점', '문제', 'p50 16.7ms · p95 33.4ms · 1170×2532 배율 3'],
  ['3D 위에서 본 시점', '정상', 'p50 16.7ms · p95 16.9ms · 1170×2532 배율 3'],
].map(([name, result, found]) => ({ name, result, found })) };
const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

for (const engine of ['chrome', 'webkit']) {
  const browser = engine === 'chrome' ? await launchBrowser({ headless: true }) : await webkit.launch({ headless: true });
  try {
    const errors = [];
    // The phone check keeps its results while the person tries the game, and copies a summary line first.
    if (engine === 'chrome') {
      const context = await newSiteContext(browser, origin, { viewport: { width: 390, height: 844 }, userAgent: iPhone, permissions: ['clipboard-read', 'clipboard-write'] });
      await context.addInitScript(value => localStorage.getItem('lq-check') || localStorage.setItem('lq-check', value), JSON.stringify(saved));
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin + '/check');
      await page.getByRole('button', { name: '다시 점검' }).waitFor();
      const pick = (step, answer) => page.getByRole('group', { name: step }).getByRole('radio', { name: answer, exact: true });
      for (const [step, answer] of [['코스 열기', '됨'], ['미션 수락', '됨'], ['사진 제출', '안 됨'], ['건너뛰기', '됨'], ['촬영 지점 수락', '못 해 봄']]) await pick(step, answer).check();
      await page.goto(origin + '/');
      await page.goto(origin + '/check');
      await page.getByRole('heading', { name: '결과 · 문제 2개' }).waitFor();
      assert(await pick('사진 제출', '안 됨').isChecked() && await pick('촬영 지점 수락', '못 해 봄').isChecked());
      await page.getByRole('button', { name: '결과 복사' }).click();
      await page.getByText('결과를 복사했습니다.').waitFor();
      const lines = (await page.evaluate(() => navigator.clipboard.readText())).split('\n');
      assert.equal(lines[0], 'LocationQuest 점검 · iPhone Safari · 문제 2 · 카메라 정상 · 사진 저장 정상 · 위치 정상 오차 8m · 3D 지도 문제 p95 17.1·33.4·16.9ms · '
        + '코스 열기 됨 · 미션 수락 됨 · 사진 제출 안 됨 · 건너뛰기 됨 · 촬영 지점 수락 못 해 봄');
      assert.deepEqual([lines[2], lines[9], lines.at(-1)], [saved.head[1], '문제 · 3D 지면 시점 · p50 16.7ms · p95 33.4ms · 1170×2532 배율 3', 'agent']);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await context.close();
    }

    // An accepted mission is not sent anywhere: the server is busy, then the phone goes offline.
    const context = await newSiteContext(browser, origin, { viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: { latitude: 37.3, longitude: 127.26, accuracy: 20 } });
    await context.request.post(origin + '/api/local-session', { headers: { Origin: origin, Authorization: 'Bearer ' + process.env.LOCATIONQUEST_TEST_SECRET } });
    let offline = false;
    await context.route('**/api/runs/*/quests', route => route.request().method() !== 'POST' ? route.fallback()
      : offline ? route.abort('internetdisconnected') : route.fulfill({ status: 503, contentType: 'text/html', body: '<!DOCTYPE html>503' }));
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/runs/' + run, { waitUntil: 'networkidle' });
    // Far from the photo point the walk is shown first, and accepting goes straight to the server.
    await page.getByRole('link', { name: '길 찾기' }).waitFor();
    const accept = page.getByRole('button', { name: '미션 수락', exact: true });
    await accept.click();
    await page.getByText('수락 결과를 확인하지 못했습니다. ' + serverError).waitFor();
    offline = true;
    await context.setOffline(true);
    await accept.click();
    await page.getByText('수락 결과를 확인하지 못했습니다. ' + unreachable).waitFor();
    await page.getByText('인터넷 연결이 끊겼습니다.').waitFor();
    assert.deepEqual(errors, []);
    console.log(`${engine === 'chrome' ? 'Chrome' : 'WebKit'}에서 미션 수락이 503과 끊긴 연결을 서로 다른 안내로 알렸습니다.${engine === 'chrome' ? ' 휴대폰 점검은 게임에 다녀온 뒤에도 고른 답을 지키고 요약 한 줄을 먼저 복사했습니다.' : ''}`);
  } finally {
    await browser.close();
  }
}
console.log('참가하기가 503 페이지·끊긴 연결·시간 초과·요청 상한을 각각의 안내로 바꿨습니다.');
