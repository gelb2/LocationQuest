// 성문의 돌쌓기와 기와지붕의 생김새. 서 있는 모형(hanok.js)과 무너질 때 쓰는 모형(gate-ruin.js)이 같은 값을 쓴다.

export const red = '#7b2f22', green = '#2c6a58', tile = '#3d4144', lime = '#aca89b', rock = ['#8d877c', '#9a9488', '#7f796f', '#a39c8e', '#87796a', '#928b7c', '#75706a'];

export const noise = (a, b) => { const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return value - Math.floor(value); };

/** 선 면의 돌을 켜켜이 놓는다. `each(x, end, y, next, key)` 가 돌 하나를 받는다.
 *  `join` 이 0보다 크면 길이가 `long * join` 보다 짧은 돌을 다음 돌과 한 장으로 잇는다. 켜의 높이와 나머지 이음매는 그대로다. */
export function coursed([from, to], [low, high], { tall = .36, long = .62, skip = () => false, seed = 0, join = 0 }, each) {
  for (let y = low, row = 0; y < high - .06; row++) {
    const next = Math.min(high, y + tall * (.72 + .56 * noise(row, seed)));
    const reach = (x, step) => Math.min(to, x + long * (.55 + .9 * noise(step + row * 31, seed + 1)));
    for (let x = from, step = 0; x < to - .05;) {
      let end = reach(x, step);
      const key = step++ + row * 57 + seed * 13;
      if (!skip((x + end) / 2, (y + next) / 2)) {
        if (end - x < long * join && end < to - .05) {
          const more = reach(end, step);
          if (!skip((end + more) / 2, (y + next) / 2)) { end = more; step++; }
        }
        each(x, end, y, next, key);
      }
      x = end;
    }
    y = next;
  }
}

/** 돌 하나의 바깥 네 귀(길이, 높이). */
export function stoneCorners(x, end, y, next, key, tall) {
  const wobble = index => (noise(key, index) - .5) * tall * .22;
  return [[x, y], [end, y], [end, next], [x, next]].map(([px, py], index) => [px + (index % 3 ? -.006 : .006) + wobble(index) * .5, py + (index > 1 ? -.006 : .006) + wobble(index + 4) * .5]);
}

/** 우진각·팔작지붕의 면: `front(x, t)` 는 앞면, `side(z, t)` 는 옆면의 점이다. t 는 처마 0, 마루 1. */
export function roofShape(long, wide, y, { rise = wide * .74, gable = false, ridge: ridgeHalf, curl = .62, sweep = 3 } = {}) {
  const ridge = ridgeHalf ?? Math.max(long * .30, long - wide * .80), hipEnd = gable ? .5 : 1;
  const reachAt = t => long + (ridge - long) * Math.min(1, t / hipEnd), level = (s, t) => y + rise * (.60 * t + .40 * t * t) + curl * Math.abs(s) ** sweep * (1 - t) ** 2;
  const front = (x, t, lift = 0) => [x, level(x / reachAt(t), t) + lift, wide * (1 - t)], side = (z, t, lift = 0) => [reachAt(t), level(z / Math.max(.01, wide * (1 - t)), t) + lift, z];
  return { rise, ridge, hipEnd, reachAt, level, front, side };
}
