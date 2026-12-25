// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 탐색이 보는 조각. 로딩 막을 걷기 전에 모두 세우고, 끝내 받지 못한 조각이 남으면 화면에 알린다.
import { coverTurns, raiseTiles, standingWatch, stopIf } from './tile-standing.js';
import { outOfReach } from './tile-stream.js';

/** 끝내 받지 못한 조각을 센다. 지도는 그 조각을 8초마다 저절로 다시 받는다. `renew(id)` 는 조각을 닫아 지금 처음부터 받게 하고, `told(상태)` 는 상태가 바뀔 때만 부른다.
 * 상태는 빠진 조각이 없으면 '', 있으면 'lost', 사용자가 눌러 다시 받는 중이면 'asking' 이다. */
export function lostWatch(tiles, renew, told = () => {}) {
  const missing = new Set(), asking = new Set();
  let said = '';
  function tell() {
    const now = asking.size ? 'asking' : missing.size ? 'lost' : '';
    if (now !== said) told(said = now);
  }
  return {
    /** 이 자리에서 받을 조각의 이름을 화면마다 준다. 저절로 다시 받는 동안에도 다 받을 때까지는 빠진 조각이다. */
    look(ids) {
      for (const id of ids) if (outOfReach(tiles.get(id))) { missing.add(id); asking.delete(id); }
      for (const id of missing) {
        const state = tiles.get(id)?.state;
        if (!ids.includes(id) || state && state !== 'fetching' && state !== 'failed') { missing.delete(id); asking.delete(id); }
      }
      tell();
    },
    /** 다음 차례를 기다리지 않고 빠진 조각만 지금 받는다. */
    refetch() {
      for (const id of missing) { asking.add(id); if (outOfReach(tiles.get(id))) renew(id); }
      tell();
    },
  };
}

/** `standing(tile)` 은 조각이 서서 먼 땅을 가렸는지, `release()` 는 셰이더를 엮을 때까지 숨긴 묶음을 푸는 일이다. */
export function exploreTiles({ tiles, renew, told, standing, release, signal, closed }) {
  const turns = coverTurns();
  return {
    ...lostWatch(tiles, renew, told),
    /** 로딩 막이 조각을 기다리는 중인지. 다른 곳을 잇달아 고르면 두 기다림이 잠깐 겹친다. */
    get waiting() { return turns.on; },
    /** `raise()` 가 한 몫 짓고 돌려주는 조각이 모두 설 때까지 기다린다. `along` 은 함께 끝나야 할 일이다. */
    wait(schedule, raise, progress, until = signal, along) {
      const count = standingWatch(tiles, standing);
      return turns.during(() => raiseTiles(schedule, () => {
        const seen = count(raise());
        // 숨긴 묶음은 화면을 그릴 때 풀린다. 막이 덮은 동안에는 그리지 않으므로 여기서 풀고, 막을 걷기 전의 첫 그림이 셰이더를 엮는다.
        if (seen.left) release();
        return seen;
      }, progress, stopIf(until, closed), along));
    },
  };
}
