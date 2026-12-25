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
