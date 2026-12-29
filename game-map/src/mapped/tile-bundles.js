// 정본: [클라우드플레어 워커](../../../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// 배포본의 서울 조각은 파일 하나씩이 아니라 조각마다 묶음 하나다(tools/pack-flight.mjs, tools/pack-rest.mjs). 지도는 지금처럼 파일 이름으로 부르고,
// 여기서 그 조각의 묶음을 받아 꺼내 준다. 묶음 이름은 tiles/bundles.json 에 있다. 목록이나 묶음이 없는 서버(개발 서버, 옛 판)에서는 이름 그대로 받는다.
const tileFile = /^(.*\/cities\/[a-z-]+\/)(?:tiles\/(-?\d+_-?\d+)\/|buildings\/(?:tiles|meshes)\/(-?\d+_-?\d+)-)/;
const modelFile = /\/buildings\/models\/[0-9a-f]{12}\.json\.gz$/;

/** `fetch` 와 같게 부른다. `split` 은 묶음을 파일로 나누는 함수(map-shelf.js splitPack), `limit` 은 꺼내 쓰려고 들고 있는 묶음의 바이트 상한이다. */
export function tileBundles({ fetcher, split, limit = 8e6 }) {
  // 부품 모형은 이름에 조각이 없고 모두 합쳐도 1.4MB라 한 번 받은 것을 둔다.
  const lists = new Map(), bundles = new Map(), models = new Map(), stale = new Set();
  let held = 0, generation = 0;

  function listOf(base) {
    const opened = generation;
    if (!lists.has(base)) lists.set(base, (async () => {
      const response = await fetcher(base + 'tiles/bundles.json');
      if (!response.ok) {
        if (opened === generation && response.status !== 404) lists.delete(base);
        return;
      }
      const list = await response.json().catch(() => undefined);
      return list?.v === 1 ? list.tiles : undefined;
    })().catch(() => { if (opened === generation) lists.delete(base); }));
    return lists.get(base);
  }

  function drop(key, bundle) {
    if (bundles.get(key) !== bundle) return;
    bundles.delete(key);
    held -= bundle.size;
  }

  function start(key, base, file) {
    const bundle = { files: new Map(), size: 0, waiting: 0, done: false, controller: new AbortController() };
    const news = () => { const tell = bundle.tell; bundle.news = new Promise(resolve => { bundle.tell = resolve; }); tell?.(); };
    news();
    bundles.set(key, bundle);
    (async () => {
      const response = await fetcher(base + file, { signal: bundle.controller.signal, ...stale.delete(key.slice(base.length)) && { cache: 'reload' } });
      bundle.controller.signal.throwIfAborted();
      if (!response.ok) { bundle.status = response.status; return; }
      await split(response.body, { file(name, bytes) {
        // 끊기기 전에 풀기 시작한 파일이 새 지도의 모형 목록에 들어가지 않게 한다.
        bundle.controller.signal.throwIfAborted();
        if (modelFile.test('/' + name)) models.set(base + name, bytes);
        else {
          bundle.files.set(name, bytes);
          if (bundles.get(key) === bundle) { bundle.size += bytes.length; held += bytes.length; }
        }
        news();
      } });
      if (bundle.controller.signal.aborted) return;
      for (const [old, other] of bundles) {
        if (held <= limit) break;
        if (other !== bundle && other.done) drop(old, other);
      }
    })().catch(error => { bundle.error = error; }).finally(() => {
      bundle.done = true;
      if (bundle.error || bundle.status) drop(key, bundle);
      news();
    });
    return bundle;
  }

  /** 파일이 나오거나 묶음이 끝날 때까지 기다린다. 기다리던 곳이 모두 그만두면 받기를 끊는다. */
  async function wait(key, bundle, name, signal) {
    let stop;
    const stopped = new Promise((_, reject) => { stop = () => reject(signal.reason); });
    stopped.catch(() => {});
    signal?.addEventListener('abort', stop, { once: true });
    bundle.waiting++;
    try {
      while (!bundle.files.has(name) && !bundle.done) await Promise.race([bundle.news, stopped]);
      signal?.throwIfAborted();
    } finally {
      bundle.waiting--;
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted && !bundle.waiting && !bundle.done) { bundle.controller.abort(); drop(key, bundle); }
    }
  }

  async function bundled(url, options) {
    const path = String(url);
    if (models.has(path)) return new Response(models.get(path));
    const match = tileFile.exec(path);
    if (!match) return fetcher(url, options);
    const opened = generation;
    const [, base] = match, id = match[2] ?? match[3], name = path.slice(base.length), file = (await listOf(base))?.[id];
    options?.signal?.throwIfAborted();
    if (opened !== generation) throw new DOMException('지도가 닫혔습니다.', 'AbortError');
    if (!file) return fetcher(url, options);
    const key = base + id, bundle = bundles.get(key) ?? start(key, base, file);
    await wait(key, bundle, name, options?.signal);
    bundle.controller.signal.throwIfAborted();
    if (bundle.files.has(name)) return new Response(bundle.files.get(name));
    // 열어 둔 사이 새 배포가 나갔다. 목록은 다음에 다시 받고, 이번 파일은 옛 이름으로 받는다(워커가 저장소에서 준다).
    if (bundle.status === 404) { lists.delete(base); return fetcher(url, options); }
    if (bundle.status) return new Response(null, { status: bundle.status });
    if (bundle.error) throw bundle.error;
    // 압축본이 더 큰 작은 층은 원본만 담겨 있다. 서버에 묻지 않고 없다고 답하면 부른 쪽이 원본 이름으로 다시 부른다.
    if (name.endsWith('.gz') && bundle.files.has(name.slice(0, -3))) return new Response(null, { status: 404 });
    return fetcher(url, options);
  }
  /** 꺼낸 파일이 목록의 해시와 다른 조각. 들고 있는 것을 버리고 다음에는 브라우저 캐시를 지나 받는다. */
  bundled.forget = id => {
    stale.add(id);
    for (const [key, bundle] of bundles) if (key.endsWith('/' + id)) drop(key, bundle);
  };
  /** 묶음의 이름 목록을 미리 받아 둔다. 로딩이 부르면 막이 걷힌 뒤 처음 만나는 조각도 목록을 기다리지 않는다. */
  bundled.list = listOf;
  /** 들고 있는 묶음과 부품 모형을 비운다. 페이지를 떠날 때 메모리를 놓는다. */
  bundled.clear = () => {
    generation++;
    for (const [, bundle] of bundles) {
      bundle.controller.abort();
      bundle.error = bundle.controller.signal.reason;
      bundle.done = true;
      bundle.tell();
    }
    bundles.clear();
    models.clear();
    lists.clear();
    stale.clear();
    held = 0;
  };
  /** 들고 있는 묶음과 부품 모형의 수와 바이트. */
  bundled.stats = () => ({ bundles: bundles.size, models: models.size, bytes: held, limit });
  return bundled;
}
