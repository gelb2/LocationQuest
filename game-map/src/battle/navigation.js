// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { daeheung, hongdae } from '../../../src/shared/argos-course/order.mjs';
import { field } from '../../../game-mode/src/field/hook.js';
import { insidePlace, routeDeviation } from './argos-run.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { detailReach } from '../world-real/detail-range.js';
import { battleAhead, routeTiles } from '../world-real/tile-stream.js';
import { sampleLeg, sunkRing } from './bridge-route.js';
import { overRing } from './navigation-ring.js';
import { roadSession } from './road-session.js';

const metres = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function wireNavigation({ index, region, base, city }) {
  const [east, north] = index.regions[region], grid = [index.grid.west - east, north - index.grid.north];
  const roads = roadSession(base);
  let disposed = false;
  const { position } = tankRoot, origin = () => [position.x - grid[0], position.z - grid[1]];
  const nav = field.navigation = { stops: [], paths: [], cursor: 0, remaining: 0, followingMetres: 0, arrived: null, grid, bans: [] };
  const pending = new Map(), breaks = new Map();
  let id = 0, tail, mapPending = false, retryAt = -Infinity;
  const destination = () => nav.stops[0];
  const roadStops = stops => stops.map(({ at, tier, radiusM }) => [at[0] - grid[0], at[1] - grid[1], tier && tier !== 'CORE' ? radiusM : 0]);
  function ask(stops, callback, bans) {
    const request = ++id;
    pending.set(request, callback);
    roads.request({ from: origin(), stops: roadStops(stops), bans, breaks: [...breaks.values()] })
      .then(data => answer(request, data.paths), () => answer(request, []));
    return request;
  }
  function answer(request, paths) {
    const done = pending.get(request);
    pending.delete(request);
    done?.(paths ?? []);
  }
  nav.dongs = () => roads.dongs(grid);
  nav.showMap = () => {
    if (nav.map || mapPending) return;
    mapPending = true;
    roads.picture().then(map => {
      if (disposed) return;
      mapPending = false;
      nav.map = map;
    }, () => { mapPending = false; });
  };
  nav.showLargeMap = (draw, failed) => roads.largePicture().then(draw, failed);
  nav.releaseLargePicture = roads.releaseLargePicture;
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
  nav.previewDistance = (stops, draw, signal) => {
    if (!stops.length) { draw(0); return; }
    const from = [position.x, position.z];
    roads.request({
      from: origin(), stops: roadStops(stops), distance: { grid, from },
      bans: nav.bans.slice(), breaks: [...breaks.values()],
    }, signal).then(({ metres }) => draw(metres), () => draw(undefined));
  };
  function toScene(path) {
    return path.map(([x, z]) => [x + grid[0], z + grid[1]]);
  }
  let routeId;
  nav.replan = (changed = true, fresh = false) => {
    if (!destination()) return;
    if (changed) nav.onReplan?.(routeDeviation(nav.paths[0], nav.cursor, position.x, position.z));
    if (fresh) clearPath();
    nav.planning = true;
    pending.delete(routeId);
    retryAt = field.clock + 3;
    routeId = ask(nav.stops, paths => {
      nav.planning = false;
      nav.paths = paths.map(toScene);
      if (city?.id === 'seoul' && nav.paths.length) nav.paths[0] = sampleLeg(nav.paths[0]);
      nav.cursor = 0;
      nav.followingMetres = 0;
      for (let i = 1; i < nav.paths.length; i++) {
        const leg = nav.paths[i];
        for (let j = 1; j < leg.length; j++) nav.followingMetres += metres(leg[j - 1], leg[j]);
      }
      const path = nav.paths[0];
      if (!path) return;
      tail = new Float64Array(path.length);
      for (let i = path.length - 2; i >= 0; i--) tail[i] = tail[i + 1] + metres(path[i], path[i + 1]);
    }, nav.bans);
  };
  nav.cut = b => {
    if (b.lasting) return;
    const ring = sunkRing(b, field);
    if (!ring) return;
    breaks.set([b.bridge.tile.id, b.deck?.id ?? b.bridge.strip?.id, b.part].join('/'), ring.map(([x, z]) => [x - grid[0], z - grid[1]]));
    // 남은 길이 끊긴 구간을 지날 때만 다시 찾는다. 옆 다리가 무너졌다고 가던 길을 바꾸지 않는다.
    const route = nav.paths[0];
    for (let i = Math.max(1, nav.cursor); i < (route?.length ?? 0); i++) if (overRing(route[i - 1], route[i], ring)) { nav.replan(); break; }
  };
  nav.restore = (replan = true) => { breaks.clear(); if (replan) nav.replan(); };
  function clearPath() {
    nav.paths = []; nav.cursor = 0; nav.followingMetres = 0;
    const next = destination();
    nav.remaining = next ? Math.hypot(position.x - next.at[0], position.z - next.at[1]) : 0;
    nav.holding = false; nav.planning = false; pending.delete(routeId);
  }
  nav.resume = () => nav.replan(true, true);
  nav.set = (stops, announce = true) => {
    nav.stops = stops.slice(); nav.arrived = null; nav.bans.length = 0; nav.glide = 0;
    clearPath();
    nav.replan(false);
    if (announce) nav.onSelected?.(nav.stops);
  };
  let lastPaths, lastCursor, upcoming;
  nav.ahead = frame => {
    if (lastPaths === nav.paths && lastCursor === nav.cursor) return upcoming;
    lastPaths = nav.paths; lastCursor = nav.cursor;
    upcoming = routeTiles(frame, nav.paths[0], nav.cursor, {
      following: nav.paths[1], stopReach: nav.paths.length === 1 ? detailReach : 0,
      distance: battleAhead * frame.size,
    });
    return upcoming;
  };
  nav.step = (active, stopped, manualTrail) => {
    const path = nav.paths[0], { x, z } = position, last = nav.stops.at(-1);
    let goal = destination(), reached = false, radial = false;
    nav.holding = false;
    // 직접 몰면 안내한 길과 다른 길로 신림동이나 복귀지에 닿을 수 있다.
    // 손을 놓고 자동으로 돌아갈 때 길을 다시 계산해도 같은 종점에 멈춘 시간은 이어진다.
    const scanning = last && last === nav.scanningStop;
    if (stopped && (manualTrail || scanning) && last?.tier === 'CORE' && (last.final || last === goal) && insidePlace(last, x, z)) {
      const end = scanning ? nav.scanningEnd : nav.paths[nav.stops.length - 1]?.at(-1);
      const distance = Math.min(Math.hypot(x - last.at[0], z - last.at[1]), end ? Math.hypot(x - end[0], z - end[1]) : Infinity);
      if (distance < 9) {
        if (last === goal) {
          nav.remaining = distance;
          if (path) nav.cursor = path.length - 1;
        }
        goal = nav.scanningStop = last;
        nav.scanningEnd = end;
        nav.holding = reached = true;
      }
    }
    if (!reached) nav.scanningStop = nav.scanningEnd = undefined;
    if (goal && !reached) {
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
    const passed = nav.onStep?.(goal, reached, stopped, manualTrail);
    if (passed?.length) {
      const remaining = nav.stops.filter(stop => !passed.includes(stop.id));
      if (remaining.length !== nav.stops.length) {
        // 직접 몰아 차례를 건너뛰어도 홍대입구 다음은 대흥동이다. 건너뛴 경유지는 그 뒤에 남긴다.
        if (passed.includes(hongdae)) {
          const next = remaining.findIndex(stop => stop.id === daeheung);
          if (next > 0) remaining.unshift(remaining.splice(next, 1)[0]);
        }
        nav.stops = remaining;
        if (goal !== destination()) {
          nav.bans.length = 0; nav.glide = 0;
          clearPath(); nav.replan(false);
          return;
        }
        nav.paths = nav.paths.slice(0, 1);
        nav.followingMetres = 0;
        nav.replan(false);
        return;
      }
    }
    if (!goal || !reached || (goal.tier ? !nav.hasScanned?.(goal.id) : !active && !(manualTrail && nav.onStep))) return;
    // 앞에 남은 경유지는 직접 정차해 마지막 스캔까지 마쳤을 때만 경로에서 뺀다.
    if (goal !== destination()) { nav.set([goal], false); nav.holding = true; }
    if (nav.canDepart && !nav.canDepart(goal)) return;
    nav.scanningStop = nav.scanningEnd = undefined;
    nav.arrived = goal;
    nav.stops = nav.stops.slice(1);
    nav.bans.length = 0; nav.glide = radial && nav.stops.length ? field.clock + 1 : 0;
    const next = nav.onArrival?.(nav.arrived);
    if (Array.isArray(next)) nav.stops = next.slice();
    clearPath(); nav.replan(false);
  };
  return () => { disposed = true; pending.clear(); roads.close(); };
}
