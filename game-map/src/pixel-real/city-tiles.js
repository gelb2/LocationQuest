// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { mapBuffers } from '../mapped/buffer-pool.js';
import { readJson } from '../mapped/load-scene.js';
import { loadTile, tileNames } from '../mapped/load-tiles.js';
import { cityTile } from './city-world.js';

/** 받지 못한 조각을 미리 받기에서 다시 부르기까지의 시간(ms). */
const rest = 8000;

/** 조각 하나를 받아 해시를 확인하고 그릴 수 있게 만드는 함수. `records(id)` 는 고가와 다리의 기록, `settings(id)` 는 건물 설정이다.
 * 받지 못한 조각은 `forget(id)` 로 저장분을 버려 다음에 서버에서 새로 받는다. */
export function cityReader({ base, index, frame, seoul = false, fetcher, records = async () => ({}), settings = async () => undefined, forget = async () => {} }) {
  const names = tileNames(base, index, { fetcher });
  return async function read(id, signal) {
    try {
      const [{ bytes }, found, entries] = await Promise.all([
        names(id, entry => loadTile(base, { tiles: { [id]: entry } }, id, { fetcher, signal })),
        seoul ? records(id) : {}, seoul ? settings(id) : undefined,
      ]);
      signal?.throwIfAborted();
      const layers = Object.fromEntries(Object.entries(bytes).map(([name, layer]) => { const made = readJson(layer); mapBuffers.recycle(layer); return [name, made]; }));
      return cityTile(index, frame, id, layers, { seoul, records: found, entries });
    } catch (error) {
      if (!signal?.aborted) await forget(id);
      throw error;
    }
  };
}

/** 이은 지도의 조각을 그 조각을 가진 도시의 목록과 주소로 읽는다. 번호가 같은 조각도 다른 도시의 자료로 읽지 않는다. `options(도시)` 는 `cityReader` 에 더 줄 값이다. */
export function joinedReader({ cities, frame, ownerOf }, options) {
  const readers = new Map(cities.map(city => [city.id, cityReader({ base: city.base, index: city.index, frame, seoul: city.id === 'seoul', ...options(city) })]));
  return (id, signal) => readers.get(ownerOf(id))(id, signal);
}

/** 2D 지도가 든 땅 조각. 화면에 보이는 것을 가까운 차례로 받고, `keep` 개를 넘으면 가장 오래 쓰지 않은 것부터 놓는다.
 * 그리는 중인 그림이 읽는 조각과 화면에 보이는 조각은 놓지 않는다. */
export function cityTiles({ read, keep, lanes = 3, opened = () => {}, closed = () => {}, now = () => performance.now() }) {
  const loaded = new Map(), loading = new Map(), pinned = new Set(), resting = new Map();
  let wanted = [];

  function trim() {
    for (const id of [...loaded.keys()]) {
      if (loaded.size <= keep) return;
      if (pinned.has(id) || wanted.includes(id)) continue;
      loaded.delete(id);
      closed(id);
    }
  }
  /** 화면을 떠났고 그림도 기다리지 않는 조각은 받기를 끊는다. */
  function drop() {
    for (const [id, { controller }] of [...loading]) if (!pinned.has(id) && !wanted.includes(id)) {
      loading.delete(id);
      controller.abort();
    }
  }
  function next() {
    for (const id of wanted) {
      if (loading.size >= lanes) return;
      if (!loaded.has(id) && !loading.has(id) && !(resting.get(id) > now())) fetching(id);
    }
  }
  function fetching(id) {
    if (loading.has(id)) return loading.get(id).promise;
    const controller = new AbortController(), { signal } = controller, entry = { controller };
    loading.set(id, entry);
    async function run() {
      try {
        const tile = await read(id, signal);
        signal.throwIfAborted();
        resting.delete(id);
        loaded.set(id, tile);
        opened(id, tile);
        return tile;
      } catch (error) {
        if (!signal.aborted) resting.set(id, now() + rest);
        throw error;
      } finally {
        if (loading.get(id) === entry) loading.delete(id);
        trim();
        next();
      }
    }
    entry.promise = run();
    // 미리 받기의 실패는 그림이 그 조각을 부를 때 다시 다룬다.
    entry.promise.catch(() => {});
    return entry.promise;
  }

  return {
    loaded,
    /** 화면에 보이는 조각들. 가까운 것이 앞이다. */
    want(ids) {
      wanted = ids.slice(0, keep);
      drop();
      trim();
      next();
    },
    /** 그림이 읽을 조각을 다 받을 때까지 기다린다. `release` 까지 놓지 않는다. */
    async need(ids, signal) {
      signal?.throwIfAborted();
      for (const id of ids) pinned.add(id);
      const work = Promise.all(ids.map(id => loaded.get(id) ?? fetching(id)));
      if (!signal) return work;
      let stop;
      const stopped = new Promise((_, reject) => { stop = () => reject(signal.reason); signal.addEventListener('abort', stop, { once: true }); });
      try { return await Promise.race([work, stopped]); } finally { signal.removeEventListener('abort', stop); }
    },
    /** 그림 한 장을 마쳤다. */
    release() {
      pinned.clear();
      drop();
      trim();
      next();
    },
    /** 방금 쓴 조각을 놓는 차례의 맨 뒤로 보낸다. */
    touch(ids) {
      for (const id of ids) if (loaded.has(id)) {
        const tile = loaded.get(id);
        loaded.delete(id);
        loaded.set(id, tile);
      }
    },
  };
}
