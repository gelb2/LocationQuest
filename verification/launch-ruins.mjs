// 정본: [뒤로 내렸다 돌아올 때](../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// 투입 검사의 `무너진 채 다시 열기`. 전투에서 건물 셋을 무너뜨리고 화면을 내려 저장한 뒤, 같은 주소를 새로 열어 전투와 잔해가 다시 서는지 본다.
import assert from 'node:assert/strict';

const count = 3, spare = 2, fallMs = 40000;
const running = page => page.waitForFunction(() => window.__battle?.field.clock > .5 && document.getElementById('overlay')?.hidden !== false && !document.querySelector('[data-loading]:not([hidden])'), null, { timeout: 120000 });
/** 고른 건물의 상태. 다른 잔해에 자리를 내준 덩어리는 `scraps` 에 빈 값으로 남으므로, 빈 값이 아닌 덩어리가 있어야 잔해가 놓인 것이다. */
const states = (page, keys) => page.evaluate(keys => [...window.__battle.field.tiles.values()].flatMap(tile => tile.houses ?? []).filter(b => keys.includes(b.key)).map(b => ({ key: b.key, state: b.state, rubble: Boolean(b.rubbleMesh?.userData.scraps?.some(Boolean)) })), keys);

/** 가까운 건물 다섯을 때려 셋이 무너지면 그 열쇠를 돌려준다. 모형을 읽는 중인 건물은 바로 무너지지 않아 둘을 더 고르고, 선 것은 다시 때린다. */
async function topple(page) {
  const from = Date.now();
  let fell;
  do {
    fell = await page.evaluate(most => {
      const { field, tankRoot, game } = window.__battle, { x, z } = tankRoot.position;
      window.felling ??= field.near(x, z, 120).filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').slice(0, most);
      for (const b of window.felling) if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new (tankRoot.position.constructor)(b.x, b.baseY + 3, b.z));
      return window.felling.filter(b => b.state === 'ruined' && b.rubbleMesh?.userData.scraps?.some(Boolean)).map(b => b.key);
    }, count + spare);
    await page.waitForTimeout(500);
  } while (fell.length < count && Date.now() - from < fallMs);
  assert.ok(fell.length >= count, `건물 ${count}채가 무너지지 않았다: ${fell.length}채`);
  return fell;
}

export async function reopenInRuins(page, report, address) {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await running(page);
  report.toppled = await topple(page);
  // 화면을 내리는 순간 게임이 스스로 저장한다.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  const noted = await page.evaluate(() => Object.entries(window.__battle.field.ruinsLeft().tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id)));
  assert.deepEqual(report.toppled.filter(key => !noted.includes(key)), [], '무너진 건물이 저장에 없다');
  const before = report.errors.length;
  await page.goto('about:blank');
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  // 전투가 서지 않으면 기다림이 끝날 때까지 말이 없으므로, 콘솔의 까닭을 함께 적는다.
  await running(page).catch(error => { throw new Error(`무너진 건물이 저장된 채로 다시 열자 전투가 서지 않았다: ${report.errors.slice(before, before + 3).join(' / ') || error.message}`); });
  report.reopened = await states(page, report.toppled);
  assert.deepEqual(report.reopened.filter(b => b.state === 'ruined' && b.rubble).map(b => b.key).sort(), [...report.toppled].sort(), '무너진 건물이 잔해로 놓이지 않았다');
  assert.deepEqual(report.errors, []);
}
