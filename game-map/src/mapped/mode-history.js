// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 화면이 바뀌는 동안에도 주소는 즉시 바뀐다. 동시에 두 카메라를 전환하지 않고
// 진행 중인 전환이 끝나면 브라우저가 마지막으로 선택한 주소를 적용한다.
// 전환 중에 누른 모드 단추도 같은 차례에 넣어, 주소와 단추 가운데 마지막에 고른 것만 따른다.
// `rested()` 는 전환이 끝나고 더 적용할 주소가 없을 때 부른다.
import { standaloneEntry } from '../../../src/shared/server/map-entry.mjs';
import { firstScreen, standaloneMode } from '../shared/entry-pass.js';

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
    resume,
  };
}

/** 바로 앞 칸이 첫 화면이라는 표지. 첫 화면에서 들어간 모드의 칸에 적고, 그 칸이 첫 화면으로 바뀐 뒤에도 남긴다. */
export const homeMark = () => history.state?.homeBehind ? { homeBehind: true } : null;

/** 첫 화면에서 고른 모드의 주소를 방문 기록에 적는다. 앞 칸도 첫 화면이면 지금 칸을 바꿔 끼워, 들어가고 나오기를 되풀이해도 기록이 늘지 않는다.
 * `history.back()` 으로 되감지 않는다. 되감기는 나중에 끝나서 새로 여는 페이지나 진행 중인 전환과 엇갈린다. */
export function recordMode(url, operation) {
  history[homeMark() ? 'replaceState' : 'pushState']({ ...(operation && { argosOperation: operation }), homeBehind: true }, '', url);
}

/** 지금 칸을 첫 화면의 주소로 바꿔 끼운다. 모드의 주소를 남기면 첫 화면에서 뒤로 갈 때 고르지 않은 모드의 주소가 나온다. */
export function takeHomePlace() {
  const entry = standaloneEntry(standaloneMode());
  history.replaceState(entry ? null : homeMark(), '', entry ?? (firstScreen(location.pathname, new URLSearchParams()) ? location.pathname : '/game-map/home.html'));
}
