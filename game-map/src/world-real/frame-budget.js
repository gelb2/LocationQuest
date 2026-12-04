const slow = 46, longGap = 400, sample = 36, gain = .93;

/** Lowers the drawing resolution while a device misses the map's 30 frames a second and the lower one helps. */
export function frameBudget(ratio, apply, { least = .75 } = {}) {
  let current = ratio, settled = false, gaps = [], before;
  return {
    frame(gap) {
      // A hidden tab or a first load leaves one very long gap that says nothing about drawing.
      if (settled || gap > longGap) return;
      gaps.push(gap);
      if (gaps.length < sample) return;
      const middle = gaps.sort((a, b) => a - b)[sample >> 1];
      gaps = [];
      if (before && middle > before.middle * gain) {
        // Fewer pixels did not help, so something else is slow. Give the sharper picture back.
        current = before.ratio;
        settled = true;
        apply(current);
        return;
      }
      if (middle < slow || current <= least) {
        settled = current <= least;
        before = undefined;
        return;
      }
      before = { middle, ratio: current };
      current = Math.max(least, Math.round(current * 80) / 100);
      apply(current);
    },
  };
}
