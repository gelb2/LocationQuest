// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { mapFetch } from './steady-fetch.js';

const shelfName = 'lq-map', megabyte = 1e6;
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
    return list.map(([name]) => name);
  } finally { reader.cancel().catch(() => {}); }
}

/** 비행 조각의 파일을 압축된 채 브라우저 저장소에 두고, 지도가 부르면 거기서 꺼낸다. 다시 온 방문은 받지 않는다.
 * 저장소를 쓸 수 없거나 자리가 모자라면 이 페이지가 쓰는 동안만 브라우저의 Blob으로 둔다. */
export function mapShelf({ store = globalThis.caches, fetcher = mapFetch, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const held = new Map(), coming = new Map(), count = { done: 0, total: 0 };
  let shelf, watcher;
  const opened = (async () => {
    try { shelf = await store?.open(shelfName); } catch { /* 저장소를 막은 브라우저 */ }
  })();
  /** 다 받았을 때만 두 수가 같다. */
  function tell() {
    const total = Math.ceil(count.total / megabyte);
    watcher?.({ done: count.done >= count.total ? total : Math.floor(count.done / megabyte), total });
  }

  async function put(path, bytes) {
    try {
      if (!shelf) throw new Error('저장소 없음');
      await shelf.put(path, new Response(bytes));
      held.set(path, undefined);
    } catch { held.set(path, new Blob([bytes])); }
  }

  async function receivePack(base, pack, signal) {
    const address = pathOf(base + pack.file), kept = await shelf?.match(address);
    if (kept) {
      const names = await kept.json();
      for (const name of names) held.set(pathOf(base + name), undefined);
      count.done += pack.bytes; tell();
      return;
    }
    for (let attempt = 0; ; attempt++) {
      let got = 0;
      try {
        const response = await fetcher(base + pack.file, { signal, cache: 'no-store' });
        if (!response.ok) throw Object.assign(new Error('비행 조각 묶음을 받지 못했습니다.'), { status: response.status });
        const names = await splitPack(response.body, {
          progress(bytes) { got += bytes; count.done += bytes; tell(); },
          async file(name, bytes) { const path = pathOf(base + name); if (!held.has(path)) await put(path, bytes); },
        });
        // 목록은 파일을 다 둔 뒤에 적는다. 받다가 닫힌 묶음은 다음에 다시 받는다.
        if (names.every(name => held.get(pathOf(base + name)) === undefined)) await shelf?.put(address, new Response(JSON.stringify(names))).catch(() => {});
        return;
      } catch (error) {
        count.done -= got; tell();
        if (signal?.aborted || error.status && error.status !== 429 && error.status < 500 || attempt === 3) throw error;
        await wait([250, 1000, 2500][attempt]);
      }
    }
  }

  /** 지금 묶음에 없는 파일을 지운다. */
  async function tidy(base, packs) {
    if (!shelf) return;
    const keep = new Set([...held.keys(), ...packs.map(pack => pathOf(base + pack.file))]);
    for (const request of await shelf.keys()) if (!keep.has(pathOf(request.url ?? request))) await shelf.delete(request);
  }

  return {
    /** 받은 양을 MB로 알린다. 늦게 불러도 지금 값을 바로 준다. */
    watch(listener) { watcher = listener; if (count.total) tell(); },
    /** 묶음을 둘씩 받는다. `packs` 는 조각 목록(tiles/index.json)의 `flight.packs` 이고, 처음 보일 조각이 앞에 있다. */
    async receive(base, packs, signal) {
      count.total += packs.reduce((sum, pack) => sum + pack.bytes, 0);
      const works = packs.map(pack => {
        const work = { pack };
        work.promise = new Promise((resolve, reject) => { work.resolve = resolve; work.reject = reject; });
        return work;
      });
      for (const { pack, promise } of works) {
        promise.catch(() => {});
        for (const id of pack.tiles) coming.set(id, promise);
      }
      tell();
      await opened;
      const waiting = [...works];
      await Promise.all([0, 1].map(async () => {
        for (let work; (work = waiting.shift());) {
          try { work.resolve(await receivePack(base, work.pack, signal)); } catch (error) { work.reject(error); }
          for (const id of work.pack.tiles) coming.delete(id);
        }
      }));
      await Promise.all(works.map(({ promise }) => promise));
      await tidy(base, packs).catch(() => {});
    },
    /** `fetch` 와 같게 부른다. 묶음에 든 조각은 묶음이 올 때까지 기다렸다가 저장소에서 꺼낸다. 없는 파일은 서버에서 받는다. */
    async fetch(url, options) {
      const path = pathOf(url);
      if (!held.has(path)) {
        const id = path.match(/\/(?:tiles|meshes)\/(-?\d+_-?\d+)[-/]/)?.[1];
        // 묶음을 못 받았으면 파일을 하나씩 받아 본다.
        if (coming.has(id)) await coming.get(id).catch(() => {});
        options?.signal?.throwIfAborted();
      }
      if (held.has(path)) {
        const kept = held.get(path) ? new Response(held.get(path)) : await shelf?.match(path);
        if (kept) return kept;
        held.delete(path);
      }
      return fetcher(url, options);
    },
  };
}
