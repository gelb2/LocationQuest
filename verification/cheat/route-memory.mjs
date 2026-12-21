// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 표본은 브라우저 밖에서 쓴다. 프레임이 멎어도 마지막으로 받은 게임 시각과 위치를 구분할 수 있다.
export function routeMemory(monitor, write, now = Date.now) {
  const began = now();
  let last = null, pending, timer;
  function position(row) {
    const { tick, clock, frame, x, z, driven, plan, loops, memory } = row;
    last = { ms: now() - began, tick, clock, frame, x, z, driven, plan, loops, memory };
  }
  function sample() {
    if (pending) return pending;
    const ms = now() - began, game = last;
    pending = monitor.sample({ memoryOnly: true })
      .then(({ pids }) => write({ ms, game, pids }), () => write({ ms, game, pids: null }))
      .finally(() => { pending = null; });
    return pending;
  }
  let failure;
  function poll() {
    sample().catch(error => { failure = error; clearInterval(timer); });
  }
  return {
    position, sample,
    start() {
      timer = setInterval(poll, 4000);
      timer.unref();
      poll();
    },
    async stop() {
      clearInterval(timer);
      await pending;
      if (failure) throw failure;
      await sample();
    },
  };
}
