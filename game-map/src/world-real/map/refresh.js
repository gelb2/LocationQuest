// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
const sixty = 1000 / 60;

/** 화면이 한 번 갱신되는 시간(ms). 최근 64장 간격의 가운데 값으로 알아내며, 60Hz보다 느리게 나오면 60Hz로 본다.
 * 브라우저가 재는 간격은 60Hz에서도 14~20ms로 흔들리므로 14.5ms보다 짧을 때만 빠른 화면으로 본다. */
export function refreshTime(count = 64) {
  const gaps = new Float32Array(count), order = new Float32Array(count);
  let at = 0, time = sixty;
  return {
    get time() { return time; },
    seen(gap) {
      gaps[at++] = gap;
      if (at < count) return;
      at = 0;
      order.set(gaps);
      order.sort();
      const middle = order[count >> 1];
      time = middle < 14.5 ? Math.max(1000 / 240, middle) : sixty;
    },
  };
}
