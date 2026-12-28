// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
/** 다음 그림을 새로 그려야 하는지, 지금은 쉬는지를 혼자 정한다. */
export function pictureGate() {
  let stale = true, suspended = false, veiledAt, closed = false;
  const covers = new Set();
  return {
    get stale() { return stale; },
    get suspended() { return suspended; },
    get veiled() { return veiledAt !== undefined; },
    get closed() { return closed; },
    /** 첫 화면의 메뉴만 지도를 덮었다. 로딩 막이나 작전 화면은 없다. */
    get behindMenu() { return covers.size === 1 && covers.has('home'); },
    /** 작전 화면이 지도를 가린 채 출발지를 준비한다. 투입이 시작되면 오프닝의 작업 차례를 따른다. */
    get behindOperation() { return covers.has('panel') && !covers.has('cover') && !covers.has('sortie'); },
    /** 메뉴만 떠 있으면 평면도 작업자 하나가 일한다. 작전 화면이나 로딩 막이 덮으면 나눠 그린다. */
    get awaited() { return this.veiled && !this.behindMenu; },
    mark() { stale = true; },
    drawn(again = false) { stale = again; },
    suspend(on) { suspended = on; },
    close() { closed = true; },
    /** 로딩 막이 덮은 동안 지도를 그리지 않는다. 다 걷으면 덮여 있던 시간(ms)을 돌려준다. `by` 는 덮은 것의 이름이다. 작전 화면이 걷혀도 로딩 막이 남아 있으면 그리지 않는다. */
    veil(on, by = 'cover') {
      if (on) { covers.add(by); veiledAt ??= performance.now(); } else covers.delete(by);
      if (covers.size || veiledAt === undefined) return 0;
      const hidden = performance.now() - veiledAt;
      veiledAt = undefined;
      stale = true;
      return hidden;
    },
  };
}
