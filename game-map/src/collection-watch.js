// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 떠난 조각의 자료는 브라우저가 힙 전체를 수거해야 빠진다. Safari는 이 수거를 시간으로 예약하는데,
// 예약이 끊기면 몇 분 동안 한 번도 하지 않아 달리는 만큼 메모리가 는다. 그때만 수거를 불러낸다.

/** 조각이 `every` 번 떠나는 동안 전체 수거가 없었으면, 빈 배열을 프레임마다 하나 잡았다 놓아 수거할 때를 앞당긴다. 쓰지 않는 배열이라 실제 메모리를 차지하지 않는다. */
export function collectionWatch({ every = 16, settle = 6, bytes = 256 * 2 ** 20, most = 64, Registry = globalThis.FinalizationRegistry, allocate = size => new ArrayBuffer(size).transfer(0) } = {}) {
  const counts = { seen: 0, called: 0, allocated: 0 };
  let held, turn = 0, left = 0, calls = 0, calling = false;
  const registry = Registry && typeof ArrayBuffer.prototype.transfer === 'function' ? new Registry(mark => {
    if (mark !== turn) return;
    counts.seen++;
    begin();
  }) : undefined;
  function begin() {
    left = calls = 0;
    calling = false;
    held = {};
    registry.register(held, ++turn);
  }
  if (registry) begin();
  return {
    counts,
    /** 조각 하나가 떠났다. 표식은 조각 몇 개가 지나는 동안 붙잡았다 놓는다. 바로 놓으면 새 자료만 보는 짧은 수거에도 사라진다. */
    left() {
      if (!registry) return;
      left++;
      if (left >= settle) held = undefined;
      if (left < every || calling) return;
      calling = true;
      counts.called++;
    },
    /** 프레임마다 한 번 부른다. */
    advance() {
      if (!calling) return;
      if (calls === most) { begin(); return; }
      calls++;
      counts.allocated++;
      try { allocate(bytes); } catch { begin(); }
    },
    dispose() { calling = false; held = undefined; turn = -1; },
  };
}
