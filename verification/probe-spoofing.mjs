// Location and photo spoofing tried against a disposable app, from a desk far from every place. Start .agents/team/tools/server.py first.
// LQ_PORT=<port> [LQ_SOCK=<database socket directory>] node verification/probe-spoofing.mjs
// Prints one line per attempt with the server's outcome: approved, held for an operator (and why) or refused.
// 정본: [위치 조작 방어 검토](../research/SPOOFING-DEFENSE-REVIEW.md)
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const port = Number(process.env.LQ_PORT);
if (!port) throw new Error('LQ_PORT를 지정하세요.');
const socket = (process.env.LQ_SOCK ?? readFileSync(`/tmp/locationquest-sock-${port}`, 'utf8')).trim();
const sql = text => execFileSync('psql', ['-XqAt', '-h', socket, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', text], { encoding: 'utf8' }).trim();
const areas = path.join(path.dirname(new URL(import.meta.url).pathname), '../db/places');
const area = name => JSON.parse(readFileSync(path.join(areas, name + '.json'), 'utf8'));
const results = [];
const report = (attack, outcome, detail = '') => {
  results.push({ attack, outcome, detail });
  console.log(`${attack} | ${outcome}${detail ? ' | ' + detail : ''}`);
};

function call(method, route, { body, cookie = '', key, type = 'application/json' } = {}) {
  const data = body === undefined || Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  const headers = { Host: 'preview.example', Origin: 'https://preview.example', Cookie: cookie, 'X-Forwarded-For': '203.0.113.42' };
  if (data) Object.assign(headers, { 'Content-Type': type, 'Content-Length': data.length });
  if (key) headers['Idempotency-Key'] = key;
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: route, method, headers }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        resolve({ status: response.statusCode, json, text, cookie: response.headers['set-cookie']?.[0]?.split(';', 1)[0] });
      });
    });
    request.on('error', reject);
    if (data) request.write(data);
    request.end();
  });
}

// Each run makes photos no earlier run sent.
const salt = Date.now() % 1_000_000_007;
/** A photo nobody has sent: smooth colour with fine noise, so it is not one flat colour. */
async function photo(seed, { format = 'jpeg', exif } = {}) {
  const width = 480, height = 360, raw = Buffer.alloc(width * height * 3);
  let state = (seed * 2654435761 + salt) >>> 0 || 1;
  for (let i = 0; i < raw.length; i++) {
    state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
    raw[i] = ((i / 3) % width * 255 / width + (state & 31)) & 255;
  }
  let image = sharp(raw, { raw: { width, height, channels: 3 } });
  if (exif) image = image.withExif(exif);
  return format === 'png' ? image.png().toBuffer() : image.jpeg({ quality: 88 }).toBuffer();
}

/** A point `meters` north-east of the spot: what a spoofer sends. */
const near = (spot, meters) => ({ latitude: spot.latitude + meters / 111_195 / Math.SQRT2,
  longitude: spot.longitude + meters / 111_195 / Math.SQRT2 / Math.cos(spot.latitude * Math.PI / 180) });

let serial = 0;
async function join(programId) {
  const joined = await call('POST', `/api/programs/${programId}/join`, { body: {} });
  if (joined.status !== 200 || !joined.cookie) throw new Error('join ' + joined.status + ' ' + joined.text);
  return joined.cookie;
}

async function accept(cookie, runId) {
  const offer = await call('GET', `/api/runs/${runId}/quests`, { cookie });
  const accepted = await call('POST', `/api/runs/${runId}/quests`, { cookie, body: { offerToken: offer.json.offer.offerToken }, key: 'spoof-a' + serial++ });
  if (accepted.status !== 201) throw new Error('accept ' + accepted.status + ' ' + accepted.text);
  return accepted.json.quest;
}

/** The submission API used directly: no browser, no location API, any bytes and any coordinates. */
async function submit(cookie, quest, bytes, location, type = 'image/jpeg') {
  const capture = await call('POST', `/api/quests/${quest.issueId}/capture-sessions`, { cookie, key: 'spoof-c' + serial++ });
  const put = await call('PUT', capture.json.uploadPath, { cookie, body: bytes, type });
  if (put.status !== 204) return { status: put.status, code: put.json?.code };
  const sent = await call('POST', `/api/quests/${quest.issueId}/submissions`, { cookie, key: 'spoof-s' + serial++,
    body: { sessionId: capture.json.sessionId, ...(location ? { location } : {}) } });
  return { status: sent.status, code: sent.json?.code };
}

/** Waits for the inspection and the automatic approval that follows it. */
async function settle(issueId) {
  for (let tries = 0; tries < 80; tries++) {
    const [state, hold, inspection, exif, distance] = sql(`SELECT issue.state, coalesce(submission.hold, ''), file.inspection_state, coalesce(file.exif_status, ''),
        coalesce(round(session.distance_m::numeric, 1)::text, '')
      FROM quest_issues issue JOIN quest_submissions submission USING (issue_id) JOIN evidence_files file USING (submission_id)
      JOIN capture_sessions session ON session.capture_session_id = submission.capture_session_id
      WHERE issue.issue_id = '${issueId}' ORDER BY submission.accepted_at DESC LIMIT 1`).split('|');
    if (state === 'approved' || hold || (inspection !== 'pending' && tries > 6)) return { state, hold, inspection, exif, distance };
    await sleep(500);
  }
  throw new Error('검사가 끝나지 않았습니다: ' + issueId);
}

const verdict = ({ state, hold }) => state === 'approved' ? '통과(자동 승인)' : hold ? `보류(${hold})` : '보류(운영자 심사)';

async function apiAttacks() {
  // (나) Coordinates written straight into the submission, 4 m from the spot, accuracy 5 m.
  const opo = area('walk-opo');
  const direct = await join(opo.program.id);
  const first = await accept(direct, opo.course.runId);
  const firstPhoto = await photo(1);
  await submit(direct, first, firstPhoto, { ...near(first.spot, 4), accuracy: 5 });
  const firstResult = await settle(first.issueId);
  report('(나) 제출 API에 좌표 직접 입력', verdict(firstResult), `거리 ${firstResult.distance}m, 오차 5m`);

  // (다) Photos that did not come from the camera on the page.
  const gallery = await join(area('walk-songjeong').program.id);
  const exif = { IFD0: { Make: 'Apple', Model: 'iPhone 15' }, IFD2: { DateTimeOriginal: '2026:11:01 10:00:00' } };
  const galleryQuest = await accept(gallery, area('walk-songjeong').course.runId);
  await submit(gallery, galleryQuest, await photo(2, { exif }), { ...near(galleryQuest.spot, 3), accuracy: 6 });
  const galleryResult = await settle(galleryQuest.issueId);
  report('(다) 갤러리 사진(EXIF 있는 JPEG) 업로드', verdict(galleryResult), `EXIF ${galleryResult.exif}`);

  const png = await join(area('walk-sinhyeon').program.id);
  const pngQuest = await accept(png, area('walk-sinhyeon').course.runId);
  await submit(png, pngQuest, await photo(3, { format: 'png' }), { ...near(pngQuest.spot, 3), accuracy: 6 }, 'image/png');
  report('(다) 화면 카메라가 만들지 않는 PNG 업로드', verdict(await settle(pngQuest.issueId)));

  const reuse = await join(area('walk-chowol').program.id);
  const reuseQuest = await accept(reuse, area('walk-chowol').course.runId);
  await submit(reuse, reuseQuest, firstPhoto, { ...near(reuseQuest.spot, 3), accuracy: 6 });
  report('(다) 다른 계정이 낸 사진 그대로 다시 올리기', verdict(await settle(reuseQuest.issueId)));

  const recoded = await join(area('walk-docheok').program.id);
  const recodedQuest = await accept(recoded, area('walk-docheok').course.runId);
  await submit(recoded, recodedQuest, await sharp(firstPhoto).jpeg({ quality: 87 }).toBuffer(), { ...near(recodedQuest.spot, 3), accuracy: 6 });
  report('(다) 같은 사진을 다시 압축해 올리기', verdict(await settle(recodedQuest.issueId)));

  return { direct, opo };
}

/** (라) The next place sent at once, then the same jump after waiting just past the server's travel time. */
async function travelAttacks(direct, opo) {
  const second = await accept(direct, opo.course.runId);
  await submit(direct, second, await photo(10), { ...near(second.spot, 4), accuracy: 5 });
  report('(라) 330m 떨어진 다음 장소를 곧바로 제출', verdict(await settle(second.issueId)));

  // One account walks a whole course from the desk, waiting each time only as long as the travel rule asks.
  const course = area('walk-opo');
  const walker = await join(course.program.id);
  const started = Date.now();
  let previous = null, approved = 0, opened = 0;
  for (let index = 0; index < course.places.length; index++) {
    const quest = await accept(walker, course.course.runId);
    if (previous) {
      const meters = 111_195 * Math.hypot(quest.spot.latitude - previous.latitude,
        (quest.spot.longitude - previous.longitude) * Math.cos(quest.spot.latitude * Math.PI / 180));
      const wait = Math.min(meters / 10, 100 + meters / 80) + 3;
      await sleep(Math.max(0, opened + wait * 1000 - Date.now()));
    }
    opened = Date.now();
    await submit(walker, quest, await photo(100 + index), { ...near(quest.spot, 2 + index % 4), accuracy: 4 + index % 5 });
    const result = await settle(quest.issueId);
    if (result.state === 'approved') approved++;
    previous = quest.spot;
  }
  const minutes = ((Date.now() - started) / 60_000).toFixed(1);
  const planned = Math.round(course.places.reduce((sum, place) => sum + (place.durationSeconds ?? 0), 0) / 60);
  report(`(라) 오포 코스 ${course.places.length}곳을 이동 기준만큼만 기다리며 제출`, `${approved}/${course.places.length} 자동 승인`, `${minutes}분 걸림, 코스 제한 시간 합 ${planned}분`);

  // A jump of about 8 km between two courses: at once, then after the 200-second rule.
  const from = area('walk-mokhyeon'), to = area('walk-toechon');
  const jumper = await join(from.program.id);
  await call('POST', `/api/programs/${to.program.id}/join`, { cookie: jumper, body: {} });
  const start = await accept(jumper, from.course.runId);
  await submit(jumper, start, await photo(200), { ...near(start.spot, 3), accuracy: 5 });
  const startedAt = Date.now();
  await settle(start.issueId);
  const far = await accept(jumper, to.course.runId);
  const meters = 111_195 * Math.hypot(far.spot.latitude - start.spot.latitude,
    (far.spot.longitude - start.spot.longitude) * Math.cos(far.spot.latitude * Math.PI / 180));
  await submit(jumper, far, await photo(201), { ...near(far.spot, 3), accuracy: 5 });
  report(`(라) ${(meters / 1000).toFixed(1)}km 떨어진 다른 코스 장소를 ${Math.round((Date.now() - startedAt) / 1000)}초 뒤 제출`, verdict(await settle(far.issueId)));

  const patient = await join(from.program.id);
  await call('POST', `/api/programs/${to.program.id}/join`, { cookie: patient, body: {} });
  const begin = await accept(patient, from.course.runId);
  await submit(patient, begin, await photo(300), { ...near(begin.spot, 3), accuracy: 5 });
  const begunAt = Date.now();
  await settle(begin.issueId);
  const later = await accept(patient, to.course.runId);
  await sleep(Math.max(0, begunAt + (100 + meters / 80 + 5) * 1000 - Date.now()));
  await submit(patient, later, await photo(301), { ...near(later.spot, 3), accuracy: 5 });
  report(`(라) 같은 ${(meters / 1000).toFixed(1)}km를 ${Math.round((Date.now() - begunAt) / 1000)}초 기다린 뒤 제출`, verdict(await settle(later.issueId)));
}

/** (가) and (마): the real participant screen in Chrome with an overridden position and a camera fed from a file. */
async function browserAttacks() {
  const folder = mkdtempSync(path.join(tmpdir(), 'lq-spoof-'));
  // Chrome plays an MJPEG file as the camera; one frame repeats. This is the photo someone saved earlier.
  const saved = await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#2f6f4f' } })
    .composite([{ input: Buffer.from(`<svg width="1280" height="720"><circle cx="${400 + salt % 480}" cy="360" r="220" fill="#f2c14e"/><rect x="80" y="80" width="300" height="160" fill="#c0392b"/></svg>`) }])
    .jpeg({ quality: 92 }).toBuffer();
  const feed = path.join(folder, 'saved.mjpeg');
  writeFileSync(feed, saved);
  const browsers = [];
  try {
    const plain = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    browsers.push(plain);
    const fed = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${feed}`] });
    browsers.push(fed);

    async function play(browser, name, how) {
      const course = area(name), spot = course.places[0];
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['geolocation', 'camera'] });
      await context.route('https://preview.example/**', async route => {
        const request = route.request(), url = new URL(request.url());
        const answer = await new Promise((resolve, reject) => {
          const outgoing = http.request({ host: '127.0.0.1', port, path: url.pathname + url.search, method: request.method(),
            headers: { ...Object.fromEntries(Object.entries(request.headers()).filter(([key]) => !key.startsWith(':') && key !== 'accept-encoding')), host: 'preview.example' } },
          response => { const chunks = []; response.on('data', chunk => chunks.push(chunk)); response.on('end', () => resolve({ response, body: Buffer.concat(chunks) })); });
          outgoing.on('error', reject);
          const posted = request.postDataBuffer();
          if (posted) outgoing.write(posted);
          outgoing.end();
        }).catch(() => null);
        if (!answer) return route.abort();
        const headers = Object.fromEntries(Object.entries(answer.response.headers).filter(([key]) => key !== 'transfer-encoding')
          .map(([key, value]) => [key, Array.isArray(value) ? value.join('\n') : value]));
        await route.fulfill({ status: answer.response.statusCode, headers, body: answer.body });
      });
      const page = await context.newPage();
      const position = { ...near(spot, 3), accuracy: 6 };
      if (how === 'devtools') {
        // The Chrome DevTools Protocol override; the Sensors panel in DevTools overrides latitude and longitude the same way.
        const devtools = await context.newCDPSession(page);
        await devtools.send('Emulation.setGeolocationOverride', position);
      } else await context.setGeolocation(position);
      await page.goto(`https://preview.example/runs/${course.course.runId}`);
      await page.getByRole('button', { name: '참가하기' }).click();
      await page.getByRole('button', { name: '미션 수락하고 카메라 열기' }).click({ timeout: 20_000 });
      await page.waitForURL('**/quests/**');
      const issueId = page.url().split('/quests/')[1].split(/[#?]/u)[0];
      const shutter = page.getByRole('button', { name: '사진 찍기' });
      await shutter.waitFor({ timeout: 20_000 });
      const camera = await page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'videoinput').map(device => device.label.split('/').pop()).join(', '));
      // Chrome's test camera draws a moving pattern; a random moment keeps one run's photo from matching another's.
      await page.waitForTimeout(1200 + Math.floor(Math.random() * 3000));
      await shutter.click();
      await page.getByRole('button', { name: '사진 제출' }).click();
      for (let tries = 0; sql(`SELECT count(*) FROM quest_submissions WHERE issue_id = '${issueId}'`) === '0'; tries++) {
        if (tries > 60) {
          if (process.env.LQ_SHOTS) await page.screenshot({ path: path.join(process.env.LQ_SHOTS, `spoof-${how}.png`) });
          throw new Error('사진이 접수되지 않았습니다: ' + (await page.locator('main').innerText()).slice(0, 300));
        }
        await sleep(500);
      }
      const result = await settle(issueId);
      let likeness = '';
      if (how === 'saved') {
        const fileId = sql(`SELECT file_id FROM evidence_files JOIN quest_submissions USING (submission_id) WHERE issue_id = '${issueId}'`);
        const preview = await page.evaluate(async id => Array.from(new Uint8Array(await (await fetch(`/api/evidence/${id}/preview`)).arrayBuffer())), fileId);
        const small = async bytes => (await sharp(Buffer.from(bytes)).resize(32, 18, { fit: 'fill' }).removeAlpha().raw().toBuffer());
        const [a, b] = [await small(preview), await small(saved)];
        likeness = `저장한 사진과 픽셀 평균 차이 ${(a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length).toFixed(1)}/255`;
      }
      await context.close();
      return { result, camera, likeness };
    }

    const tried = (attack, run) => run.catch(error => { report(attack, '시험 실패', error.message.split('\n')[0]); return null; });
    const devtools = await tried('(가) 개발자 도구 위치 덮어쓰기', play(plain, 'walk-gonjiam', 'devtools'));
    if (devtools) report('(가) 개발자 도구 프로토콜의 위치 덮어쓰기(CDP)', verdict(devtools.result), `거리 ${devtools.result.distance}m, 카메라 이름 "${devtools.camera}"`);
    const playwright = await tried('(가) Playwright 위치 덮어쓰기', play(plain, 'walk-jiwol', 'playwright'));
    if (playwright) report('(가) Playwright 위치 덮어쓰기', verdict(playwright.result), `거리 ${playwright.result.distance}m`);
    const virtual = await tried('(마) 가상 카메라', play(fed, 'walk-taejeon', 'saved'));
    if (virtual) report('(마) 저장한 사진을 카메라로 내보내는 가상 카메라', verdict(virtual.result), `${virtual.likeness}, 카메라 이름 "${virtual.camera}"`);
  } finally {
    for (const browser of browsers) await browser.close().catch(() => undefined);
    rmSync(folder, { recursive: true, force: true });
  }
}

const { direct, opo } = await apiAttacks();
await Promise.all([travelAttacks(direct, opo), browserAttacks()]);
console.log(JSON.stringify(results));
