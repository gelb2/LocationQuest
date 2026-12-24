// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기)
/** 다음 그림을 새로 그려야 하는지, 지금은 쉬는지를 혼자 정한다. */
export function pictureGate() {
  let stale = true, suspended = false, veiledAt, closed = false;
  return {
    get stale() { return stale; },
    get suspended() { return suspended; },
    get veiled() { return veiledAt !== undefined; },
    get closed() { return closed; },
    mark() { stale = true; },
    drawn(again = false) { stale = again; },
    suspend(on) { suspended = on; },
    close() { closed = true; },
    /** 로딩 막이 덮은 동안 지도를 그리지 않는다. 막을 걷으면 덮여 있던 시간(ms)을 돌려준다. */
    veil(on) {
      if (on) veiledAt ??= performance.now();
      if (on || veiledAt === undefined) return 0;
      const hidden = performance.now() - veiledAt;
      veiledAt = undefined;
      stale = true;
      return hidden;
    },
  };
}
