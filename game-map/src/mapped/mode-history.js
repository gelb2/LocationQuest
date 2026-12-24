// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 화면이 바뀌는 동안에도 주소는 즉시 바뀐다. 동시에 두 카메라를 전환하지 않고
// 진행 중인 전환이 끝나면 브라우저가 마지막으로 선택한 주소를 적용한다.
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
        try { await restore(address); }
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
    resume,
  };
}
