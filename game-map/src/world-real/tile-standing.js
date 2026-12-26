// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { outOfReach } from './tile-stream.js';

/** `step` 이 남은 조각이 없다고 할 때까지 한 몫씩 짓는다. 나아가면 남은 조각의 수를 알리고, 할 일이 없으면 다음 프레임에 다시 본다. `along` 은 함께 끝나야 할 일이다. 기다렸으면 `true` 로 끝난다. */
export async function raiseTiles(schedule, step, progress, stop, along) {
  for (let waited = false; ; waited = true) {
    stop();
    const { left, moved } = await schedule(step);
    if (moved && (left || waited)) progress(left);
    if (!left) {
      await along;
      return waited || Boolean(along);
    }
    if (!moved) await new Promise(requestAnimationFrame);
  }
}

/** 겹쳐 도는 기다림을 센다. 앞의 기다림이 그만두며 끝나도 뒤의 기다림이 남아 있으면 `on` 은 그대로 참이다. */
export function coverTurns() {
  let running = 0;
  return {
    get on() { return running > 0; },
    async during(work) {
      running++;
      try { return await work(); } finally { running--; }
    },
  };
}

/** 기다림을 그만뒀거나 지도를 닫았으면 짓기를 멈춘다. */
export const stopIf = (until, closed) => () => {
  until?.throwIfAborted();
  if (closed()) throw new DOMException('지도 준비 중단', 'AbortError');
};

/** 로딩 막을 걷기 전에 `ids` 의 조각이 모두 섰는지 센다. 끝내 받거나 읽지 못한 조각은 먼 땅이 대신하므로 한 번 포기하면 다시 기다리지 않는다.
 * `left` 는 아직 못 선 조각의 수, `moved` 는 앞에 물었을 때보다 어느 조각이든 한 단계 나아갔는지다. */
export function standingWatch(tiles, standing) {
  const given = new Set();
  let before;
  return ids => {
    for (const id of ids) if (outOfReach(tiles.get(id)) || tiles.get(id)?.broken) given.add(id);
    const waiting = ids.filter(id => !given.has(id) && !(tiles.has(id) && standing(tiles.get(id))));
    const steps = waiting.map(id => { const tile = tiles.get(id); return [id, tile?.state, tile?.packedLayers?.size, tile?.tasks?.length, tile?.arriving].join(); }).join(';');
    const moved = steps !== before;
    before = steps;
    return { left: waiting.length, moved };
  };
}
