// 정본: [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)
import { mapBuffers } from '../mapped/buffer-pool.js';
import { humpBoundary } from '../mapped/contract.js';
import { readJson } from '../mapped/load-scene.js';
import { loadTile, tileNames } from '../mapped/load-tiles.js';
import { mergeLayers } from '../mapped/tile-merge.js';
import { cityTileSteps } from './city-world.js';

/** 받지 못한 조각을 미리 받기에서 다시 부르기까지의 시간(ms). */
const rest = 8000;
/** 조각을 만들다가 다른 그림과 취소에 차례를 내주기까지의 시간(ms). */
const turn = 12;

/** 약속의 값을 기다린다. 취소하면 약속이 끝나기를 기다리지 않고 바로 던진다. 넘기지 못한 값은 늦게 오더라도 여기서 한 번 닫는다. */
async function received(work, signal) {
  if (!signal) return work;
  let stop;
  const stopped = new Promise((_, reject) => { stop = () => reject(signal.reason); });
  if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true });
  try { return await Promise.race([stopped, work]); } catch (error) {
    // 약속이 스스로 실패했으면 닫을 것이 없다.
    work.then(late => late?.close?.(), () => {});
    throw error;
  } finally { signal.removeEventListener('abort', stop); }
}

/** 나눠 하는 일을 끝까지 하고 결과를 돌려준다. 일이 내놓은 약속은 기다렸다가 값을 돌려준다. 취소하면 하던 일을 닫고 던진다.
 * 값을 닫는 책임은 일에 넘기기 전에는 `received` 에, 넘긴 뒤에는 일의 `finally` 에 있다. 그래서 값을 받으면 쉬거나 취소를 묻지 않고 바로 넘긴다. */
async function paced(steps, signal) {
  let since = performance.now(), given;
  try {
    for (;;) {
      const { done, value } = steps.next(given);
      given = undefined;
      if (value instanceof Promise && !done) {
        given = await received(value, signal);
        since = performance.now();
        continue;
      }
      signal?.throwIfAborted();
      if (done) return value;
      if (performance.now() - since > turn) {
        await new Promise(resolve => setTimeout(resolve, 0));
        since = performance.now();
        signal?.throwIfAborted();
      }
    }
  } finally { steps.return(); }
}

/** 조각 하나의 층들을 받아 해시를 확인하고 푸는 함수.
 * 서울의 방지턱은 외곽 대신 가운데, 방향, 길이와 폭으로 적혀 있다(tools/factory/layers/records.py). 구역 자료와 같은 함수로 외곽을 만든다. */
function layerReader({ base, index, fetcher }) {
  const names = tileNames(base, index, { fetcher });
  return async function layers(id, signal) {
    const { bytes } = await names(id, entry => loadTile(base, { tiles: { [id]: entry } }, id, { fetcher, signal }));
    const made = Object.fromEntries(Object.entries(bytes).map(([name, layer]) => { const read = readJson(layer); mapBuffers.recycle(layer); return [name, read]; }));
    made.street.data.humps = made.street.data.humps.map(humpBoundary);
    return made;
  };
}

/** 조각 하나를 받아 그릴 수 있게 만드는 함수. `records(id)` 는 고가와 다리의 기록, `settings(id)` 는 건물 설정이다.
 * `beside(id)` 는 같은 자리의 자료를 가진 다른 도시들의 `{ city, read }` 이고, 그 도시에만 있는 물건을 더한다. 하나라도 받지 못하면 조각을 열지 않는다.
 * 받지 못한 조각은 `forget(id)` 로 저장분을 버려 다음에 서버에서 새로 받는다. `landmarks` 는 명소의 모양을 그림으로 옮기는 묶음(landmarks.js)이다.
 * `parts(id, 건물들)` 은 그 건물들의 전용 모형을 받는다(part-models.js). 조각을 그릴 때만 부른다. */
export function cityReader({ base, index, frame, seoul = false, fetcher, records = async () => ({}), settings = async () => undefined, parts, forget = async () => {}, beside = () => [], landmarks, streets }) {
  const own = layerReader({ base, index, fetcher });
  return async function read(id, signal) {
    try {
      const [layers, found, entries, ...others] = await Promise.all([
        own(id, signal), seoul ? records(id) : {}, seoul ? settings(id) : undefined,
        ...beside(id).map(async ({ city, read: layersOf }) => ({ city, layers: await layersOf(id, signal) })),
      ]);
      signal?.throwIfAborted();
      return await paced(cityTileSteps(index, frame, id, others.reduce(mergeLayers, layers), { seoul, records: found, entries, landmarks, streets, parts: parts && (items => parts(id, items)) }), signal);
    } catch (error) {
      if (!signal?.aborted) await forget(id);
      throw error;
    }
  };
}

/** 이은 지도의 조각을 그 조각을 가진 도시의 목록과 주소로 읽는다. 두 도시가 함께 가진 자리는 두 자료를 합친다. `options(도시)` 는 `cityReader` 에 더 줄 값이다. */
export function joinedReader({ cities, frame, ownerOf, holdersOf }, options) {
  const given = new Map(cities.map(city => [city.id, { ...city, ...options(city) }]));
  const layers = new Map([...given].map(([id, { base, index, fetcher }]) => [id, layerReader({ base, index, fetcher })]));
  const beside = id => holdersOf(id).slice(1).map(city => ({ city, read: layers.get(city) }));
  const readers = new Map([...given].map(([id, city]) => [id, cityReader({ ...city, frame, seoul: id === 'seoul', beside })]));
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
