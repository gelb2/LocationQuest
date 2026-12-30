// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 떠난 조각의 자료는 브라우저가 수거해야 빠진다. Safari는 새 자료만 보는 짧은 수거와 힙 전체를 보는 수거를 시간으로 예약하는데,
// 예약이 끊기면 둘 다 몇십 초에서 몇 분 동안 하지 않는다. 그때만 수거를 불러낸다.

/**
 * 조각이 떠나는 동안 수거가 없었으면, 정리 콜백(`reclaim`)으로 즉시 비울 수 있는 자원을 회수하고 수거 통지를 계속 살핀다.
 * 짧은 수거는 조각 `short` 개나 `wait` 밀리초, 전체 수거는 조각 `whole` 개까지 기다린다.
 */
export function collectionWatch({ short = 4, wait = 15000, whole = 16, settle = 6, bytes = 0, most = 64, every = 4, Registry = globalThis.FinalizationRegistry, allocate, reclaim } = {}) {
  const counts = { short: 0, whole: 0, shortCalls: 0, wholeCalls: 0, allocated: 0 };
  const young = { turn: 0, left: 0, since: undefined, calling: false }, old = { turn: 0, left: 0, held: undefined, calling: false };
  let calls = 0, rest = 0;
  const registry = Registry ? new Registry(({ kind, turn }) => {
    if (kind.turn !== turn) return;
    counts[kind === young ? 'short' : 'whole']++;
    begin(kind);
  }) : undefined;
  /** 새 표식을 둔다. 전체 수거의 표식은 붙잡아 두었다가 놓아야 짧은 수거에 사라지지 않는다. */
  function begin(kind) {
    kind.left = calls = 0;
    kind.calling = false;
    const mark = {};
    registry.register(mark, { kind, turn: ++kind.turn });
    if (kind === old) old.held = mark; else young.since = undefined;
  }
  function call(kind) {
    if (kind.calling) return;
    kind.calling = true;
    calls = rest = 0;
    counts[kind === young ? 'shortCalls' : 'wholeCalls']++;
  }
  function pressure() {
    reclaim?.();
    if (!allocate || !(bytes > 0)) return;
    counts.allocated++;
    try { allocate(bytes); } catch { begin(young); begin(old); }
  }
  if (registry) { begin(young); begin(old); }
  return {
    counts,
    /** 조각 하나가 떠났다. */
    left() {
      if (!registry) return;
      if (++old.left >= settle) old.held = undefined;
      if (old.left >= whole) call(old);
      if (++young.left >= short) call(young);
    },
    /** 데스크톱의 투입과 재출격. 표식을 놓고 한 번만 요청한다. 수거 통지는 전투 준비와 관계없이 올 수 있다. */
    requestWhole() {
      if (!registry || old.calling) return;
      old.held = undefined;
      counts.wholeCalls++;
      // 이동 중에 이미 정리 중이면 그 차례를 앞당기거나 남은 횟수를 되돌리지 않는다.
      if (!young.calling) pressure();
    },
    /** 로딩 화면에서 힙 전체 수거를 살피며 남은 정리를 마친다. */
    async whole(frame = () => new Promise(resolve => requestAnimationFrame(resolve)), tries = allocate && bytes > 0 ? most * every : 4) {
      if (!registry) return;
      const before = counts.whole;
      old.held = undefined;
      call(old);
      while (tries-- && old.calling && counts.whole === before) { this.advance(); await frame(); }
    },
    /** 프레임마다 한 번 부른다. 전투에서는 지금 시각 `now` 를 준다. 조각이 바뀌지 않아도 적과 탄이 자료를 만든다. */
    advance(now) {
      if (!registry) return;
      if (now === undefined) young.since = undefined;
      else if (now - (young.since ??= now) >= wait) call(young);
      if (!young.calling && !old.calling) return;
      if (calls === most) { for (const kind of [young, old]) if (kind.calling) begin(kind); return; }
      if (rest > 0) { rest--; return; }
      rest = every - 1;
      calls++;
      pressure();
    },
    dispose() {
      young.calling = old.calling = false;
      young.turn = old.turn = -1;
      old.held = undefined;
      this.left = this.advance = this.requestWhole = () => {};
    },
  };
}
