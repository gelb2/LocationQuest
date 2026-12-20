import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

const metres = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function wireNavigation({ index, region, base }) {
  const [east, north] = index.regions[region], grid = [index.grid.west - east, north - index.grid.north];
  const worker = new Worker(new URL('./navigation-worker.js', import.meta.url), { type: 'module' });
  const url = new URL(base + 'navigation/roads.bin.gz', location.href).href;
  const { position } = tankRoot, origin = () => [position.x - grid[0], position.z - grid[1]];
  const nav = field.navigation = { stops: [], paths: [], cursor: 0, remaining: 0, arrived: null, grid, bans: [] };
  const pending = new Map(), breaks = new Map();
  let id = 0, tail, mapPending = false, retryAt = -Infinity;
  const destination = () => nav.stops[0];
  function ask(stops, callback, bans) {
    const request = ++id;
    pending.set(request, callback);
    worker.postMessage({ url, id: request, from: origin(), stops: stops.map(({ at }) => [at[0] - grid[0], at[1] - grid[1]]), bans, breaks: [...breaks.values()] });
    return request;
  }
  worker.onmessage = ({ data }) => {
    if (data.map) { mapPending = false; nav.map = data.map; nav.onMap?.(data.map); return; }
    if (data.id === undefined) mapPending = false;
    const done = pending.get(data.id);
    pending.delete(data.id);
    done?.(data.paths ?? []);
  };
  nav.showMap = () => {
    if (nav.map || mapPending) return;
    mapPending = true; worker.postMessage({ url, map: true });
  };
  nav.preview = (stops, draw) => ask(stops, paths => draw(paths.map(toScene)));
  function toScene(path) {
    return path.map(([x, z]) => [x + grid[0], z + grid[1]]);
  }
  let routeId;
  nav.replan = () => {
    if (!destination()) return;
    nav.planning = true;
    pending.delete(routeId);
    retryAt = field.clock + 3;
    routeId = ask(nav.stops, paths => {
      nav.planning = false;
      nav.paths = paths.map(toScene);
      nav.cursor = 0;
      const path = nav.paths[0];
      if (!path) return;
      tail = new Float64Array(path.length);
      for (let i = path.length - 2; i >= 0; i--) tail[i] = tail[i + 1] + metres(path[i], path[i + 1]);
    }, nav.bans);
  };
  nav.cut = b => {
    if (b.lasting) return;
    breaks.set([b.bridge.tile.id, b.deck?.id ?? b.bridge.strip?.id, b.part].join('/'), [b.x - grid[0], b.z - grid[1], Math.max(6, Math.min(b.w, b.d) * .65)]);
    const route = nav.paths[0];
    if (route?.some(([x, z], i) => i >= nav.cursor && Math.hypot(x - b.x, z - b.z) < 65)) nav.replan();
  };
  nav.restore = () => { breaks.clear(); nav.replan(); };
  nav.set = stops => {
    nav.stops = stops.slice(); nav.paths = []; nav.arrived = null; nav.bans.length = 0;
    nav.remaining = 0; nav.cursor = 0; nav.planning = false; pending.delete(routeId);
    nav.replan();
  };
  let lastPath, lastCursor, upcoming;
  nav.ahead = () => {
    const path = nav.paths[0];
    if (lastPath === path && lastCursor === nav.cursor) return upcoming;
    lastPath = path; lastCursor = nav.cursor; upcoming = undefined;
    if (!path) return undefined;
    for (let i = nav.cursor; i < path.length; i++) {
      upcoming = path[i];
      if (tail[nav.cursor] - tail[i] >= 300) break;
    }
    return upcoming;
  };
  nav.step = active => {
    const goal = destination(), path = nav.paths[0];
    if (!goal) return;
    const x = position.x, z = position.z;
    if (!path) {
      nav.remaining = Math.hypot(x - goal.at[0], z - goal.at[1]);
      if (!nav.planning && field.clock >= retryAt) nav.replan();
      return;
    }
    let i = nav.cursor, away = Math.hypot(path[i][0] - x, path[i][1] - z);
    while (i + 1 < path.length) {
      const point = path[i + 1], next = Math.hypot(point[0] - x, point[1] - z);
      if (away >= 7 && (next >= away || next >= 16)) break;
      i++; away = next;
    }
    nav.cursor = i;
    nav.remaining = away + tail[i];
    if (active && i === path.length - 1 && away < 9) {
      nav.arrived = nav.stops.shift();
      nav.onArrival?.(nav.arrived);
      nav.paths = []; nav.cursor = 0; nav.remaining = 0; nav.bans.length = 0;
      nav.replan();
    }
  };
  return () => worker.terminate();
}
