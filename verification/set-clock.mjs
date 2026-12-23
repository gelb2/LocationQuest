// 정본: [타임랩스](../design/LIGHTING-EFFECTS-CANON.md#타임랩스)
/** 지도의 시계를 그날의 `minute` 분으로 옮긴다. 사람이 쓰는 키(Home, PageUp, Shift+방향키, 방향키)로 돌린다. */
export async function setClock(page, minute) {
  const keys = ['Home', ...Array(Math.floor(minute / 60)).fill('PageUp'), ...Array(Math.floor(minute % 60 / 10)).fill('Shift+ArrowUp'), ...Array(minute % 10).fill('ArrowUp')];
  const dial = page.locator('#timeline .time-dial');
  await dial.focus();
  for (const key of keys) await page.keyboard.press(key);
  await dial.evaluate(element => element.blur());
}
