// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { field } from '../../../game-mode/src/field/hook.js';
import { insidePlace, routeDeviation } from './argos-run.js';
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
    worker.postMessage({ url, id: request, from: origin(), stops: stops.map(({ at, tier, radiusM }) => [at[0] - grid[0], at[1] - grid[1], tier && tier !== 'CORE' ? radiusM : 0]), bans, breaks: [...breaks.values()] });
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
  nav.preview = (stops, draw, fromFirst = false) => {
    const from = [position.x, position.z];
    ask(stops, paths => {
      const lines = paths.map(toScene);
      let metres = 0, last = from;
      for (const line of lines) {
        for (const point of line) {
          metres += Math.hypot(point[0] - last[0], point[1] - last[1]); last = point;
        }
        if (fromFirst && line === lines[0]) metres = 0;
      }
      draw(lines, lines.length === stops.length ? metres : undefined);
    }, nav.bans);
  };
  function toScene(path) {
    return path.map(([x, z]) => [x + grid[0], z + grid[1]]);
  }
  let routeId;
  nav.replan = (changed = true) => {
    if (!destination()) return;
    if (changed) nav.onReplan?.(routeDeviation(nav.paths[0], nav.cursor, position.x, position.z));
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
    nav.remaining = 0; nav.cursor = 0; nav.planning = false; nav.holding = false; nav.glide = 0; pending.delete(routeId);
    nav.replan(false);
    nav.onSelected?.(nav.stops);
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
  nav.step = (active, stopped) => {
    const goal = destination(), path = nav.paths[0], { x, z } = position;
    let reached = false, radial = false;
    nav.holding = false;
    if (goal) {
      radial = Boolean(goal.tier && goal.tier !== 'CORE');
      if (path) {
        let i = nav.cursor, away = Math.hypot(path[i][0] - x, path[i][1] - z);
        while (i + 1 < path.length) {
          const point = path[i + 1], next = Math.hypot(point[0] - x, point[1] - z);
          if (away >= 7 && (next >= away || next >= 16)) break;
          i++; away = next;
        }
        nav.cursor = i;
        nav.remaining = away + tail[i];
        reached = i === path.length - 1 && away < 9;
      } else {
        nav.remaining = Math.hypot(x - goal.at[0], z - goal.at[1]);
        reached = Boolean(goal.tier === 'CORE' && nav.remaining < 9);
        if (!nav.planning && field.clock >= retryAt) nav.replan();
      }
      if (goal.tier) {
        reached = insidePlace(goal, x, z) && (radial || reached);
        nav.holding = goal.tier === 'CORE' && reached;
      }
    }
    nav.onStep?.(goal, reached, stopped);
    if (!goal || !reached || (goal.tier ? !nav.hasScanned?.(goal.id) : !active)) return;
    if (nav.canDepart && !nav.canDepart(goal)) return;
    nav.arrived = nav.stops.shift();
    nav.paths = []; nav.cursor = 0; nav.remaining = 0; nav.bans.length = 0;
    nav.holding = false; nav.glide = radial && nav.stops.length ? field.clock + 1 : 0;
    const next = nav.onArrival?.(nav.arrived);
    if (Array.isArray(next)) nav.stops = next.slice();
    nav.replan(false);
    if (next) nav.onSelected?.(nav.stops);
  };
  return () => worker.terminate();
}
