// The whole phone check in Chrome, then the same screen on a phone that refuses everything.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [origin] = process.argv.slice(2);
const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({
  executablePath: process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined), headless: true,
  args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});

async function run(context) {
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/check');
  await page.getByRole('button', { name: '점검 시작' }).click();
  await page.getByRole('button', { name: '다시 점검' }).waitFor({ timeout: 90_000 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  return page;
}

try {
  const viewport = { width: 390, height: 844 };
  const ready = await browser.newContext({ viewport, geolocation: { latitude: 37.408807, longitude: 127.261098, accuracy: 6 },
    permissions: ['camera', 'geolocation', 'clipboard-read', 'clipboard-write'] });
  const page = await run(ready);
  await page.getByRole('button', { name: '결과 복사' }).click();
  await page.getByText('결과를 복사했습니다.').waitFor();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  for (const part of ['카메라 · 방향 모름, 1920×1080', '정상 · 사진 저장', '정상 · 위치', '가장 가까운 촬영 지점 광주종합터미널 0m', '정상 · 3D 지도', '정상 · 저장 공간']) assert(report.includes(part), report);
  assert(!/37\.4|127\.2/u.test(report), 'The report holds coordinates');

  const refused = await browser.newContext({ viewport, userAgent: 'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36 KAKAOTALK 26.1.0' });
  await refused.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
    navigator.vibrate = undefined;
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('', 'NotAllowedError'));
  });
  await refused.route('**/game-map/data/**', route => route.abort());
  const sent = refused.waitForEvent('response', { predicate: response => response.url().endsWith('/api/failures'), timeout: 60_000 });
  const closed = await run(refused);
  await closed.getByText('문제 5개').waitFor();
  for (const part of ['Android 카카오톡', '카메라 권한이 꺼져 있습니다', '위치 · 권한이 꺼짐', '3D 지도 ·']) await closed.getByText(part).first().waitFor();
  await closed.getByRole('button', { name: '결과 복사' }).click();
  assert((await closed.getByRole('textbox').inputValue()).includes('참고 · 진동'));
  assert.equal((await sent).status(), 200);
  console.log('Chrome에서 휴대폰 점검을 끝까지 실행했습니다. 카메라·위치·지도가 막힌 카카오톡 브라우저에서도 할 일을 표시했습니다.');
} finally {
  await browser.close();
}
