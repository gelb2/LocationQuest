// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
/** 막을 걷기 전에 보이는 조각이 다 서기를 기다리는 차례. 지도를 여는 중에 투입하면 로딩 막이 전투까지 덮으므로, 탐색에서만 볼 조각은 기다리지 않는다.
 * away(이미 연 지도인지): 탐색이 보이지 않아 기다릴 것이 없다 / cover: 이미 연 지도에서 기다릴 때 덮고 남은 수를 받는 함수를 돌려준다 / also: 막 안에서 함께 기다릴 것(옮긴 구역의 2D 자료) / uncover: 그 판을 걷는다 */
export function wholeWait({ away, cover, also, uncover }) {
  let now, hurried = false, skipped = false, chosen;
  /** 다 세우지 못해도 선 것까지로 지도를 연다. */
  async function wait(work, signal) {
    const mine = now = new AbortController(), stop = () => mine.abort(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    try { await work(mine.signal); }
    catch (error) { if (!mine.signal.aborted) console.error(error); }
    finally {
      signal.removeEventListener('abort', stop);
      if (now === mine) now = undefined;
    }
  }
  /** `back` 은 만들어 둔 지도라 덮은 막이 없다. 기다릴 때만 덮고, 그동안 지도와 단추를 잠근다. `left()` 는 페이지를 새로 여는 중인지다. */
  async function whole(scene, signal, { back, left, town } = {}) {
    if (away(back)) return;
    if (hurried) skipped = true;
    else await wait(until => Promise.all([scene.whole?.(back && cover(), until, ...(town ? [town] : [])), also?.()]), signal);
    if (left?.()) await new Promise(() => {});
    if (back && !signal.aborted) uncover();
  }
  return {
    whole,
    /** 여는 중에 고른 작전. 지도는 처음부터 그 출발지에서 전투를 준비한다. */
    get chosen() { return chosen; },
    /** 여는 중에 투입했다. 기다리던 것을 그만두고 새로 기다리지도 않는다. */
    hurry(operation) {
      hurried = true;
      chosen = operation;
      if (!now) return;
      skipped = true;
      now.abort(new DOMException('투입으로 바꿈', 'AbortError'));
    },
    /** 투입이 끝났다. 전투를 세우지 못해 탐색에 남았으면 건너뛴 조각을 막 뒤에서 마저 세운다. */
    async calm(scene, signal) {
      const missed = skipped;
      hurried = skipped = false;
      chosen = undefined;
      if (missed && scene) await whole(scene, signal);
    },
  };
}
