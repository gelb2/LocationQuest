// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// GPU가 셰이더를 다 준비한 뒤에도 브라우저의 첫 화면 교체가 남는다.
// 첫 비행 자세를 유지한 채 서로 다른 화면 갱신에 실제 캔버스를 제출한다.
export async function prepareFlightDisplay(draw, finish, signal, clock = globalThis) {
  signal?.throwIfAborted();
  const frames = [];
  await new Promise((resolve, reject) => {
    let request;
    const abort = () => {
      clock.cancelAnimationFrame(request);
      reject(signal.reason);
    };
    const frame = now => {
      try {
        signal?.throwIfAborted();
        draw(now);
        signal?.throwIfAborted();
        frames.push(now);
        if (frames.length < 3) request = clock.requestAnimationFrame(frame);
        else {
          signal?.removeEventListener('abort', abort);
          resolve();
        }
      } catch (error) {
        signal?.removeEventListener('abort', abort);
        reject(error);
      }
    };
    request = clock.requestAnimationFrame(frame);
    signal?.addEventListener('abort', abort, { once: true });
  });
  signal?.throwIfAborted();
  await finish();
  signal?.throwIfAborted();
  return frames;
}
