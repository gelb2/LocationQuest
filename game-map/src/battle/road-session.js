// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { arrived, expecting } from '../../../game-mode/src/arrivals.js';
import { pictureRatio } from '../world-real/picture-size.js';
import { loadDongs } from './navigation-dongs.js';

// The operation screen, large map and driver follow the same road network.
// Only the last owner closes the bitmaps and the worker for this city.
const cities = new Map();

function open(base, url) {
  const controller = new AbortController(), pending = new Map(), distances = [];
  let next = 0, worker, raster, bitmap, names, ready = false;
  function fail(error) {
    worker?.terminate();
    worker = undefined;
    ready = false;
    for (const job of pending.values()) job.reject(error);
    pending.clear();
    for (const job of distances) { job.detach(); job.reject(error); }
    distances.length = 0;
  }
  function connect() {
    const source = new Worker(new URL('./navigation-worker.js', import.meta.url), { type: 'module' });
    source.onmessage = ({ data }) => {
      if (data.arrived) { for (const job of pending.values()) job.wait(); arrived(); return; }
      const job = pending.get(data.id);
      if (!job) {
        data.map?.image.close();
        data.map?.large.close();
        return;
      }
      pending.delete(data.id);
      ready = !data.error;
      if (ready) job.resolve(data);
      else job.reject(new Error(data.error));
      if (!job.loadingGraph) queueMicrotask(nextDistance);
    };
    source.onerror = source.onmessageerror = () => {
      if (worker === source) fail(new Error('도로망을 읽지 못했습니다.'));
    };
    return source;
  }
  function send(fields) {
    return expecting(new Promise((resolve, reject) => {
      controller.signal.throwIfAborted();
      worker ??= connect();
      const id = ++next;
      let timer;
      // 도로망이 오고 있으면 다시 센다.
      const wait = () => { clearTimeout(timer); timer = setTimeout(() => fail(new Error('도로망 응답 시간이 지났습니다.')), 45000); };
      wait();
      pending.set(id, {
        wait, loadingGraph: fields.ready,
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(reason) { clearTimeout(timer); reject(reason); },
      });
      try { worker.postMessage({ ...fields, id, url }); }
      catch (error) { fail(error); }
    }));
  }
  // Keep label queries on the page until the graph is loaded and the worker is free.
  function nextDistance() {
    if (pending.size || !distances.length) return;
    if (!ready) {
      const loading = send({ ready: true }), source = worker;
      loading.then(nextDistance, error => { if (worker === source) fail(error); });
      return;
    }
    const job = distances.shift();
    job.detach();
    send(job.fields).then(job.resolve, job.reject);
  }
  function request(fields, signal) {
    if (!fields.distance) return send(fields);
    return new Promise((resolve, reject) => {
      controller.signal.throwIfAborted();
      signal?.throwIfAborted();
      const cancel = () => { distances.splice(distances.indexOf(job), 1); reject(signal.reason); };
      const job = { fields, resolve, reject, detach: () => signal?.removeEventListener('abort', cancel) };
      signal?.addEventListener('abort', cancel, { once: true });
      distances.push(job);
      nextDistance();
    });
  }
  return {
    users: 0,
    request,
    picture() {
      return raster ??= request({ map: pictureRatio }).then(({ map }) => {
        if (controller.signal.aborted) {
          map.image.close(); map.large.close();
          controller.signal.throwIfAborted();
        }
        return bitmap = map;
      }).catch(error => { raster = undefined; throw error; });
    },
    async dongs([dx, dz]) {
      const grid = await (names ??= loadDongs(base, [0, 0], controller.signal));
      if (!grid) { names = undefined; return null; }
      if (!dx && !dz) return grid;
      return {
        name: grid.name,
        at: (x, z) => grid.at(x - dx, z - dz),
        inside: (x, z, id, reach) => grid.inside(x - dx, z - dz, id, reach),
        labels: grid.labels.map(label => ({ ...label, x: label.x + dx, z: label.z + dz })),
      };
    },
    dispose() {
      controller.abort();
      fail(controller.signal.reason);
      bitmap?.image.close(); bitmap?.large.close();
    },
  };
}

export function roadSession(base) {
  const url = new URL(base + 'navigation/roads.bin.gz', location.href).href;
  if (!cities.has(url)) cities.set(url, open(base, url));
  const roads = cities.get(url);
  roads.users++;
  let closed = false;
  return {
    request: roads.request, picture: roads.picture, dongs: roads.dongs,
    close() {
      if (closed) return;
      closed = true;
      if (--roads.users === 0) {
        cities.delete(url);
        roads.dispose();
      }
    },
  };
}
