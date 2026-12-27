// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 게임이 한 메시에서 고른 구간(world-real/part-spans.js)을 다시 고르거나 늘어놓는다. 셈만 하고 게임을 부르지 않는다.
import { levelFor, steps } from '../../world-real/span-ranks.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:picking');
/** 깊이에 먼저 적는 면의 폭(화소). 이보다 좁은 면은 가리는 넓이가 작아 적지 않는다. */
const wide = 24;

/** 구간 `i` 의 상자에서 `eye` 까지의 거리(m). `eye` 는 메시의 좌표다. */
export function awayFrom({ boxes }, i, eye) {
  const b = i * 6, dx = Math.max(boxes[b] - eye.x, 0, eye.x - boxes[b + 3]), dy = Math.max(boxes[b + 1] - eye.y, 0, eye.y - boxes[b + 4]), dz = Math.max(boxes[b + 2] - eye.z, 0, eye.z - boxes[b + 5]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
/** 꼭짓점 번호 `at` 이 든 구간. `start` 는 오름차순이다. */
function spanAt({ start }, at) {
  let low = 0, high = start.length - 1;
  while (low < high) { const middle = low + high + 1 >> 1; if (start[middle] <= at) low = middle; else high = middle - 1; }
  return low;
}
/** 게임이 고른 명령(`starts`, `counts`)을 구간마다 나눠 다시 고르는 자리. 답은 `out.starts`, `out.counts` 에 담고 명령의 수를 돌려준다. 장마다 부르므로 새로 잡는 것이 없게 한다. */
export function openPicking() {
  const out = { starts: new Int32Array(256), counts: new Int32Array(256), corners: 0 };
  let from = new Int32Array(256), to = new Int32Array(256), keys = new Float64Array(256), n = 0;
  const grown = array => { const next = new array.constructor(array.length * 2); next.set(array); return next; };
  function add(begin, end, key) {
    if (n === from.length) { from = grown(from); to = grown(to); keys = grown(keys); }
    from[n] = begin; to[n] = end; keys[n] = key * 65536 + n; n++;
  }
  /** 이어진 것은 명령 하나로 붙인다. */
  function join(sorted) {
    if (out.starts.length < n) { out.starts = new Int32Array(from.length); out.counts = new Int32Array(from.length); }
    let made = 0, end = -1;
    out.corners = 0;
    for (let i = 0; i < n; i++) {
      const at = sorted ? keys[i] % 65536 : i;
      if (from[at] === end) out.counts[made - 1] += to[at] - from[at];
      else { out.starts[made] = from[at]; out.counts[made++] = to[at] - from[at]; }
      end = to[at];
      out.corners += to[at] - from[at];
    }
    return made;
  }
  function each(spans, starts, counts, drawn, unit, put) {
    n = 0;
    for (let i = 0; i < drawn; i++) for (let at = starts[i] / unit, end = at + counts[i]; at < end;) {
      const span = spanAt(spans, at), next = Math.min(end, spans.start[span + 1] ?? Infinity);
      put(span, at, next);
      at = next;
    }
  }
  return {
    out,
    /** 화면에서 `pixels` 화소보다 넓은 면만. 구간 안은 넓은 면부터 놓여 있고, 단계가 2m 에서 끝나 그보다 넓은 면은 멀어도 남는다. `scale` 은 1m 앞의 1m 가 몇 화소인지, `unit` 은 번호 하나의 바이트다. */
    widest(spans, starts, counts, drawn, unit, eye, scale, pixels = wide) {
      each(spans, starts, counts, drawn, unit, (span, begin, end) => {
        const last = Math.min(end, spans.start[span] + spans.sizes[span * steps + levelFor(pixels * awayFrom(spans, span, eye) / scale)]);
        if (last > begin) add(begin, last, 0);
      });
      return join(false);
    },
    /** 가까운 구간부터. 한 구간 안의 차례는 그대로다. */
    nearest(spans, starts, counts, drawn, unit, eye) {
      let known = -1, away = 0;
      each(spans, starts, counts, drawn, unit, (span, begin, end) => { if (span !== known) { known = span; away = Math.round(awayFrom(spans, span, eye) * 16); } add(begin, end, away); });
      keys.subarray(0, n).sort();
      return join(true);
    },
  };
}
