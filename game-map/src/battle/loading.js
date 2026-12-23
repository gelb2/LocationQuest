// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
/** 새 결과가 없을 때만 기다림을 끝낸다. 숨긴 탭의 시계는 세지 않는다. */
export async function whileLoading(work, signal, page = document, limit = 30000) {
  signal?.throwIfAborted();
  let timer, rejectWait, finished = false;
  const timeout = new Promise((_, reject) => { rejectWait = reject; });
  const abort = () => rejectWait(signal.reason);
  function progress() {
    if (finished) return;
    clearTimeout(timer);
    if (!page.hidden) timer = setTimeout(() => rejectWait(new Error('자료 준비가 멈췄습니다.')), limit);
  }
  signal?.addEventListener('abort', abort, { once: true });
  page.addEventListener('visibilitychange', progress);
  progress();
  try {
    return await Promise.race([work(progress), timeout]);
  } finally {
    finished = true;
    clearTimeout(timer);
    page.removeEventListener('visibilitychange', progress);
    signal?.removeEventListener('abort', abort);
  }
}

/** 대기열에서 꺼낸 뒤에도 재질이 그림을 넘겨받기 전까지 작업자가 보낸 원본을 책임진다. */
export function modelDelivery(data, signal) {
  function close(model) {
    for (const image of Object.values(model.art)) image.close?.();
  }
  function cancel() {
    close(data);
    data = undefined;
  }
  if (signal.aborted) cancel();
  else signal.addEventListener('abort', cancel, { once: true });
  return accept => {
    signal.throwIfAborted();
    if (!data) throw new Error('이미 넘긴 모형입니다.');
    signal.removeEventListener('abort', cancel);
    const model = data;
    data = undefined;
    try { return accept(model); }
    catch (error) { close(model); throw error; }
  };
}

/** 먼저 끝난 작업자가 다음 모형을 받는다. 조립과 업로드가 끝날 때까지 비워 두지 않는다. */
export function modelQueue(workers, signal, load) {
  const idle = [...workers], waiting = [];
  signal.addEventListener('abort', () => {
    idle.length = 0;
    for (const { reject } of waiting.splice(0)) reject(signal.reason);
  }, { once: true });
  return async spec => {
    signal.throwIfAborted();
    const worker = idle.shift() ?? await new Promise((resolve, reject) => waiting.push({ resolve, reject }));
    signal.throwIfAborted();
    try {
      return await load(worker, spec);
    } finally {
      if (!signal.aborted) {
        if (waiting.length) waiting.shift().resolve(worker);
        else idle.push(worker);
      }
    }
  };
}
