/* global window, document */
// 정본: [기여도 분해와 극단시험의 FPS 표시](../design/BATTLE-CANON.md#치트-검증판)
// 전투를 열어 장의 시간을 재는 대본은 모두 게임의 FPS 표시를 켠 채로 잰다. 표시가 꺼진 판은 결과를 버린다.
export const dark = 'FPS 표시가 꺼져 있음';

/** 게임보다 먼저 넣는다. `page.addInitScript(showFps)`. 게임은 전투를 열 때 이 값을 읽는다. */
export function showFps() {
  if (window !== window.top) return;
  try { window.localStorage.setItem('lq-battle-fps', '1'); } catch { /* 빈 문서에는 저장소가 없다. */ }
}
/** 페이지 안에서 돈다. */
export const fpsShown = () => document.querySelector('#battle-meter')?.hidden === false;

/** 재기 전과 잰 뒤에 부른다. */
export async function needFps(page, when) {
  if (!await page.evaluate(fpsShown)) throw new Error(`${dark}: ${when}`);
}
