// 정본: [방문 통계](../OPERATOR-SECURITY-CANON.md#방문-통계)
// 배포한 뒤 방문 기록이 쌓이는지, 하루 수가 맞는지, 저장하지 않기로 한 값이 없는지 본다. DB는 조회하지 않는다.
//   node verification/check-live-visits.mjs https://주소
// 창이 열리면 최고관리자가 직접 로그인한다. 비밀번호와 쿠키는 읽거나 남기지 않고, 창을 닫으면 함께 사라진다. 이 검사는 방문 한 건을 남긴다.
import { pathToFileURL } from 'node:url';
import { installedChrome, launchBrowser } from './browser.mjs';
import { bannedValues, missedVisit, readScreen, wrongBetween, wrongCounts, wrongCourse, wrongSignal } from './live-visits-report.mjs';

const ranges = [7, 30, 90], wait = ms => new Promise(done => setTimeout(done, ms));

/** 로그인하지 않고 보는 것. 받지 않는 요청만 보내므로 기록이 늘지 않는다. */
export async function publicChecks(origin) {
  const wrong = [], signal = { id: crypto.randomUUID(), auto: false, device: 'desktop', source: 'direct', step: 'open' };
  const refused = async (name, status, options) => {
    const answer = await fetch(origin + '/api/visits', options);
    if (answer.status !== status) wrong.push(`${name}의 답이 ${status}가 아니라 ${answer.status}이다`);
  };
  await refused('다른 사이트에서 보낸 방문 신호', 403, { method: 'POST', headers: { origin: 'https://example.com' }, body: JSON.stringify(signal) });
  await refused('모르는 값을 담은 방문 신호', 400, { method: 'POST', headers: { origin }, body: JSON.stringify({ ...signal, step: 'other' }) });
  await refused('512바이트를 넘는 방문 신호', 413, { method: 'POST', headers: { origin }, body: JSON.stringify({ ...signal, more: 'x'.repeat(600) }) });
  for (const [name, path] of [['argos', '/api/map/argos-course'], ['tours', '/api/map/tours'], ['sights', '/api/map/sights']]) {
    const answer = await fetch(origin + path);
    if (!answer.ok) { wrong.push(`${path}의 답이 ${answer.status}이다`); continue; }
    const text = await answer.text();
    // 관광코스의 길과 행사·명소의 자리는 지도의 좌표다. 위치를 뺀 나머지를 본다.
    wrong.push(...wrongCourse(name, JSON.parse(text)), ...bannedValues(text).filter(found => found !== '위치').map(found => `${path}에 ${found}이 있다`));
  }
  const screen = await fetch(origin + '/admin/visits', { redirect: 'manual' });
  if (screen.ok && /visit-tiles/u.test(await screen.text())) wrong.push('로그인하지 않은 요청이 방문 통계를 본다');
  return wrong;
}

async function report(page, origin, days) {
  await page.goto(`${origin}/admin/visits?days=${days}`, { waitUntil: 'load' });
  const found = await page.locator('.visit-sheet').evaluate(readScreen);
  if (!found) throw new Error('이 서버에는 방문 기록을 두는 곳이 없습니다.');
  return { ...found, banned: bannedValues(await page.locator('.visit-sheet').textContent()) };
}

/** 첫 화면을 한 번 열고 일반모드에 들어간다. 보낸 신호와 답을 돌려준다. */
async function visit(context, origin) {
  const page = await context.newPage(), sent = [];
  page.on('response', async answer => {
    const request = answer.request();
    if (new URL(answer.url()).pathname === '/api/visits') sent.push({ text: request.postData(), status: answer.status() });
  });
  const others = new Set();
  page.on('request', request => { const url = new URL(request.url()); if (/^https?:$/u.test(url.protocol) && url.origin !== origin) others.add(url.host); });
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-entry=explore]').click({ timeout: 180_000 });
  for (let i = 0; i < 40 && sent.length < 2; i++) await wait(250);
  await page.close();
  return { sent, others: [...others] };
}

/** @param {{ origin: string, signIn(page: import('playwright-core').Page): Promise<void>, headless?: boolean, say?: (text: string) => void }} options @returns {Promise<string[]>} 틀린 것 */
export async function checkLiveVisits({ origin, signIn, headless = false, say = console.log }) {
  const wrong = await publicChecks(origin);
  say(`공개 API ${wrong.length ? `틀린 것 ${wrong.length}개` : '이상 없음'}`);
  // 자동 조종 표시를 끄지 않으면 이 방문은 '자동 접속 의심'으로 세어 방문 수가 늘지 않는다.
  const browser = await launchBrowser({ headless, executablePath: installedChrome, args: ['--mute-audio', '--disable-blink-features=AutomationControlled'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...(headless && { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' }) }), page = await context.newPage();
    await signIn(page);
    const before = await report(page, origin, 7);
    say(`들어가기 전: 오늘 방문 ${before.days[0].opens}, 순 브라우저 ${before.days[0].browsers}, 모드에 들어간 브라우저 ${before.days[0].players}`);
    const { sent, others } = await visit(context, origin);
    if (sent.length < 2) wrong.push(`첫 화면과 일반모드에서 방문 신호가 두 번 나가지 않았다(${sent.length}번)`);
    for (const { text, status } of sent) { wrong.push(...wrongSignal(text)); if (status !== 204) wrong.push(`방문 신호의 답이 ${status}이다`); }
    if (others.length) say('지도가 부른 다른 사이트: ' + others.join(', '));
    // 화면의 값은 1분 넘게 다시 계산하지 않는다. 많이 읽은 답은 더 오래 둔다.
    let after = before, missed = ['다시 읽지 못했다'];
    for (let i = 0; i < 20 && missed.length; i++) { await wait(15_000); after = await report(page, origin, 7); missed = missedVisit(before, after); }
    wrong.push(...missed);
    say(`들어간 뒤: 오늘 방문 ${after.days[0].opens}, 순 브라우저 ${after.days[0].browsers}, 모드에 들어간 브라우저 ${after.days[0].players}`);
    const reports = [];
    for (const days of ranges) {
      const one = await report(page, origin, days);
      wrong.push(...wrongCounts(one, days, Date.now()), ...one.banned.map(found => `최근 ${days}일 화면에 ${found}이 있다`));
      reports.push([days, one]);
    }
    wrong.push(...wrongBetween(reports));
    say(`DAU ${reports[1][1].dau}, WAU ${reports[1][1].wau}, MAU ${reports[1][1].mau}, 자동 조종 ${reports[1][1].driver}번, 이름이 봇 ${reports[1][1].name}번`);
  } finally { await browser.close(); }
  return wrong;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const origin = process.argv[2] && new URL(process.argv[2]).origin;
  if (!origin) throw new Error('사용: node verification/check-live-visits.mjs https://주소');
  const wrong = await checkLiveVisits({ origin, async signIn(page) {
    await page.goto(origin + '/admin/login');
    console.log('열린 창에서 최고관리자로 로그인하세요. 10분 동안 기다립니다.');
    await page.waitForURL(url => url.pathname.startsWith('/admin') && url.pathname !== '/admin/login', { timeout: 600_000 });
  } });
  for (const text of wrong) console.error('틀림: ' + text);
  console.log(wrong.length ? `틀린 것 ${wrong.length}개` : '방문 통계 이상 없음');
  process.exitCode = wrong.length ? 1 : 0;
}
