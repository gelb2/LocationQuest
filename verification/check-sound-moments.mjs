// Plays one mission in Chrome and checks that each moment sounds once, that nothing sounds before a tap,
// that the sound code arrives with the first tap, and that the switch is remembered. Also opens the game map.
// Run against a local app that has the area courses of db/places and runs the photo check, reached as https://preview.example:
//   LQ_PORT=<app port> [LQ_SOCK=<PostgreSQL socket folder>] node verification/check-sound-moments.mjs
// With LQ_SOCK the next mission's deadline is moved to seconds away to hear the clock run out.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import http from 'node:http';
import { chromium } from 'playwright-core';

// A couple of metres off the first photo point of the riverside course: the same coordinates sent twice are held for an operator.
const origin = 'https://preview.example', jitter = () => (Math.random() - 0.5) * 0.00004;
const spot = { latitude: 37.408807 + jitter(), longitude: 127.261098 + jitter(), accuracy: 6 };
const localChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: process.env.LOCATIONQUEST_CHROME ?? (existsSync(localChrome) ? localChrome : undefined), headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
const heard = [], scripts = [];

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: spot, permissions: ['geolocation', 'camera'], ...options });
  await context.route(origin + '/**', async route => {
    const request = route.request(), url = new URL(request.url()), headers = { ...await request.allHeaders(), host: 'preview.example' };
    for (const key of Object.keys(headers)) if (key.startsWith(':') || key === 'accept-encoding') delete headers[key];
    try {
      const reply = await new Promise((resolve, reject) => {
        const sent = http.request({ host: '127.0.0.1', port: Number(process.env.LQ_PORT), path: url.pathname + url.search, method: request.method(), headers }, response => {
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
      await route.fulfill({ status: reply.response.statusCode, headers: replyHeaders, body: reply.body });
    } catch {
      await route.abort().catch(() => {});
    }
  });
  await context.exposeBinding('__heard', (_, detail) => heard.push(detail));
  await context.addInitScript(() => {
    addEventListener('lq:cue', event => window.__heard(event.detail));
    Navigator.prototype.vibrate = pattern => { window.__heard({ vibrate: pattern }); return true; };
    const Real = window.AudioContext;
    window.AudioContext = class extends Real { constructor(...rest) { super(...rest); window.__heard({ audio: 'opened' }); } };
  });
  const page = await context.newPage();
  page.on('pageerror', error => console.log('page error', error.message));
  page.on('request', request => request.resourceType() === 'script' && scripts.push(request.url()));
  return { context, page };
}

process.on('exit', code => code && console.log('heard', JSON.stringify(heard)));
const count = name => heard.filter(item => item.cue === name).length;
const played = name => heard.filter(item => item.cue === name && item.played).length;
const vibrations = () => heard.filter(item => item.vibrate);
async function settle(page, ms = 1200) { await page.waitForTimeout(ms); }

try {
  const { page, context } = await open();
  await page.goto(origin + '/', { waitUntil: 'networkidle' });
  assert.equal(heard.length, 0, 'nothing sounds or vibrates before a tap');
  await page.getByRole('button', { name: '소리', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '소리', exact: true }).getAttribute('aria-pressed'), 'true', 'sound starts on');
  const before = scripts.length;
  await page.getByRole('button', { name: '참가하기' }).first().click();
  await page.waitForURL('**/runs/**');
  const run = new URL(page.url()).pathname;
  await settle(page, 600);
  assert.equal(heard.filter(item => item.audio).length, 1, 'the first tap opens the audio once');
  assert.ok(scripts.length > before, 'the sound code arrives with the first tap');

  heard.length = 0;
  await page.getByRole('button', { name: '미션 수락하고 카메라 열기' }).click();
  await page.waitForURL('**/quests/**');
  await page.getByRole('button', { name: '사진 찍기' }).waitFor();
  await settle(page, 1500);
  assert.equal(heard.filter(item => item.audio).length, 0, 'the same audio serves the next screens');
  assert.equal(count('accept'), 1, 'accepting sounds once');
  assert.equal(played('accept'), 1, 'the accept sound is played');
  assert.equal(count('arrive'), 1, 'arriving at the photo point sounds once');
  assert.ok(vibrations().some(item => item.vibrate.join() === '120,80,200'), 'arriving vibrates');

  // Chrome's test camera shows a moving picture: a random wait gives a photo that was not sent before.
  await settle(page, Math.random() * 3000);
  heard.length = 0;
  await page.getByRole('button', { name: '사진 찍기' }).click();
  await page.getByRole('button', { name: '사진 제출' }).waitFor();
  await settle(page, 400);
  assert.deepEqual(heard.filter(item => item.cue).map(item => item.cue), ['shutter'], 'the shutter replaces the tap of the same press');
  assert.equal(played('shutter'), 1);

  heard.length = 0;
  await page.getByRole('button', { name: '사진 제출' }).click();
  await page.getByText('기한 내 사진 접수').first().waitFor();
  await settle(page, 400);
  assert.equal(count('receipt'), 1, 'the receipt sounds once');
  assert.equal(count('tap'), 1, 'the submit press ticks once');

  heard.length = 0;
  await page.locator('article.quest.approved').waitFor({ timeout: 40_000 });
  await settle(page, 2000);
  for (const name of ['stamp', 'success', 'score', 'grade']) assert.equal(played(name), 1, name + ' sounds once on the first success screen');
  assert.equal(count('course'), 0);
  const celebration = vibrations().map(item => item.vibrate.join());
  assert.deepEqual(celebration, ['0,140,60,300,40,40,40,360,30,140,50,50,50,50,150'], 'one vibration in step with the screen');

  heard.length = 0;
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page, 1500);
  await page.mouse.click(5, 400);
  await settle(page, 600);
  assert.equal(heard.filter(item => item.cue && item.cue !== 'tap').length, 0, 'reopening the result stays quiet');

  // The switch: off stays off after a reload, and on plays a tick to say so.
  const toggle = page.getByRole('button', { name: '소리', exact: true });
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  await settle(page, 300);
  heard.length = 0;
  await page.getByRole('link', { name: '다음 미션 보기' }).first().click();
  await page.waitForURL('**/runs/**');
  await settle(page, 800);
  assert.equal(heard.filter(item => item.cue && item.played).length, 0, 'nothing plays with sound off');
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page, 600);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false', 'the phone remembers sound off');
  heard.length = 0;
  await toggle.click();
  await settle(page, 600);
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(played('tap'), 1, 'turning sound on ticks once');

  if (process.env.LQ_SOCK) {
    await page.getByRole('button', { name: /^미션 수락/ }).click();
    await page.waitForURL('**/quests/**');
    const issue = new URL(page.url()).pathname.split('/')[2];
    execFileSync('psql', ['-XqAt', '-h', process.env.LQ_SOCK, '-d', 'postgres', '-c',
      `UPDATE quest_issues SET deadline_at = clock_timestamp() + INTERVAL '6 seconds' WHERE issue_id = '${issue}'`]);
    await page.reload({ waitUntil: 'networkidle' });
    heard.length = 0;
    await page.mouse.click(5, 400);
    await page.locator('article.quest.expired').waitFor({ timeout: 20_000 });
    await settle(page, 1500);
    assert.equal(count('timeout'), 1, 'the clock running out sounds once');
    assert.equal(played('timeout'), 1);
    heard.length = 0;
    await page.reload({ waitUntil: 'networkidle' });
    await settle(page, 1000);
    assert.equal(count('timeout'), 0, 'the ended mission stays quiet when reopened');

    // An operator's failure, set in the disposable database, sounds once when the participant opens the mission from the course.
    execFileSync('psql', ['-XqAt', '-h', process.env.LQ_SOCK, '-d', 'postgres', '-c', `UPDATE quest_issues SET state = 'failed' WHERE issue_id = '${issue}'`]);
    await page.goto(origin + run, { waitUntil: 'networkidle' });
    await page.mouse.click(5, 400);
    await settle(page, 600);
    heard.length = 0;
    await page.locator(`a[href="/quests/${issue}"]`).first().click();
    await page.locator('article.quest.failed').waitFor();
    await settle(page, 1000);
    assert.equal(count('fail'), 1, 'a failure sounds once');
    assert.equal(played('fail'), 1);
    heard.length = 0;
    await page.reload({ waitUntil: 'networkidle' });
    await settle(page, 800);
    assert.equal(count('fail'), 0, 'the failure stays quiet when reopened');
  }

  // The game map: the switch is there, and a tap starts the quiet sound of the place for its time of day.
  heard.length = 0;
  await page.goto(origin + '/game-map/index.html?view=3d&region=gyeongan', { waitUntil: 'domcontentloaded' });
  const mapToggle = page.locator('.bar nav button.sound');
  await mapToggle.waitFor();
  assert.equal(await mapToggle.getAttribute('aria-pressed'), 'true');
  await page.locator('#scene[data-mode]').waitFor({ timeout: 60_000 });
  assert.equal(count('ambience'), 0, 'the map is quiet before a tap');
  await page.locator('#zoom-in').click();
  await settle(page, 1500);
  assert.equal(count('ambience'), 1, 'a tap starts the sound of the place');
  const first = heard.find(item => item.cue === 'ambience');
  await page.locator('#light').click();
  await settle(page, 1500);
  const changed = heard.filter(item => item.cue === 'ambience');
  assert.equal(changed.length, 2, 'a new time of day changes the sound once');
  assert.notEqual(changed[1].time, first.time);
  await mapToggle.click();
  assert.equal(await mapToggle.getAttribute('aria-pressed'), 'false');
  await context.close();

  // Reduced motion: no vibration and no background sound on the map.
  heard.length = 0;
  const calm = await open({ reducedMotion: 'reduce' });
  await calm.page.goto(origin + '/game-map/index.html?view=3d&region=gyeongan', { waitUntil: 'domcontentloaded' });
  await calm.page.locator('#scene[data-mode]').waitFor({ timeout: 60_000 });
  await calm.page.locator('#zoom-in').click();
  await calm.page.goto(origin + '/ranking', { waitUntil: 'networkidle' });
  await calm.page.getByRole('button', { name: '소리', exact: true }).click();
  await calm.page.getByRole('button', { name: '소리', exact: true }).click();
  await settle(calm.page, 800);
  assert.equal(count('ambience'), 0, 'no background sound with reduced motion');
  assert.equal(vibrations().length, 0, 'no vibration with reduced motion');
  console.log(`미션 수락·도착·셔터·접수·성공 화면의 도장·성공·점수·등급이 한 번씩 울리고, 결과를 다시 열면 울리지 않습니다.${process.env.LQ_SOCK ? ' 시간 초과와 실패도 한 번씩 울립니다.' : ''} 소리 끄기를 기억하고, 지도는 탭한 뒤 시간대 배경 소리를 내며, 움직임 줄이기에서는 진동과 배경 소리가 없습니다.`);
} finally {
  await browser.close();
}
