// 정본: [나가기와 들어가기](../design/BATTLE-CANON.md#루프-결산-리포트)
// 브라우저 검사가 전투에서 나오는 길. 단추는 멈춤 화면에 있고 첫 화면으로만 나간다. 서울은 결산 판에서 한 번 더 고르고, 경기 광주에는 판이 없다.
import assert from 'node:assert/strict';
import { checkHomeAddress, homeReady } from './mode-entry.mjs';

/** 멈춤 화면을 열고 나가기 단추가 정본의 것뿐인지 본다. `press` 는 휴대폰에서 두드리고 데스크톱에서 누른다. */
async function pause(page, seoul) {
  await page.keyboard.press('Escape');
  await page.locator('#battle-command [data-exit=home]').waitFor({ timeout: 60000 });
  assert.deepEqual(await page.locator('#battle-command [data-exit]').evaluateAll(buttons => buttons.map(button => button.dataset.exit)), seoul ? ['resortie', 'home'] : ['home'], '멈춤 화면의 나가기 단추가 다르다');
  // 화면이 바뀐 뒤 0.35초 안의 누름은 게임이 받지 않는다.
  await page.waitForTimeout(400);
}
/** 결산 판에서 고른 나가기를 누른다. 판에도 둘러보기로 가는 단추는 없다. */
async function settle(page, press, name) {
  const panel = page.locator('#battle-debrief[data-modal]'), go = panel.locator('.debrief-go');
  await go.waitFor({ timeout: 60000 });
  assert.equal((await go.textContent()).trim(), name);
  assert.equal(await panel.locator('button:visible', { hasText: /탐색|둘러보기|자유모드/u }).count(), 0, '결산 판에 둘러보기로 가는 단추가 있다');
  await page.waitForTimeout(400);
  await press(go);
}

/** 첫 화면으로 나간다. 둘러보기는 거기서 다시 고른다(mode-entry.mjs). */
export async function leaveBattle(page, press = target => target.click()) {
  const seoul = new URL(page.url()).searchParams.get('city') !== 'gwangju';
  await pause(page, seoul);
  await press(page.locator('#battle-command [data-exit=home]'));
  if (seoul) await settle(page, press, '메인화면으로 나가기');
  await homeReady(page);
  checkHomeAddress(page.url());
}

/** 서울의 재출격. 첫 화면을 거치지 않고 다음 회차가 시작될 때까지 기다린다. */
export async function sortieAgain(page, press = target => target.click()) {
  await pause(page, true);
  await page.evaluate(() => { window.sorties = 0; addEventListener('lq:argos-resortie', () => { window.sorties++; }, { once: true }); });
  await press(page.locator('#battle-command [data-exit=resortie]'));
  await settle(page, press, '재출격');
  await page.waitForFunction(() => window.sorties === 1 && document.body.hasAttribute('data-battle') && !document.querySelector('#battle-debrief[open], #battle-command[data-paused]')
    && ![...document.querySelectorAll('[data-loading]:not([hidden])')].some(screen => screen.checkVisibility({ visibilityProperty: true })), null, { timeout: 90000 });
  assert.ok(new URL(page.url()).searchParams.has('battle'), '재출격한 주소에 전투가 없다');
}
