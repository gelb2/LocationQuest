// 정본: [느린 기기](../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
// 60 frames a second leave 16.7 ms. A median gap past 18.4 ms means most frames waited for a second refresh.
export const frameTarget = 1000 / 60;
const slow = frameTarget * 1.1, longGap = 400, sample = 36;

/** Keeps the exploration map at 60 frames a second by measurement alone. A device that misses it gives up the heavy passes one at a time
 * in the order of `steps`. The drawing resolution never changes. Each step is called with true to lower and false to raise.
 * 전투는 화질을 낮추지 않는다. 투입할 때 낮춘 것을 되돌리고, 탐색으로 나올 때 다시 낮춘다. */
export function frameBudget(steps) {
  let gaps = [], next = 0, holds = 0, lifted = false;
  return {
    frame(gap) {
      // A hidden tab or a first load leaves one very long gap that says nothing about drawing.
      if (gap > longGap || holds || lifted || next >= steps.length) return;
      gaps.push(gap);
      if (gaps.length < sample) return;
      const middle = gaps.sort((a, b) => a - b)[sample >> 1];
      gaps = [];
      if (middle > slow) steps[next++](true);
    },
    /** 전투를 준비하는 동안의 늦은 프레임은 세지 않는다. */
    async hold(work) {
      holds++;
      try { return await work(); }
      finally { holds--; gaps = []; }
    },
    lift(on) {
      if (on === lifted) return;
      lifted = on;
      gaps = [];
      for (let i = 0; i < next; i++) steps[i](!on);
    },
  };
}
