// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 화면이 바뀌는 동안에도 주소는 즉시 바뀐다. 동시에 두 카메라를 전환하지 않고
// 진행 중인 전환이 끝나면 브라우저가 마지막으로 선택한 주소를 적용한다.
// 전환 중에 누른 모드 단추도 같은 차례에 넣어, 주소와 단추 가운데 마지막에 고른 것만 따른다.
// `rested()` 는 전환이 끝나고 더 적용할 주소가 없을 때 부른다.
export function modeHistory(busy, restore, onError, rested = () => {}) {
  let pending, running = false;
  async function resume() {
    if (running || busy()) return;
    if (!pending) return rested();
    running = true;
    try {
      while (pending && !busy()) {
        const address = pending;
        pending = undefined;
        try { await (typeof address === 'function' ? address() : restore(address)); }
        catch (error) { onError(error); }
      }
    } finally {
      running = false;
    }
    if (!pending && !busy()) rested();
  }
  return {
    get pending() { return Boolean(pending); },
    get restoring() { return running; },
    visit(address) {
      pending = address;
      return resume();
    },
    /** 전환이 끝난 뒤에 할 일. 그 사이 고른 주소가 있으면 나중 것만 남는다. */
    after(run) {
      pending = run;
      return resume();
    },
    /** 하던 전환을 다시 골랐다. 그 뒤로 미룬 것을 버린다. */
    forget() { pending = undefined; },
    resume,
  };
}
