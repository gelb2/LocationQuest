// Accepting from a place that cannot be reached in time must not start the clock.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mock } from 'node:test';
import { chromium } from 'playwright-core';

// Some in-app browsers never answer a position request. The photo is sent without one after six seconds.
mock.timers.enable({ apis: ['setTimeout'] });
Object.defineProperty(globalThis, 'navigator', { value: { geolocation: { getCurrentPosition() {} } }, configurable: true });
const { positionNow, roughPosition } = await import('../src/entities/quest/position.ts');
const [photo, offer] = [positionNow(), roughPosition()];
mock.timers.tick(6_000);
assert.equal(await photo, null);
mock.timers.tick(9_000);
assert.equal(await offer, 'silent');
mock.timers.reset();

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
  console.log('Chrome 11km 밖에서 누른 수락은 요청 0건, 촬영 지점에서는 카메라로 이어지는 수락 버튼을 확인했습니다. 위치에 답하지 않는 브라우저도 6초 뒤 사진을 보냅니다.');
} finally {
  await browser.close();
}
