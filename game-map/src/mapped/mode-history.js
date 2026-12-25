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
    /** 전환하는 사이 주소가 먼저 바뀌었다. 미뤄 둔 단추는 주소를 바꾸지 않는다. */
    get moved() { return Boolean(pending) && typeof pending !== 'function'; },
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

/** 바꾼 모드의 주소를 방문 기록에 적는다. 나온 전투의 칸에는 탐색의 주소를 바꿔 끼운다. 남기면 뒤로 갈 때 전투가 다시 시작된다.
 * `history.back()` 으로 되감지 않는다. 되감기는 나중에 끝나서 새로 여는 페이지나 진행 중인 전환과 엇갈린다.
 * `exploreBehind` 는 바로 앞 칸이 탐색이라는 표지다. 그런 탐색에서 다시 투입하면 그 칸을 바꿔 끼워 되풀이해도 기록이 늘지 않는다.
 * `home` 은 지금 칸이 첫 화면이라는 뜻이다. */
export function recordMode(battle, url, { home, operation } = {}) {
  const fought = new URLSearchParams(location.search).has('battle'), marked = Boolean(history.state?.exploreBehind);
  const exploreBehind = marked && (battle || fought) || battle && !fought && !home;
  const state = { ...(operation && { argosOperation: operation }), ...(exploreBehind && { exploreBehind }) };
  history[fought || battle && marked ? 'replaceState' : 'pushState'](Object.keys(state).length ? state : null, '', url);
}
