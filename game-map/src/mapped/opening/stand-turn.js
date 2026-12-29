// 정본: [이어진 지도](../../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 이미 만든 지도가 옮긴 자리의 조각을 다 세울 때까지 기다리는 차례. 기다리는 사이 또 옮기면 앞의 기다림은 그만두고 새 기다림과 함께 끝난다.
 * at: 지금 보는 지도 / whole: 조각이 다 설 때까지 덮는다 / loading·load: 지도를 여는 중인지 묻고 적는다 / ended: 옮긴 자리가 다 섰다 */
export function standTurn({ at, whole, loading, load, ended }) {
  let cancel, last, moving = false;
  const leave = () => cancel?.abort(new DOMException('다른 곳으로 옮김', 'AbortError'));
  async function run({ renderer, controller: { signal: life } }, town) {
    const mine = cancel = new AbortController(), close = () => mine.abort(life.reason);
    life.addEventListener('abort', close, { once: true });
    load('3d');
    try { await whole(renderer, mine.signal, { back: true, ...(town && { town }) }); } finally { life.removeEventListener('abort', close); }
    if (mine !== cancel) return last;
    if (mine.signal.aborted) return false;
    load(null);
    return true;
  }
  /** 다 섰으면 `true`, 그 사이 다른 지도로 갔거나 지도를 닫았으면 `false` 로 끝난다. */
  const wait = town => { leave(); return last = run(at(), town); };
  return {
    wait,
    /** 지도를 새로 열 때 부른다. 기다리던 쪽은 모두 `false` 로 끝난다. */
    stop() { leave(); cancel = undefined; last = Promise.resolve(false); },
    /** 다 열린 지도에서 카메라가 옮겨 간 자리를 덮고 기다린다. `town` 은 목록에서 동네를 고른 이동이다. */
    async move(town) {
      moving ||= !loading();
      if (await wait(town)) ended();
      moving = false;
    },
    /** 다 열린 지도에서 자리만 옮기는 중이다. */
    get moving() { return moving; },
    get last() { return last; },
  };
}
