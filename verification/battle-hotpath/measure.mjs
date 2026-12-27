// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
// 실행 인수는 계측판 주소, 비어 있는 출력 경로, chrome 또는 webkit.
import { launchGameChrome } from '../cheat/chrome.mjs';
import { webkit } from 'playwright-core';
import { takeSlot } from '../../game-map/tools/capture-slot.mjs';
import { writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { address, prepareScenario, exercise, assertScenario } from './scenario.mjs';
import { installMeter, changes } from './meter.mjs';
import { needFps, showFps } from '../fps-meter.mjs';
const [origin, out, engine = 'chrome'] = process.argv.slice(2);
if (!['chrome', 'webkit'].includes(engine) || new URL(origin).hostname !== '127.0.0.1') throw Error('로컬 계측 빌드만 지정한다.');
mkdirSync(out, { recursive: true });
const path = join(out, 'meter.ndjson');
writeFileSync(path, '', { flag: 'wx' });
const log = row => appendFileSync(path, JSON.stringify(row) + '\n');
await takeSlot(console.log, {handleSignals:false});
const engineInfo = {};
const browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ audible: true, report: engineInfo });
for (const sig of ['SIGTERM','SIGINT']) process.once(sig, async () => { await browser.close(); process.exit(143); });
let faults = 0;
try {
  const page = await browser.newPage({viewport:{width:1440, height:900},deviceScaleFactor:1,locale:'ko-KR', serviceWorkers:'block'});
  function fault(text) {
    if (++faults < 55) log({ error: text.slice(0,1000) });
  }
  page.on('pageerror', e => fault(e.stack ?? e.message));
  page.on('crash', () => fault('browser crash'));
  page.on('console', m => {
    if (m.type() === 'error' || /GL_INVALID|buffer is not big|lost context|WebGL: INVALID|invalid mailbox|not a shared image/iu.test(m.text())) fault(m.text());
  });
  page.on('response', r => { if (r.status()>=400) fault(new URL(r.url()).pathname+' '+r.status()); });
  page.on('request',r=>{if(!['HEAD','GET'].includes(r.method())) fault('write '+new URL(r.url()).pathname);});
  await page.addInitScript(showFps);
  await page.addInitScript(installMeter);
  log({ engine, version: browser.version(), address, ...engineInfo });
  await page.goto(origin + address, { waitUntil:'domcontentloaded' });
  log({site:await prepareScenario(page)});
  await needFps(page, '재기 전');
  await page.screenshot({path:join(out,'before.jpg'),quality:85});
  log({before:await page.evaluate(()=>window.hotpathMeter.begin())});
  let row, result;
  try { row = await exercise(page, 32); }
  finally {
    result = await page.evaluate(()=>window.hotpathMeter.finish());
    log({result});
    log({scenario:row});
    log({counts:changes(result), faults});
    console.log(JSON.stringify({counts:changes(result), faults}));
    await page.screenshot({path:join(out,'after.jpg'),quality:85});
  }
  await needFps(page, '재는 동안');
  assertScenario(row);
  const d = changes(result);
  const a = result.poolsBefore.batches, b = result.poolsAfter.batches;
  if (!a.sealed || !b.sealed || a.groups !== b.groups || a.registered !== b.registered) throw Error('전투 도중 묶음이 바뀌었습니다.');
  if (faults || d.seconds<30 || !d.ticks || !d.audioStarts || d.peak>d.limit || d.cooldownMs<40 || d.cooldownMs>60 ||
      result.from.audioContexts!==1 || result.to.audioContexts!==1 || !result.to.audioState.includes('running') ||
      Object.keys(result.events).length || d.geometries || d.textures || d.battleChildren || d.worldChildren) throw Error('전투 실측 기준 미달');
  log({ runtime: 'pass' });
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0];
  if (page && !page.isClosed()) {
    log({state: await page.evaluate(()=>({body:document.body.innerText.slice(-480), clock:window.__battle?.field.clock,
      stats:window.__battle?.field.stats, overlay:document.querySelector('#overlay')?.hidden})).catch(()=>null)});
    await page.screenshot({path:join(out,'failure.jpg'),timeout:3500}).catch(()=>{});
  }
  log({ runtime: 'fail', reason: error.stack });
  console.error(error.message);
  process.exitCode=1;
} finally {
  await browser.close();
}
