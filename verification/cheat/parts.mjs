// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 기여도 분해를 맥의 창 없는 브라우저로 돌린다. 차례와 끄고 켜기는 게임 안의 cheat/parts/run.js 가 하고, 여기서는 열고 결과를 적는다. 맥의 값은 아이폰과 아이패드의 값이 아니다.
// node verification/cheat/parts.mjs [--items=1,6.flak] [--view=기본|탑뷰|가까이] [--each=2] [--extra=120] [--fell=40] [--foes=0] [--pour=dust,flak] [--shuffle=1] [--adding] [--no-escort] [--phone] [--at=위도,경도] [--commit=값] [--build=이름] [--out=폴더] [--port=4640]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launchGameChrome } from './chrome.mjs';
import { partsSheet, solved } from './parts-sheet.mjs';
import { chooseBattle, openHome, turnClock } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';
import { serveCheat } from './serve.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1], list = name => value(name)?.split(',').filter(Boolean), number = name => value(name) === undefined ? undefined : Number(value(name));
const wanted = { items: list('items'), view: value('view'), each: number('each'), extra: number('extra'), fell: number('fell'), foes: number('foes'), pour: list('pour'), seed: number('shuffle'), adding: args.includes('--adding'), escort: !args.includes('--no-escort') };
const out = resolve(value('out') ?? '.local-data/parts/chrome'), phone = args.includes('--phone'), outside = [];
mkdirSync(out, { recursive: true });

const { server, port } = await serveCheat({ port: Number(value('port')) || 0 });
let browser, told, code = 1;
const stop = async status => { try { await browser?.close(); } finally { server.close(); process.exit(status); } };
for (const [signal, status] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGALRM', 142]]) process.once(signal, () => { write(); void stop(status); });
function write() {
  if (!told) return;
  writeFileSync(join(out, 'result.json'), JSON.stringify({ ...solved(told), outside }));
  writeFileSync(join(out, 'result.md'), partsSheet(told));
}
try {
  browser = await launchGameChrome({ audible: false, report: {} });
  const context = await browser.newContext({ viewport: phone ? { width: 912, height: 420 } : { width: 1280, height: 800 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone, locale: 'ko-KR', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('pageerror', error => outside.push(String(error.stack ?? error).slice(0, 400)));
  // 정밀도 스위치가 낮춘 셰이더의 수와 잇지 못한 셰이더를 콘솔에 적는다.
  page.on('console', message => { if (message.text().startsWith('[치트 정밀도]')) console.log(message.text()); });
  page.on('crash', () => { outside.push('탭이 죽음'); write(); void stop(1); });
  await page.addInitScript(run => { window.lqRun = run; }, { build: value('build') ?? 'chrome', commit: value('commit'), device: '맥 Chrome' });
  await page.addInitScript(skipOpening);
  await openHome(page, `http://127.0.0.1:${port}`, 'seed=2');
  await chooseBattle(page, { origin: (value('at') ?? '37.566344,126.990997').split(',').map(Number), inspect: false, press: target => phone ? target.tap() : target.click(), wait: { timeout: 120000 } });
  await turnClock(page, '14:00');
  await page.waitForFunction(() => window.__lqCheat && window.__lqCheat.state().clock > 1 && document.querySelector('#overlay').hidden, null, { timeout: 120000, polling: 250 });
  await page.evaluate(options => { void window.__lqCheat.runParts(options); }, Object.fromEntries(Object.entries(wanted).filter(([, each]) => each !== undefined)));
  // 결과를 읽는 일이 재는 구간에 끼지 않게 10초에 한 번만 읽는다.
  for (;;) {
    await new Promise(done => setTimeout(done, 10000));
    told = await page.evaluate(() => window.__lqCheat.parts) ?? told;
    write();
    if (told?.complete) break;
  }
  console.log(partsSheet(told));
  code = !told.problem && !told.stopped && !told.errors?.length && !outside.length && told.rows.length ? 0 : 1;
} catch (error) { console.error(error); outside.push(String(error.message).slice(0, 300)); write(); }
await stop(code);
