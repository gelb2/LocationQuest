// 정본: [느린 기기](../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
// 60 frames a second leave 16.7 ms. A median gap past 18.4 ms means most frames waited for a second refresh.
export const frameTarget = 1000 / 60;
const slow = frameTarget * 1.1, longGap = 400, sample = 36, gain = .93;

/** Keeps the map at 60 frames a second by measurement alone. A device that misses it first draws fewer pixels,
 * down to `least` per screen point, then gives up the heavy passes one at a time in the order of `steps`. */
export function frameBudget(ratio, { resize, steps = [] }, { least = Math.min(1, ratio * .8) } = {}) {
  let current = ratio, gaps = [], before, passes = false, next = 0;
  return {
    frame(gap) {
      // A hidden tab or a first load leaves one very long gap that says nothing about drawing.
      if (gap > longGap || next >= steps.length && passes) return;
      gaps.push(gap);
      if (gaps.length < sample) return;
      const middle = gaps.sort((a, b) => a - b)[sample >> 1];
      gaps = [];
      if (!passes && before && middle > before.middle * gain) {
        // Fewer pixels did not help, so the pixels are not what is slow. Give the sharper picture back.
        current = before.ratio;
        before = undefined;
        passes = true;
        resize(current);
        return;
      }
      before = undefined;
      if (middle <= slow) return;
      if (!passes && current > least) {
        before = { middle, ratio: current };
        current = Math.max(least, Math.round(current * 80) / 100);
        resize(current);
        return;
      }
      passes = true;
      if (next < steps.length) steps[next++]();
    },
  };
}
