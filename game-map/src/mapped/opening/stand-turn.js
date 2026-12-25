// 정본: [이어진 지도](../../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 이미 만든 지도가 옮긴 자리의 조각을 다 세울 때까지 기다리는 차례. 새로 기다리면 앞의 기다림은 그만둔다.
 * `whole` 은 조각이 다 설 때까지 덮는 일, `busy` 는 기다리는 중인지를 받는 함수다. 그만둔 기다림은 끝을 알리지 않는다. */
export function standTurn(whole, busy) {
  let now;
  const stop = () => now?.abort(new DOMException('다른 곳으로 옮김', 'AbortError'));
  return {
    stop,
    /** 다 섰으면 `true`, 그 사이 다른 곳으로 갔거나 지도를 닫았으면(`life`) `false` 로 끝난다. */
    async wait(renderer, life) {
      stop();
      const mine = now = new AbortController(), leave = () => mine.abort(life.reason);
      life.addEventListener('abort', leave, { once: true });
      busy(true);
      try { await whole(renderer, mine.signal, { back: true }); } finally { life.removeEventListener('abort', leave); }
      if (mine.signal.aborted) return false;
      busy(false);
      return true;
    },
  };
}
