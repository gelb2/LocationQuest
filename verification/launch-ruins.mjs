// 정본: [뒤로 내렸다 돌아올 때](../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
// 투입 검사의 `무너진 채 다시 열기`. 전투에서 건물 셋을 무너뜨리고 화면을 내려 저장한 뒤 탭을 새로 연다. 전투의 주소로 열어도 첫 화면이 뜨고, 거기서 `아르고스 투입`을 누르면 전투와 잔해가 다시 서는지 본다. `__battle` 을 읽으므로 치트 빌드를 연다.
import assert from 'node:assert/strict';
import { battleReady, chooseBattle, expectBuildings, openHome, refuseAddress, toppleBuildings } from './mode-entry.mjs';

const count = 3;

export async function reopenInRuins(page, report, origin) {
  await openHome(page, origin, 'debug&seed=2');
  await chooseBattle(page);
  const { keys } = await toppleBuildings(page, count);
  report.toppled = keys;
  const address = page.url();
  // 화면을 내리는 순간 게임이 스스로 저장한다.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  });
  const noted = await page.evaluate(() => Object.entries(window.__battle.field.ruinsLeft().tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id)));
  assert.deepEqual(keys.filter(key => !noted.includes(key)), [], '무너진 건물이 저장에 없다');
  const before = report.errors.length;
  await page.goto('about:blank');
  await refuseAddress(page, address);
  // 전투가 서지 않으면 기다림이 끝날 때까지 말이 없으므로, 콘솔의 까닭을 함께 적는다.
  await chooseBattle(page, { resumes: true, wait: { timeout: 120000 } })
    .catch(error => { throw new Error(`무너진 건물이 저장된 채로 다시 열자 전투가 서지 않았다: ${report.errors.slice(before, before + 3).join(' / ') || error.message}`); });
  await battleReady(page);
  report.reopened = await expectBuildings(page, keys, '잔해', '이어서 연 전투');
  assert.deepEqual(report.errors, []);
}
