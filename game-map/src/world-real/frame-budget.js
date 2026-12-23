// 정본: [느린 기기](../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
// 60 frames a second leave 16.7 ms. A median gap past 18.4 ms means most frames waited for a second refresh.
export const frameTarget = 1000 / 60;
const slow = frameTarget * 1.1, longGap = 400, sample = 36;

/** Keeps the map at 60 frames a second by measurement alone. A device that misses it gives up the heavy passes one at a time
 * in the order of `steps`. The drawing resolution never changes. */
export function frameBudget(steps) {
  let gaps = [], next = 0;
  return {
    frame(gap) {
      // A hidden tab or a first load leaves one very long gap that says nothing about drawing.
      if (gap > longGap || next >= steps.length) return;
      gaps.push(gap);
      if (gaps.length < sample) return;
      const middle = gaps.sort((a, b) => a - b)[sample >> 1];
      gaps = [];
      if (middle > slow) steps[next++]();
    },
  };
}
