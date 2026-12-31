// 휴대폰 크기에서 사람이 누르는 차례로 지난다: 첫 화면 → 탐색 → 첫 화면 → 투입(로딩 화면 건너뛰기) → 40채 부수기 → 멈춤 → 첫 화면 → 탐색(원형) → 첫 화면 → 다시 투입(잔해) → 부수기.
// 예외, 콘솔 오류, WebGL의 말, 없는 파일이 하나라도 있으면 실패다. node ride.mjs <기록 폴더> <이름=주소>
import { mkdirSync, writeFileSync } from 'node:fs';
import { chooseExplore, expectBuildings, goHome, homeReady } from '../mode-entry.mjs';
import { beforeEntry, openPage, ruin } from './page.mjs';
const [out, run] = process.argv.slice(2), [side, origin] = run.split('='), old = beforeEntry(origin); mkdirSync(out, { recursive: true });
const { browser, page, errors } = await openPage({ size: [844, 390, 3], free: false, gauge: false }), missing = new Set(), began = Date.now(), steps = [];
page.setDefaultTimeout(60_000);
page.on('console', m => { if (m.type() === 'error' || /WebGL|GL_|Context Lost/.test(m.text())) errors.push(m.type() + ' ' + m.text().slice(0, 400)); });
page.on('response', r => { if (r.status() >= 400) missing.add(r.status() + ' ' + new URL(r.url()).pathname); });
page.on('crash', () => errors.push('탭이 죽음'));
const note = (what, more = '') => { steps.push([((Date.now() - began) / 1000).toFixed(1), what, more]); console.log(...steps.at(-1).slice(0, 2), JSON.stringify(more)); };
const shot = name => page.screenshot({ path: `${out}/${side}-${name}.jpg`, type: 'jpeg', quality: 82 }).catch(() => {});
/** 투입 화면을 열고 출발한다. 로딩 화면이 있는 판이면 한 번 두드려 넘긴다. */
async function go(name) {
  await page.locator(old ? '#mode-switch' : '#boot [data-entry=battle]').click(); const start = page.locator('.argos-operation[open] [data-go]:enabled'); await start.waitFor(); await start.click();
  for (const end = Date.now() + 90_000; ; await page.waitForTimeout(500)) {
    const state = await page.evaluate(() => ({ opening: Boolean(document.querySelector('#argos-opening')), ready: Boolean(document.body.hasAttribute('data-battle') && window.__battle?.field?.ready && window.__battle.field.clock > 1.5) })).catch(() => ({}));
    if (state.ready && !state.opening) break; if (state.opening) await page.touchscreen.tap(420, 195); if (Date.now() > end) throw new Error('전투가 90초 안에 열리지 않았다');
  }
  note(name, await page.evaluate(() => { const { x, z } = window.__battle.tankRoot.position; return [x, z].map(Math.round); }));
}
try {
  await page.goto(origin + '/game-map/home.html?debug&seed=2', { waitUntil: 'domcontentloaded' });
  await page.locator('#boot:not([data-loading]) [data-entry=explore]').click(); await page.waitForFunction(() => performance.getEntriesByName('서울 하강 완료').length); await page.waitForTimeout(1500); note('탐색 지도');
  if (!old) await goHome(page);
  await go('투입'); note('부순 집', await ruin(page, 40)); await shot('1-부순뒤');
  const fell = await page.evaluate(() => window.__fell.filter(b => b.state === 'ruined').map(b => b.key));
  // 창이 뜬 직후의 누름은 게임이 받지 않는다(잘못 누름을 막는다). 사람처럼 잠깐 보고 누른다.
  await page.locator('#battle-pause').click(); await page.waitForTimeout(600); await page.locator(`#battle-command [data-exit=${old ? 'explore' : 'home'}]`).click(); await page.waitForTimeout(900); await page.locator('#battle-debrief .debrief-go').click();
  await page.waitForFunction(() => !document.body.hasAttribute('data-battle'));
  if (!old) { await homeReady(page); note('첫 화면'); await shot('2-첫화면'); await chooseExplore(page); await expectBuildings(page, fell, '원형', '나와서 연 둘러보기'); note('둘러보기의 원형', fell.length); }
  await page.waitForTimeout(2000); note('나감'); await shot('2-탐색');
  if (!old) await goHome(page);
  await go('다시 투입'); if (!old) { await expectBuildings(page, fell, '무너짐','이어서 투입한 전투'); note('다시 투입한 전투의 잔해', fell.length); } const again = await ruin(page, 8); note('다시 부순 집', again); if (again < 8) errors.push('다시 투입한 전투에서 건물이 무너지지 않았다: ' + again); await shot('3-다시');
} catch (error) { errors.push('대본 ' + String(error.message).slice(0, 300)); await shot('실패'); }
note('오류 ' + errors.length, [...new Set(errors)].slice(0, 6)); note('없는 파일 ' + missing.size, [...missing].slice(0, 6));
writeFileSync(`${out}/ride-${side}.json`, JSON.stringify({ steps, errors, missing: [...missing] }, null, 1)); await browser.close(); process.exit(errors.length || missing.size ? 1 : 0);
