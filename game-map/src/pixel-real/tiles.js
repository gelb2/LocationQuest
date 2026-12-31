import { stopWorker, trackWorker } from '../worker-count.js';
import { workerName } from '../mapped/buffer-pool.js';
import { tilesInView } from './city-world.js';

export const tileSize = 192;
const kept = 90;
/** 차와 사람을 그리는 가장 큰 화소(m). life.js 와 같다. */
const lively = 2;

/** 조각의 고가, 터널, 다리와 포장 기록. 3D 지도와 같은 파일이고 서울만 있다. */
async function recordsOf(id) {
  const files = await import('../world-real/viaduct-files.js');
  return { viaducts: files.loadViaducts(id), paving: files.loadTunnelPaving(id), tunnels: files.loadTunnelRecords(id), bridges: files.loadBridges(id), roads: files.loadRoadPaving(id) };
}

/** The finished tiles and the worker that draws them, one at a time and nearest to the middle first.
 * `city` opens the joined cities: their tile lists, frame and the most land tiles the worker holds. Without it the worker draws the region's scene.
 * `renewed` is called just before the pictures are dropped because another city has joined. */
export function pixelTiles(data, arrived, city, renewed = () => {}) {
  const worker = trackWorker(new Worker(new URL('./tile-worker.js', import.meta.url), { type: 'module', name: workerName() })), tiles = new Map(), tries = new Map(), routes = new Map(), streets = new Map();
  let drawing, leaving, wanted = [], near = [], asking, metres = Infinity, timer, joining = 0;
  const ready = new Promise((resolve, reject) => {
    worker.addEventListener('error', reject);
    worker.addEventListener('message', resolve, { once: true });
  });
  const open = () => worker.postMessage({ city: { cities: city.cities.map(({ id, base, index }) => ({ id, base, index })), region: city.region, keep: city.keep } });
  if (city) open();
  else worker.postMessage({ scene: data });
  function dropCanvas(tile) {
    if (tile?.canvas) tile.canvas.width = tile.canvas.height = 0;
  }
  function clearTiles() {
    for (const tile of tiles.values()) dropCanvas(tile);
    tiles.clear();
  }
  /** 새 목록으로 여는 작업 스레드가 준비됐다. 경계의 그림이 달라지므로 앞의 것을 모두 버린다. */
  function renew() {
    renewed();
    clearTiles();
    for (const kind of [tries, routes, streets]) kind.clear();
    city.forget();
    drawing = asking = undefined;
    near = [];
    arrived();
  }

  function finish({ key, pixels, cover, ripples }) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = tileSize;
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), tileSize, tileSize), 0, 0);
    const [metres, dark, col, row] = key.split(',');
    dropCanvas(tiles.get(key));
    tiles.set(key, { canvas, cover, ripples, metres: Number(metres), dusk: dark === 'true', col: Number(col), row: Number(row) });
    tries.delete(key);
    if (tiles.size > kept) {
      const oldest = tiles.keys().next().value;
      dropCanvas(tiles.get(oldest));
      tiles.delete(oldest);
    }
  }
  /** 받지 못한 그림은 1초, 2초, 4초, 그다음부터 8초 뒤에 다시 그린다. 그동안 다른 그림을 그린다. */
  function rest(key) {
    const count = (tries.get(key)?.count ?? 0) + 1;
    tries.set(key, { count, at: performance.now() + Math.min(8000, 500 * 2 ** count) });
  }
  function landed(id, elevation) {
    if (elevation) city.opened(id, elevation);
    else { city.closed(id); routes.delete(id); }
  }

  worker.addEventListener('message', ({ data: message }) => {
    const { key, ready: started, routes: found, of = '', opened, closed, elevation, records, missed } = message;
    if (started) {
      if (joining && --joining === 0) renew();
      return;
    }
    if (records) {
      recordsOf(records).then(given => worker.postMessage({ record: records, found: given }), error => worker.postMessage({ record: records, failed: String(error?.message ?? error) }));
      return;
    }
    // 앞의 목록으로 그린 것이다.
    if (joining) return;
    if (message.streets) {
      const id = message.streets;
      streets.delete(id);
      streets.set(id, message.lines);
      if (streets.size > city.keep) streets.delete(streets.keys().next().value);
      if (near.includes(id)) arrived();
      return;
    }
    if (opened || closed) landed(opened ?? closed, elevation);
    else if (found) {
      asking = undefined;
      if (!city || city.has(of)) routes.set(of, found);
    } else {
      if (missed === 'failed') rest(key);
      else if (!missed) finish(message);
      drawing = undefined;
    }
    next();
    arrived();
  });

  /** The streets fill once the picture is finished. */
  function fillStreets() {
    if (asking !== undefined || metres > lively && city) return;
    const id = city ? near.find(tile => city.has(tile) && !routes.has(tile)) : routes.has('') ? undefined : '';
    if (id === undefined) return;
    asking = id;
    worker.postMessage(city ? { routes: id } : {});
  }

  function next() {
    if (drawing !== undefined || joining) return;
    const now = performance.now(), left = wanted.filter(item => !tiles.has(item.key)), tile = left.find(item => !(tries.get(item.key)?.at > now));
    clearTimeout(timer);
    if (!tile) {
      if (left.length) timer = setTimeout(next, Math.max(50, Math.min(...left.map(item => tries.get(item.key).at)) - now));
      else fillStreets();
      return;
    }
    leaving = undefined;
    drawing = tile.key;
    worker.postMessage({ key: tile.key, tile: { metres: tile.metres, dusk: tile.dusk, left: tile.col * tileSize, top: tile.row * tileSize, width: tileSize, height: tileSize } });
  }

  /** 보이는 땅 조각이 달라졌을 때만 작업 스레드에 알린다. */
  function look(view) {
    const ids = tilesInView(city.index, city.frame, view, city.keep);
    if (ids.length === near.length && ids.every(id => near.includes(id))) return;
    near = ids;
    worker.postMessage({ near });
  }

  return {
    /** Settles once the worker has read the scene. */
    ready,
    /** Tiles that cover a picture of this size. Those just outside are drawn last. `level` is the height of the land in the middle. */
    cover(left, top, width, height, size, dusk, level = 0) {
      const list = [], middle = [left + width / 2, top + height / 2], margin = tileSize / 2;
      metres = size;
      for (let col = Math.floor((left - margin) / tileSize); col * tileSize < left + width + margin; col++) for (let row = Math.floor((top - margin) / tileSize); row * tileSize < top + height + margin; row++) {
        const x = col * tileSize - left, y = row * tileSize - top, seen = x < width && y < height && x > -tileSize && y > -tileSize;
        list.push({ key: [metres, dusk, col, row].join(), metres, dusk, col, row, x, y, seen, far: Math.hypot(left + x + tileSize / 2 - middle[0], top + y + tileSize / 2 - middle[1]) + (seen ? 0 : 1e5) });
      }
      wanted = list.sort((a, b) => a.far - b.far);
      if (city && !joining) {
        look({ left, top, width, height, metres, level });
        for (const key of tries.keys()) if (!wanted.some(item => item.key === key)) tries.delete(key);
        // A picture that has left the screen may still wait for its land.
        if (drawing !== undefined && drawing !== leaving && !wanted.some(item => item.key === drawing)) {
          leaving = drawing;
          worker.postMessage({ leave: drawing });
        }
      }
      next();
      return wanted.filter(item => item.seen);
    },
    streets,
    preview(ctx, area, dusk) { drawCached(ctx, tiles.values(), area, dusk); },
    get(key) {
      const tile = tiles.get(key);
      if (tile) {
        // The last one used is dropped last.
        tiles.delete(key);
        tiles.set(key, tile);
      }
      return tile;
    },
    /** Streets with moving cars and people: one set for a region, one for each land tile of the city. */
    routes: () => [...routes.values()],
    /** 이웃 도시가 늦게 이어졌다. 그림은 작업 스레드가 새 목록을 읽을 때까지 그대로 보인다. */
    join() { joining++; clearTimeout(timer); open(); },
    stop() { clearTimeout(timer); stopWorker(worker); clearTiles(); tries.clear(); routes.clear(); streets.clear(); },
  };
}

/** 완성된 땅만 현재 배율에 맞춘다. 같은 하늘빛의 가장 가까운 배율이 위에 온다. */
export function drawCached(ctx, tiles, { left, top, metres }, dusk) {
  const visible = [];
  for (const tile of tiles) {
    if (tile.dusk !== dusk || tile.metres === metres) continue;
    const side = tileSize * tile.metres / metres, x = tile.col * side - left, y = tile.row * side - top;
    if (x < ctx.canvas.width && y < ctx.canvas.height && x + side > 0 && y + side > 0) visible.push({ tile, side, x, y, gap: Math.abs(Math.log(tile.metres / metres)) });
  }
  for (const { tile, side, x, y } of visible.sort((a, b) => b.gap - a.gap)) ctx.drawImage(tile.canvas, x, y, side, side);
}
