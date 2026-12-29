import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchBrowser, newSiteContext } from './browser.mjs';

// check_buildings.py --editor가 일회용 서버 주소와 로그인 쿠키를 표준 입력으로 보낸다.
const { origin, cookie, cases } = JSON.parse(readFileSync(0, 'utf8'));
assert(/^http:\/\/127\.0\.0\.1:[0-9]+$/u.test(origin) && new URL(origin).origin === origin,
  '일회용 로컬 서버 주소가 필요합니다.');
const localSession = /^lq_session=([\w.-]+)$/u.exec(cookie);
assert(localSession, '일회용 로그인 쿠키가 필요합니다.');

const browser = await launchBrowser({ args: ['--disable-background-networking'] });
try {
  const context = await newSiteContext(browser, origin, { serviceWorkers: 'block' });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await context.addCookies([{ name: 'lq_session', value: localSession[1], url: origin + '/', httpOnly: true, sameSite: 'Strict' }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);

  for (const { key, name, tone } of cases) {
    await page.goto(`${origin}/admin/buildings`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('link').filter({ has: page.getByText(name, { exact: true }) }).click();
    await page.waitForURL(url => url.origin === origin && url.pathname === '/admin/buildings/item' && url.searchParams.get('key') === key,
      { waitUntil: 'domcontentloaded' });

    const toneField = page.getByRole('spinbutton', { name: '밝기 차', exact: true });
    const save = page.getByRole('button', { name: '저장', exact: true });
    assert.equal(await toneField.inputValue(), '0', key);
    assert(await save.isDisabled(), key);
    await toneField.fill(String(tone));

    const [response] = await Promise.all([
      page.waitForResponse(reply => reply.url() === `${origin}/api/admin/buildings/settings` && reply.request().method() === 'POST'),
      save.click(),
    ]);
    assert.equal(response.status(), 201, key);
    assert.deepEqual(await response.json(), { version: 1 }, key);
    await page.getByText('저장했습니다. 판본 1', { exact: true }).waitFor();

    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(await toneField.inputValue(), String(tone), key);
    await page.getByText('이전 판본 1개', { exact: true }).waitFor();
    assert(await save.isDisabled(), key);
  }
} finally {
  await browser.close();
}
