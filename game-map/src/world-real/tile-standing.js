// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { outOfReach } from './tile-stream.js';

/** `step` 이 남은 조각이 없다고 할 때까지 한 몫씩 짓는다. 나아가면 알리고, 할 일이 없으면 다음 프레임에 다시 본다. `along` 은 함께 끝나야 할 일이다. 기다렸으면 `true` 로 끝난다. */
export async function raiseTiles(schedule, step, progress, stop, along) {
  for (let waited = false; ; waited = true) {
    stop();
    const { left, moved } = await schedule(step);
    if (moved && (left || waited)) progress();
    if (!left) {
      await along;
      return waited || Boolean(along);
    }
    if (!moved) await new Promise(requestAnimationFrame);
  }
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

/** 전투를 열 조각이 모두 섰는지 센다. 끝내 받지 못한 조각이 있거나 전투를 시작할 `center` 를 읽지 못하면 전투를 열지 않는다. */
export function battleWatch(tiles, standing, center) {
  let completed = 0;
  return ids => {
    let ready = 0;
    for (const id of ids) {
      const tile = tiles.get(id);
      if (outOfReach(tile) || tile?.broken && id === center) throw new Error('전투 지도를 열 수 없습니다. ' + id);
      // 자료를 읽지 못한 둘레의 조각은 먼 땅이 대신한다. 더 기다려도 오지 않는다.
      if (tile?.broken || standing(tile)) ready++;
    }
    const moved = ready > completed;
    completed = ready;
    return { left: ids.length - ready, moved };
  };
}
