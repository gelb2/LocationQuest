// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { touch } from '../world-real/picture-size.js';
import { expecting } from '../../../game-mode/src/arrivals.js';
import { mapFetch } from './steady-fetch.js';
import { tileBundles } from './tile-bundles.js';

const shelfName = 'lq-map', megabyte = 1e6;
/** 지도의 묶음 목록에 없이 더 받아 둔 묶음의 이름. 저장소에만 있는 파일이다. */
const moreList = 'tiles/more.json';
/** 한 번에 받는 묶음의 수. 앞 차례의 조각이 뒤 차례와 회선을 나눠 쓰는 만큼 늦어지므로 다 한꺼번에 부르지 않는다. */
const lanes = 4;
const pathOf = url => new URL(url, globalThis.location?.href ?? 'https://map.invalid/').pathname;

/** 묶음 하나를 받는 대로 파일로 나눈다. 앞 4바이트가 목록의 길이이고, 목록은 `[이름, 크기]` 의 차례다(tools/pack-flight.mjs). */
export async function splitPack(body, { file, progress }) {
  const reader = body.getReader();
  let chunk = new Uint8Array(0), at = 0;
  async function take(size) {
    const out = new Uint8Array(size);
    for (let filled = 0; filled < size;) {
      if (at === chunk.length) {
        const { done, value } = await reader.read();
        if (done) throw new TypeError('비행 조각 묶음이 끝까지 오지 않았습니다.');
        chunk = value; at = 0;
        progress?.(value.length);
      }
      const part = chunk.subarray(at, at + size - filled);
      out.set(part, filled);
      filled += part.length; at += part.length;
    }
    return out;
  }
  try {
    const size = new DataView((await take(4)).buffer).getUint32(0, true);
    const list = JSON.parse(new TextDecoder().decode(await take(size)));
    for (const [name, bytes] of list) await file(name, await take(bytes));
    return list;
  } finally { reader.cancel().catch(() => {}); }
}

/** 앱 묶음 안에 파일이 이미 있는 로컬 주소인지. 저장소가 막힌 iOS tauri:// 에서 묶음을 RAM Blob 으로 쌓지 않기 위해 가른다. */
export const isLocalApp = (place = globalThis.location) =>
  place?.protocol === 'tauri:' || place?.hostname === 'tauri.localhost';

/** 저장소에 없는 조각 파일은 조각의 묶음에서 꺼낸다(tile-bundles.js). */
const served = tileBundles({ fetcher: mapFetch, split: splitPack });

/** 첫 화면 비행과 출발지 13곳의 조각 파일을 압축된 채 브라우저 저장소에 두고, 지도가 부르면 거기서 꺼낸다. 다시 온 방문은 받지 않는다.
 * 저장소를 쓸 수 없거나 자리가 모자라면 이 페이지가 쓰는 동안만 `blobLimit` 안에서 브라우저의 Blob으로 둔다. */
export function mapShelf({ store = globalThis.caches, fetcher = served, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), blobLimit = 8e6, local = isLocalApp() } = {}) {
  const held = new Map(), coming = new Map(), asked = new Map(), count = { done: 0, total: 0 };
  const watchers = new Set(), works = new Map();
  let shelf, surveyed, whole, more = [], blobBytes = 0, blobCount = 0;
  const opened = (async () => {
    try { shelf = await store?.open(shelfName); } catch { /* 저장소를 막은 브라우저 */ }
  })();
  function dropHeld(path) {
    const entry = held.get(path);
    if (!entry) return;
    held.delete(path);
    if (entry.blob) { blobBytes -= entry.size; blobCount--; }
  }
  function keepBlob(path, bytes) {
    dropHeld(path);
    if (bytes.length > blobLimit) return;
    held.set(path, { size: bytes.length, blob: new Blob([bytes]) });
    blobBytes += bytes.length;
    blobCount++;
    for (const [old, entry] of held) {
      if (blobBytes <= blobLimit) break;
      if (old !== path && entry.blob) dropHeld(old);
    }
  }
  /** 다 받았을 때만 두 수가 같다. */
  function tell(only) {
    const total = Math.ceil(count.total / megabyte), now = { done: count.done >= count.total ? total : Math.floor(count.done / megabyte), total };
    for (const watcher of only ? [only] : watchers) watcher(now);
  }

  async function put(path, bytes) {
    try {
      if (!shelf) throw new Error('저장소 없음');
      await shelf.put(path, new Response(bytes));
      dropHeld(path);
      held.set(path, { size: bytes.length });
    } catch { keepBlob(path, bytes); }
    asked.get(path)?.();
    asked.delete(path);
  }

  /** 저장소를 훑어 온전한 묶음의 파일만 쓰기로 하고 나머지는 지운다. 파일이 하나라도 없어진 묶음은 다시 받는다. 돌려주는 것은 온전한 묶음의 이름이다. */
  async function survey(base, packs) {
    const found = new Set();
    if (!shelf) return found;
    const kept = new Set((await shelf.keys()).map(request => pathOf(request.url ?? request))), keep = new Set();
    const extra = pathOf(base + moreList);
    if (kept.has(extra)) {
      more = await shelf.match(extra).then(found => found.json()).catch(() => []);
      keep.add(extra);
    }
    for (const { file } of [...packs, ...more.map(file => ({ file }))]) {
      const address = pathOf(base + file), list = kept.has(address) && await shelf.match(address).then(found => found.json()).catch(() => undefined);
      if (!list || !list.every(([name]) => kept.has(pathOf(base + name)))) continue;
      found.add(file);
      keep.add(address);
      for (const [name, size] of list) { keep.add(pathOf(base + name)); held.set(pathOf(base + name), { size }); }
    }
    // 옛 판의 파일을 먼저 지워야 새 묶음이 들어갈 자리가 난다.
    for (const path of kept) if (!keep.has(path)) await shelf.delete(path);
    return found;
  }

  async function receivePack(base, pack, signal) {
    for (let attempt = 0; ; attempt++) {
      let got = 0;
      try {
        const response = await fetcher(base + pack.file, { signal, cache: 'no-store' });
        if (!response.ok) throw Object.assign(new Error('비행 조각 묶음을 받지 못했습니다.'), { status: response.status });
        const list = await splitPack(response.body, {
          progress(bytes) { got += bytes; count.done += bytes; tell(); },
          async file(name, bytes) { const path = pathOf(base + name); if (!held.has(path)) await put(path, bytes); },
        });
        // 목록은 파일을 다 둔 뒤에 적는다. 받다가 닫혔거나 다 넣지 못한 묶음은 다음에 다시 받는다.
        if (list.every(([name]) => !held.get(pathOf(base + name))?.blob)) await shelf?.put(pathOf(base + pack.file), new Response(JSON.stringify(list))).catch(() => {});
        return;
      } catch (error) {
        count.done -= got; tell();
        if (signal?.aborted || error.status && error.status !== 429 && error.status < 500 || attempt === 3) throw error;
        await wait([250, 1000, 2500][attempt]);
      }
    }
  }

  /** 둔 파일을 꺼낸다. 없어졌거나 크기가 다르면 버린다. */
  async function take(path) {
    const entry = held.get(path);
    if (!entry) return;
    const { size, blob } = entry, found = blob ?? await shelf?.match(path).catch(() => undefined);
    const bytes = await found?.arrayBuffer().catch(() => undefined);
    if (bytes?.byteLength === size) return new Response(bytes);
    dropHeld(path);
    await shelf?.delete(path).catch(() => {});
  }

  /** 받은 양을 MB로 알린다. 늦게 불러도 지금 값을 바로 준다. 돌려준 함수를 부르면 그만 알린다. */
  function watch(listener) {
    if (!listener) return () => {};
    watchers.add(listener);
    if (count.total) tell(listener);
    return () => watchers.delete(listener);
  }

  return {
    watch,
    /** `whileLoading` 에 넘길 일을 감싼다. 뒤쪽 묶음에 든 조각을 기다리거나 묶음과 통신을 나눠 쓰는 동안, 묶음이 오고 있으면 멈춘 것으로 치지 않는다. */
    heard: work => async progress => {
      const stop = watch(progress);
      try { return await work(progress); } finally { stop(); }
    },
    /** 묶음을 `packs` 의 차례로 넷씩 받는다. 받았거나 받는 묶음은 다시 받지 않는다.
     * `known` 은 이 지도의 모든 묶음이다. 거기 없는 파일은 저장소에서 지운다. 달리다 만나는 조각의 묶음 이름도 이때 함께 받는다. */
    async receive(base, packs, { known = packs, signal } = {}) {
      const fresh = packs.filter(pack => !works.has(pack.file)).map(pack => {
        const work = { pack };
        work.promise = new Promise((resolve, reject) => { work.resolve = resolve; work.reject = reject; });
        work.promise.catch(() => works.delete(pack.file));
        works.set(pack.file, work);
        count.total += pack.bytes;
        for (const id of pack.tiles) coming.set(id, work.promise);
        return work;
      });
      const listed = fetcher.list?.(base), all = [...packs.map(pack => works.get(pack.file).promise), listed];
      if (fresh.length) tell();
      whole = await (surveyed ??= opened.then(() => survey(base, known)).catch(() => new Set()));
      function settle({ pack }) { for (const id of pack.tiles) coming.delete(id); }
      // 앱 묶음 안의 로컬 파일은 저장소(CacheStorage)를 쓰지 않고 필요한 조각만 tile-bundles 의 8MB 한도 안에서 바로 꺼낸다.
      if (local && await listed) {
        for (const work of fresh) { count.done += work.pack.bytes; work.resolve(); settle(work); }
        if (fresh.length) tell();
        await Promise.all(all);
        return;
      }
      const waiting = fresh.filter(({ pack }) => !whole.has(pack.file));
      for (const work of fresh) if (whole.has(work.pack.file)) { count.done += work.pack.bytes; work.resolve(); settle(work); }
      if (fresh.length) tell();
      async function next() {
        const work = waiting.shift();
        if (!work) return false;
        await expecting(receivePack(base, work.pack, signal)).then(work.resolve, error => { count.total -= work.pack.bytes; work.reject(error); });
        settle(work);
        return true;
      }
      await Promise.all(Array.from({ length: lanes }, async () => { while (await next()); }));
      // 하나를 못 받아도 나머지는 끝까지 받은 뒤에 알린다.
      await Promise.all(all);
    },
    /** 지도의 묶음 목록에 없는 조각을 앞의 묶음을 다 받은 뒤에 더 받아 둔다. 다음 방문이 지우지 않게 이름을 저장소에 적고, 이제 쓰지 않는 묶음의 이름은 뺀다.
     * 조각마다의 묶음 이름이 없는 개발 서버에서는 받지 않는다. */
    async more(base, ids, signal) {
      if (local) return;
      const names = await fetcher.list?.(base);
      if (!names || !surveyed) return;
      await Promise.allSettled([...works.values()].map(({ promise }) => promise));
      const files = ids.filter(id => names[id] && (more.includes(names[id]) || !works.has(names[id]))).map(id => [id, names[id]]);
      // 크기는 목록에 없다. 앞의 묶음을 다 받은 뒤라 받은 양의 표시는 다 받은 채로 남는다.
      await this.receive(base, files.map(([id, file]) => ({ file, bytes: 0, tiles: [id] })), { signal });
      const list = files.map(([, file]) => file);
      if (list.join() === more.join()) return;
      more = list;
      await opened;
      await shelf?.put(pathOf(base + moreList), new Response(JSON.stringify(list))).catch(() => {});
    },
    /** `fetch` 와 같게 부른다. 묶음에 든 조각은 묶음에서 그 파일이 나오는 대로 꺼낸다. 없는 파일은 서버에서 받는다. */
    async fetch(url, options) {
      const path = pathOf(url);
      await surveyed;
      if (!held.has(path)) {
        const id = path.match(/\/(?:tiles|meshes)\/(-?\d+_-?\d+)[-/]/)?.[1];
        // 묶음을 못 받았으면 파일을 하나씩 받아 본다.
        if (coming.has(id)) {
          let arrived = asked.get(path)?.arrived;
          if (!arrived) {
            let open;
            arrived = new Promise(resolve => { open = resolve; });
            asked.set(path, Object.assign(open, { arrived }));
          }
          await Promise.race([arrived, coming.get(id).catch(() => {})]);
        }
        options?.signal?.throwIfAborted();
      }
      const kept = held.has(path) && await take(path);
      if (kept) return kept;
      // 압축본이 더 큰 작은 층은 묶음에 원본만 있다. 서버에 묻지 않고 없다고 답하면 부른 쪽이 원본 이름으로 다시 부른다.
      if (path.endsWith('.gz') && held.has(path.slice(0, -3))) return new Response(null, { status: 404 });
      return fetcher(url, options);
    },
    /** 꺼낸 파일이 목록의 해시와 다르거나 풀리지 않은 조각. 저장분을 버리고 서버에서 새로 받게 한다. */
    async forget(id) {
      fetcher.forget?.(id);
      for (const path of [...held.keys()]) if (path.includes(`/${id}/`) || path.includes(`/${id}-`)) {
        dropHeld(path);
        await shelf?.delete(path).catch(() => {});
      }
    },
    /** 페이지를 떠날 때 메모리에 둔 Blob 과 묶음 캐시를 비운다. */
    clear() {
      held.clear();
      coming.clear();
      for (const open of asked.values()) open();
      asked.clear();
      works.clear();
      blobBytes = blobCount = 0;
      fetcher.clear?.();
    },
    /** 메모리에 남은 Blob 수와 총 바이트, 하위 묶음 한도의 상태. */
    stats: () => ({ held: held.size, blobs: blobCount, blobBytes, blobLimit, persistent: Boolean(shelf), local, bundles: fetcher.stats?.() }),
  };
}

/** 첫 로딩에서 받을 묶음을 받는 차례로. 먼저 짓는 비행의 첫 시야와 기본 출발지가 앞에 온다. `flight` 는 첫 화면으로 연 페이지다. 다른 주소로 연 페이지는 첫 화면에 드는 조각을 짓지 않지만 출발지와 맞닿아 있어 달리면 바로 만난다. 막이 걷힌 뒤에 받지 않도록 맨 뒤에 받는다.
 * `lists` 는 동네를 옮길 때 쓰는 모든 구역의 목록이고 앞에 올 것들 바로 뒤에 받는다. `desktop` 은 전투의 둘레가 넓어 출발지마다 조각을 더 짓는 기기다. `known` 에는 이 기기가 받지 않는 묶음도 들어간다. */
export function mapPacks({ flight: flying, starts, wide, lists }, flight, desktop = !touch, { home = false } = {}) {
  const groups = [lists, flight && flying, !home && starts, !home && desktop && wide, !flight && flying && { ...flying, first: 0 }].filter(Boolean);
  return {
    packs: [...groups.flatMap(({ first, packs }) => packs.slice(0, first)), ...groups.flatMap(({ first, packs }) => packs.slice(first))],
    known: [flying, starts, wide, lists].flatMap(group => group?.packs ?? []),
  };
}
