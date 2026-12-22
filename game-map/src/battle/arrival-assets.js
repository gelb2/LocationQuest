// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
/** 전투 모듈을 읽는 동안 먼지와 차체를 준비한다. 실패하면 기존 생성 함수를 쓴다. */
export function arrivalAssets(signal) {
  if (signal?.aborted) return;
  let worker;
  try { worker = new Worker(new URL('./arrival-worker.js', import.meta.url), { type: 'module' }); }
  catch { return; }
  return new Promise(resolve => {
    function finish(data) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.terminate();
      resolve(data);
    }
    const stop = () => finish();
    const timer = setTimeout(stop, 10000);
    signal?.addEventListener('abort', stop, { once: true });
    worker.onmessage = event => finish(event.data);
    worker.onmessageerror = stop;
    worker.onerror = event => { event.preventDefault(); stop(); };
  });
}
