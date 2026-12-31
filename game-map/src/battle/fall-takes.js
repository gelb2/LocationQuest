// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 무너지는 층의 기울기·비틀림·밀림을 로딩에서 네 벌씩 계산해 둔다. 벌마다 좌우로 뒤집은 모습까지 여덟 가지를 무작위로 고르고, 전투 중에는 표만 읽는다.
// 층이 눌리는 빠르기와 높이는 건물마다 다르므로 crumble-fall.js가 그 건물의 층 높이로 센다. 표는 그 진행에 맞는 자세를 준다.

/** 미리 계산한 벌의 수. */
export const takes = 4;
/** 벌마다의 기울기 배수와, 맞은 쪽에서 옆으로 틀어진 방향(라디안). 곧게 넘어지며, 덜 기울고 비틀리며, 크게 꺾이며, 비스듬히 미끄러지며 내려앉는다. */
const leans = [1, .6, 1.12, .8];
export const turns = [.1, .25, .36, .55];
/** 여덟 가지를 한 번씩 다 쓸 때까지 같은 것을 다시 고르지 않는다. 다 쓴 뒤에도 바로 앞의 것은 거른다. `roll` 은 0에서 1 사이의 난수다. */
export function lookPicker() {
  const order = Uint8Array.from({ length: takes * 2 }, (_, i) => i), swap = (a, b) => { const kept = order[a]; order[a] = order[b]; order[b] = kept; };
  let left = order.length, skip = 0;
  return roll => {
    const at = Math.floor(roll * (left - skip)), look = order[at];
    skip = 0;
    swap(at, --left);
    // 한 바퀴의 마지막 것을 맨 뒤에 두고, 다음 바퀴의 첫 번째는 그 앞에서만 고른다.
    if (!left) { left = order.length; swap(0, left - 1); skip = 1; }
    return look;
  };
}
const tierMost = 7, step = 1 / 60, crushEnd = .9, samples = 8, fields = 3;
/** 층 하나의 높이(m). 가장 가까운 높이로 계산한 표를 쓴다. */
const heights = [4, 7, 14, 32];
/** 층마다의 비틀림(라디안/초)과 밀림. 곧게 어긋나며, 한쪽으로 비틀리며, 위로 갈수록 많이 밀리며, 아래가 먼저 빠지며 내려앉는다. */
const spins = [i => i % 2 ? -.03 : .03, () => .042, i => .012 * (i - 2), i => -.04 + .012 * i], slips = [() => .9, i => .6 + .05 * i, i => .5 + .12 * i, i => 1.3 - .12 * i];

const lowSteps = 180, lowTiers = [0, .38];
/** 낮은 건물. 벌, 먼 쪽인지, 아래층인지, 시각마다 기울기·비틀림·밀림을 적는다. */
const low = new Float32Array(takes * 2 * 2 * lowSteps * 3);
const lowAt = (take, far, upper, t) => (((take * 2 + far) * 2 + upper) * lowSteps + t) * 3;
/** 먼 쪽 절반이 따라 넘어오기까지의 시간(초). */
export const lowWaits = [.44, .52, .48, .42];
for (let take = 0; take < takes; take++) for (let far = 0; far < 2; far++) for (let upper = 0; upper < 2; upper++) {
  const i = far * 2 + upper;
  for (let t = 0; t < lowSteps; t++) {
    const at = lowAt(take, far, upper, t), time = t * step;
    low[at] = Math.min(.62, time * (far ? .34 : .62) * (1 + lowTiers[upper])) * leans[take];
    low[at + 1] = spins[take](i) * 2 * time;
    low[at + 2] = slips[take](i) * 1.8 * time;
  }
}
/** 낮은 건물의 한 덩이가 움직이기 시작한 지 `time` 초 뒤의 자세를 `part` 에 적는다. */
export function lowPose(take, part, time, side) {
  const t = Math.min(lowSteps - 1.001, Math.max(0, time / step)), from = Math.floor(t), share = t - from, at = lowAt(take, part.far ? 1 : 0, part.localY > 0 ? 1 : 0, from);
  const slid = low[at + 2] + (low[at + 5] - low[at + 2]) * share;
  part.lean = low[at] + (low[at + 3] - low[at]) * share;
  part.yaw = low[at + 1] + (low[at + 4] - low[at + 1]) * share;
  part.dx = side[0] * slid; part.dz = side[1] * slid;
}

/** 층 `count` 개가 `first` 부터 하나씩 눌려 앉는 동안의 자세. 단계마다 눌린 정도의 여덟 눈금에 모든 층의 기울기·비틀림·밀림을 적는다. */
function bake(out, start, tall, count, first, height, take) {
  const parts = Array.from({ length: count }, () => ({ lean: 0, yaw: 0, slid: 0 })), row = (phase, k) => start + (phase * (samples + 1) + k) * count * fields;
  let v = .6, lean = 0;
  const write = (phase, k) => parts.forEach((part, i) => { const at = row(phase, k) + i * fields; out[at] = part.lean; out[at + 1] = part.yaw; out[at + 2] = part.slid; });
  for (let phase = 0; phase < count; phase++) {
    const floor = first + phase, under = floor >= count ? count - 1 - phase : -1;
    let crushed = 0, k = 0;
    write(phase, k++);
    while (crushed < crushEnd) {
      if (under >= 0) {
        v = Math.min(22, v + 8 * step);
        crushed += v * step / height;
        parts[under].lean += .1 * step;
      } else {
        v = Math.min(26, v + (tall ? 7.2 : 7.8) * step);
        crushed += v * step / height;
        lean = Math.min((tall ? .34 : .2) * leans[take], lean + step * (tall ? .11 : .075) * (1 + phase) * leans[take]);
        for (let i = floor; i < count; i++) {
          const part = parts[i], high = i - floor;
          part.lean = lean * (high ? 1 : .5) + (tall && high > 1 ? lean * .25 * high : 0);
          part.yaw += spins[take](i) * step;
          part.slid += slips[take](i) * step * (.5 + high * .7);
          if (i + 1 < count) parts[i + 1].slid += Math.sin(part.lean) * height * (high ? 1 : Math.max(.06, 1 - crushed)) * step * .9;
        }
      }
      for (; k <= samples && crushed >= k / samples * crushEnd; k++) write(phase, k);
    }
    v *= under >= 0 ? .6 : .55;
  }
}
const highs = new Map(), sizeOf = count => count * (samples + 1) * count * fields;
const keyOf = (tall, count, first, height, take) => ((((tall ? 1 : 0) * 8 + count) * 8 + first) * heights.length + height) * takes + take;
let total = 0;
const plan = [];
for (const tall of [false, true]) for (let count = 1; count <= tierMost; count++) for (let first = 0; first < (tall ? count : 1); first++) for (let height = 0; height < heights.length; height++) for (let take = 0; take < takes; take++) {
  plan.push([total, tall, count, first, heights[height], take]);
  highs.set(keyOf(tall, count, first, height, take), total);
  total += sizeOf(count);
}
const high = new Float32Array(total);
for (const entry of plan) bake(high, ...entry);
export const takeBytes = low.byteLength + high.byteLength;

/** 층 묶음의 수와 평균 높이에 맞는 표의 자리. */
export function highTake(tall, count, first, height, take) {
  let best = 0;
  for (let i = 1; i < heights.length; i++) if (Math.abs(Math.log(heights[i] / height)) < Math.abs(Math.log(heights[best] / height))) best = i;
  return highs.get(keyOf(tall, count, first, best, take));
}
/** 단계 `phase` 에서 `crushed` 만큼 눌렸을 때 `index` 번째 층의 자세를 `part` 에 적는다. */
export function highPose(start, count, phase, crushed, index, part, side) {
  const k = Math.min(samples - .001, Math.max(0, crushed / crushEnd * samples)), from = Math.floor(k), share = k - from, width = count * fields;
  const at = start + (phase * (samples + 1) + from) * width + index * fields, to = at + width, slid = high[at + 2] + (high[to + 2] - high[at + 2]) * share;
  part.lean = high[at] + (high[to] - high[at]) * share;
  part.yaw = high[at + 1] + (high[to + 1] - high[at + 1]) * share;
  part.dx = side[0] * slid; part.dz = side[1] * slid;
}
