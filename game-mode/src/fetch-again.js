// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
const waits = [250, 1000, 2500];

function pause(ms, signal) {
  return new Promise((resolve, reject) => {
    const stop = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** `fetch`와 같게 부른다. 끊긴 전송과 5xx·429는 본문까지 다 받을 때까지 세 번 더 받고, 그래도 안 되면 파일 이름을 적어 실패한다. */
export async function fetchAgain(url, options = {}) {
  const { signal } = options;
  for (let turn = 0; ; turn++) {
    signal?.throwIfAborted();
    let reason;
    try {
      const response = await fetch(url, options);
      if (response.status < 500 && response.status !== 429) {
        if (!response.ok) return response;
        return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
      }
      reason = response.status;
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.name === 'AbortError') throw error;
      reason = error;
    }
    if (turn === waits.length) throw new Error('파일을 받지 못했습니다. ' + url + ' ' + (reason?.message ?? reason));
    await pause(waits[turn], signal);
  }
}
