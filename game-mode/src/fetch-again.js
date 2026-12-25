// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
const waits = [250, 1000, 2500];

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** `fetch`와 같게 부른다. 끊긴 전송과 5xx·429는 본문까지 다 받을 때까지 세 번 더 받고, 그래도 안 되면 파일 이름을 적어 실패한다.
 * `fetcher`가 멈춘 전송을 `TimeoutError`로 끊으면 한 번만 더 받는다. 이미 오래 기다린 뒤다. */
export async function fetchAgain(url, options = {}) {
  const { signal, fetcher = fetch, ...rest } = options;
  for (let turn = 0, stalled = false; ; turn++) {
    signal?.throwIfAborted();
    let reason;
    try {
      const response = await fetcher(url, { ...rest, signal });
      if (response.status < 500 && response.status !== 429) {
        if (!response.ok) return response;
        return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
      }
      reason = response.status;
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.name === 'AbortError' || stalled && error?.name === 'TimeoutError') throw error;
      stalled ||= error?.name === 'TimeoutError';
      reason = error;
    }
    if (turn === waits.length) throw new Error('파일을 받지 못했습니다. ' + url + ' ' + (reason?.message ?? reason));
    await pause(waits[turn], signal);
  }
}
