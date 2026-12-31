// 정본: [기기별 그림 크기](../../../design/RENDERING-STRATEGY-CANON.md#기기별-그림-크기)
import { stopWorker, trackWorker } from '../worker-count.js';

/** 그림 파일을 작업 스레드에서 ASTC 4×4 로 담는다. `signal` 이 끊기면 작업 스레드도 끝낸다. */
export function packedPicture(bytes, signal, start = () => trackWorker(new Worker(new URL('./picture-worker.js', import.meta.url), { type: 'module' }))) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = start();
    const end = (settle, value) => {
      signal?.removeEventListener('abort', abort);
      stopWorker(worker);
      settle(value);
    };
    const abort = () => end(reject, signal.reason);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => data.error ? end(reject, new Error(data.error)) : end(resolve, data.picture);
    worker.onerror = event => end(reject, new Error(event.message || '그림 작업 스레드를 열 수 없습니다.'));
    worker.postMessage({ bytes });
  });
}
