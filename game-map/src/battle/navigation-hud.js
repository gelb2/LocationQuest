// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지)
import { argosPlans, autoPlan, continueRoute, sameStop, sameStops, withFinal } from './argos-plans.js';
import { argosDeparture, argosLaps, argosRun, argosSelection, insidePlace, roundLabel } from './argos-run.js';
import { euljiro } from './argos-order.js';
import { packStops, saveOperation, unpackStops } from './operation-plan.js';
import { dongTracker, loadDongs, nextDong } from './navigation-dongs.js';
import { locationLabel } from './navigation-label.js';
import { gwangjuPresets, destinationQuery } from './navigation-stops.js';
import { largeMap, smallMap } from './navigation-maps.js';
import { mapPlaces, mapRoads } from './navigation-map-places.js';

export function mountNavigation(field, { index, city, base }, frame, starts, tank, query, contacts, canFinish) {
  const nav = field.navigation, argos = city.id === 'seoul' ? argosPlans(frame) : null;
  const presets = argos?.candidates ?? gwangjuPresets(frame, starts);
  const contains = (x, z) => Object.hasOwn(index.tiles, frame.at(x, z));
  const controller = new AbortController(), { position } = tank;
  const dongs = nav.dongs?.() ?? loadDongs(base, nav.grid, controller.signal);
  let areas, track, here = 0, goal, there = 0, activePlan;
  const name = (x, z) => areas?.name(areas.at(x, z)) ?? '';
  const nameStops = stops => { if (areas) for (const stop of stops) stop.name ||= name(...stop.at); };
  let departure, deployment, deploy, visited, storage, progress, nextRound, startPlace;
  let completed = false;
  let selectedStops = [];
  const visitedPoints = [];
  const withDestination = stops => argos ? withFinal(stops, argos.final) : stops;
  const afterReturn = order => [startPlace, ...order.filter(stop => stop.id !== euljiro)];
  function remaining(order, plan) {
    if (!argos) return order;
    if (departure?.returning) return afterReturn(order);
    if ((plan && plan === activePlan) || sameStops(order, selectedStops) || sameStops(order, nav.stops)) return nav.stops;
    return continueRoute(order, stop => stop.id ? visited(stop.id) : visitedPoints.some(point => sameStop(point, stop)),
      position, tank.rotation.y);
  }
  function set(stops, plan, opening = false) {
    const order = withDestination(stops);
    const selected = plan ?? argos?.plans.find(candidate => sameStops(candidate.stops, order))?.id;
    if (!opening && departure?.returning) {
      if (!plan && sameStops(stops, nav.stops)) return;
      // 복귀를 마쳐야 다음 회차가 시작된다. 지금 선택한 길은 을지로에서 출발한다.
      nextRound = { id: selected ?? 'custom', stops: afterReturn(order) };
      nameStops(nextRound.stops);
      departure.reselect();
      return;
    }
    const pending = opening ? order : remaining(order, selected);
    if (pending === nav.stops) return;
    departure?.cancel();
    activePlan = selected;
    selectedStops = order;
    nameStops(pending); nav.set(pending);
    remember(pending);
  }
  function remember(stops, start) {
    if (!deployment) return;
    // 새 길은 지금 선 도로에서 출발한다. 이전 출발점과 남은 구간을 섞으면 이어서 할 때 되돌아간다.
    const { x, z } = position;
    const origin = { id: start?.id, name: start?.name || name(x, z) || '출발점', at: [x - nav.grid[0], z - nav.grid[1]] };
    deployment = { origin, fresh: false, automatic: false, plan: activePlan ?? 'custom',
      stops: packStops(stops, nav.grid), names: stops.map(stop => stop.name), yaw: tank.rotation.y };
    saveOperation(storage, deployment);
    keepAddress(deployment);
  }
  /** 뒤로 나갔다 앞으로 돌아오거나 화면을 다시 열 때 쓰는 작전도 바꾼다. */
  function keepAddress(argosOperation) {
    if (globalThis.history?.state?.argosOperation) history.replaceState({ ...history.state, argosOperation }, '');
  }
  const follow = plan => set(plan.stops, plan.id);
  const address = destinationQuery(query.get('to'), frame, contains, name);
  let active = false, start = () => {}, checkpoint, resume, nextSortie;
  if (argos) {
    const emit = (type, detail) => {
      if (!controller.signal.aborted) window.dispatchEvent(new CustomEvent('lq:argos-' + type, { detail }));
    };
    try { storage = field.records ?? localStorage; } catch {}
    const run = argosRun(presets, storage, emit, query.get('argos') === 'reset' && !history.state?.mapRecovery, canFinish);
    progress = run.progress;
    const byId = new Map(presets.map(place => [place.id, place]));
    startPlace = byId.get(euljiro);
    visited = id => Boolean(run.progress.visits[id]);
    deploy = operation => {
      deployment = operation;
      nextRound = undefined;
      departure.cancel();
      run.deploy(operation.fresh, operation.resortie);
      if (operation.automatic) field.startAutomaticDrive();
      activePlan = operation.plan;
      visitedPoints.length = 0;
      const [x, z] = nav.grid, start = byId.get(operation.origin.id);
      const scenePoint = ([a, b]) => [a + x, b + z];
      const stops = unpackStops(operation.stops, byId, nav.grid);
      if (start && !start.final && !stops.some(stop => stop.id === start.id)) stops.unshift({ ...start, at: scenePoint(operation.origin.at) });
      selectedStops = withFinal(stops, argos.final);
      nav.set(selectedStops, false);
      saveOperation(storage, operation);
      const { resortie, ...kept } = operation;
      if (resortie) keepAddress(kept);
    };
    const previewSelected = (stops, done) => nav.preview(stops, done, stops[0].id === euljiro);
    nav.onSelected = argosSelection(previewSelected, async order => {
      const atlas = await dongs;
      return order.map(stop => stop.name || atlas?.name(atlas.at(...stop.at)) || '경유지');
    }, emit, first => first.id !== euljiro && insidePlace(startPlace, position.x, position.z) ? startPlace.name : undefined);
    departure = argosDeparture(startPlace, () => nextRound ?? autoPlan(argos.plans, run.progress), nav.onSelected);
    function returnToEuljiro(cleared) {
      completed = cleared;
      activePlan = undefined;
      selectedStops = [];
      return departure.begin();
    }
    const laps = argosLaps(run, argos.final, returnToEuljiro, emit, () => activePlan, canFinish);
    // 결산 판의 재출격. 복귀를 건너뛰고 다음 회차를 을지로3가에서 연다. 시작 자리는 지금 자리에서 을지로3가로 가는 길의 끝이다.
    // 길이는 을지로3가부터 신림동까지다. 길을 끝까지 잇지 못하면 비우고, 진행률 뉴스는 시각으로 나온다.
    nextSortie = () => new Promise(done => {
      const plan = nextRound ?? autoPlan(argos.plans, run.progress), [x, z] = nav.grid;
      // 다른 작전처럼 출발지는 origin 에만 적는다.
      const stops = withFinal(plan.stops, argos.final).slice(1), next = stops[0].at;
      nav.preview([startPlace, ...stops], (lines, metres) => {
        const end = lines[0]?.at(-1);
        if (!end) return done(undefined);
        done({ fresh: false, resortie: true, automatic: false, plan: plan.id, metres, origin: { id: euljiro, name: startPlace.name, at: [end[0] - x, end[1] - z] },
          stops: packStops(stops, nav.grid), names: stops.map(stop => stop.name), yaw: Math.atan2(next[0] - end[0], next[1] - end[1]) });
      }, true);
    });
    checkpoint = () => ({
      deployment, plan: activePlan, returning: departure.returning, completed,
      nextRound: nextRound && { id: nextRound.id, stops: packStops(nextRound.stops, nav.grid) },
      stops: packStops(nav.stops, nav.grid), selected: packStops(selectedStops, nav.grid),
      visited: packStops(visitedPoints, nav.grid), scanned: presets.filter(place => run.scanned(place.id)).map(place => place.id),
    });
    resume = saved => {
      deployment = saved.deployment;
      activePlan = saved.plan;
      if (saved.nextRound) nextRound = { id: saved.nextRound.id, stops: unpackStops(saved.nextRound.stops, byId, nav.grid) };
      selectedStops = unpackStops(saved.selected, byId, nav.grid);
      visitedPoints.push(...unpackStops(saved.visited, byId, nav.grid));
      const stops = saved.returning ? returnToEuljiro(saved.completed) : unpackStops(saved.stops, byId, nav.grid);
      nav.set(stops, false);
      run.resume(saved.scanned, stops[0], saved.returning);
    };
    nav.onArrival = stop => {
      if (!stop.id) visitedPoints.push(stop);
      const plan = departure.take(stop);
      if (!plan) return laps.arrived(stop);
      nextRound = undefined;
      activePlan = plan.id;
      emit('departed', {});
      selectedStops = plan.stops;
      const next = plan.stops.slice(1);
      remember(next, stop);
      return next;
    };
    nav.canDepart = stop => laps.canDepart(stop) && departure.canDepart(stop, field.clock);
    nav.hasScanned = run.scanned;
    nav.onReplan = deviationM => { if (active) emit('route', { deviationM }); };
    let waterAt = -Infinity;
    nav.onStep = (stop, reached, stopped, manual) => {
      if (!active) return;
      const passed = run.update(position.x, position.z, field.clock * 1000, stop, reached, stopped, manual, departure.returning);
      if (field.clock >= waterAt) {
        waterAt = field.clock + .12;
        const deck = field.deckAt(position.x, position.z, position.y + .3);
        const bridge = deck?.lasting ? deck.bridge.deck?.name ?? deck.bridge.strip?.name : undefined;
        run.water(!deck && field.ford.wet && field.hanAt(position.x, position.z), bridge);
      }
      return passed;
    };
    window.addEventListener('lq:argos-reboot', ({ detail }) => laps.reboot(nav.stops[0], detail?.count), { signal: controller.signal });
    window.addEventListener('lq:argos-euljiro-ready', departure.logged, { signal: controller.signal });
    window.addEventListener('lq:argos-route-printed', ({ detail }) => departure.printed(detail?.token), { signal: controller.signal });
    start = () => {
      if (address.length) set(address.map(stop => presets.find(place =>
        Math.hypot(place.at[0] - stop.at[0], place.at[1] - stop.at[1]) < 15) ?? stop), undefined, true);
      else if (!document.body.hasAttribute('data-battle-lab')) {
        if (run.progress.count) nav.set(returnToEuljiro(canFinish()), false);
        else {
          const plan = autoPlan(argos.plans, run.progress);
          set(plan.stops, plan.id, true);
        }
      }
    };
  } else if (address.length) start = () => set(address);

  const mini = smallMap(field, frame, contacts, argos?.final);
  const routes = { set, remaining: (stops, plan) => remaining(withDestination(stops), plan), chosen: () => activePlan };
  const large = largeMap(nav, mini.button, name, contains, routes, contacts, mapPlaces(city, frame, nav.grid), presets, argos, visited);
  let overlay;
  function prepare() {
    return overlay ??= mapRoads(base, nav.grid, controller.signal).then(data => {
      controller.signal.throwIfAborted();
      large.roads(data);
    }).catch(error => { overlay = undefined; throw error; });
  }
  mini.button.addEventListener('click', () => { prepare().catch(() => {}); });
  nav.showMap();
  const show = locationLabel(document.getElementById('battle-destination'));
  const round = document.getElementById('battle-round');
  let lastRound = '';
  dongs.then(value => {
    if (!value || controller.signal.aborted) return;
    areas = value;
    nameStops(nav.stops);
    track = dongTracker(areas);
    large.dongs(areas.labels);
  });
  return {
    presets, set,
    /** 로딩에서 큰 지도의 길을 받고 작은 지도를 한 번 그린다. 첫 그림은 도시 그림과 글꼴을 처음 써서 6~13ms가 걸린다. */
    async prepare() { await prepare(); mini.draw(0); },
    get plans() { return argos?.plans; },
    get activePlan() { return activePlan; },
    get returning() { return departure?.returning ?? false; },
    nextSortie: () => nextSortie?.(),
    /** 다음 회차가 열리는 을지로3가. */
    get home() { return startPlace?.at; },
    follow, open: () => mini.button.click(),
    close() { active = false; large.close(); },
    checkpoint,
    start(operation, saved) {
      active = true;
      if (saved && resume) resume(saved);
      else if (operation && deploy) deploy(operation);
      else start?.();
      start = undefined;
    },
    draw(now) {
      const returning = departure?.returning;
      const label = progress ? roundLabel(progress.count, returning, completed) : '';
      if (label !== lastRound) {
        round.hidden = !label;
        round.textContent = lastRound = label;
      }
      if (track) {
        const current = track(position.x, position.z, now);
        if (current !== here) { here = current; large.current(here, areas.name(here)); }
        const stop = nav.scanningStop ?? nav.stops[0];
        if (stop !== goal) { goal = stop; there = goal ? areas.at(...goal.at) : 0; }
        const next = nextDong(here, there, nav.paths.length > 0);
        const target = argos ? stop?.name || areas.name(there) : areas.name(next);
        show(areas.name(here), target ?? '', target ? Math.round(nav.remaining / 100) : -1, argos && !returning && !stop?.final ? argos.final.name : '', nav.holding && Boolean(target));
      }
      mini.draw(now); large.draw(now);
    },
    dispose() {
      controller.abort();
      nav.onArrival = nav.onStep = nav.onReplan = nav.onSelected = nav.canDepart = nav.hasScanned = undefined;
      large.dispose(); mini.dispose();
    },
  };
}
