// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험을 맥의 창 없는 브라우저로 돌린다. 차례와 셈은 게임 안의 stress.js 가 하고, 여기서는 열고 결과를 적는다.
// 구간마다 세 번, 60장이 모여야 판정하므로 `--seconds` 보다 오래 돌 수 있다. 한 구간이라도 방어선 밑이면 1로 끝난다.
// node verification/cheat/stress.mjs [--seconds=60] [--view=극단|탑뷰|기본] [--parts=smoke,words] [--each=25] [--waves-only] [--phone] [--at=위도,경도] [--out=폴더] [--port=4640]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchGameChrome } from './chrome.mjs';
import { chooseBattle, moveToStart, openHome, turnClock } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';
import { serveCheat } from './serve.mjs';
import { stressSheet } from './stress-sheet.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1];
const wanted = { seconds: Number(value('seconds')) || 60, view: value('view') ?? '극단', parts: value('parts')?.split(',') ?? [], each: Number(value('each')) || 25, feed: !args.includes('--waves-only') };
const out = resolve(value('out') ?? '.local-data/stress/chrome'), phone = args.includes('--phone');
mkdirSync(out, { recursive: true });

const { server, port } = await serveCheat({ port: Number(value('port')) || 0 });
const asked = new Set(), missed = new Set(), outside = [];
server.prependListener('request', ({ url }, answer) => { asked.add(url.split('?')[0]); answer.on('finish', () => { if (answer.statusCode >= 400) missed.add(answer.statusCode + ' ' + url); }); });
let browser, page, told, begun, code = 1;
const stop = async status => { try { await browser?.close(); } finally { server.close(); process.exit(status); } };
for (const [signal, status] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGALRM', 142]]) process.once(signal, () => { write('중단 ' + signal); void stop(status); });
function write(problem) {
  // FPS 표시의 상태가 맨 위에 오게 게임의 결과를 먼저 편다.
  const whole = { ...told, engine: 'chrome', phone, begun, problem: problem ?? told?.problem, missed: [...missed], outside };
  writeFileSync(join(out, 'result.json'), JSON.stringify(whole, null, 1));
  writeFileSync(join(out, 'files.json'), JSON.stringify([...asked].sort()));
  writeFileSync(join(out, 'result.md'), stressSheet(whole));
  return whole;
}
try {
  browser = await launchGameChrome({ audible: false, report: {} });
  const context = await browser.newContext({ viewport: phone ? { width: 912, height: 420 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone, locale: 'ko-KR', serviceWorkers: 'block' });
  page = await context.newPage();
  page.on('pageerror', error => outside.push(String(error.stack ?? error).slice(0, 400)));
  page.on('crash', () => { outside.push('탭이 죽음'); write('탭이 죽음'); void stop(1); });
  await page.addInitScript(skipOpening);
  await openHome(page, `http://127.0.0.1:${port}`, 'debug&seed=2', { wait: { timeout: 120000 } });
  const place = (value('at') ?? '37.566344,126.990997').split(',').map(Number);
  await chooseBattle(page, { origin: place, press: target => phone ? target.tap() : target.click(), wait: { timeout: 120000 } });
  await turnClock(page, '14:00');
  // 작전 지도에서 고른 출발점은 가까운 길로 몇 m 옮겨진다. 앞서 잰 판과 견주도록 `at` 의 출발 자리에 똑같이 세운다.
  await moveToStart(page, place);
  await page.waitForFunction(() => window.__lqCheat && window.__lqCheat.state().clock > 1 && document.querySelector('#overlay').hidden, null, { timeout: 120000, polling: 250 });
  begun = await page.evaluate(() => ({ ...window.__lqCheat.state(), seed: window.__battle.field.seed, minute: Number(document.querySelector('#timeline .time-dial').getAttribute('aria-valuenow')) }));
  await page.evaluate(options => { void window.__lqCheat.runStress(options); }, wanted);
  for (let shot = 0, last = Date.now(); ;) {
    await new Promise(done => setTimeout(done, 1000));
    told = await page.evaluate(() => window.__lqCheat.stress) ?? told;
    if (told?.windows.length > shot && Date.now() - last > 9000) { last = Date.now(); write('진행 중'); if (shot++ < 6) await page.screenshot({ path: join(out, shot + '.jpg'), type: 'jpeg', quality: 80, timeout: 8000 }).catch(error => outside.push('사진 ' + error.message.slice(0, 100))); }
    if (told?.complete) break;
  }
  const whole = write();
  console.log(stressSheet(whole));
  code = whole.passed && !missed.size && !outside.length ? 0 : 1;
} catch (error) { console.error(error); outside.push(String(error.message).slice(0, 300)); write('검사 실패'); }
await stop(code);
