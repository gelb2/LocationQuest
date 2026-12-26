// 정본: [나가기와 들어가기](../design/BATTLE-CANON.md#루프-결산-리포트)
// 브라우저 검사가 전투에서 탐색으로 나오는 길. 단추는 멈춤 화면에 있고, 서울은 결산 판에서 한 번 더 고른다. 경기 광주에는 판이 없다.

/** `press` 는 휴대폰에서 두드리고 데스크톱에서 누른다. 화면이 바뀐 뒤 0.35초 안의 누름은 게임이 받지 않는다. */
export async function leaveBattle(page, press = target => target.click()) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await press(page.locator('#battle-command [data-exit=explore]'));
  await page.waitForTimeout(400);
  const go = page.locator('#battle-debrief[data-modal] .debrief-go');
  if (await go.isVisible()) await press(go);
  await page.waitForFunction(() => !document.body.hasAttribute('data-battle') && !document.querySelector('[aria-busy=true]:is(#mode-switch, [data-exit], .debrief-go)'), null, { timeout: 60000 });
}
