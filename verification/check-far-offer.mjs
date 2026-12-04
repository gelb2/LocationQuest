// Accepting from a place that cannot be reached in time must not start the clock.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [origin, run] = process.argv.slice(2);
const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined), headless: true });
try {
  const context = await browser.newContext({ permissions: ['geolocation'], geolocation: { latitude: 37.3, longitude: 127.26, accuracy: 20 } });
  await context.request.post(origin + '/api/local-session', { headers: { Origin: origin, Authorization: 'Bearer ' + process.env.LOCATIONQUEST_TEST_SECRET } });
  const page = await context.newPage(), accepted = [];
  page.on('request', request => request.method() === 'POST' && accepted.push(request.url()));
  await page.addInitScript(() => { navigator.permissions.query = async () => ({ state: 'prompt' }); });
  await page.goto(origin + '/runs/' + run, { waitUntil: 'networkidle' });
  assert.equal(await page.getByRole('link', { name: '길 찾기' }).count(), 0);
  await page.getByRole('button', { name: '미션 수락' }).click();
  await page.getByRole('link', { name: '길 찾기' }).waitFor();
  assert.deepEqual(accepted, []);
  await context.setGeolocation({ latitude: 37.4, longitude: 127.26, accuracy: 6 });
  await page.getByRole('button', { name: '미션 수락하고 카메라 열기' }).waitFor();
  console.log('Chrome 11km 밖에서 누른 수락은 요청 0건, 촬영 지점에서는 카메라로 이어지는 수락 버튼을 확인했습니다.');
} finally {
  await browser.close();
}
