// 정본: [느린 기기](../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
// 전투의 프레임 예산. 일반 지도의 예산(world-real/frame-budget.js)은 절반이 늦어야 움직이지만, 전투는 열다섯 장에 한 장만 늦어도 화소를 줄이고 여유가 돌아오면 되돌린다.
const sample = 60, late = 20, longGap = 400; // 프레임 60장마다, 20ms 를 넘긴 장을 센다
const many = 4, down = .84, up = 1.15, calm = 9, wary = 45, warm = 3, pixels = 4.5e6; // 여유를 확인하는 묶음 수(약 9초), 올렸다가 늦어졌을 때 기다리는 묶음 수, 열린 직후 세지 않는 묶음 수, 처음 그리는 화소 수의 상한

/** 큰 화면은 처음부터 이 화소 수로 연다(M4 Pro 에서 잰 값). 여유가 있으면 올라간다. `points` 는 화면 점의 수다. */
export const firstRatio = (sharp, points) => Math.min(sharp, Math.max(1, Math.sqrt(pixels / points)));

/** `least` 는 화면 점 하나에 그리는 화소의 하한이다. 그 아래로도 늦으면 `steps` 를 하나씩 내려놓는다. */
export function battlePace(sharp, { resize, steps = [] }, least = Math.max(1, sharp * .55), first = sharp) {
  let ratio = first, frames = 0, slow = 0, quiet = 0, wait = calm, before, vain = 0, raised = false, next = 0, opening = warm;
  const set = value => { ratio = Math.max(least, Math.min(sharp, value)); resize(ratio); };
  if (first < sharp) resize(first);
  return {
    get ratio() { return ratio; },
    frame(gap) {
      if (gap > longGap) return;
      if (gap > late) slow++;
      if (++frames < sample) return;
      const count = slow;
      frames = slow = 0;
      // 열린 직후에는 남은 조각을 짓느라 늦는다. 화소 탓이 아니므로 세지 않는다.
      if (opening > 0) { opening--; return; }
      if (count < many) {
        before = undefined; vain = 0; raised &&= quiet < 2;
        if (++quiet >= wait && ratio < sharp) { quiet = 0; raised = true; set(ratio * up); }
        return;
      }
      quiet = 0;
      if (raised) { raised = false; wait = wary; }
      // 화소를 줄여도 늦은 장이 줄지 않으면 화소 탓이 아니다. 두 번 헛되면 되돌리고 한동안 그대로 둔다.
      vain = before !== undefined && count > before * .8 ? vain + 1 : 0;
      before = count;
      if (vain > 1) { vain = -9; set(ratio / down / down); return; }
      if (vain < 0) return;
      if (ratio > least) set(ratio * (count > sample / 4 ? .76 : down));
      else if (next < steps.length) steps[next++]();
    },
  };
}
