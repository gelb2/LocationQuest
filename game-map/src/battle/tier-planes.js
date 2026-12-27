// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 건물을 층 묶음으로 나누는 높이와 평면. 화면(ruin-tiers.js)과 작업 스레드(cut-job.js)가 같은 값으로 자른다.

// 건물 하나를 자르는 동안 다시 쓰는 것.
const levels = [], planes = [], under = [0, 1, 0, 0], over = [0, -1, 0, 0];
/** 층수 나누기는 원본과 같고, 나누는 높이는 그 건물의 층에 맞춘다. */
export function markLevels(h, floor) {
  const count = h >= 60 ? 7 : h >= 40 ? 6 : h >= 26 ? 5 : h > 16 ? 4 : 2;
  levels.length = 0;
  levels.push(-Infinity);
  for (let t = 1; t < count; t++) { const level = t === 1 ? Math.max(1, Math.round(Math.min(4.2, h * .28) / floor)) * floor : Math.round((h / count * t) / floor) * floor; if (level > (levels.at(-1) === -Infinity ? 0 : levels.at(-1)) + .5 && level < h - .5) levels.push(level); }
  levels.push(Infinity);
  return levels;
}
/** 낮은 건물은 맞은 쪽과 먼 쪽 두 덩이로도 자른다. 맞은 쪽이 먼저 무너진다. */
export const halvesOf = (tall, px, pz) => tall ? [null] : [[-px, 0, -pz, 0], [px, 0, pz, 0]];
/** 층 하나를 남기는 평면들. */
export function planesOf(low, high, half) {
  planes.length = 0;
  if (low > -Infinity) { under[3] = low; planes.push(under); }
  if (high < Infinity) { over[3] = -high; planes.push(over); }
  if (half) planes.push(half);
  return planes;
}
