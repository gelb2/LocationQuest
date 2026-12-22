// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 화면이 바뀌는 동안에도 주소는 즉시 바뀐다. 동시에 두 카메라를 전환하지 않고
// 진행 중인 전환이 끝나면 브라우저가 마지막으로 선택한 주소를 적용한다.
export function modeHistory(busy, restore, onError) {
  let pending, running = false;
  async function resume() {
    if (running || !pending || busy()) return;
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
