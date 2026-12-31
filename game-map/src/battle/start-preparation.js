// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)

/** 고른 출발지를 짓는 일을 한 번에 하나만 한다. 새로 고르면 하던 일에 `signal` 로 알리고, 그것이 끝난 뒤에 새 자리를 시작한다. */
export function startQueue(work) {
  let turn, line = Promise.resolve();
  function stop() { turn?.halt.abort(new DOMException('다른 출발지를 고름', 'AbortError')); turn = undefined; }
  return {
    stop,
    begin(start, ...args) {
      stop();
      const halt = new AbortController(), { signal } = halt, own = turn = { halt, at: start.at, fresh: Boolean(start.fresh) };
      line = line.catch(() => {}).then(() => {
        signal.throwIfAborted();
        return work(signal, start, ...args);
      });
      line.catch(() => { if (turn === own) turn = undefined; });
      return line;
    },
    /** 같은 자리와 파괴 상태를 준비했으면 투입이 이어받는다. 선택이 달라졌으면 하던 일을 그만두고 돌려줄 때까지 기다린다. */
    async take(start) {
      const kept = turn && same(turn.at, start.at) && turn.fresh === Boolean(start.fresh);
      if (!kept) stop();
      return line.then(() => Boolean(kept), () => false);
    },
  };
}

const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

/** 출발 단추가 볼 상태. `prepare(at, fill, fresh)` 이 끝날 때까지 `busy` 이고, 실패하면 `failed` 다. 늦게 온 앞자리의 답은 버린다. */
export function landingState(prepare, changed) {
  let at, fresh, turn = 0;
  const state = {
    busy: false, failed: false, part: 0,
    /** 자리나 파괴 상태가 바뀌거나 앞서 실패하면 준비를 다시 시작한다. */
    choose(next, restart = false) {
      if (same(at, next) && fresh === restart && !state.failed) return;
      const own = ++turn;
      at = next;
      fresh = restart;
      Object.assign(state, { busy: true, failed: false, part: 0 });
      const finish = failed => {
        if (own !== turn) return;
        Object.assign(state, { busy: false, failed, part: 0 });
        changed();
      };
      new Promise(resolve => resolve(prepare(next, part => {
        if (own !== turn || !state.busy) return;
        state.part = part;
        changed(true);
      }, restart))).then(() => finish(false), error => {
        if (own === turn) console.error(error);
        finish(true);
      });
    },
    /** 작전 화면을 닫거나 다시 열 때. 하던 일의 답을 듣지 않는다. */
    forget() { turn++; at = undefined; Object.assign(state, { busy: false, failed: false, part: 0 }); },
  };
  return state;
}
