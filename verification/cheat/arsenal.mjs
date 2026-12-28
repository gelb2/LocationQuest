// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 치트 빌드를 창 없는 브라우저로 열어 모두 돌리기를 누르고, 탭과 그래픽 메모리와 사진을 더해 한 장으로 적는다.
// node verification/cheat/arsenal.mjs [chrome|webkit] [--only=losat,mlrs] [--out=폴더] [--phone] [--slow=4] [--pictures] [--breakdown]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { webkit } from 'playwright-core';
import { cleanAfter } from '../../scripts/clean-builds/after.mjs';
import { macMonitor } from '../web-instruments/system.mjs';
import { launchGameChrome } from './chrome.mjs';
import { holdGpu } from './gpu-lock.mjs';
import { chooseBattle, daylight, openHome, turnClock } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';
import { built, serveCheat } from './serve.mjs';
import { arsenalSheet } from './arsenal-sheet.mjs';
import { countNotice } from './notices.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1];
const engine = args.includes('webkit') ? 'webkit' : 'chrome', only = value('only')?.split(',');
const out = resolve(value('out') ?? '.local-data/arsenal/' + engine), phone = args.includes('--phone');
const slow = engine === 'chrome' ? Number(value('slow')) || 1 : 1; // 느린 기기를 흉내 내 무기 사이의 차이를 벌린다
const limit = 285000; // 측정 잠금은 5분 안에 푼다
mkdirSync(out, { recursive: true });

const { server, port } = await serveCheat();
const free = await holdGpu('lq-cheat');
let browser, code = 1, memoryTimer;
const report = { chromeMuted: true };
const stop = async status => { clearInterval(memoryTimer); try { await browser?.close(); } finally { server.close(); free(); if (status === 0) cleanAfter(built, '치트 빌드 실행 확인'); process.exit(status); } };
process.once('SIGINT', () => stop(130)); process.once('SIGTERM', () => stop(143)); process.once('SIGALRM', () => stop(142));
const timer = setTimeout(() => { console.error('제한 시간을 넘겨 끝냅니다.'); void finish('제한 시간 초과'); }, limit);
let page, monitor, finished = false;
const notices = {}, outside = [], told = [], pictures = [], memory = [];
async function finish(problem) {
  if (finished) return;
  finished = true;
  clearTimeout(timer); clearInterval(memoryTimer);
  let result;
  try { result = await Promise.race([page.evaluate(() => window.__lqCheat?.report), new Promise((_, no) => setTimeout(no, 5000))]); } catch { /* 탭이 멎었다 */ }
  const whole = { ...result ?? { rows: told }, engine, phone, slow, only, problem: problem ?? result?.problem, outside, notices, pictures, process: memory };
  for (const row of [whole.base, ...whole.rows ?? []]) if (row) {
    const own = memory.filter(each => each.id === row.id), most = key => own.length ? Math.max(...own.map(each => each[key] ?? 0)) || null : null;
    row.process = { webMiB: most('webMiB'), gpuMiB: most('gpuMiB') };
  }
  writeFileSync(join(out, 'result.json'), JSON.stringify(whole, null, 1));
  const sheet = arsenalSheet(whole);
  writeFileSync(join(out, 'result.md'), sheet);
  console.log(sheet);
  code = !whole.problem && !outside.length && whole.complete && !whole.stopped && (only ? whole.count.실패 === 0 && whole.rows.every(row => row.verdict !== '미검사') : whole.passed) ? 0 : 1;
  await stop(code);
}
try {
  monitor = await macMonitor(engine).catch(() => null);
  browser = engine === 'webkit' ? await webkit.launch({ headless: true }) : await launchGameChrome({ audible: false, report });
  const context = await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone && engine === 'chrome', locale: 'ko-KR', serviceWorkers: 'block' });
  page = await context.newPage();
  // WebKit에는 음소거 인수가 없다. 스피커로 나가는 마지막 길에 0을 곱한다.
  if (engine === 'webkit') await page.addInitScript(() => {
    const { connect, disconnect } = AudioNode.prototype, mutes = new WeakMap();
    AudioNode.prototype.connect = function (to, ...rest) {
      if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
      if (!mutes.has(to)) { const mute = this.context.createGain(); mute.gain.value = 0; connect.call(mute, to); mutes.set(to, mute); }
      connect.call(this, mutes.get(to), ...rest);
      return to;
    };
    // 연결할 때 바꾼 출력 단자를 해제할 때도 쓴다.
    AudioNode.prototype.disconnect = function (...args) {
      if (mutes.has(args[0])) args[0] = mutes.get(args[0]);
      return disconnect.apply(this, args);
    };
  });
  if (slow > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: slow });
  page.on('pageerror', error => { if (!countNotice(notices, error.message)) outside.push(String(error.stack || error).slice(0, 500)); });
  page.on('console', line => { const text = line.text(); if (text.startsWith('[치트 항목] ')) told.push(JSON.parse(text.slice(8))); });
  page.on('crash', () => { outside.push('탭이 죽음'); void finish('탭이 죽음'); });
  page.on('response', answer => { if (answer.status() >= 400) outside.push(answer.status() + ' ' + new URL(answer.url()).pathname); });
  const began = Date.now();
  // 페이지가 스스로 그만둔 요청은 빼고, 연결이 끊긴 요청은 몇 초에 무엇이었는지 적는다.
  page.on('requestfailed', request => { const why = request.failure()?.errorText ?? ''; if (!/abort|cancel/i.test(why)) outside.push(`${why} ${new URL(request.url()).pathname} ${((Date.now() - began) / 1000).toFixed(1)}초`); });
  await page.addInitScript(skipOpening);
  await openHome(page, `http://127.0.0.1:${port}`, 'seed=2');
  await chooseBattle(page, { inspect: false, press: target => phone ? target.tap() : target.click(), wait: { timeout: 120000 } });
  await turnClock(page, daylight);
  await page.waitForFunction(() => window.__lqCheat && window.__lqCheat.state().clock > 1 && document.querySelector('#overlay').hidden, null, { timeout: 120000, polling: 250 });
  console.log('전투가 열리기까지', ((Date.now() - began) / 1000).toFixed(1), '초');
  // 치트를 모두 끈 동안에는 치트가 한 일이 없어야 한다.
  await page.waitForTimeout(1500);
  const idle = await page.evaluate(() => window.__lqCheat.state());
  if (Object.values(idle.cheats).some(Boolean) || Object.values(idle.helped).some(Boolean)) outside.push('치트를 끈 동안 치트가 움직임 ' + JSON.stringify(idle.helped));
  const shoot = async name => { const file = name + '.jpg'; try { await page.screenshot({ path: join(out, file), type: 'jpeg', quality: 82, timeout: 8000 }); pictures.push(file); } catch (error) { outside.push('사진 ' + name + ': ' + error.message.slice(0, 120)); } };
  const breakdown = args.includes('--breakdown');
  await page.evaluate(breakdown => { window.__lqCheat.options.breakdown = breakdown; }, breakdown);
  await page.locator('.cheat-open').click();
  await shoot('panel');
  // 화면의 단추로 시작한다. 고른 항목만 돌릴 때는 같은 함수를 이름과 함께 부른다.
  if (only) await page.evaluate(names => { document.querySelector('.cheat-open').click(); void window.__lqCheat.run({ only: names }); }, only);
  else { await page.locator('.cheat-run').click(); await page.locator('.cheat-open').click(); }
  memoryTimer = monitor && setInterval(async () => {
    const id = await page.evaluate(() => window.__lqCheat?.report?.running?.id).catch(() => undefined);
    const { pids } = await monitor.sample({ memoryOnly: true }).catch(() => ({ pids: [] }));
    const of = role => { const bytes = pids.filter(each => each.role === role).map(each => each.footprintBytes ?? 0); return bytes.length ? Math.round(Math.max(...bytes) / 1048576) : null; };
    if (id) memory.push({ id, at: Math.round((Date.now() - began) / 1000), webMiB: of('web'), gpuMiB: of('gpu') });
  }, 4000);
  if (args.includes('--pictures')) for (let last; !finished;) {
    const now = await page.evaluate(() => ({ id: window.__lqCheat.report?.running?.state ?? window.__lqCheat.report?.running?.id, complete: window.__lqCheat.report?.complete }));
    if (now.complete) break;
    if (now.id && now.id !== last) { last = now.id; await page.waitForTimeout(now.id === 'heaviest' ? 14000 : now.id.includes('-') ? 300 : 2500); await shoot(now.id); }
    await page.waitForTimeout(200);
  }
  await page.waitForFunction(() => window.__lqCheat.report?.complete, null, { timeout: 0, polling: 500 });
  await page.locator('.cheat-open').click();
  await shoot('result');
  await finish();
} catch (error) {
  if (!finished) { console.error(error); await finish(String(error.message ?? error).slice(0, 300)); }
}
