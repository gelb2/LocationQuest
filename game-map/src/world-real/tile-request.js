// 정본: [지도 코드의 자리](../../../WEB-ARCHITECTURE-CANON.md#지도-코드의-자리)
import { loadTile, tileNames } from '../mapped/load-tiles.js';

export function tileRequest(base, index, { signal, shelf, unpack }) {
  const named = tileNames(base, index, { signal });

  // 한 층이 실패하면 나머지 전송까지 끊은 뒤 새 이름으로 다시 받는다.
  async function requestNamed({ id, controller, packedLayers }, entry) {
    signal?.throwIfAborted();
    controller.signal.throwIfAborted();
    const attempt = new AbortController(), cancel = () => attempt.abort();
    controller.signal.addEventListener('abort', cancel);
    signal?.addEventListener('abort', cancel);
    try {
      return await loadTile(base, { tiles: { [id]: entry } }, id, { signal: attempt.signal, packedLayers, fetcher: shelf.fetch, unpack });
    } catch (error) {
      cancel();
      packedLayers?.clear();
      throw error;
    } finally {
      controller.signal.removeEventListener('abort', cancel);
      signal?.removeEventListener('abort', cancel);
    }
  }

  return request => named(request.id, entry => requestNamed(request, entry));
}
