// 시간이 아니라 수를 세는 확인. 전투 중 새 요청·새 셰이더·오류, 두 번 맡긴 건물, 나간 뒤 남은 조각, 드나들며 남는 버퍼.
// node counts.mjs <쓸 파일.json> <이름=주소> <fight|twice|leave|buffers|mirror> [phone|desk]
import { writeFileSync } from 'node:fs';
import { leaveBattle } from '../leave-battle.mjs';
import { chooseBattle, chooseExplore, goHome } from '../mode-entry.mjs';
import { beforeEntry, calm, openBattle, openPage, ruin } from './page.mjs';

const [out, run, what, size = 'phone'] = process.argv.slice(2), [side, origin] = run.split('='), result = { side, what, size, values: {}, errors: [] };
const { browser, page, errors } = await openPage({ size: size === 'phone' ? [844, 389, 3] : [1280, 800, 1], touch: size === 'phone', free: false, gauge: false }); page.setDefaultTimeout(90_000);
let watching = false; const asked = [];
page.on('request', q => { const { pathname, protocol } = new URL(q.url()); if (watching && protocol.startsWith('http') && !pathname.startsWith('/api/')) asked.push(pathname); });
page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text()) || /WebGL|GL_INVALID/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.addInitScript(() => {
  const G = WebGL2RenderingContext.prototype, live = window.__live = { linked: 0, buffers: 0 };
  const wrap = (name, more) => { const f = G[name]; G[name] = function (...a) { more(a); return f.apply(this, a); }; };
  wrap('linkProgram', () => live.linked++); wrap('createBuffer', () => live.buffers++); wrap('deleteBuffer', a => { if (a[0]) live.buffers--; });
});
const open = async (at, clock = '14:00') => { await openBattle(page, origin, ['yongsan', at], { clock }); await fighting(); };
const fighting = () => page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false && window.__battle.field.clock > 1);
const press = target => size === 'phone' ? target.tap() : target.click();
// 나온 곳은 첫 화면이다. 둘러보기까지 들어가 나온 뒤의 지도에서 센다. 옛 판은 나가면 바로 둘러보기다.
const old = beforeEntry(origin), find = s => page.locator(s).first();
const leave = async () => {
  if (old) { await press(find('#battle-pause')); await page.locator('#battle-command[data-paused]').waitFor(); await page.waitForTimeout(450); await press(find('#battle-command [data-exit=explore]')); await page.locator('#battle-debrief[data-modal]').waitFor(); await page.waitForTimeout(450); await press(find('#battle-debrief .debrief-go')); await page.waitForFunction(() => !document.body.hasAttribute('data-battle')); }
  else { await leaveBattle(page, press); await chooseExplore(page, { press }); }
  await page.waitForTimeout(2500);
};
const enter = async () => {
  if (old) { await press(find('#mode-switch')); await page.locator('.argos-operation[open] [data-go]:enabled').waitFor(); await press(find('.argos-operation[open] [data-go]:enabled')); await page.waitForFunction(() => document.body.hasAttribute('data-battle')); await page.waitForTimeout(1500); if (!await page.evaluate(() => Boolean(window.__battle?.game))) await page.touchscreen?.tap(420, 200).catch(() => {}); }
  else { await goHome(page, { press }); await chooseBattle(page, { press }); }
  await fighting();
};
const hall = far => page.evaluate(async far => { const B = window.__battle, [x, z] = B.world.frame.point(127.052749, 37.598697); B.position({ at: [x + 20, z + far], yaw: Math.PI }); B.field.lockDrive(true); B.late.enemyFireEnabled = false; const end = performance.now() + 60_000; let h; while (!h && performance.now() < end) { h = [...B.field.tiles.values()].flatMap(t => t.houses ?? []).find(h => h.item?.id === 'gis_buildings/11230000232350:0'); await new Promise(r => setTimeout(r, 250)); } window.__hall = h; await new Promise(r => setTimeout(r, 3500)); return Boolean(h); }, far);
const jobs = {
  // 60초 동안 자동으로 달리며 싸우고, 둘레를 부수고, 시점을 바꾼다.
  async fight() {
    await open('37.566344,126.990997'); await page.waitForTimeout(3000); const before = await page.evaluate(() => ({ linked: window.__live.linked, programs: window.__battle.renderer.info.programs.length })); watching = true;
    await page.evaluate(() => { const B = window.__battle; B.late.mainAutoAim = true; B.field.startAutomaticDrive?.(); });
    for (let i = 0; i < 12; i++) { await page.evaluate(i => { const B = window.__battle, { x, z } = B.tankRoot.position, V = B.tankRoot.position.constructor; B.late.tgtDist = [9, 34, 60, 185][i % 4]; B.late.tgtPitch = i % 4 === 3 ? .95 : .36; B.game.fireSalvo(); for (const b of B.field.near(x, z, 120).filter(b => !b.isDeck && !b.lasting && !b.over && b.state === 'intact').slice(0, 2)) B.game.damageBuilding(b, b.maxHp * 4, new V(b.x, b.baseY + 3, b.z)); }, i); await page.waitForTimeout(5000); }
    const after = await page.evaluate(() => ({ linked: window.__live.linked, programs: window.__battle.renderer.info.programs.length, clock: window.__battle.field.clock }));
    result.values = { 'new-shaders': after.linked - before.linked, 'new-programs': after.programs - before.programs, 'new-requests': asked.length, clock: after.clock }; result.asked = [...new Set(asked)].slice(0, 40);
  },
  async twice() {
    await open('37.598697,127.052749'); await calm(page); result.found = await hall(155);
    result.values = await page.evaluate(async () => { const h = window.__hall, B = window.__battle, V = B.tankRoot.position.constructor, frame = () => new Promise(r => requestAnimationFrame(r)), hit = () => B.game.damageBuilding(h, h.maxHp * 4, new V(h.x, h.baseY + 4, h.z)), ids = []; hit(); ids.push(h.ahead?.id ?? null); for (let i = 0; i < 2; i++) { await frame(); hit(); ids.push(h.ahead?.id ?? null); } let wait = 0; while (!(h.fellAt > 0) && wait < 300) { await frame(); wait++; ids.push(h.ahead?.id ?? null); } let changed = 0, last = ids[0]; for (const id of ids.slice(1)) { if (id !== last && id !== null) changed++; last = id; } return { changed, wait, ids: [...new Set(ids)].length }; });
  },
  async leave() {
    await open('37.598697,127.052749'); await calm(page); result.found = await hall(85); await page.waitForTimeout(6000);
    const held = () => page.evaluate(() => window.__battle?.field.cutsAhead?.() ?? window.__cuts?.()); await page.evaluate(() => { const f = window.__battle.field; window.__cuts = () => f.cutsAhead?.(); });
    const before = await held(); await leave(); const after = await page.evaluate(() => window.__cuts()); result.before = before; result.after = after; result.values = { 'before-mb': (before?.held ?? 0) / 1e6, 'after-mb': (after?.held ?? 0) / 1e6 };
  },
  async buffers() {
    await open('37.563177,126.987392'); const left = [];
    for (let i = 0; i < 5; i++) { await calm(page); await ruin(page, 2, 20); await leave(); left.push(await page.evaluate(() => window.__live.buffers)); if (i < 4) await enter(); }
    result.left = left; result.values = { grown: left[4] - left[0] };
  },
  // 물 거울을 그리는 장에 전투 장면의 행렬을 또 맞추는지 센다. 운영판에서 1이 나와야 거울이 그려진 자리다.
  async mirror() {
    await open('37.51775,126.958042'); await calm(page); await page.waitForTimeout(6000);
    result.values = await page.evaluate(async () => { const B = window.__battle, scene = B.scene, own = scene.updateMatrixWorld; let n = 0; scene.updateMatrixWorld = function (...a) { if (!B.drawn?.drawing) n++; return own.apply(this, a); }; const most = async yaw => { window.__tie = { tgtDist: 60, tgtPitch: .5, tgtYaw: yaw }; Object.assign(B.late, { camYaw: yaw }); await new Promise(r => setTimeout(r, 1500)); let top = 0; for (let i = 0; i < 60; i++) { n = 0; await new Promise(r => requestAnimationFrame(r)); top = Math.max(top, n); } return top; }; const turns = []; for (let k = 0; k < 6; k++) turns.push(await most(k * Math.PI / 3)); return { most: Math.max(...turns), least: Math.min(...turns), extra: Math.max(...turns) - Math.min(...turns) }; });
  },
};
try { await jobs[what](); } catch (error) { result.failed = String(error.stack ?? error).slice(0, 400); } finally { await browser.close(); }
result.errors = errors; writeFileSync(out, JSON.stringify(result, null, 1)); console.log(side, what, size, JSON.stringify(result.values), result.asked?.length ? '새 요청 ' + result.asked.slice(0, 5).join(' ') : '', result.failed ? '실패 ' + result.failed : '', errors.length ? '오류 ' + JSON.stringify(errors.slice(0, 3)) : '');
process.exit(result.failed || errors.length ? 1 : 0);
