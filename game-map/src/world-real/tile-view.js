// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
// 탐색이 보는 조각. 로딩 막을 걷기 전에 모두 세우고, 끝내 받지 못한 조각이 남으면 화면에 알린다.
import { coverTurns, raiseTiles, standingWatch, stopIf } from './tile-standing.js';
import { outOfReach } from './tile-stream.js';

const townReach = 700;

/** 동네 첫 화면에서는 가까운 조각을 먼저 잡고, 남은 칸에 시야에 든 조각을 더 받는다. */
export function townTileRequests({ frame, target, nearby, inView, tiles, capacity, reserved, pinned }) {
  const occupied = new Set(reserved), want = new Set();
  for (const tile of tiles.values()) if (pinned(tile)) occupied.add(tile.id);
  function use(id) {
    if (!occupied.has(id) && occupied.size >= capacity) return;
    occupied.add(id);
    want.add(id);
  }
  for (const { id } of nearby) use(id);
  const visible = frame.around(target.x, target.z, townReach)
    .filter(({ id }) => inView({ offset: frame.middle(id) }, undefined, true));
  // 같은 자리를 다시 고르면 이미 연 조각부터 쓴다.
  for (const { id } of visible) if (tiles.has(id)) use(id);
  for (const { id } of visible) if (!tiles.has(id)) use(id);
  const waiting = visible.filter(({ id }) => want.has(id)).map(({ id }) => id);
  for (const id of occupied) want.add(id);
  return { want: [...want], waiting };
}

/** 막 뒤에서 시야를 준비하고, 동네 첫 화면의 요청이 이미 선 조각을 밀어내지 않게 한다. `whole` 은 시야 밖의 가까운 조각도 기다린다. */
export function explorePreparation({ frame, index, inView, ground, wait, step }) {
  let latest = 0, held;
  return {
    async prepare(camera, target, whole, schedule, progress, until, town) {
      until?.throwIfAborted();
      const turn = ++latest;
      held = undefined;
      let ids;
      const waited = await wait(schedule, () => {
        until?.throwIfAborted();
        const { townIds, reach } = step(camera, target, town);
        ids = townIds;
        return ids ?? frame.around(target.x, target.z, reach).map(({ id }) => id)
          .filter(id => index.tiles[id] && (whole || inView({ offset: frame.middle(id) }, undefined, true)));
      }, progress, until, ground());
      if (ids?.length && turn === latest && !until?.aborted) held = { ids, until };
      return waited;
    },
    takeFirstTiles() {
      const ready = held;
      held = undefined;
      return ready?.until?.aborted ? undefined : ready?.ids;
    },
  };
}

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
