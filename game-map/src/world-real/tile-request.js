// 정본: [지도 코드의 자리](../../../WEB-ARCHITECTURE-CANON.md#지도-코드의-자리)
import { loadTile, tileNames } from '../mapped/load-tiles.js';

export function tileRequest(base, index, { signal, shelf, unpack }) {
  const named = tileNames(base, index, { signal });
  const loadNamed = (id, entry, signal, packedLayers) => loadTile(base, { tiles: { [id]: entry } }, id, { signal, packedLayers, fetcher: shelf.fetch, unpack });

  // 한 층이 실패하면 나머지 전송까지 끊은 뒤 새 이름으로 다시 받는다.
  async function requestNamed({ id, controller, packedLayers }, entry) {
    signal?.throwIfAborted();
    controller.signal.throwIfAborted();
    const attempt = new AbortController(), cancel = () => attempt.abort();
    controller.signal.addEventListener('abort', cancel);
    signal?.addEventListener('abort', cancel);
    try {
      return await loadNamed(id, entry, attempt.signal, packedLayers);
    } catch (error) {
      cancel();
      packedLayers?.clear();
      throw error;
    } finally {
      controller.signal.removeEventListener('abort', cancel);
      signal?.removeEventListener('abort', cancel);
    }
  }

  return {
    requestLayers(request) {
      return named(request.id, entry => requestNamed(request, entry));
    },
    requestFineLayers(tile) {
      return named(tile.id, entry => loadNamed(tile.id, entry, tile.controller.signal, tile.packedLayers), tile.names);
    },
  };
}
